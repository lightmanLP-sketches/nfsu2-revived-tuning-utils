// The overlay's ⚙ menu: What to show, How each part looks, Layout and look, then the
// Delta times section from the shared settings, and the sections add-ons bring.
import type { LiveRuntime } from './types';

export function menuHtml(presets: Record<string, string[]>): string {
  return `
    <div class="bxl-menu" hidden>
      <div class="bxl-top"><input type="text" class="bxl-search" placeholder="Search settings" aria-label="Search settings" spellcheck="false"></div>
      <details class="bxl-sec" data-sec="parts"><summary>What to show</summary>
      <div class="bxl-presets">${Object.keys(presets).map((name) => `<button type="button" data-p="${name}">${name}</button>`).join('')}</div>
      <label class="bxl-main"><input type="checkbox" data-nospeedo> No speedo (the game already shows one)</label>
      <div data-wlist data-search-group></div>
      <div class="bxl-note">The delta and the braking point work in races only: in free roam they are left out (they still show while this menu is open, or while you drag or resize parts, so you can place them) and come back by themselves in a race.</div>
      </details>
      <details class="bxl-sec" data-sec="styles"><summary>How each part looks</summary>
      <label class="bxl-main"><input type="checkbox" data-bare> Values only (no headings such as DELTA, TIRES or THR)</label>
      <div data-slist data-search-group></div>
      <div class="bxl-note">Picking a look also switches that part on, so the change shows.</div>
      </details>
      <details class="bxl-sec" data-sec="look"><summary>Layout and look</summary>
      <label>Parts <select data-layout><option value="stack">Stacked in one window</option><option value="free">Free: drag each part anywhere</option></select></label>
      <div class="bxl-presets" data-sized><button type="button" data-a="resetpos" title="Put every part back in one column, where the stacked overlay sits">Reset positions</button><button type="button" data-a="resetsize" title="Every part back to the same size">Same size</button></div>
      <label><input type="checkbox" data-borderless> Borderless (no frame or background; outline and name when you point at it)</label>
      <label>Text edge <select data-outline><option value="off">Off</option><option value="normal">Normal</option><option value="strong">Strong (bright roads)</option></select></label>
      <label title="How dark the background is, from none to solid. Borderless has no background">Backing <input type="range" data-backing min="0" max="1" step="0.05"></label>
      <label title="Fades the whole widget, its numbers too. All the way right is solid">See-through <input type="range" data-opacity min="0.15" max="1" step="0.05"></label>
      <label data-twolabel><input type="checkbox" data-two> Two columns (wide)</label>
      <label title="Reverse the order of the parts: the dial moves to the bottom and the delta to the top"><input type="checkbox" data-reversed> Reversed layout (parts in reverse order)</label>
      <label>Refresh <select data-fps title="How often the overlay is drawn"><option value="game">Match the game</option><option value="30">At most 30 a second</option><option value="15">At most 15 a second</option></select></label>
      <div class="bxl-note" data-stacknote>Drag the overlay to move it (unlocked). Scroll over it (or drag the corner) to make it bigger or smaller; double-click it to reset the size. Too tall for your screen? Make it smaller, use Two columns, or the free layout. With two columns every part keeps its size from the free layout; Same size puts them all back.</div>
      <div class="bxl-note" data-freenote>Free layout: drag a part to move it, scroll over it (or drag its corner) to resize, double-click to reset its size. Parts never cover each other: one that grows moves the one below it down. Lock when done (the lock in the recorder's Live button, or Shift + the record key).</div>
      <div class="bxl-note bxl-tip"><b>Tip:</b> parts overlapping or cut off? Resize the overlay (or that part) by a tiny bit: one scroll over it is enough, and it lays itself out again.</div>
      </details>
      <details class="bxl-sec" data-sec="zones"><summary>RPM zones</summary>
      <label>Complementary zone to <input type="number" data-rpm-complementary min="0" max="13000" step="100" placeholder="Off"> rpm</label>
      <label>Yellow zone from <input type="number" data-rpm-yellow min="0" max="13000" step="100" placeholder="Auto"> rpm</label>
      <label>Red zone from <input type="number" data-rpm-red min="0" max="13000" step="100" placeholder="Auto"> rpm</label>
      <div class="bxl-presets"><button type="button" data-a="rpmzones" title="Complementary off; yellow from the car's power band, red at its shift point">Reset to default</button></div>
      <div class="bxl-note">The complementary blue zone is the first band on the dial, from 0 to its RPM (0 turns it off); the arc is blue inside it, green after it, amber in yellow and red at the red zone. Yellow 0 means automatic (the car's power band); red 0 means its shift point.</div>
      </details>
      <div data-extra></div>
    </div>
    <canvas></canvas>
    <span class="bxl-name">Live telemetry</span>
    <div class="bxl-grip" title="Resize"></div>`;
}

