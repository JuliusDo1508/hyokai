import { clamp } from '../core/math';
import { GUNS, type GunId } from '../data/defs';
import { ARMS, PACT_LENGTH, pactDelay, pactOf, secondPact, type MythId, type PactId } from '../data/myths';
import type { RayHit } from '../world/level';
import type { Game } from './game';
import type { Foe } from './foes';
import type { Player } from './player';
import { TD_GUN_Y } from './topdown';

export const CASTS = ['glaive','sun','moon','aegis','vortex','bird','pulse'] as const;
export type CastKind = typeof CASTS[number];
export type Point = { x: number; z: number };
export type RGB = [number, number, number];
export const PALETTE: RGB[] = [
  [.24,1.56,1.34], [1.94,.78,.11], [1.24,.57,1.92], [.24,1.35,.94],
  [.36,.87,1.72], [1.58,.98,.24], [.65,1.2,1.9], [.43,1.53,.81], [1.38,1.1,1.96]
];
export const SUN_DROP = .41;
export const MOON_OUT = .36;
export const SWEEP = 3.35;
export const SUN_RADIUS = 2.44;
export const DISC_RADIUS = .69;
export const SHELL_RADIUS = 2.24;
export const VORTEX_RADIUS = 4.35;
export const WARD_BURST = 3.9;
export const RUNE_RADIUS = 4.35;

export interface Cast {
  kind: CastKind;
  owner: Player;
  x: number; z: number;
  tx: number; tz: number;
  age: number;
  life: number;
  size: number;
  stage: number;
  // Everything below is host-only. The renderer needs just the fields above.
  damage?: number;
  ice?: boolean;
  repeat?: boolean;
  extra?: boolean;
  struck?: Set<Foe>;
  scored?: boolean;
  next?: number;
}

export function grantArm(p: Player, id: GunId) {
  if (p.guns.has(id)) return false;
  p.guns.add(id);
  p.mag[id] = p.magSize(id);
  p.lastGun = p.gun;
  p.gun = id;
  p.gunT = p.fireCd = p.swing = p.comboT = p.muzzle = 0;
  p.fireT = 99;
  p.gunState = 'ready';
  p.switchTo = null;
  return true;
}

export function enterArmory(p: Player, depth: number) {
  p.pactCd = p.comboT = p.swing = 0;
  for (const a of ARMS) if (depth >= a.at) grantArm(p, a.id);
}

const ray: RayHit = { t:0,x:0,y:0,z:0,nx:0,ny:0,nz:0,what:'none' };

function aim(g: Game, yaw: number, min: number, max: number, h: number) {
  const p = g.player, dx = -Math.sin(yaw), dz = -Math.cos(yaw);
  const wanted = g.td ? Math.hypot(g.td.aimX-p.x, g.td.aimZ-p.z) : 8;
  const d = clamp(wanted,min,max);
  const stop = g.level.ray(p.x,h,p.z,dx,0,dz,d+.17,ray);
  const reach = Math.max(0, Math.min(d,stop.t-.17));
  return { x:p.x+dx*reach, z:p.z+dz*reach };
}

export function discPoint(c: Cast, t: number): Point {
  if (t < MOON_OUT) {
    const u = Math.sin(Math.max(0,t) / MOON_OUT * Math.PI*.5);
    return { x:c.x+(c.tx-c.x)*u, z:c.z+(c.tz-c.z)*u };
  }
  const u = Math.min(1, (t-MOON_OUT)/(c.life-MOON_OUT));
  const k = u*(.32+.68*u);
  return { x:c.tx+(c.owner.x-c.tx)*k, z:c.tz+(c.owner.z-c.tz)*k };
}

export function birdSpot(c: Cast, angle=c.age*3.9, size=1): Point {
  // Keep the near wing clear of the diver's silhouette at the fixed camera pitch.
  return { x:c.owner.x + Math.cos(angle)*1.67*size, z:c.owner.z - 1.58 + Math.sin(angle)*.83*size };
}

function open(g: Game, from: Point, to: Point, h=TD_GUN_Y) {
  return g.level.los(from.x,h,from.z,to.x,h,to.z);
}

