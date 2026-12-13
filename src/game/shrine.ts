import type { Room } from '../world/types';

// Only ranks cross the network. The wallet belongs to this browser.
export const VOWS = [
  { id: 'heart', name: 'Heart of Stone', costs: [3, 7, 14, 24], icon: 1, tint: '#ffb694',
    effect: (n:number) => '+' + n*5 + ' max HP' },
  { id: 'current', name: 'Swift Current', costs: [5, 10, 18], icon: 0, tint: '#80e0fc',
    effect: (n:number) => n*5 + '% shorter roll cooldown' },
  { id: 'spring', name: 'Sacred Spring', costs: [4, 9, 17], icon: 6, tint: '#83f4c5',
    effect: (n:number) => 'Heal ' + n*2 + ' HP at each lift' },
  { id: 'breath', name: 'Last Breath', costs: [15, 22, 32], icon: 11, tint: '#ffdf92',
    effect: (n:number) => 'Survive a lethal hit with ' + breathHP(n) + ' HP once per dive' },
] as const;
export const breathHP = (rank:number) => rank > 0 ? 5 + rank*10 : 0;
export type Vow = typeof VOWS[number];
export type Ranks = Record<Vow['id'],number>;

export function ranks(value?:unknown): Ranks {
  const out: Ranks = {heart:0,current:0,spring:0,breath:0};
  if (!value || typeof value!=='object') return out;
  for (const v of VOWS) {
    const n=(value as Partial<Ranks>)[v.id];
    if (typeof n==='number' && Number.isInteger(n) && n>=0 && n<=v.costs.length) out[v.id]=n;
  }
  return out;
}

type Account = { balance:number; ranks:Ranks; tribute:number };
const key = 'hyokai.shrine.v1';
const coins = (v:unknown) => typeof v==='number' && Number.isSafeInteger(v) && v>=0 ? v : 0;

export class Shrine {
  private saved: Account = { balance:0,ranks:ranks(),tribute:0 };
  private memoryOnly = false;
  get temporary() { return this.memoryOnly; }

  constructor(private storage:()=>Storage, best=0) {
    try {
      if (storage().getItem(key)===null) {
        // Credit old profiles once, before the first dive can advance the log.
        const tribute=Math.min(9,coins(best));
        this.save({balance:tribute,tribute,ranks:ranks()});
      }
    } catch { this.memoryOnly=true; }
  }

  read(): Account {
    if (!this.memoryOnly) {
      try {
        const raw=JSON.parse(this.storage().getItem(key) ?? '{}');
        this.saved={balance:coins(raw?.balance),ranks:ranks(raw?.ranks),tribute:Math.min(9,coins(raw?.tribute))};
      } catch (e) {
        if (!(e instanceof SyntaxError)) this.memoryOnly=true;
      }
    }
    return {...this.saved,ranks:{...this.saved.ranks}};
  }

  private save(profile:Account) {
    this.saved=profile;
    if (!this.memoryOnly) {
      try { this.storage().setItem(key,JSON.stringify(profile)); }
      catch { this.memoryOnly=true; }
    }
  }

  deposit(n:number) {
    const account=this.read();
    account.balance=Math.min(Number.MAX_SAFE_INTEGER,account.balance+coins(n));
    this.save(account);
    return account.balance;
  }

  buy(id:string,expectedRank:number) {
    const v=VOWS.find(option=>option.id===id);
    if (!v) return false;
    const profile=this.read();
    const level=profile.ranks[v.id], price=v.costs[level];
    if (level!==expectedRank || !price || profile.balance<price) return false;
    profile.balance-=price;
    profile.ranks[v.id]++;
    profile.tribute=0;
    this.save(profile);
    return true;
  }
}

// Each client derives the same payouts from the host's cumulative room and
// kill state. Missing a frame or retrying a floor cannot replay a reward.
export class DivePurse {
  earned=0;
  private firstKill=false;
  private cleared=new Map<number,Set<number>>();
  private trials=new Set<number>();

  collect(depth:number, kills:number, rooms:readonly Pick<Room,'id'|'state'|'kind'|'trial'>[]) {
    let gain=0;
    if (!this.firstKill && kills>0) {
      this.firstKill=true;
      gain++;
    }
    let paid=this.cleared.get(depth);
    if (!paid) this.cleared.set(depth,paid=new Set());
    for (const room of rooms) {
      if (room.state!=='clear' || paid.has(room.id)) continue;
      paid.add(room.id);
      gain+=room.kind==='boss' ? 5 : 1;
      if (room.trial && !this.trials.has(depth)) {
        this.trials.add(depth);
        gain++;
      }
    }
    this.earned+=gain;
    return gain;
  }
}
