import { Shrine, VOWS } from '../game/shrine';
import { readLog } from '../game/diveLog';
import { treasureIcon } from './mythArt';

export const bank = new Shrine(() => localStorage, readLog().depth);

const coin = '<svg class="obol" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#905423" stroke="#ffd78d"/><circle cx="16" cy="16" r="12.6" fill="#f5bb58" stroke="#ffebad" stroke-width="2"/><path fill="#6a3819" d="M16 4l-3 6h2v6q-4-.5-4-4h2L8 7v5q0 6 7 7v5h-2l3 4 3-4h-2v-5q7-1 7-7V7l-5 5h2q0 3.5-4 4v-6h2z"/></svg>';
export const purse = (n:number) => '<span class="purse">'+coin+n+'</span>';
export const obols = (n:number) => n+(n===1?' OBOL':' OBOLS');

export function shrineButton(el: HTMLElement) {
  const { balance, ranks } = bank.read();
  const ready = VOWS.some(v=>v.costs[ranks[v.id]]<=balance);
  const button = el.querySelector<HTMLElement>('[data-act=shrine]')!;
  button.classList.toggle('afford',ready);
  button.querySelector('span')!.innerHTML = 'SHRINE '+purse(balance);
  button.title = obols(balance)+(ready?' · Permanent upgrade available':' · Permanent upgrades');
}

export class ShrineMenu {
  private confirm = '';
  private rank = 0;
  constructor(private el: HTMLElement) {}

  open() {
    this.confirm = '';
    const tribute = bank.read().tribute;
    this.render(tribute ? '+'+obols(tribute)+' for your previous best of B'+tribute : '');
  }

  select(id: string) {
    const vow=VOWS.find(v=>v.id===id);
    if (!vow) return false;
    const profile=bank.read();
    const rank=profile.ranks[vow.id];
    const price=vow.costs[rank];
    if (this.confirm===id && this.rank===rank) {
      this.confirm='';
      const bought=bank.buy(id,rank);
      this.render(bought ? vow.name+'  ·  '+vow.effect(rank+1)+'  ·  Next dive' : 'Balance changed. Select again.');
      return bought;
    }
    this.confirm='';
    if (!price) this.render(vow.name+' is at maximum rank.');
    else if (price>profile.balance) this.render('Earn '+obols(price-profile.balance)+' more for '+vow.name+'.');
    else {
      this.confirm=id;
      this.rank=rank;
      this.render('Select '+vow.name+' again to spend '+obols(price)+'.');
    }
    return false;
  }

  cancel() {
    if (!this.confirm) return false;
    this.open();
    return true;
  }

  private render(message:string) {
    const {balance,ranks} = bank.read();
    this.el.querySelector('.shrine-balance')!.innerHTML=purse(balance)+' '+(balance===1?'OBOL':'OBOLS');
    this.el.querySelector('.shrine-info')!.textContent=message || 'Select an upgrade. Its effect starts on your next dive.';
    this.el.querySelector('.shrine-save')!.textContent=bank.temporary ? 'Storage unavailable · This tab only' : 'Permanent upgrades · All divers';
    this.el.querySelector('.vows')!.innerHTML=VOWS.map(v=>{
      const level=ranks[v.id];
      const price=v.costs[level];
      const yes=this.confirm===v.id;
      const cost=price ? (yes?'BUY ':'')+purse(price) : 'MAX';
      const pips=v.costs.map((_,i)=>'<b class="'+(i<level?'owned':'')+'"></b>').join('');
      return '<div class="card vow'+(yes?' confirm':'')+'" role="button" data-act="vow:'+v.id+'" style="--tint:'+v.tint+'">'+
        treasureIcon(v.icon,true)+'<div class="vow-text"><div class="vow-name">'+v.name+'</div>'+
        '<div class="vow-fx">'+(price && level?'Next · ':'')+v.effect(price?level+1:level)+'</div>'+
        '<div class="vow-foot"><span class="vow-pips">'+pips+' '+level+'/'+v.costs.length+'</span>'+
        '<span class="vow-cost'+(price>balance?' short':'')+'">'+cost+'</span></div></div></div>';
    }).join('');
  }
}
