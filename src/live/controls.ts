// Where the overlay sits, and its menu and the Live button showing the current settings.
import { SPEEDO } from './catalog';
import { LOOKS } from './looks';
import { LOCK_SVG } from './live-button';
import type { LiveColors, LiveRuntime } from './types';

const setImportant = (element: HTMLElement, name: string, value: string): void =>
  element.style.setProperty(name, value, 'important');

/** The stacked overlay's box: its width and where it sits (kept on screen). */
export function place(ctx: LiveRuntime): void {
  const { box, state } = ctx;
  if (state.free) setImportant(box, 'width', '0px');
  else setImportant(box, 'width', Math.max(160, Math.min(state.w * ctx.painter.widthShare, window.innerWidth - 16)) + 'px');
  const width = box.offsetWidth;
  const height = box.offsetHeight;
  const x = state.x === null ? 12 : state.x;
  const y = state.y === null ? (window.innerHeight - height) / 2 : state.y;
  setImportant(box, 'left', Math.max(0, Math.min(x, window.innerWidth - width)) + 'px');
  setImportant(box, 'top', Math.max(0, Math.min(y, window.innerHeight - height)) + 'px');
}

/** The overlay's colours for its theme (a custom theme's own, or built-in look's). */
export function lookOf(ctx: LiveRuntime): LiveColors {
  const custom = ctx.common ? ctx.common.liveLook() as Partial<LiveColors> | null : null;
  if (custom) return custom as LiveColors;
  return LOOKS[ctx.theme()] || LOOKS.ug;
}

export function refreshControls(ctx: LiveRuntime): void {
  const { box, menu, free, state, button, grp, setBtn, lockBtn } = ctx;
  const waiting = !ctx.message;
  box.classList.toggle('bxl-waiting', waiting);
  if (menu) box.classList.toggle('bxl-menu-open', !menu.hidden);
  free?.classList.toggle('bxl-waiting', waiting);
  box.classList.toggle('bxl-locked', state.locked);
  for (const element of [box, free]) {
    if (!element) continue;
    setImportant(element, '--bxl-opacity', String(state.opacity));
    // with the menu open the window itself is not faded (the menu is inside it), so its background is
    const isWindowFaded = element !== box || !menu || menu.hidden;
    setImportant(element, '--bxl-backing', String(isWindowFaded ? state.backing : state.backing * state.opacity));
  }
  if (menu) {
    menu.querySelectorAll<HTMLInputElement>('[data-w]').forEach((element) => {
      element.checked = state.show.includes(element.dataset.w ?? '');
    });
    (menu.querySelector('[data-opacity]') as HTMLInputElement).value = String(state.opacity);
    (menu.querySelector('[data-two]') as HTMLInputElement).checked = state.columns === 2;
    (menu.querySelector('[data-reversed]') as HTMLInputElement).checked = Boolean(state.reversed);
    (menu.querySelector('[data-rpm-complementary]') as HTMLInputElement).value = state.rpmComplementary ? String(state.rpmComplementary) : '';
    (menu.querySelector('[data-rpm-yellow]') as HTMLInputElement).value = state.rpmYellow ? String(state.rpmYellow) : '';
    (menu.querySelector('[data-rpm-red]') as HTMLInputElement).value = state.rpmRed ? String(state.rpmRed) : '';
    (menu.querySelector('[data-fps]') as HTMLSelectElement).value = String(state.fps);
    menu.querySelectorAll<HTMLSelectElement>('[data-style]').forEach((element) => {
      element.value = ctx.styleOf(element.dataset.style ?? '');
    });
    menu.querySelectorAll<HTMLInputElement>('[data-minimal]').forEach((element) => {
      element.checked = state.minimal?.[element.dataset.minimal ?? ''] !== false;
    });
  }
  for (const extra of ctx.EXTRA) extra.refresh?.(menu as HTMLElement);
  if (menu) {
    (menu.querySelector('[data-layout]') as HTMLSelectElement).value = state.free ? 'free' : 'stack';
    (menu.querySelector('[data-borderless]') as HTMLInputElement).checked = state.borderless;
    (menu.querySelector('[data-bare]') as HTMLInputElement).checked = Boolean(state.bare);
    (menu.querySelector('[data-outline]') as HTMLSelectElement).value = state.outline;
    const backing = menu.querySelector('[data-backing]') as HTMLInputElement;
    backing.value = String(state.backing);
    backing.disabled = state.borderless;
    backing.parentElement?.classList.toggle('bxl-off', state.borderless);
    (menu.querySelector('[data-a="resetpos"]') as HTMLElement).hidden = !state.free;
    (menu.querySelector('[data-sized]') as HTMLElement).hidden = !state.free && state.columns !== 2;
    (menu.querySelector('[data-twolabel]') as HTMLElement).hidden = state.free;
    (menu.querySelector('[data-freenote]') as HTMLElement).hidden = !state.free;
    (menu.querySelector('[data-stacknote]') as HTMLElement).hidden = state.free;
    (menu.querySelector('[data-nospeedo]') as HTMLInputElement).checked = state.noSpeedo;
    for (const id of SPEEDO) {
      const element = menu.querySelector<HTMLInputElement>(`[data-w="${id}"]`);
      if (element) {
        element.disabled = state.noSpeedo;
        element.parentElement?.classList.toggle('bxl-off', state.noSpeedo);
      }
    }
  }
  box.classList.toggle('bxl-borderless', state.borderless);
  box.classList.toggle('bxl-free', state.free);
  free?.classList.toggle('bxl-locked', state.locked);
  free?.classList.toggle('bxl-borderless', state.borderless);
  ctx.themeName = ctx.common ? ctx.common.base('live') : 'ug';
  ctx.deltaVersion = (ctx.deltaVersion || 0) + 1;
  ctx.C = lookOf(ctx);
  document.documentElement.setAttribute('data-bx-live', ctx.themeName);
  button.textContent = 'Live';
  button.title = state.open ? 'Turn the live telemetry off' : 'Turn the live telemetry on';
  grp?.classList.toggle('bx-lv-open', state.open);
  if (lockBtn) {
    lockBtn.innerHTML = LOCK_SVG(state.locked);
    lockBtn.classList.toggle('on', state.locked);
    lockBtn.title = state.locked
      ? `Unlock the live telemetry (${ctx.lockKeyName()})`
      : `Lock the live telemetry: clicks go through to the game (${ctx.lockKeyName()} unlocks)`;
    lockBtn.style.color = '';
  }
  setBtn?.classList.toggle('on', menu ? !menu.hidden : false);
  requestAnimationFrame(ctx.tint);
}
