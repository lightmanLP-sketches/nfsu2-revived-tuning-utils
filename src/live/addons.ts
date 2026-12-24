// @ts-nocheck
// window.SLPTuningUtils_NFSU2Live: what other files use the overlay through.
//  - addPart(part): an add-on adds a part. part = { id, name, height, after (the part it
//    goes after), styles, draw(k, m, W), alt: { look: draw }, racesOnly, ready(delta),
//    fullBox (the free layout keeps its whole box instead of trimming it to what it draws),
//    section (html of its own menu section), input(el, state), refresh(menu) }.
//    k is a small drawing kit: { g, C, text, label, bare(), arranging(), bar, clamp, num,
//    lapClock, kmhShown, unitText, best, styleOf, theme }.
//    Without such a file the part simply does not exist: no setting, no space, no drawing.
//  - locked(value?): for the recorder's lock key: is the overlay locked; lock or unlock it.
import { renderLists } from './menu';

export function installAddonApi(ctx) {
  const { state, menu } = ctx;
  const k = ctx.kit;
  // What an added part draws with.
  const api = () => ({ g: ctx.g, C: ctx.C, text: k.text, label: k.label, bare: () => Boolean(state.bare), arranging: () => performance.now() <= ctx.arrangeUntil, bar: k.bar, clamp: k.clamp, num: k.num, lapClock: k.lapClock, kmhShown: k.kmhShown, unitText: k.unitText, best: k.best, styleOf: ctx.styleOf, theme: ctx.theme() });

  window.SLPTuningUtils_NFSU2Live = {
    addPart(part) {
      const { WIDGETS, HEIGHT, PRESETS, STYLES, DRAW, ALT } = ctx;
      if (WIDGETS.some((w) => w[0] === part.id)) return;
      const at = WIDGETS.findIndex((w) => w[0] === part.after);
      WIDGETS.splice(at < 0 ? WIDGETS.length : at + 1, 0, [part.id, part.name, part.height]);
      HEIGHT[part.id] = part.height;
      if (part.racesOnly) ctx.RACES_ONLY.add(part.id);
      if (part.ready) ctx.READY[part.id] = part.ready;
      if (part.fullBox) ctx.FULL.add(part.id);
      // Everything means everything: an add-on part joins that preset where it sits
      const all = PRESETS.Everything;
      if (!all.includes(part.id)) { const i = all.indexOf(part.after); all.splice(i < 0 ? all.length : i + 1, 0, part.id); }
      if (part.styles) STYLES[part.id] = part.styles;
      DRAW[part.id] = (m, W) => part.draw(api(), m, W);
      if (part.alt) ALT[part.id] = Object.fromEntries(Object.entries(part.alt).map(([key, fn]) => [key, (m, W) => fn(api(), m, W)]));
      if (part.section && menu) {
        const t = document.createElement('div');
        t.innerHTML = part.section;
        const d = t.firstElementChild;
        menu.querySelector('[data-extra]').appendChild(d);
        if (d.tagName === 'DETAILS') {
          d.open = (state.sec || {})[d.dataset.sec] === true;
          d.addEventListener('toggle', () => { state.sec = Object.assign({}, state.sec, { [d.dataset.sec]: d.open }); ctx.save(); ctx.placeMenu(); });
        }
      }
      ctx.EXTRA.push(part);
      if (menu) {
        renderLists(ctx);
        menu.querySelectorAll('button,input,summary').forEach((el) => { el.tabIndex = -1; });
      }
      ctx.changed();
    },
    locked(value) {
      if (value === undefined) return state.open && state.locked;
      if (!state.open) return false;
      state.locked = Boolean(value);
      if (state.locked && menu) menu.hidden = true;
      ctx.changed();
      return state.locked;
    },
  };
}
