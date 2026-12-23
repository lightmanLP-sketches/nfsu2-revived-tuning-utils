// REG-0064: a section of the Tuning screen was written but never called, so it was
// missing from the page while its own tests passed.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const SCREENS = 'src/analyzer/screens';

test('every function of a screen is used by it', () => {
  for (const file of readdirSync(SCREENS)) {
    const source = readFileSync(`${SCREENS}/${file}`, 'utf8');
    for (const [, name] of source.matchAll(/^\s*(?:async )?function\*? (\w+)/gm)) {
      const uses = source.match(new RegExp(`\\b${name}\\b`, 'g')) ?? [];
      assert.ok(uses.length > 1, `${file}: ${name} is never called`);
    }
  }
});

test('the map on Charts & map keeps its views and its lap picker', () => {
  // a fixed map shows one thing and points to Charts & map for the rest
  const mapRequest = readFileSync('src/analyzer/screens/chartmap.ts', 'utf8').split('mapCard(')[1].split("'Track map'")[0];
  assert.match(mapRequest, /mode: viewState\.mapMode/);
  assert.doesNotMatch(mapRequest, /fixed/);
});
