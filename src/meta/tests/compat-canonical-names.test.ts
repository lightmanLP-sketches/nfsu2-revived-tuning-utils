// Compat canonical names stay the site's spelling: telemetry columns are site-like
// snake_case and the race sheet canonical interface keeps the site's field names.
// This is a repo-source contract guard, not a reader test. REG-0059.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { TELEMETRY_COLUMNS } from '@nfsu2/common/telemetry/compat/index';

const SITE_SHEET_FIELDS = ['laps', 'mode', 'results', 'sheetId', 'sig', 'source', 'timestampUtc', 'track'];
const SITE_ROW_FIELDS = ['bestLapMs', 'car', 'name', 'place', 'points', 'status', 'totalMs'];

function fieldsOf(source: string, interfaceName: string): string[] {
  const body = source.match(new RegExp('export interface ' + interfaceName + ' \\{([\\s\\S]*?)\\n\\}'))?.[1];
  assert.ok(body, 'missing interface ' + interfaceName);
  return body
    .split('\n')
    .map((line) => line.match(/^\s+([a-zA-Z]\w*)\??:/)?.[1])
    .filter((name): name is string => Boolean(name))
    .sort();
}

test('compat race sheet canonical schema keeps the site field names', () => {
  const source = readFileSync('src/common/telemetry/compat/format/site/race-sheet/schema/RaceSheetSchema.ts', 'utf8').replace(/\r\n/g, '\n');
  assert.deepEqual(fieldsOf(source, 'RaceSheet'), SITE_SHEET_FIELDS);
  assert.deepEqual(fieldsOf(source, 'RaceSheetRow'), SITE_ROW_FIELDS);
  assert.match(source, /sig: \{ alg: string; keyId: string \} \| null;/);
  for (const oldName of ['finishedAt', 'signature', 'rows', 'algorithm']) {
    assert.equal(new RegExp('^\\s+' + oldName + '\\??:', 'm').test(source), false, 'old analyzer name in compat schema: ' + oldName);
  }
});

test('compat telemetry canonical columns stay site-like snake_case', () => {
  for (const column of TELEMETRY_COLUMNS) assert.match(column, /^[a-z][a-z0-9_]*$/, column);
});
