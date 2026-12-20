// Panel 4.2 wiring: Live stays in the markup for page hosts but is hidden unless
// live telemetry is present; the widget has no Live button and no drag. Fonts
// live under resources/blackbox and the extension/manifest ships them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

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

test('panel stylesheet fold markers keep their real arrow glyphs', () => {
  const css = read('src/common/ui/panel.css');
  assert.doesNotMatch(css, /в–ё|в–ѕ|в–ґ/, 'mojibake in CSS content strings');
  assert.match(css, /::before \{ content: "▸ ";/);
  assert.match(css, /::after \{ content: '▾';/);
  assert.match(css, /summary::marker[^}]*content: none/, 'native summary marker must stay hidden');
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
