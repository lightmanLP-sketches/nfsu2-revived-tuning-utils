// Compat canonical names stay the site's spelling: snake_case for telemetry CSV
// columns and the site's camelCase names for race sheets. REG-0059.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  TELEMETRY_COLUMNS,
  readRaceSheets,
} from '../../common/telemetry/compat';

const SITE_SHEET_KEYS = ['laps', 'mode', 'results', 'sheetId', 'sig', 'source', 'timestampUtc', 'track'];
const SITE_ROW_KEYS = ['bestLapMs', 'car', 'name', 'place', 'points', 'status', 'totalMs'];
const SITE_SIG_KEYS = ['alg', 'keyId'];

function assertSiteSheet(sheet: Record<string, unknown>): void {
  assert.deepEqual(Object.keys(sheet).sort(), SITE_SHEET_KEYS);
  const results = sheet.results as Record<string, unknown>[];
  assert.deepEqual(Object.keys(results[0]).sort(), SITE_ROW_KEYS);
  assert.deepEqual(Object.keys(sheet.sig as object).sort(), SITE_SIG_KEYS);
  for (const oldName of ['id', 'finishedAt', 'signature', 'rows', 'algorithm']) {
    assert.equal(oldName in sheet, false, `old analyzer name leaked into compat: ${oldName}`);
  }
  for (const oldName of ['algorithm']) assert.equal(oldName in (sheet.sig as Record<string, unknown>), false);
}

test('compat race sheet canonical fields keep the site names', () => {
  const csv = [
    'sheetId,timestampUtc,game,source,rev,track,mode,laps,evenCars,place,name,car,totalMs,bestLapMs,gapMs,points,status,sigKeyId,sig',
    'S-1,2026-12-19T20:05:00Z,U2,lobby,1,4062,circuit,2,false,1,"Bob","SKYLINE",120000,60000,0,10,finished,k1,abc',
  ].join('\r\n');
  const [fromCsv] = readRaceSheets(csv);
  assertSiteSheet(fromCsv as unknown as Record<string, unknown>);

  const json = JSON.stringify({
    schemaVersion: 1, sheetId: 'J-1', timestampUtc: '2026-12-19T20:05:00Z', source: 'lobby',
    track: 4062, mode: 'circuit', laps: 2,
    results: [{ place: 1, name: 'Bob', car: 'SKYLINE', totalMs: 120000, bestLapMs: 60000, points: 10, status: 'finished' }],
    sig: { alg: 'Ed25519', keyId: 'k1' },
  });
  const [fromJson] = readRaceSheets(json);
  assertSiteSheet(fromJson as unknown as Record<string, unknown>);
});

test('compat telemetry canonical columns stay site-like snake_case', () => {
  for (const column of TELEMETRY_COLUMNS) assert.match(column, /^[a-z][a-z0-9_]*$/, column);
});
