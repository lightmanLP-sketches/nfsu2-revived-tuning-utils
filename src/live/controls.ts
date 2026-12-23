// @ts-nocheck
// Where the overlay sits, and its menu and the Live button showing the current settings.
import { SPEEDO } from './catalog';
import { LOOKS } from './looks';
import { LOCK_SVG } from './live-button';

const important = (el, name, value) => el.style.setProperty(name, value, 'important');

/** The stacked overlay's box: its width and where it sits (kept on the screen). */
export function place(ctx) {
  const { box, state } = ctx;
  // Free layout: the parts float on their own; the box is only an invisible anchor for the menu.
  if (state.free) important(box, 'width', '0px');
  else important(box, 'width', Math.max(160, Math.min(state.w, window.innerWidth - 16)) + 'px');
  const width = box.offsetWidth;
  const height = box.offsetHeight;
  const x = state.x === null ? 12 : state.x;
  // Left middle by default: clear of the game's own map and dials.
  const y = state.y === null ? (window.innerHeight - height) / 2 : state.y;
  important(box, 'left', Math.max(0, Math.min(x, window.innerWidth - width)) + 'px');
  important(box, 'top', Math.max(0, Math.min(y, window.innerHeight - height)) + 'px');
}

/** The overlay's colours for its theme (a custom theme's own, or the built-in look's). */
export const lookOf = (ctx) => (ctx.common && ctx.common.liveLook()) || LOOKS[ctx.theme()] || LOOKS.ug;

export function refreshControls(ctx) {
  const { box, menu, free, state, button, grp, setBtn, lockBtn } = ctx;
  const waiting = !ctx.message;
  box.classList.toggle('bxl-waiting', waiting);
  box.classList.toggle('bxl-menu-open', !menu.hidden);
  free.classList.toggle('bxl-waiting', waiting);
  box.classList.toggle('bxl-locked', state.locked);
  important(box, '--bxl-alpha', String(state.alpha));
  menu.querySelectorAll('[data-w]').forEach((el) => { el.checked = state.show.includes(el.dataset.w); });
  menu.querySelector('[data-alpha]').value = state.alpha;
  menu.querySelector('[data-two]').checked = state.columns === 2;
  menu.querySelector('[data-reversed]').checked = Boolean(state.reversed);
  menu.querySelector('[data-fps]').value = String(state.fps);
  menu.querySelectorAll('[data-style]').forEach((el) => { el.value = ctx.styleOf(el.dataset.style); });
  ctx.EXTRA.forEach((x) => x.refresh && x.refresh(menu));
  menu.querySelector('[data-layout]').value = state.free ? 'free' : 'stack';
  menu.querySelector('[data-borderless]').checked = state.borderless;
  menu.querySelector('[data-bare]').checked = Boolean(state.bare);
  menu.querySelector('[data-outline]').value = state.outline;
  menu.querySelector('[data-plate]').value = state.plate;
  menu.querySelector('[data-freeonly]').hidden = !state.free;
  menu.querySelector('[data-twolabel]').hidden = state.free; // the free layout has no columns
  menu.querySelector('[data-freenote]').hidden = !state.free;
  menu.querySelector('[data-stacknote]').hidden = state.free;
  box.classList.toggle('bxl-borderless', state.borderless);
  box.classList.toggle('bxl-free', state.free);
  free.classList.toggle('bxl-locked', state.locked);
  free.style.setProperty('--bxl-alpha', String(state.alpha));
  free.classList.toggle('bxl-borderless', state.borderless);
  menu.querySelector('[data-nospeedo]').checked = state.noSpeedo;
  SPEEDO.forEach((id) => { const el = menu.querySelector(`[data-w="${id}"]`); el.disabled = state.noSpeedo; el.parentElement.classList.toggle('bxl-off', state.noSpeedo); });
  ctx.themeName = ctx.common ? ctx.common.base('live') : 'ug';
  ctx.deltaVersion = (ctx.deltaVersion || 0) + 1;
  ctx.C = lookOf(ctx);
  document.documentElement.setAttribute('data-bx-live', ctx.themeName);
  button.textContent = 'Live';   // on: the settings and the lock show inside the button
  button.title = state.open ? 'Turn the live telemetry off' : 'Turn the live telemetry on';
  grp.classList.toggle('bx-lv-open', state.open);
  lockBtn.innerHTML = LOCK_SVG(state.locked);
  lockBtn.classList.toggle('on', state.locked);
  lockBtn.title = state.locked ? `Unlock the live telemetry (${ctx.lockKeyName()})` : `Lock the live telemetry: clicks go through to the game (${ctx.lockKeyName()} unlocks)`;
  setBtn.classList.toggle('on', !menu.hidden);
  lockBtn.style.color = '';
  requestAnimationFrame(ctx.tint);
}
