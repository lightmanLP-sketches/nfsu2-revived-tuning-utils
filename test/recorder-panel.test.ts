// Panel 4.2 wiring: Live stays in the markup for page hosts but is hidden unless
// live telemetry is present; the widget has no Live button and no drag. Fonts
// live under resources/blackbox and the extension/manifest ships them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { migrateRecorderOptions, PRESETS } from '../src/blackbox/ui/options';
import { buttonColumns } from '../src/blackbox/ui/panel-layout';

const read = (path: string) => readFileSync(path, 'utf8');

test('panel markup has the Live button, auto-start select and idle-stop checkbox', () => {
  const panel = read('src/blackbox/ui/panel.ts');
  assert.match(panel, /class="bx-livebtn"/);
  assert.match(panel, /class="bx-auto-sel"/);
  assert.match(panel, /class="bx-stop-cb"/);
  assert.match(panel, /liveButton: panel\.querySelector\('\.bx-livebtn'\)/);
});

test('Live is hidden without live telemetry and removed for the widget', () => {
  const start = read('src/blackbox/ui/start.ts');
  assert.match(start, /options\.live === false/);
  assert.match(start, /elements\.liveButton\.remove\(\)/);
  assert.match(start, /SLPTuningUtils_NFSU2Live/);
  assert.match(start, /classList\.add\('bx-no-live'\)/);
  assert.match(start, /installOptions\(\)/);
  assert.match(read('src/blackbox/ui/options.ts'), /SLPTuningUtils_NFSU2_NO_LIVE/);
  assert.match(read('src/blackbox/targets/widget/index.ts'), /\{ live: false, drag: false \}/);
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
    /#nfsu2-blackbox-menu \.bxm-sec:not\(\[open\]\) > summary, #nfsu2-blackbox-live \.bxl-sec:not\(\[open\]\) > summary \{ margin: 0; padding: 5px 0 3px; min-height: 0; \}/,
  );
});

test('recorder presets keep the title with and without the Live button', () => {
  for (const [name, preset] of Object.entries(PRESETS)) {
    assert.equal(preset.bare, false, `${name} keeps the panel title`);
  }
  assert.deepEqual(PRESETS.Buttons.show, { csv: true, view: true, live: true });
  const css = read('src/common/ui/panel.css');
  assert.match(css, /\.bx-no-live \.bx-livegrp,[\s\S]*?\.bx-no-live \.bx-livebtn/);
  assert.match(css, /\.bx-hide-live \.bx-livegrp,[\s\S]*?\.bx-hide-live \.bx-livebtn/);
  assert.match(css, /#nfsu2-blackbox:not\(\.bx-bare\) \{ width: max-content !important; min-width: 212px; max-width: 300px; \}/);
  assert.doesNotMatch(read('src/blackbox/ui/options.ts'), /Buttons: \{ bare: true/);
});

test('saved v3 Buttons preset states drop bare but manual bare stays', () => {
  const oldButtons = { v: 3, bare: true, show: { csv: true, view: true, live: true } };
  migrateRecorderOptions(oldButtons);
  assert.equal(oldButtons.bare, false);
  assert.equal(oldButtons.v, 4);
  const manual = { v: 3, bare: true, show: { csv: true, view: true, live: true, stats: true } };
  migrateRecorderOptions(manual);
  assert.equal(manual.bare, true);
  assert.equal(manual.v, 4);
  const current = { v: 4, bare: true, show: { csv: true, view: true, live: true } };
  migrateRecorderOptions(current);
  assert.equal(current.bare, true);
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
  assert.match(css, /#nfsu2-blackbox-menu \.bxm-sec > summary, #nfsu2-blackbox-live \.bxl-sec > summary \{ padding: 5px 0 5px; \}/);
  assert.match(css, /#nfsu2-blackbox-menu \.bxm-sec:not\(\[open\]\) > summary, #nfsu2-blackbox-live \.bxl-sec:not\(\[open\]\) > summary \{ margin: 0; padding: 5px 0 3px; min-height: 0; \}/);
});

test('Buttons layout with four buttons keeps the title and fits 2x2 like the PR', () => {
  // The PR layout shows the title and a compact equal-width 2x2 grid for the
  // four-button preset; no title-hiding bare mode is implied by the preset.
  assert.equal(PRESETS.Buttons.bare, false);
  assert.deepEqual(PRESETS.Buttons.show, { csv: true, view: true, live: true });
  assert.equal(buttonColumns(4), 2);
  assert.equal(buttonColumns(3), 3);
  assert.equal(buttonColumns(2), 2);
  assert.equal(buttonColumns(1), 1);
  const css = read('src/common/ui/panel.css');
  assert.match(css, /#nfsu2-blackbox:not\(\.bx-bare\) \{ width: max-content !important; min-width: 212px; max-width: 300px; \}/);
  assert.match(css, /#nfsu2-blackbox \.bx-row \{ display: grid !important; grid-template-columns: repeat\(var\(--bx-cols, 3\), minmax\(64px, 1fr\)\); gap: 4px; \}/);
  assert.match(css, /#nfsu2-blackbox \.bx-row > button \{ min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; \}/);
  // The title is hidden only by explicit layouts, never by button count.
  assert.match(css, /#nfsu2-blackbox\.bx-bare \.bx-title \{ display: none; \}/);
  assert.doesNotMatch(css, /\.bx-row[^}]*\.bx-title/);
});

test('fonts are loaded from resources/blackbox and packaged for extension and inline hosts', () => {
  const inline = read('src/common/ui/fonts-inline.ts');
  assert.match(inline, /resources\/blackbox\/fonts/);
  assert.match(read('src/blackbox/targets/script/index.ts'), /loadInlineFonts\(\)/);
  assert.match(read('src/blackbox/targets/widget/index.ts'), /loadInlineFonts\(\)/);
  assert.match(read('src/blackbox/targets/extension/index.ts'), /loadFonts\(/);
  assert.match(read('scripts/build.mjs'), /fonts\/\*\.woff2/);
  assert.match(read('.gitattributes'), /\/resources\/blackbox\/\*\* filter=lfs/);
});
