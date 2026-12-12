// "Rotate for the best view" hint for phones held upright. The game is landscape-first; portrait still
// plays (body.upright layout), so this is a small hint that fades by itself, never a blocker.
// iOS Safari ignores the manifest's orientation lock and has no Fullscreen API, so a hint is all we can do.

export type HintDevice = 'mouse' | 'touch' | 'pad';

export function showRotateHint(s: { w: number; h: number; device: HintDevice; dismissed: boolean }): boolean {
  return s.device === 'touch' && s.h > s.w && !s.dismissed;
}

const KEY = 'hyokai.rotateHint';

/** Creates the hint element once; call update() whenever the layout or device changes. */
export function mountRotateHint(): { update: (device: HintDevice) => void } {
  const el = document.createElement('div');
  el.className = 'rotate-hint';
  el.setAttribute('role', 'status');
  el.innerHTML = '<span class="rotate-hint-icon" aria-hidden="true">⟳</span> Rotate for the best view';
  document.body.appendChild(el);
  let timer = 0;
  const dismiss = () => {
    sessionStorage.setItem(KEY, '1');
    el.classList.remove('on');
  };
  el.addEventListener('pointerdown', dismiss);
  return {
    update(device) {
      const on = showRotateHint({ w: window.innerWidth, h: window.innerHeight, device, dismissed: sessionStorage.getItem(KEY) === '1' });
      el.classList.toggle('on', on);
      clearTimeout(timer);
      if (on) timer = window.setTimeout(dismiss, 7000);
    },
  };
}
