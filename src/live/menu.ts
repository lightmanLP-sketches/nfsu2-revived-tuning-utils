// The overlay's pages in the settings window: What to show, How each part looks, Layout and look,
// RPM zones, and those that add-ons bring.
import { PROJECT } from '@nfsu2/common/metadata/project';
import { languageOptions } from '@nfsu2/common/i18n/languages';
import type { LiveRuntime } from './types';

/** the overlay's own window */
export const OVERLAY_HTML = `
    <canvas></canvas>
    <span class="bxl-name">Live telemetry</span>
    <div class="bxl-grip" title="Resize"></div>`;

export function pagesHtml(presets: Record<string, string[]>): string {
  return `
    <details class="bxm-sec" data-page="live-parts"><summary class="bxm-h">What to show</summary>
    <div class="bxm-presets">${Object.keys(presets).map((name) => `<button type="button" data-p="${name}">${name}</button>`).join('')}</div>
    <label class="bxl-main"><input type="checkbox" data-nospeedo> No speedo (the game already shows one)</label>
    <div data-wlist data-search-group></div>
    <div class="bxm-note">In free roam the delta shows once you are on a street you have timed before, and the braking point only on a loop or a canyon you have a time for. Both still show while these settings are open, or while you drag or resize parts, so you can place them.</div>
    </details>
    <details class="bxm-sec" data-page="live-styles"><summary class="bxm-h">How each part looks</summary>
    <label class="bxl-main"><input type="checkbox" data-bare> Values only (no headings such as DELTA, TIRES or THR)</label>
    <div data-slist data-search-group></div>
    <div class="bxm-note">Picking a look also switches that part on, so the change shows.</div>
    </details>
    <details class="bxm-sec" data-page="live-look"><summary class="bxm-h">Layout and look</summary>
    <label>Parts <select data-layout><option value="stack">Stacked in one window</option><option value="free">Free: drag each part anywhere</option></select></label>
    <div class="bxm-presets" data-sized><button type="button" data-a="resetpos" title="Put every part back in one column, where the stacked overlay sits">Reset positions</button><button type="button" data-a="resetsize" title="Every part back to the same size">Same size</button></div>
    <label><input type="checkbox" data-borderless> Borderless (no frame or background; outline and name when you point at it)</label>
    <label>Text edge <select data-outline><option value="off">Off</option><option value="normal">Normal</option><option value="strong">Strong (bright roads)</option></select></label>
    <label title="How dark the background is, from none to solid. Borderless has no background">Backing <input type="range" data-backing min="0" max="1" step="0.05"></label>
    <label title="Fades the whole widget, its numbers too. All the way right is solid">See-through <input type="range" data-opacity min="0.15" max="1" step="0.05"></label>
    <label data-twolabel><input type="checkbox" data-two> Two columns (wide)</label>
    <label title="Reverse the order of the parts: the dial moves to the bottom and the delta to the top"><input type="checkbox" data-reversed> Reversed layout (parts in reverse order)</label>
    <label>Refresh <select data-fps title="How often the overlay is drawn"><option value="game">Match the game</option><option value="30">At most 30 a second</option><option value="15">At most 15 a second</option></select></label>
    <div class="bxm-note" data-stacknote>Drag the overlay to move it (unlocked). Scroll over it (or drag the corner) to make it bigger or smaller; double-click it to reset the size. Too tall for your screen? Make it smaller, use Two columns, or the free layout. With two columns every part keeps its size from the free layout; Same size puts them all back.</div>
    <div class="bxm-note" data-freenote>Free layout: drag a part to move it, scroll over it (or drag its corner) to resize, double-click to reset its size. Parts never cover each other: one that grows moves the one below it down. Lock when done (the lock in the recorder's Live button, or Shift + the record key).</div>
    <div class="bxm-note bxl-tip"><b>Tip:</b> parts overlapping or cut off? Resize the overlay (or that part) by a tiny bit: one scroll over it is enough, and it lays itself out again.</div>
    </details>
    <details class="bxm-sec" data-page="live-zones"><summary class="bxm-h">RPM zones</summary>
    <label>Complementary zone to <input type="number" data-rpm-complementary min="0" max="13000" step="100" placeholder="Off"> rpm</label>
    <label>Yellow zone from <input type="number" data-rpm-yellow min="0" max="13000" step="100" placeholder="Auto"> rpm</label>
    <label>Red zone from <input type="number" data-rpm-red min="0" max="13000" step="100" placeholder="Auto"> rpm</label>
    <div class="bxm-presets"><button type="button" data-a="rpmzones" title="Complementary off; yellow from the car's power band, red at its shift point">Reset to default</button></div>
    <div class="bxm-note">The complementary blue zone is the first band on the dial, from 0 to its RPM (0 turns it off); the arc is blue inside it, green after it, amber in yellow and red at the red zone. Yellow 0 means automatic (the car's power band); red 0 means its shift point.</div>
    </details>`;
}

/** The Language page, for an overlay without the recorder, which has this page for every tool. */
export const languagePageHtml = (): string => `
    <details class="bxm-sec" data-page="language"><summary class="bxm-h">Language</summary>
    <label>Language <select data-language>${languageOptions().map(([code, name]) => `<option value="${code}">${name}</option>`).join('')}</select></label>
    <div class="bxm-note">The translations are made by an AI and can be wrong in places. Corrections are welcome: each language is one file on <a href="${PROJECT.repository}" target="_blank" rel="noopener">GitHub</a>.</div>
    </details>`;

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

/** An add-on's own page, from the <details> section it hands over. */
export function addPage(ctx: LiveRuntime, html: string): void {
  if (!ctx.menu || !ctx.settings) return;
  const template = document.createElement('div');
  template.innerHTML = html;
  const page = template.firstElementChild;
  if (!(page instanceof HTMLDetailsElement)) return;
  page.classList.add('bxm-sec');
  page.dataset.page = 'live-' + (page.dataset.sec ?? 'addon');
  page.querySelector('summary')?.classList.add('bxm-h');
  ctx.menu.appendChild(page);
  ctx.settings.arrange();
}
