// Blackbox 4.2 themes: six built-in looks, validated custom theme files and the
// recorder <-> analyzer bridge. Read-only guards over the merged sources.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { cleanTheme, SETS, THEMES, themeTemplate } from '../../blackbox/settings/themes';
import { lapOk } from '../../blackbox/recorder/LapRecordGuard';

test('the six built-in themes and all-tools sets exist', () => {
  assert.equal(THEMES.length, 6);
  assert.deepEqual(THEMES.map(([id]) => id), ['ug', 'map', 'min', 'retro', 'digi', 'claude']);
  assert.deepEqual(SETS.xyx, ['ug', 'ug', 'ug']);
  assert.deepEqual(SETS.ug2, ['map', 'map', 'menu']);
});

test('theme files are validated and normalized', () => {
  const t = cleanTheme({
    kind: 'nfsu2-blackbox-theme', version: 9, name: '  My <b>Theme  ', base: 'map',
    colors: { background: '#123', panel: '#112233', line: '#445566', text: '#fff', dim: '#eee', accent: '#aabbcc', accent2: '#ff00ff', good: '#00ff00', bad: '#ff0000', needle: '#ffffff' },
  });
  assert.equal(t.kind, 'nfsu2-blackbox-theme');
  assert.equal(t.version, 1);
  assert.equal(t.base, 'map');
  assert.equal(t.name, 'My bTheme');
  assert.equal(t.colors.background, '#123');
  assert.equal(t.colors.accent, '#aabbcc');
  assert.throws(() => cleanTheme({ kind: 'wrong', colors: {} }), /kind is missing/);
  assert.throws(() => cleanTheme({ kind: 'nfsu2-blackbox-theme', base: 'ug', colors: {} }), /colour "background"/);
  const template = themeTemplate();
  assert.equal(template._examples.XYX.colors.accent, '#b6f12a');
});

test('recorder and analyzer theme bridges are wired in every host', () => {
  const look = readFileSync('src/blackbox/settings/theme-look.ts', 'utf8');
  assert.match(look, /window\.SLPTuningUtils_NFSU2Theme\s*=/);
  assert.match(look, /notifyAnalyzer/);
  assert.match(look, /nfsu2-blackbox-set-theme/);
  const analyzer = readFileSync('src/analyzer/app/index.ts', 'utf8');
  assert.match(analyzer, /announceTheme/);
  assert.match(analyzer, /cleanTheme/);
  assert.match(readFileSync('src/analyzer/ui/start.ts', 'utf8'), /nfsu2-blackbox-set-theme/);
  assert.match(readFileSync('src/blackbox/targets/extension/viewer.ts', 'utf8'), /nfsu2-blackbox-theme-add/);
  assert.match(readFileSync('src/blackbox/targets/script/viewer.ts', 'utf8'), /themes\.fromAnalyzer/);
  assert.match(readFileSync('src/blackbox/targets/widget/analyzer-host.ts', 'utf8'), /currentThemes\?\.fromAnalyzer/);
  const css = readFileSync('src/common/ui/panel.css', 'utf8');
  assert.match(css, /Theme "UG2"/);
  assert.match(css, /Theme "MINIMAL"/);
  assert.match(css, /Theme "CLAUDE"/);
  assert.match(css, /making a theme by hand/);
});

test('settings store validates custom themes with cleanTheme', () => {
  const store = readFileSync('src/blackbox/settings/store.ts', 'utf8');
  assert.match(store, /import \{ cleanTheme \} from '\.\/themes'/);
});

test("Declutter outweighs the folded notes' own display", () => {
  const css = readFileSync('src/common/ui/panel.css', 'utf8').replace(/\r\n/g, '\n');
  const rule = css.match(/^:root\[data-bx-calm="1"\] (:is\([^{]*?\)), *\n[^{]*\{ display: none !important; \}/m);
  assert.ok(rule, 'the rule that hides the notes');
  // the folded notes are shown by a rule with the menus' ids, so this one needs them too
  for (const part of ['#nfsu2-blackbox-menu', '#nfsu2-blackbox-live', '.bxm-note', '.bxl-note', '.bxc-note', 'button.bxf-note-toggle']) assert.ok(rule[1].includes(part), part);
});