/** The part lists of What to show and How each part looks (again after an add-on adds a part). */
export function renderLists(ctx: LiveRuntime): void {
  const { menu, catalog } = ctx;
  if (!menu) return;
  const widgetList = menu.querySelector('[data-wlist]');
  const styleList = menu.querySelector('[data-slist]');
  if (!widgetList || !styleList) return;
  widgetList.innerHTML = catalog.WIDGETS
    .map(([id, name]) => `<label><input type="checkbox" data-w="${id}" tabindex="-1"> ${name}</label>`)
    .join('');
  styleList.innerHTML = catalog.WIDGETS
    .filter(([id]) => catalog.STYLES[id])
    .map(([id, name]) => {
      const options = catalog.STYLES[id]
        .map((style) => `<option value="${style.id}">${style.label}</option>`)
        .join('');
      const narrow = catalog.minimalWidthOf(id) !== null
        ? `<label class="bxl-narrow" title="Narrower piece in the free layout"><input type="checkbox" data-minimal="${id}"> Narrow</label>`
        : '';
      return `<div class="bxl-wrow"><span>${name.replace(/:.*|\s*\(.*\)| to your best.*/g, '')}</span>${narrow}<select data-style="${id}" title="How this part looks">${options}</select></div>`;
    })
    .join('');
}

/** The shared Delta times section, and which sections are open (remembered). */
export function setUpSections(ctx: LiveRuntime): void {
  const { menu, common, state } = ctx;
  if (!menu) return;
  if (common && ctx.deltaAvailable) {
    common.mount(menu, {
      delta: true,
      sec: 'bxl-sec',
      sum: '',
      line: 'bxl-line',
      note: 'bxl-note',
      row: 'bxl-presets',
      sub: 'bxl-sub',
      divider: 'bxl-divider',
      credit: 'bxl-credit',
    }, () => ctx.placeMenu());
  }
  const extra = menu.querySelector('[data-extra]');
  const deltaSection = menu.querySelector('.bxc-delta');
  if (extra && deltaSection) deltaSection.after(extra);
  menu.querySelectorAll<HTMLDetailsElement>('.bxl-sec:not(.bx-common):not(.bxc-delta)').forEach((details) => {
    details.open = (state.sec || { parts: true })[details.dataset.sec ?? ''] === true;
    details.addEventListener('toggle', () => {
      state.sec = Object.assign({}, state.sec, { [details.dataset.sec ?? '']: details.open });
      ctx.save();
      common?.refresh();
      ctx.placeMenu();
    });
  });
}

const MENU_WIDTH = 300;

export function placeMenu(ctx: LiveRuntime): void {
  const { menu, box, panel } = ctx;
  if (!menu || menu.hidden) return;
  const boxRect = box.getBoundingClientRect();
  const anchor = panel.getBoundingClientRect();
  const set = (name: string, value: string): void => menu.style.setProperty(name, value, 'important');
  const neededHeight = Math.min(menu.scrollHeight + 4, window.innerHeight - 16);
  set('max-height', neededHeight + 'px');
  const fitsRight = anchor.right + 6 + MENU_WIDTH <= window.innerWidth - 8;
  const left = fitsRight
    ? anchor.right + 6
    : anchor.left - 6 - MENU_WIDTH >= 8
      ? anchor.left - 6 - MENU_WIDTH
      : window.innerWidth - MENU_WIDTH - 8;
  set('left', (left - boxRect.left) + 'px');
  set('top', (Math.max(8, Math.min(anchor.top, window.innerHeight - neededHeight - 8)) - boxRect.top) + 'px');
  set('bottom', 'auto');
}
