// Delta timing is a Blackbox recorder feature: installed at Blackbox startup,
// with its section in the recorder's own menu, independent of live telemetry.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('Blackbox startup installs delta timing before the feed and recorder menu owns the section', () => {
  const start = readFileSync('src/blackbox/ui/start.ts', 'utf8');
  const install = start.indexOf('installDelta()');
  assert.ok(install >= 0, 'startBlackbox installs delta timing');
  assert.ok(install < start.indexOf('connectCarFeed(FEED_EVENT)'), 'delta listens before the feed is connected');
  assert.ok(install < start.indexOf('installSettings()'), 'delta exists before shared settings sync its save/target values');

  const settings = readFileSync('src/blackbox/settings/index.ts', 'utf8');
  assert.match(settings, /deltaSection: new DeltaSection\(context\)/);
  assert.match(settings, /new SizeCheckScheduler\(context\)\.install\(\)/);
  assert.match(settings, /delta\.setEnabled/);
  assert.match(settings, /delta\.setSave/);
  assert.match(settings, /delta\.setTarget/);

  const menu = readFileSync('src/blackbox/settings/menu.ts', 'utf8');
  assert.match(menu, /parts\.deltaSection\.html\(classes, this\.select\.bind\(this\)\)/);
  const recorderReturn = menu.slice(menu.indexOf('const reload ='), menu.indexOf('refresh(element'));
  assert.match(recorderReturn, /parts\.deltaSection\.html/, 'recorder menu contains Delta times, not only the live overlay');
  assert.match(menu, /if \(classes\.delta\)/, 'live overlay menu still has its own delta section when present');

  const context = readFileSync('src/blackbox/settings/context.ts', 'utf8');
  assert.match(context, /delta\(\): DeltaApi \| null \{\s*return \(window as any\)\.SLPTuningUtils_NFSU2Delta/);
  const css = readFileSync('src/common/ui/panel.css', 'utf8');
  assert.match(css, /saved delta times: race/);
});
