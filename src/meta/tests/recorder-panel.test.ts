// Panel 4.2 wiring: Live stays in the markup for page hosts but is hidden unless
// live telemetry is present; the widget has no Live button and no drag. Fonts
// live under resources/blackbox and the extension/manifest ships them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PRESETS, recorderSaveFormat } from '@nfsu2/blackbox/ui/options';
import { recorderOptionsCompat } from '@nfsu2/blackbox/ui/compat/RecorderOptionsCompat';
import { buttonColumns, shouldUseBareLayout, visibleButtonCount } from '@nfsu2/blackbox/ui/panel-layout';
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';

const read = (path: string) => readFileSync(path, 'utf8');

test('panel markup has the Live button, horizontal auto-start radios and idle-stop checkbox', () => {
  const panel = read('src/blackbox/ui/panel.ts');
  assert.match(panel, /class="bx-livebtn"/);
  assert.match(panel, /class="bx-auto-radio"/);
  assert.match(panel, /type="radio"/);
  assert.doesNotMatch(panel, /<select class="bx-auto-sel"/);
  assert.match(panel, /class="bx-stop-cb"/);
  assert.match(panel, /liveButton: panel\.querySelector\('\.bx-livebtn'\)/);
  const menu = read('src/blackbox/ui/options.ts');
  assert.match(menu, /class="bxm-radio"/);
  assert.doesNotMatch(menu, /<select data-auto>/);
  const css = read('src/common/ui/panel.css');
  assert.match(css, /#nfsu2-blackbox \.bx-auto-opts \{ display: inline-flex; align-items: center; flex-wrap: nowrap; justify-content: space-evenly;/);
  assert.match(css, /#nfsu2-blackbox-menu \.bxm-radio \{ display: inline-flex;/);
});

test('no default live border line; resize grips are small diagonal bottom-right corners', () => {
  const css = read('src/common/ui/panel.css');
  const liveBase = css.match(/#nfsu2-blackbox-live \{\s+--bxl-backing: 0\.6;([^}]*)\}/)?.[1] || '';
  assert.match(liveBase, /border-radius: 10px;/);
  assert.doesNotMatch(liveBase, /border:/);
  const gripBlock = css.match(/#nfsu2-blackbox \.bx-grip,\s+#nfsu2-blackbox-live \.bxl-grip,\s+#nfsu2-blackbox-live-free \.bxl-grip \{([^}]*)\}/)?.[1] || '';
  assert.match(gripBlock, /background: linear-gradient\(135deg,/);
  assert.doesNotMatch(gripBlock, /border-right:/);
  assert.doesNotMatch(gripBlock, /border-bottom:/);
  assert.match(css, /#nfsu2-blackbox-live \.bxl-grip, #nfsu2-blackbox-live-free \.bxl-grip \{ top: auto; left: auto; right: 4px; bottom: 4px; width: 11px; height: 11px; \}/);
  assert.match(read('src/blackbox/ui/panel.ts'), /class="bx-grip" title="Resize"/);
  const options = read('src/blackbox/ui/options.ts');
  assert.doesNotMatch(options, /data-r="scale"/);
  assert.match(options, /bindResizeGrip\(\)/);
  assert.match(options, /this\.opts\.scale = Math\.round\(scale \* 100\) \/ 100/);
  assert.match(read('src/blackbox/targets/widget/page.css'), /#nfsu2-blackbox \.bx-grip \{ display: none !important; \}/);
  assert.match(css, /#nfsu2-blackbox\.bx-locked[^{]*\.bx-grip \{ display: none !important; \}/);
  assert.match(css, /#nfsu2-blackbox\.bx-borderless \.bx-grip \{ opacity: 0;/);
});

test('recorder and live options menus have a settings search field', () => {
  const options = read('src/blackbox/ui/options.ts');
  const liveMenu = read('src/live/menu.ts');
  const live = read('src/live/index.ts');
  const css = read('src/common/ui/panel.css');
  assert.match(options, /class="bxm-search" placeholder="Search settings"/);
  assert.match(options, /bindMenuSearch\(this\.menu, search, 'details\.bxm-sec', \(\) => this\.place\(\)\)/);
  assert.match(options, /classList\.contains\('bxm-search'\)\) return;/);
  assert.match(liveMenu, /class="bxl-search" placeholder="Search settings"/);
  assert.match(liveMenu, /data-wlist data-search-group/);
  assert.match(liveMenu, /data-slist data-search-group/);
  assert.match(live, /bindMenuSearch\(menu, search, 'details\.bxl-sec', \(\) => ctx\.placeMenu\(\)\)/);
  assert.match(read('src/common/ui/menu-search.ts'), /onFiltered\?\.\(\)/);
  assert.match(live, /classList\.contains\('bxl-search'\)\) return;/);
  assert.match(css, /\[data-search-hidden\] \{ display: none !important; \}/);
  assert.match(css, /#nfsu2-blackbox-live \.bxl-search \{ width: 100%; flex: 1 1 100%;/);
});

test('Live is hidden without live telemetry and removed for the widget', () => {
  const start = read('src/blackbox/ui/start.ts');
  assert.match(start, /options\.live === false/);
  assert.match(start, /elements\.liveButton\.remove\(\)/);
  assert.match(start, /SLPTuningUtils_NFSU2Live/);
  assert.match(start, /classList\.add\('bx-no-live'\)/);
  assert.match(start, /installOptions\(\)/);
  assert.match(read('src/blackbox/ui/options.ts'), /SLPTuningUtils_NFSU2_NO_LIVE/);
  assert.match(read('src/blackbox/targets/widget/index.ts'), /\{\s*live: false,\s*drag: false,\s*optionsMenu: false\s*\}/);
  assert.match(read('src/common/ui/panel.css'), /\.bx-no-live \.bx-livebtn/);
});

test('menu summary arrows are self-contained and use the rotating border shape', () => {
  const css = read('src/common/ui/panel.css');
  assert.match(css, /#nfsu2-blackbox-menu \.bxm-sec > summary::before,[\s\S]*?content: ""/);
  assert.match(css, /border-width: 0 2px 2px 0/);
  assert.match(css, /transform: translate\(-2px, -0\.9px\) rotate\(-45deg\)/);
  assert.match(css, /transform: translate\(0, -4\.5px\) rotate\(45deg\)/);
  for (const block of css.split('}').filter((b) => b.includes('summary') && b.includes('::before'))) {
    assert.doesNotMatch(block, /content:\s*["'][▸▾▴]/);
  }
  assert.doesNotMatch(css, /в–/);
});

test('collapsed menu sections are only their text row', () => {
  const css = read('src/common/ui/panel.css');
  assert.match(
    css,
    /#nfsu2-blackbox-menu \.bxm-sec:not\(\[open\]\), #nfsu2-blackbox-live \.bxl-sec:not\(\[open\]\) \{ padding: 0; \}/,
  );
  assert.match(
    css,
    /#nfsu2-blackbox-menu \.bxm-sec:not\(\[open\]\) > summary, #nfsu2-blackbox-live \.bxl-sec:not\(\[open\]\) > summary \{ margin: 0; padding: 7px 0 5px; min-height: 0; \}/,
  );
});

test('recorder presets keep the title on three buttons and drop it only on four', () => {
  for (const [name, preset] of Object.entries(PRESETS)) {
    assert.equal(preset.bare, false, `${name} never forces bare manually`);
  }
  assert.equal(PRESETS.Buttons.autoBare, true);
  assert.deepEqual(PRESETS.Buttons.show, { csv: true, view: true, live: true });
  assert.equal(visibleButtonCount(PRESETS.Buttons.show, false), 4);
  assert.equal(visibleButtonCount(PRESETS.Buttons.show, true), 3);
  // Four buttons with Live: slim PR layout, title hidden beside the 2x2 grid.
  assert.equal(shouldUseBareLayout(PRESETS.Buttons, 4), true);
  // Three buttons without Live: title stays above the row.
  assert.equal(shouldUseBareLayout(PRESETS.Buttons, 3), false);
  // Manual "No title bar" still works even on three buttons.
  assert.equal(shouldUseBareLayout({ bare: true }, 3), true);
  // Standard/Everything never hide the title on four buttons.
  assert.equal(shouldUseBareLayout(PRESETS.Standard, 4), false);
  assert.equal(shouldUseBareLayout(PRESETS.Everything, 4), false);
  const css = read('src/common/ui/panel.css');
  assert.match(css, /\.bx-no-live \.bx-livegrp,[\s\S]*?\.bx-no-live \.bx-livebtn/);
  assert.match(css, /\.bx-hide-live \.bx-livegrp,[\s\S]*?\.bx-hide-live \.bx-livebtn/);
  assert.match(css, /#nfsu2-blackbox:not\(\.bx-bare\) \{ width: max-content !important; min-width: 198px; max-width: 300px; \}/);
  assert.doesNotMatch(read('src/blackbox/ui/options.ts'), /Buttons: \{ bare: true/);
});

test('saved Buttons preset states adopt auto bare but manual bare stays', () => {
  const migrated = (options: Record<string, unknown>): Record<string, unknown> => {
    const result = recorderOptionsCompat.migrate(options);
    assert.ok(result);
    return result.options;
  };
  const oldButtons = migrated({ v: 3, bare: true, show: { csv: true, view: true, live: true } });
  assert.equal(oldButtons.bare, false);
  assert.equal(oldButtons.autoBare, true);
  assert.equal(oldButtons.v, 6);
  const v4Buttons = migrated({ v: 4, bare: false, show: { csv: true, view: true, live: true } });
  assert.equal(v4Buttons.bare, false);
  assert.equal(v4Buttons.autoBare, true);
  assert.equal(v4Buttons.v, 6);
  const manual = migrated({ v: 3, bare: true, show: { csv: true, view: true, live: true, stats: true } });
  assert.equal(manual.bare, true);
  assert.equal(manual.autoBare, undefined);
  assert.equal(manual.v, 6);
  const v4Manual = migrated({ v: 4, bare: true, show: { csv: true, view: true, live: true } });
  assert.equal(v4Manual.bare, true);
  assert.equal(v4Manual.autoBare, undefined);
});

test('menu section gaps stay compact after the presets and before Reload BLACKBOX', () => {
  const css = read('src/common/ui/panel.css');
  assert.match(css, /#nfsu2-blackbox-menu \.bxm-presets \+ \.bxm-sec \{ padding-top: 0; \}/);
  assert.match(css, /#nfsu2-blackbox-menu \.bxm-presets \+ \.bxm-sec > summary \{ margin-top: 0; \}/);
  assert.match(css, /#nfsu2-blackbox-menu \.bxm-sec > \.bxm-row:last-child \{ margin-bottom: 0; \}/);
  assert.match(css, /#nfsu2-blackbox-menu \.bxm-row\.bxc-reload \{ margin-top: 0; \}/);
});


test('a dragged panel keeps its width and the bare row stays tight with three buttons', () => {
  const css = read('src/common/ui/panel.css');
  // max-content keeps a fixed panel's width independent of the left clamp while dragging.
  assert.match(css, /#nfsu2-blackbox:not\(\.bx-bare\) \{ width: max-content !important;/);
  assert.match(css, /#nfsu2-blackbox\.bx-shrink\.bx-live:not\(:hover\) \{ width: max-content !important;/);
  // The bare layout is a grid: a stats line spanning both columns cannot inflate the
  // intrinsic width, so three visible buttons get an even row and no blank tail.
  assert.match(css, /#nfsu2-blackbox\.bx-bare \{ display: grid; grid-template-columns: auto minmax\(0, 1fr\);[^}]*width: max-content;/);
  assert.match(css, /#nfsu2-blackbox\.bx-bare \.bx-auto, #nfsu2-blackbox\.bx-bare \.bx-stats, #nfsu2-blackbox\.bx-bare \.bx-car \{ grid-column: 1 \/ -1; \}/);
});

test('folded-section labels sit centred vertically in their row', () => {
  const css = read('src/common/ui/panel.css');
  assert.match(css, /#nfsu2-blackbox-menu \.bxm-sec > summary, #nfsu2-blackbox-live \.bxl-sec > summary \{ padding: 7px 0 3px; \}/);
  assert.match(css, /#nfsu2-blackbox-menu \.bxm-sec:not\(\[open\]\) > summary, #nfsu2-blackbox-live \.bxl-sec:not\(\[open\]\) > summary \{ margin: 0; padding: 7px 0 5px; min-height: 0; \}/);
});

test('Buttons layout hides the title on four buttons like the PR and keeps it on three', () => {
  // Four buttons (with Live) match the PR: title hidden, compact 2x2 grid.
  assert.equal(PRESETS.Buttons.bare, false);
  assert.equal(PRESETS.Buttons.autoBare, true);
  assert.deepEqual(PRESETS.Buttons.show, { csv: true, view: true, live: true });
  assert.equal(shouldUseBareLayout(PRESETS.Buttons, visibleButtonCount(PRESETS.Buttons.show, false)), true);
  // Three buttons (no Live): the regular panel keeps the title above the row.
  assert.equal(shouldUseBareLayout(PRESETS.Buttons, visibleButtonCount(PRESETS.Buttons.show, true)), false);
  assert.equal(buttonColumns(4), 2);
  assert.equal(buttonColumns(3), 3);
  assert.equal(buttonColumns(2), 2);
  assert.equal(buttonColumns(1), 1);
  const css = read('src/common/ui/panel.css');
  assert.match(css, /#nfsu2-blackbox:not\(\.bx-bare\) \{ width: max-content !important; min-width: 198px; max-width: 300px; \}/);
  assert.match(css, /#nfsu2-blackbox \.bx-row \{ display: grid !important; grid-template-columns: repeat\(var\(--bx-cols, 3\), minmax\(64px, 1fr\)\); gap: 4px; \}/);
  assert.match(css, /#nfsu2-blackbox \.bx-row > button \{ min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; \}/);
  assert.match(css, /#nfsu2-blackbox\.bx-bare \.bx-title \{ display: none; \}/);
  assert.match(read('src/blackbox/ui/options.ts'), /shouldUseBareLayout\(opts, visibleButtonCount\(opts\.show, noLive\)\)/);
});

test('fonts are loaded from resources/blackbox and packaged for extension and inline hosts', () => {
  const inline = read('src/common/ui/fonts-inline.ts');
  assert.match(inline, /resources\/blackbox\/fonts/);
  assert.match(read('src/blackbox/targets/script/index.ts'), /loadInlineFonts\(\)/);
  assert.match(read('src/blackbox/targets/widget/index.ts'), /loadInlineFonts\(\)/);
  assert.match(read('src/blackbox/targets/extension/index.ts'), /loadFonts\(/);
  assert.match(read('src/meta/scripts/build.mjs'), /fonts\/\*\.woff2/);
  assert.match(read('.gitattributes'), /\/resources\/\*\* filter=lfs/);
});


test('the Save (last) state keeps the panel width of the normal Save state', () => {
  const panel = read('src/blackbox/ui/panel.ts');
  const control = read('src/blackbox/ui/control.ts');
  const css = read('src/common/ui/panel.css');
  assert.match(panel, /class="bx-dl-text">Save<\/span><span class="bx-dl-reserve" aria-hidden="true">Save \(last\)<\/span>/);
  assert.match(panel, /downloadLabel: panel\.querySelector\('\.bx-dl-text'\)/);
  assert.match(control, /this\.put\(elements\.downloadLabel, 'textContent', saving \? 'Saving…' : holdsPreviousTake \? 'Save \(last\)' : 'Save'\)/);
  assert.match(control, /this\.put\(elements\.downloadButton, 'disabled', !hasTake \|\| saving\)/);
  assert.match(control, /this\.pendingSaves \+= 1;\r?\n    this\.updatePanel\(\);/);
  const runTakeSave = control.match(/private async runTakeSave[\s\S]*?\n  \}/)?.[0] || '';
  assert.match(runTakeSave, /await this\.saveTakeWith\(baseName\)/);
  assert.doesNotMatch(runTakeSave, /setTimeout|new Promise/, 'Save dialog must open inside the click gesture (REG-90015)');
  assert.match(css, /#nfsu2-blackbox \.bx-dl \{ display: grid; justify-items: center; align-items: center; \}/);
  assert.match(css, /#nfsu2-blackbox \.bx-dl-text, #nfsu2-blackbox \.bx-dl-reserve \{ grid-area: 1 \/ 1; \}/);
  assert.match(css, /#nfsu2-blackbox \.bx-dl-reserve \{ visibility: hidden; pointer-events: none; \}/);
});


test('panel text keeps its own compact line-height on host pages', () => {
  const css = read('src/common/ui/panel.css');
  assert.match(css, /font-size: 11px;\s+line-height: 1\.2;/);
  assert.match(css, /#nfsu2-blackbox \.bx-auto-label \{ display: inline-block; line-height: 1\.05; text-align: left; \}/);
  assert.match(css, /#nfsu2-blackbox \.bx-auto-opt \{[^}]*color: #6f8f8a; \}/);
  assert.match(css, /#nfsu2-blackbox \.bx-stop-row \{ gap: 5px; \}/);
  assert.match(css, /#nfsu2-blackbox \.bx-stop-row \.bx-stop-cb \{ margin: 0; \}/);
  assert.match(css, /#nfsu2-blackbox \.bx-stop-row \.bx-stop-text, #nfsu2-blackbox \.bx-stop-row \.bx-stop-unit \{ text-align: left; \}/);
});


test('no feed is muted and the Live settings icons sit on the button right edge', () => {
  const panel = read('src/blackbox/ui/panel.ts');
  const control = read('src/blackbox/ui/control.ts');
  const css = read('src/common/ui/panel.css');
  assert.match(panel, /class="bx-stats bx-nofeed">no feed<\/div>/);
  assert.match(control, /stats \+= '\\n' \+ \(autoMode === 'once' \? 'starts once the car moves' : 'starts every time the car moves'\)/);
  assert.match(css, /#nfsu2-blackbox \.bx-stats \{[^}]*white-space: pre-line;/);
  assert.match(control, /elements\.stats\.classList\.toggle\('bx-nofeed', !state\.feedReady\)/);
  assert.match(css, /#nfsu2-blackbox \.bx-stats\.bx-nofeed \{ color: #7f9d97; \}/);
  assert.match(css, /#nfsu2-blackbox \.bx-livegrp\.bx-lv-open > \.bx-livebtn \{ padding-right: 48px !important; \}/);
  assert.match(css, /#nfsu2-blackbox \.bx-liveicons \{[^}]*right: 3px;[^}]*justify-content: flex-end; gap: 2px;/);
});


test('bare no-title layout packs the Live icons with no gap but keeps the right inset', () => {
  const css = read('src/common/ui/panel.css');
  assert.match(css, /#nfsu2-blackbox \.bx-liveicons \{[^}]*right: 3px;[^}]*justify-content: flex-end; gap: 2px;/);
  assert.match(css, /#nfsu2-blackbox\.bx-bare \.bx-liveicons \{ gap: 0; \}/);
});


test('stop after uses a themed numeric spinner defaulting to 5 seconds', () => {
  const panel = read('src/blackbox/ui/panel.ts');
  const control = read('src/blackbox/ui/control.ts');
  const options = read('src/blackbox/ui/options.ts');
  const css = read('src/common/ui/panel.css');
  assert.match(panel, /class="bx-stop-sec" min="1" max="60" step="1" value="5"/);
  assert.match(panel, /stopSeconds: panel\.querySelector\('\.bx-stop-sec'\)/);
  assert.match(control, /bx-idleseconds/);
  assert.match(options, /data-n="idleSeconds" min="1" max="60" step="1" value="5"/);
  assert.match(options, /bx-idleseconds/);
  assert.match(css, /#nfsu2-blackbox \.bx-stop-sec,[\s\S]*?#nfsu2-blackbox-menu input\[type=number\]/);
  for (const theme of ['map', 'min', 'retro', 'digi', 'claude']) {
    assert.match(css, new RegExp(`:root\\[data-bx-rec="${theme}"\\] #nfsu2-blackbox \\.bx-stop-sec`));
  }
});


test('the stop-after checkbox and controls stay together on the left', () => {
  const panel = read('src/blackbox/ui/panel.ts');
  assert.match(panel, /<label class="bx-auto bx-stop-row"[^>]*><input type="checkbox" class="bx-stop-cb"[^>]*> <span class="bx-stop-controls">/);
  const css = read('src/common/ui/panel.css');
  assert.match(css, /#nfsu2-blackbox \.bx-stop-row \{ gap: 5px; \}/);
  assert.match(css, /#nfsu2-blackbox \.bx-stop-row \.bx-stop-cb \{ margin: 0; \}/);
});

test('the menu spinner wears the same skin as selects and keeps its arrows on the right', () => {
  const css = read('src/common/ui/panel.css');
  const look = read('src/blackbox/settings/theme-look.ts');
  assert.match(css, /#nfsu2-blackbox \.bx-stop-sec,\s+#nfsu2-blackbox-menu input\[type=number\],\s+#nfsu2-blackbox-live \.bxl-menu input\[type=number\] \{[^}]*color: #eafff4; background: #0a2623; border: 1px solid rgba\(59, 214, 230, 0\.4\); border-radius: 4px;/);
  assert.match(css, /#nfsu2-blackbox-menu input\[type=number\],\s+#nfsu2-blackbox-live \.bxl-menu input\[type=number\] \{ width: 48px; height: 22px; padding: 0 1px 0 4px;/);
  assert.match(css, /#nfsu2-blackbox-menu input\[type=number\]::-webkit-inner-spin-button,\s+#nfsu2-blackbox-live \.bxl-menu input\[type=number\]::-webkit-inner-spin-button \{ opacity: 1; margin-left: auto; \}/);
  for (const theme of ['map', 'min', 'retro', 'digi', 'claude']) {
    assert.match(css, new RegExp(`:root\\[data-bx-rec="${theme}"\\] #nfsu2-blackbox-menu input\\[type=number\\]`));
  }
  assert.match(look, /\$\{prefix\}-menu input\[type=number\]/);
});

test('long settings notes get a three-line preview with a Show more / Show less control', () => {
  const helper = read('src/blackbox/settings/note-fold.ts');
  const menu = read('src/blackbox/settings/menu.ts');
  const css = read('src/common/ui/panel.css');
  assert.match(helper, /const NOTE_SELECTOR = '\.bxm-note, \.bxl-note, \.bxc-note'/);
  assert.match(helper, /'Show less' : 'Show more'/);
  assert.match(menu, /import \{ foldNotes \} from '\.\/note-fold'/);
  assert.match(menu, /foldNotes\(element\.parentElement \|\| element, this\.noteResize\.get\(element\)\)/);
  assert.match(menu, /foldNotes\(container, onResize\)/);
  assert.match(css, /#nfsu2-blackbox-menu \.bxf-note-collapsed, #nfsu2-blackbox-live \.bxf-note-collapsed, \.bxc \.bxf-note-collapsed \{[^}]*-webkit-line-clamp: 3;/);
  assert.match(css, /button\.bxf-note-toggle\[data-bxf-toggle\]/);
  assert.match(helper, /note\.scrollHeight > note\.clientHeight \+ 1/);
  assert.match(helper, /toggle\.hidden = !long;/);
  assert.match(helper, /if \(note\.hidden\) long = false;/);
  assert.match(css, /button\.bxf-note-toggle\[data-bxf-toggle\]\[hidden\] \{ display: none !important; \}/);
});


test('expanded menu sections do not add a gap above their summary', () => {
  const css = read('src/common/ui/panel.css');
  assert.match(css, /#nfsu2-blackbox-menu \.bxm-sec > summary,[\s\S]*?#nfsu2-blackbox-live \.bxl-sec > summary \{[^}]*margin: 0;/);
  assert.match(css, /#nfsu2-blackbox-menu \.bxm-sec\[open\] \{ padding-top: 0; \}/);
});


test('theme rows stretch their selects to the right edge like the key rows', () => {
  const themes = read('src/blackbox/settings/theme-section.ts');
  const css = read('src/common/ui/panel.css');
  assert.match(themes, /class="\$\{classes\.line\} bxc-theme-row">Recorder /);
  assert.match(themes, /class="\$\{classes\.line\} bxc-theme-row">All tools /);
  assert.match(css, /\.bxc \.bxc-theme-row \{ justify-content: space-between; white-space: nowrap; \}/);
  assert.match(css, /\.bxc \.bxc-theme-row select \{ flex: 1 1 auto; min-width: 0; \}/);
});

test('Save pop-up closes after uses the same numeric spinner as Stop after', () => {
  const options = read('src/blackbox/ui/options.ts');
  assert.match(options, /Save pop-up closes after <input type="number" class="bxm-spin" data-n="promptSeconds" min="1" max="60" step="1" value="6"> s/);
  assert.doesNotMatch(options, /select\('promptSeconds'/);
  assert.match(options, /name === 'idleSeconds' \|\| name === 'promptSeconds'/);
  assert.match(options, /this\.opts\[name\] = Math\.min\(60, Math\.max\(1, seconds\)\)/);
});


test('live Braking point lead uses a numeric spinner with the shared skin', () => {
  const addon = read('src/live/addons/braking-point.ts');
  const live = read('src/live/index.ts');
  const css = read('src/common/ui/panel.css');
  const look = read('src/blackbox/settings/theme-look.ts');
  assert.match(addon, /Show it <input type="number" class="bxl-spin" data-bplead min="1" max="6" step="1" value="3"> s ahead/);
  assert.doesNotMatch(addon, /<select data-bplead/);
  assert.match(addon, /opts\.lead = Math\.min\(6, Math\.max\(1, lead\)\)/);
  assert.match(live, /input\[type=text\],input\[type=number\],select/);
  assert.match(live, /input\[type=range\],input\[type=text\],input\[type=number\],select/);
  assert.match(css, /#nfsu2-blackbox-live \.bxl-menu input\[type=number\][\s\S]*?border-radius: 4px/);
  assert.match(look, /\$\{prefix\} \.bxl-menu input\[type=number\]/);
});


test('live telemetry is not drawn while waiting for the game', () => {
  const paint = read('src/live/paint.ts');
  const controls = read('src/live/controls.ts');
  const index = read('src/live/index.ts');
  const css = read('src/common/ui/panel.css');
  assert.doesNotMatch(paint, /waiting for the game/);
  assert.match(paint, /paint\(canvas: HTMLCanvasElement, ids: string\[\], columns: 1 \| 2, cssWidth: number, partWidth\?: number\): boolean \{\s+const ctx = this\.ctx;\s+if \(!ctx\.message\) return false;/);
  assert.match(paint, /this\.ctx\.dirty = false;\s+if \(!this\.ctx\.message \|\| !shouldShowLiveOverlay\(this\.ctx\.message\)\) return;/);
  assert.match(controls, /const waiting = !ctx\.message;/);
  assert.match(controls, /box\.classList\.toggle\('bxl-waiting', waiting\);/);
  assert.match(controls, /if \(menu\) box\.classList\.toggle\('bxl-menu-open', !menu\.hidden\);/);
  assert.match(controls, /free\?\.classList\.toggle\('bxl-waiting', waiting\);/);
  assert.match(index, /if \(firstMessage\) \{ ctx\.refreshControls\(\); ctx\.place\(\); loop\.wake\(\); \}/);
  assert.match(css, /#nfsu2-blackbox-live\.bxl-waiting:not\(\.bxl-menu-open\),\s+#nfsu2-blackbox-live\.bxl-idle:not\(\.bxl-menu-open\),\s+#nfsu2-blackbox-live-free\.bxl-idle,\s+#nfsu2-blackbox-live-free\.bxl-waiting \{ display: none !important; \}/);
  assert.match(css, /#nfsu2-blackbox-live\.bxl-waiting\.bxl-menu-open > :not\(\.bxl-menu\),\s+#nfsu2-blackbox-live\.bxl-idle\.bxl-menu-open > :not\(\.bxl-menu\) \{ display: none !important; \}/);
});


test('recorder panel dims to the user alpha and undims on hover', () => {
  const css = read('src/common/ui/panel.css');
  assert.doesNotMatch(css, /#nfsu2-blackbox\s*\{[^}]*opacity:\s*0\.82/);
  assert.match(css, /#nfsu2-blackbox \{ font-size: 13px; opacity: var\(--bx-alpha, 0\.85\); text-shadow: 0 1px 2px #000; \}/);
  assert.match(css, /#nfsu2-blackbox:hover \{ opacity: 1; \}/);
  const alphaRule = css.indexOf('opacity: var(--bx-alpha, 0.85)');
  const fixedOpacity = css.search(/#nfsu2-blackbox\s*\{[^}]*opacity:\s*0\.\d+/);
  assert.ok(fixedOpacity === -1 || fixedOpacity > alphaRule, 'no later fixed opacity may override the alpha setting');
});


test('recorder saves compressed ZIP by default unless another format was chosen', () => {
  const previousWindow = (globalThis as Record<string, unknown>).window;
  try {
    (globalThis as Record<string, unknown>).window = {};
    settingsStorage.removeItem('nfsu2-blackbox-opts');
    assert.equal(recorderSaveFormat(), 'zip');
    settingsStorage.setItem('nfsu2-blackbox-opts', JSON.stringify({ v: 6, saveFormat: 'csv' }));
    assert.equal(recorderSaveFormat(), 'csv');
    // before version 6 CSV was the default and was saved without anyone choosing it
    settingsStorage.setItem('nfsu2-blackbox-opts', JSON.stringify({ v: 5, saveFormat: 'csv' }));
    assert.equal(recorderSaveFormat(), 'zip');
    assert.deepEqual(JSON.parse(settingsStorage.getItem('nfsu2-blackbox-opts') || '{}'), { v: 6 });
    settingsStorage.setItem('nfsu2-blackbox-opts', JSON.stringify({ v: 5, saveFormat: 'jsonl' }));
    assert.equal(recorderSaveFormat(), 'jsonl');
    assert.deepEqual(JSON.parse(settingsStorage.getItem('nfsu2-blackbox-opts') || '{}'), { v: 6, saveFormat: 'jsonl' });
    (globalThis as Record<string, unknown>).window = { SLPTuningUtils_NFSU2Opts: { saveFormat: 'jsonl' } };
    assert.equal(recorderSaveFormat(), 'jsonl');
    const manifest = JSON.parse(read('src/blackbox/targets/widget/widget.json'));
    const setting = manifest.settings.find((item: { key: string }) => item.key === 'save_format');
    assert.equal(setting.default, 'zip');
  } finally {
    settingsStorage.removeItem('nfsu2-blackbox-opts');
    (globalThis as Record<string, unknown>).window = previousWindow;
  }
});


test('live grip resize places the new width before redrawing so the aspect stays intact', () => {
  const live = read('src/live/index.ts');
  assert.match(live, /ctx\.place\(\);\s+ctx\.placeMenu\(\);\s+if \(ctx\.dirty\) draw\(\);/);
  assert.match(live, /dragger\(box\.querySelector\('\.bxl-grip'\) as Element,[\s\S]*?ctx\.dirty = true;\s*\}\);/);
});
