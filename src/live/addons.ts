// window.SLPTuningUtils_NFSU2Live: public add-on surface for the live overlay.
import { renderLists } from './menu';
import type { AddonDrawingKit, AddonPartDefinition, LiveRuntime } from './types';

export interface LiveAddonApi {
  addPart(part: AddonPartDefinition): void;
  locked(value?: boolean): boolean;
}

export function installAddonApi(ctx: LiveRuntime, publish = true): LiveAddonApi {
  const { state, menu, kit } = ctx;
  const drawingKit = (): AddonDrawingKit => ({
    g: ctx.g,
    C: ctx.C,
    text: (text, x, y, size, color, align, weight) => kit.text(text, x, y, size, color, align, weight),
    label: (text, x, y, size, color, align, weight) => kit.label(text, x, y, size, color, align, weight),
    bare: () => Boolean(state.bare),
    arranging: () => performance.now() <= ctx.arrangeUntil,
    bar: (x, y, width, height, value, color) => kit.bar(x, y, width, height, value, color),
    clamp: (value) => kit.clamp(value),
    num: (value) => kit.num(value),
    lapClock: (seconds) => kit.lapClock(seconds),
    kmhShown: (kmh) => kit.kmhShown(kmh),
    unitText: () => kit.unitText(),
    best: () => kit.best(),
    styleOf: (id) => ctx.styleOf(id),
    theme: ctx.theme(),
  });

  const api: LiveAddonApi = {
    addPart(part: AddonPartDefinition): void {
      const extra = ctx.catalog.registerAddon(part, drawingKit);
      if (!extra) return;
      if (part.fullBox) ctx.FULL.add(part.id);
      if (part.section && menu) {
        const template = document.createElement('div');
        template.innerHTML = part.section;
        const section = template.firstElementChild;
        const extraSlot = menu.querySelector('[data-extra]');
        if (section && extraSlot) {
          extraSlot.appendChild(section);
          if (section.tagName === 'DETAILS') {
            const details = section as HTMLDetailsElement;
            details.open = (state.sec || {})[details.dataset.sec ?? ''] === true;
            details.addEventListener('toggle', () => {
              state.sec = Object.assign({}, state.sec, { [details.dataset.sec ?? '']: details.open });
              ctx.save();
              ctx.placeMenu();
            });
          }
        }
      }
      ctx.EXTRA.push(extra);
      if (menu) {
        renderLists(ctx);
        menu.querySelectorAll('button,input,summary').forEach((element) => {
          (element as HTMLElement).tabIndex = -1;
        });
      }
      ctx.changed();
    },
    locked(value?: boolean): boolean {
      if (value === undefined) return state.open && state.locked;
      if (!state.open) return false;
      state.locked = Boolean(value);
      if (state.locked && menu) menu.hidden = true;
      ctx.changed();
      return state.locked;
    },
  };
  if (publish) (window as Window & { SLPTuningUtils_NFSU2Live?: LiveAddonApi }).SLPTuningUtils_NFSU2Live = api;
  return api;
}
