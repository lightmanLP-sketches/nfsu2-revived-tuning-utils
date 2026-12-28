// The analyzer bar names the take, not the file it would save: the recorder's
// default .csv ending must not show in the title, while a name the player typed
// keeps its dots.
import assert from 'node:assert/strict';
import test from 'node:test';
import { takeTitle } from '@nfsu2/common/io/takeTitle';

test('take title drops a take extension and keeps the rest of the name', () => {
  assert.equal(takeTitle('City Core free roam - COROLLA 2026-12-29_03-45-43.csv'), 'City Core free roam - COROLLA 2026-12-29_03-45-43');
  assert.equal(takeTitle('Olympic Square reverse - 240SX 2026-12-14_23-30-05 - previous.csv'), 'Olympic Square reverse - 240SX 2026-12-14_23-30-05 - previous');
  assert.equal(takeTitle('lap 1.2 final.JSONL'), 'lap 1.2 final');
  assert.equal(takeTitle('backup.zip'), 'backup');
  assert.equal(takeTitle('no ending'), 'no ending');
  assert.equal(takeTitle(''), '');
});
