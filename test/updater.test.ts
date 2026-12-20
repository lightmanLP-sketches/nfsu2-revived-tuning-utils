// The updater compares versions number by number.
import assert from 'node:assert/strict';
import test from 'node:test';
import { compareVersions } from '../src/blackbox/ui/updater';

test('versions compare number by number', () => {
  assert.equal(compareVersions('4.1.0', '4.0.0'), 1);
  assert.equal(compareVersions('4.1', '4.1.0'), 0);
  assert.equal(compareVersions('4.10.0', '4.9.9'), 1);
  assert.equal(compareVersions('3.2.1', '4.1.0'), -1);
  assert.equal(compareVersions('5', '4.99.99'), 1);
});
