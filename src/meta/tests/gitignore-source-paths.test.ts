// REG-0074: a `parts/` rule in .gitignore silently hid live overlay source from CI.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('.gitignore never ignores part or parts source path segments', () => {
  const lines = readFileSync('.gitignore', 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const pattern = line.startsWith('!') ? line.slice(1) : line;
    const segments = pattern.replace(/^\/+/, '').replace(/\/+$/, '').split('/');
    for (const segment of segments) {
      assert.ok(
        !/^parts?$/i.test(segment) && !/^\*\*?parts?$/.test(segment),
        `.gitignore must not ignore ${segment}: ${raw}`,
      );
    }
  }
});
