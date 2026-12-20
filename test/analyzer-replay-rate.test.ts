// REG: replay speed slider must not feed its log10 value straight into the
// playback rate; only the replay controls convert it (negative log = slow motion).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('replay speed slider is converted only by the replay control, never used as a raw rate', () => {
  const listeners = readFileSync('src/analyzer/ui/listeners.ts', 'utf8');
  assert.doesNotMatch(listeners, /t\.id === 'rate'/);
  assert.doesNotMatch(listeners, /clock\.rate\s*=\s*\+v/);
  const replay = readFileSync('src/analyzer/app/replay.ts', 'utf8');
  assert.match(replay, /min="-1" max="0\.903"/);
  assert.match(replay, /rate\.oninput = \(\) => \{\s*this\.clock\.rate = this\.rateOf\(rate\.value\);/);
  assert.match(replay, /return Math\.round\(Math\.pow\(10, l\) \* 100\) \/ 100;/);
});
