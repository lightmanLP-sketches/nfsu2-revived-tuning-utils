// @ts-nocheck
// The overlay has no toolbar of its own: its controls sit in the recorder's Live button,
// or in the standalone host's Live button without Blackbox. Live turns it on and off;
// ⚙ opens its settings and the lock locks or unlocks it (clicks then go through to the
// game). The icons take the button's own text colour, so they show in every theme.

export const LOCK_SVG = (shut) => `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><rect x="3" y="7" width="10" height="7.5" rx="1.6" fill="currentColor"/><path d="${shut ? 'M5.2 7V5.2a2.8 2.8 0 0 1 5.6 0V7' : 'M5.2 7V5.2a2.8 2.8 0 0 1 5.5-.8'}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`;

export function createLiveButton(button, common) {
  const grp = document.createElement('div');
  grp.className = 'bx-livegrp';
  button.replaceWith(grp);
  grp.appendChild(button);
  grp.insertAdjacentHTML('beforeend', `<span class="bx-liveicons"><button type="button" class="bx-livemini" data-l="set" tabindex="-1" title="Live telemetry settings">⚙</button><button type="button" class="bx-livemini" data-l="lock" tabindex="-1"></button></span>`);
  const setBtn = grp.querySelector('[data-l="set"]');
  const lockBtn = grp.querySelector('[data-l="lock"]');
  grp.querySelectorAll('.bx-livemini').forEach((b) => b.addEventListener('mousedown', (event) => event.preventDefault()));
  // the icons take the button's own text colour, whatever the theme and hover state
  const tint = () => { const c = getComputedStyle(button).color; grp.querySelectorAll('.bx-livemini:not(.on)').forEach((b) => { b.style.color = c; }); };
  ['pointerover', 'pointerout'].forEach((t) => grp.addEventListener(t, () => { requestAnimationFrame(tint); setTimeout(tint, 220); }));
  const lockKeyName = () => { const k = common && common.get('hotkey'); return 'Shift+' + (k ? k.replace(/^Key|^Digit/, '') : 'L'); };
  return { grp, setBtn, lockBtn, tint, lockKeyName };
}
