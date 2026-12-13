import { pactOf, secondPact, type Build } from '../data/myths';

export function mythIcon(icon: number) {
  const pos = (icon%3)*50 + '% ' + Math.floor(icon/3)*50 + '%';
  return '<i aria-hidden="true" class="myth-icon" style="background-position:'+pos+'"></i>';
}


export function treasureIcon(icon: number, implant = false) {
  const pos = (icon%4)*100/3 + '% ' + Math.floor(icon/4)*100/3 + '%';
  return '<i aria-hidden="true" class="myth-icon treasure'+(implant?' upgrade':'')+'" style="background-position:'+pos+'"></i>';
}

export function equipBadge(el: HTMLElement, build: Build) {
  const power = pactOf(build);
  const twin = secondPact(build);
  const code = power ? power.id+(twin?.id ?? '')+(build.echo?'2':'') : '';
  if (el.dataset.badge === code) return;
  el.dataset.badge = code;
  el.hidden = !power;
  if (!power) return;
  const name = power.name+(twin?' + '+twin.name:build.echo?' ×2':'');
  el.setAttribute('aria-label',name);
  el.title = name+' · '+power.text;
  el.style.setProperty('--tint',power.tint);
  const badge = el.querySelector('.badge')!;
  const art = mythIcon(power.icon);
  badge.innerHTML=art+art+(twin ? mythIcon(twin.icon) : build.echo ? '<em>×2</em>' : '');
  const label=el.querySelector('.nm');
  if (label) label.textContent=power.name;
}
