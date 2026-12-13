import { DIVERS, diverId, type DiverId } from '../data/divers';

const key = 'hyokai.character';
export let selected: DiverId = 'hero';
try {
  selected = diverId(localStorage.getItem(key));
} catch { /* A session-only choice still works. */ }

export function emblem(id: DiverId) {
  const eye = '<ellipse rx="4" ry="6" fill="#091532"/><circle cx="-1" cy="-2" r="1.6" fill="white" stroke="none"/>';
  const sides = (shape: string) => shape + '<g transform="translate(80 0) scale(-1 1)">' + shape + '</g>';
  const art = id === 'reef'
    ? `<path fill="#2575cf" d="M31 28Q31 14 49 4L48 26M20 38L3 54L24 53M59 38L77 54L56 53"/>
      <path fill="#388ce4" d="M9 47Q15 19 40 17Q65 19 71 47Q71 70 40 71Q9 70 9 47Z"/>
      <path fill="#7be6ff" stroke="none" d="M18 33Q34 9 57 25Q34 21 18 33"/>
      <path fill="#e0ffff" d="M10 49Q40 37 70 49Q68 71 40 71Q12 71 10 49Z"/>
      <path fill="#53204b" d="M19 50Q40 57 61 50Q41 76 19 50"/>
      <path fill="white" stroke="none" d="M24 53L29 59L32 55L39 61L43 55L50 59L55 53Q40 57 24 53"/>
      ${sides('<path fill="#fff" d="M16 31L31 40Q18 46 16 31"/><circle cx="24" cy="39" r="2.4" fill="#051527"/>')}`
    : id === 'pearl'
      ? `${sides('<path fill="#fa5486" d="M21 48Q-1 51 4 63L22 58M18 43Q-4 32 6 21L10 28L12 22L24 41M24 34Q10 11 22 5L26 12L30 9L33 30"/><path stroke="#ffbeca" fill="none" d="M23 43L9 32M27 32L22 16M20 54L9 57"/>')}
        <path fill="#ffc5d8" d="M11 47Q12 23 40 21Q68 23 69 47Q71 70 40 70Q9 70 11 47Z"/>
        <path fill="#fff1df" stroke="none" d="M15 51Q40 41 65 51Q58 69 40 68Q22 68 15 51"/>
        ${sides('<g transform="translate(24 43)">'+eye+'</g><ellipse cx="21" cy="53" rx="5" ry="2.6" fill="#ff7e9a" stroke="none"/>')}
        <path fill="none" d="M32 52Q39 60 48 52"/><path stroke="white" d="M27 29L34 26"/>`
      : `${sides('<path fill="#ef6a20" d="M32 39Q10 41 10 64L20 58L22 69L34 55"/>')}
        <path fill="#ff8825" d="M14 50Q19 17 40 6Q61 17 66 50L57 62L49 56L40 69L31 56L23 62Z"/>
        ${sides('<ellipse cx="28" cy="39" rx="10" ry="13" fill="white"/><g transform="translate(30 41)">'+eye+'</g>')}
        <path stroke="#ffda81" d="M28 21L37 13"/> `;
  return `<svg viewBox="0 0 80 80" aria-hidden="true" stroke="#051329" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.4">${art}</svg>`;
}

const ids = Object.keys(DIVERS) as DiverId[];
export function gift(id: DiverId) {
  const d = DIVERS[id];
  return `<div class="diver-gift" style="--accent:${d.color}" aria-live="polite"><b>${d.gift}</b> <span>${d.detail}</span></div>`;
}

export function picker() {
  return `<div class="divers" role="group" aria-label="Choose your diver">${ids.map(id=>{
    const d = DIVERS[id];
    return `<button type="button" data-diver="${id}" style="--accent:${d.color}" aria-pressed="${id===selected}">${emblem(id)}<span>${d.name}<small>${d.species}</small></span></button>`;
  }).join('')}</div>${gift(selected)}`;
}

export function chooseDiver(value: string | number) {
  selected = typeof value === 'number' ? ids[(ids.indexOf(selected) + value + ids.length) % ids.length] : diverId(value);
  try { localStorage.setItem(key, selected); } catch { /* optional */ }
  document.querySelectorAll('.divers + .diver-gift').forEach(el => { el.outerHTML = gift(selected); });
  document.querySelectorAll<HTMLElement>('[data-diver]').forEach(el => el.setAttribute('aria-pressed',String(el.dataset.diver === selected)));
}