const viable = (f: Foe) => f.alive && !f.hidden;
const distance = (a: Point,b: Point) => Math.hypot(b.x-a.x,b.z-a.z);

function pulse(g: Game, owner: Player, x: number, z: number, size: number, tint: number) {
  g.casts.push({kind:'pulse', owner, x,z, tx:x,tz:z, age:0, life:.34, size, stage:tint});
  const rgb = PALETTE[tint];
  g.fx.flash(x,.78,z,...rgb, size+1,.2);
  g.fx.sparks(x,.18,z, 0,1,0, 10,6, .88, rgb);
}

function intercept(g: Game, at: Point, r: number) {
  let caught = 0;
  for (const b of g.bullets.list) {
    if (b.dead || b.lob > 0 || distance(at,b) > r+b.r || !open(g,at,b)) continue;
    b.dead = true;
    if (++caught <= 6) g.fx.sparks(b.x,b.y,b.z, 0,1,0, 4,5,.72,PALETTE[0]);
  }
  return caught;
}

function strike(g: Game, c: Cast, f: Foe, power: number, at: Point, weapon=false, ice=0) {
  const len = distance(at,f) || 1;
  const dx = (f.x-at.x)/len, dz = (f.z-at.z)/len;
  const guarded = c.kind === 'glaive' && f.shields(dx,dz) && c.stage !== 3;
  const dmg = guarded ? power*.16 : power;
  const before = f.hp;
  const killed = f.damage(g,dmg,dx,dz);
  if (!killed && f.hp === before) return;
  if (!guarded && !killed && (ice || (weapon && c.ice)) && f.kind !== 'matriarch') {
    f.stun(ice || 1.1);
    g.fx.crawl(f.x,0,f.z,f.radius,f.def.half*2,ice || 1.1,f);
  }
  if (weapon && !c.scored) {
    c.scored = true;
    g.stats.hits++;
  }
  g.castHit(f,killed,weapon ? dmg : 0);
}

// Store the aim at launch. Walking, changing arms or firing a later volley
// cannot redirect a sun or change its damage and Frostbite status.
export function useArm(g: Game, id: MythId, yaw: number, scale: number, fan: boolean) {
  const p = g.player, def = GUNS[id];
  const base = { kind:id, owner:p, x:p.x,z:p.z, age:0, damage:def.damage*scale, ice:p.freezing };
  if (id === 'glaive') {
    p.swing = p.swing % 3 + 1;
    p.comboT = .96;
    const finish = p.swing === 3;
    if (finish) p.fireCd *= 1.43;
    const size = (finish ? SWEEP+.46 : SWEEP) + (fan ? .82 : 0);
    g.casts.push({...base,tx:-Math.sin(yaw),tz:-Math.cos(yaw),stage:p.swing, size,life:finish?.33:.24,
      damage:base.damage*(finish?1.68:1)*(fan?1.24:1), struck:new Set()});
    if (finish) g.sfx('tide_spin',p.x,p.z,.95);
  } else if (id === 'sun') {
    const mark = aim(g, yaw, 1.2, 12.5, 1.75);
    g.casts.push({...base,tx:mark.x,tz:mark.z,stage:0,life:SUN_DROP+.36,size:SUN_RADIUS*(fan?1.36:1),
      damage:base.damage*(fan?1.24:1)});
  } else {
    const mark = aim(g, yaw, 10.8, 10.8, TD_GUN_Y);
    g.casts.push({...base,tx:mark.x,tz:mark.z,stage:0,life:.79,size:fan?1.25:DISC_RADIUS,
      damage:base.damage*(fan?1.24:1), struck:new Set()});
  }
  g.fx.flash(p.x,1,p.z,...def.tracer,3.2,.12);
}

function invoke(g: Game, id: PactId, extra=false, repeat=false) {
  const p=g.player;
  const mark = id === 'vortex' ? aim(g,p.yaw,1,10,TD_GUN_Y) : p;
  const size = id === 'aegis' ? SHELL_RADIUS : id === 'vortex' ? VORTEX_RADIUS : 1.2;
  g.casts.push({kind:id, owner:p,x:mark.x,z:mark.z,tx:mark.x,tz:mark.z,stage:0,size,age:0,life:PACT_LENGTH,
    next:.12,extra,repeat});
  g.sfx('pact_'+id,p.x,p.z,extra?.7:1);
  g.fx.flash(mark.x,.8,mark.z,...PALETTE[CASTS.indexOf(id)],4,.26);
}

