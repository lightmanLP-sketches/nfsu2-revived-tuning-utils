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
