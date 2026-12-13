import { GUNS, type GunId } from '../data/defs';
import { ARMS, armOf, unlockedArm } from '../data/myths';
import { readLog } from '../game/diveLog';
import { mythIcon, treasureIcon } from './mythArt';

const key = 'hyokai.armory.v1';
let selected: GunId = 'hornet';
try { selected = unlockedArm(localStorage.getItem(key),readLog().depth); } catch { /* optional storage */ }

export function startingArm() {
  return unlockedArm(selected,readLog().depth);
}

export function chooseArm(id: string) {
  const next = unlockedArm(id,readLog().depth);
  if (next!==id) return;
  selected = next;
  try { localStorage.setItem(key,next); } catch { /* The current session still has the choice. */ }
}

const options = ['hornet', ...ARMS.map(a=>a.id)] as const;
export function armOptions() {
  const best=readLog().depth;
  return options.map(id=>{
    const locked=unlockedArm(id,best)!==id;
    return '<option value="'+id+'"'+(locked?' disabled':'')+(selected===id?' selected':'')+'>'+
      GUNS[id].name+(locked?' · B'+armOf(id)!.at:'')+'</option>';
  }).join('');
}

export function armoryCards() {
  const best=readLog().depth;
  return options.map(id=>{
    const arm=armOf(id);
    const locked=unlockedArm(id,best)!==id;
    const tag=locked ? 'REACH B'+arm!.at : selected===id ? 'EQUIPPED' : 'EQUIP';
    const text=arm?.text ?? 'Steady shots with unlimited reserves. Always available in slot 1.';
    return '<div class="card arm-card" data-act="arm:'+id+'" role="button" aria-pressed="'+(selected===id)+
      '" aria-disabled="'+locked+'" style="--tint:'+(arm?.tint??'#99d8ff')+'">'+
      (arm ? mythIcon(arm.icon) : treasureIcon(0))+
      '<span class="nm">'+GUNS[id].name+'</span><span class="tx">'+text+'</span><span class="lv">'+tag+'</span></div>';
  }).join('');
}