export function usePact(g: Game) {
  const p=g.player, pact=pactOf(p.implants);
  if (!pact || p.pactCd > 0 || !p.alive || p.grabT>0 || p.dashT>0) return;
  p.pactCd=pactDelay(p.implants);
  invoke(g,pact.id);
  const second=secondPact(p.implants);
  if (second) invoke(g,second.id,true);
}

function around(g: Game, c: Cast, at: Point, r: number, damage: number, weapon=false, ice=0) {
  for (const f of g.foes) if (viable(f) && distance(at,f) <= r+f.radius*.68 && open(g,at,f,c.kind==='sun'?1.75:TD_GUN_Y))
    strike(g,c,f,damage,at,weapon,ice);
}

function finishPact(g: Game, c: Cast) {
  const p=c.owner;
  if (c.extra) return;
  if (p.imp('glacier')) {
    pulse(g,p,c.x,c.z,RUNE_RADIUS,6);
    around(g,c,c,RUNE_RADIUS,40,false,1.5);
    g.sfx('break_glass',c.x,c.z,.85);
  }
  if (p.imp('harbor')) {
    pulse(g,p,c.x,c.z,RUNE_RADIUS,7);
    intercept(g,c,RUNE_RADIUS);
    for (const mate of g.players) {
      if (!mate.alive || (mate!==p && (distance(mate,c)>RUNE_RADIUS || !open(g,c,mate)))) continue;
      const n = Math.min(12,100-mate.armor);
      if (n>0) {
        mate.armor+=n;
        g.events.push({type:'pickup',slot:mate.slot,text:'HAVEN  ·  +'+Math.ceil(n)+' ARMOR'});
      }
    }
    g.sfx('pick_armor',c.x,c.z,.85);
  }
  if (p.imp('thunder')) {
    const nearby=g.foes.filter(f=>viable(f)&&distance(c,f)<9&&open(g,c,f)).sort((a,b)=>distance(c,a)-distance(c,b));
    for (const f of nearby.slice(0,3)) {
      g.fx.arc(c.x,.9,c.z,f.x,f.cy,f.z,.28);
      strike(g,c,f,44,c);
    }
    pulse(g,p,c.x,c.z,2.2,8);
    g.sfx('arc',c.x,c.z,.75);
  }
  if (p.imp('echo') && !c.repeat && p.alive) invoke(g,c.kind as PactId,false,true);
}

function sweep(g: Game,c: Cast) {
  const p=c.owner;
  const spin=c.stage===3;
  if (c.age < .04 || c.age > c.life*.9) return;
  if (spin) intercept(g,p,c.size);
  for (const f of g.foes) {
    if (!viable(f) || c.struck!.has(f)) continue;
    const d=distance(p,f);
    if (d > c.size + f.radius*.72 || !open(g,p,f)) continue;
    if (!spin && d>f.radius+.4 && (f.x-p.x)*c.tx+(f.z-p.z)*c.tz < d*.2) continue;
    c.struck!.add(f);
    strike(g,c,f,c.damage!,p,true);
    if (spin && c.struck!.size===1) g.fx.shake(.006,.14);
  }
  if (!c.next) {
    c.next=1;
    g.breakage.blast(p.x+c.tx*1.2,.82,p.z+c.tz*1.2,spin ? c.size : 1.74,c.damage!,3);
  }
}

function sun(g: Game, c: Cast) {
  const at={x:c.tx,z:c.tz};
  while (c.stage<2 && c.age>=SUN_DROP+c.stage*.34) {
    const heavy=c.stage++===0;
    const r=c.size*(heavy ? 1 : 1.24);
    around(g,c,at,r,c.damage!*(heavy ? 1 : .56),true);
    pulse(g,c.owner,c.tx,c.tz,r,1);
    if (heavy) {
      g.fx.shake(.008,.15);
      g.breakage.blast(c.tx,.75,c.tz,r,55,3);
    }
    g.sfx(heavy?'explode_small':'fire_burst',c.tx,c.tz,heavy?.85:.58);
  }
}

// Sweep the whole segment between frames. Each victim can be struck once
// on the outward leg and once on the return, even at a very low frame rate.
function disc(g: Game, c: Cast, t0: number, t1: number) {
  const a=discPoint(c,t0), b=discPoint(c,t1);
  const vx=b.x-a.x, vz=b.z-a.z;
  for (const f of g.foes) {
    if (!viable(f) || c.struck!.has(f)) continue;
    const u=clamp(((f.x-a.x)*vx+(f.z-a.z)*vz)/(vx*vx+vz*vz || 1),0,1);
    const at={x:a.x+u*vx,z:a.z+u*vz};
    if (distance(f,at)>c.size+f.radius*.8 || !open(g,at,f)) continue;
    if (!open(g,c.stage ? c.owner : c,f)) continue;
    c.struck!.add(f);
    strike(g,c,f,c.damage!,a,true);
  }
}

export function stepCast(g: Game, c: Cast, dt: number) {
  const p=c.owner;
  const prev=c.age;
  c.age+=dt;
  const done=c.age>=c.life;
  if (c.kind==='pulse') return done;
  if (!p.alive && c.kind!=='sun' && c.kind!=='moon') return true;
  switch(c.kind) {
    case 'glaive':
      sweep(g,c);
      return done;
    case 'sun':
      sun(g,c);
      return done;
    case 'moon':
      if (prev<MOON_OUT) disc(g,c,prev,Math.min(c.age,MOON_OUT));
      if (c.age>=MOON_OUT) {
        if (!c.stage) {
          c.stage=1;
          c.struck!.clear();
          g.fx.flash(c.tx,1,c.tz,...PALETTE[2],2.8,.16);
          g.breakage.blast(c.tx,.8,c.tz,1.15,40,2);
        }
        disc(g,c,Math.max(MOON_OUT,prev),c.age);
      }
      return done;
    case 'aegis': {
      c.x=p.x;
      c.z=p.z;
      const n=intercept(g,p,c.size);
      if (n) {
        c.stage=Math.min(10,c.stage+n);
        g.sfx('bubble_pop',c.x,c.z,.5);
      }
      if (done) {
        around(g,c,p,WARD_BURST,32+6*c.stage);
        pulse(g,p,c.x,c.z,WARD_BURST,3);
        g.sfx('splash',p.x,p.z,.95);
      }
      break;
    }
    case 'vortex':
      if (done) {
        around(g,c,c,c.size,72);
        pulse(g,p,c.x,c.z,c.size,4);
        g.sfx('explode_small',c.x,c.z,.8);
      } else {
        for (const f of g.foes) {
          if (!viable(f) || f.kind==='matriarch' || f.kind==='sentry' || f.dormant || f.under>0) continue;
          const d=distance(f,c);
          if (d<=.42 || d>c.size+f.radius || !open(g,c,f)) continue;
          const k=Math.min(6/d,5)*(f.kind==='ox'?.45:1);
          f.kbx=(c.x-f.x)*k;
          f.kbz=(c.z-f.z)*k;
        }
      }
      break;
    case 'bird':
      c.x=p.x;
      c.z=p.z;
      if (c.age>=c.next! && c.stage<6) {
        let best: Foe|undefined, range=9;
        for (const f of g.foes) {
          if (!viable(f) || distance(p,f)>=range || !open(g,p,f)) continue;
          best=f;
          range=distance(p,f);
        }
        if (best) {
          const a=birdSpot(c);
          c.stage++;
          c.next=c.age+.39;
          g.fx.tracer(a.x,2.25,a.z,best.x,best.cy,best.z,PALETTE[5],.16,1,3.2);
          g.fx.flash(best.x,best.cy,best.z,...PALETTE[5],2.6,.18);
          g.sfx('sun_chirp',a.x,a.z,.56);
          strike(g,c,best,20,p);
        } else c.next=c.age+.06;
      }
      break;
  }
  if (done) finishPact(g,c);
  return done;
}
