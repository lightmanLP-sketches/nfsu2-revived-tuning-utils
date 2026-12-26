// Race sheets: reading the site's CSV and signed JSON, keeping them, and pairing a
// sheet with the recording of the same race; and the race story of a recording.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Run } from '@nfsu2/analyzer/model';
import { makeRun } from '@nfsu2/analyzer/parse';
import { isRaceSheet, mergeRaceSheets, raceSheetPipelines, readRaceSheets, restoreRaceSheets } from '@nfsu2/common/telemetry/compat/index';
import { ordinal, ownRow, pairSheet, sheetFinishedAt, sheetTime } from '@nfsu2/analyzer/features/race-sheets';
import { raceStoryOf } from '@nfsu2/analyzer/features/race-story';

const RACE_END = Date.parse('2026-12-19T20:05:00Z');
const HEAD = 'sheetId,timestampUtc,game,source,rev,track,mode,laps,evenCars,place,name,car,totalMs,bestLapMs,gapMs,points,status,sigKeyId,sig';
const row = (place: number, name: string, car: string, totalMs: number, status = 'finished') =>
  `S-1,2026-12-19T20:05:00Z,U2,lobby,1,4062,circuit,2,false,${place},"${name.replace(/"/g, '""')}",${car},${totalMs},60000,0,10,${status},k1,abc`;
const SHEET_CSV = [HEAD, row(2, 'Ann, "the fast"', 'MIATA', 121300), row(1, 'Bob', 'SKYLINE', 120000), row(3, 'Cy', 'MIATA', 0, 'dnf')].join('\r\n');

/** A take of a race: `places` by second, with gaps to the cars around. */
function raceTake(places: number[], raceSeconds = places.length - 1): Run {
  const head = 'recorded_at,time_s,speed_mps,pos_x,pos_y,car_model,track,race_laps,lap,race_position,race_time_s,race_gap_ahead_ms,race_gap_behind_ms';
  const step = raceSeconds / (places.length - 1);
  const lines = places.map((place, i) =>
    [i ? '' : '2026-12-19T20:02:30Z', i, 20, i * 20, 0, 'MIATA', 4062, 2, i < places.length / 2 ? 1 : 2, place, i * step + 0.001, place > 1 ? 500 : '', 900].join(','));
  return makeRun({ id: 'r', name: 'r.csv', text: [head, ...lines].join('\n') });
}

test('a sheet CSV is told from a recording, and quoted names survive', () => {
  assert.ok(isRaceSheet(SHEET_CSV));
  assert.ok(!isRaceSheet('frame,time,speed,pos.0,pos.1\n1,0,0,0,0'));
  const [sheet] = readRaceSheets(SHEET_CSV);
  assert.deepEqual(sheet.results.map((entry) => [entry.place, entry.name, entry.status]),
    [[1, 'Bob', 'finished'], [2, 'Ann, "the fast"', 'finished'], [3, 'Cy', 'dnf']]);
  assert.equal(sheetFinishedAt(sheet), RACE_END);
  assert.deepEqual(sheet.sig, { alg: 'Ed25519', keyId: 'k1' });
});

test('a signed JSON sheet is read; markup and odd values in it are only text', () => {
  const json = JSON.stringify({ sheetId: 'J1<x>', timestampUtc: 'never', track: 4062, laps: -3, results: [{ place: 1, name: 'A\u0007', car: 'X', totalMs: 'abc', status: 'hacked' }], sig: { alg: 'Ed25519', keyId: 'k' } });
  const [sheet] = readRaceSheets(json);
  assert.equal(sheet.sheetId, 'J1x');
  assert.equal(sheetFinishedAt(sheet), null);
  assert.equal(sheet.laps, 0);
  assert.deepEqual([sheet.results[0].name, sheet.results[0].totalMs, sheet.results[0].status], ['A', 0, 'finished']);
});

test('kept sheets: each once, newest first, and they survive the settings', () => {
  const [sheet] = readRaceSheets(SHEET_CSV);
  const older = { ...sheet, sheetId: 'S-0', timestampUtc: new Date(RACE_END - 1000).toISOString() };
  const kept = mergeRaceSheets([older], [sheet, sheet]);
  assert.deepEqual(kept.map((entry) => entry.sheetId), ['S-1', 'S-0']);
  assert.deepEqual(restoreRaceSheets(JSON.parse(JSON.stringify(kept))), kept);
  assert.deepEqual(restoreRaceSheets([{ sheetId: '' }, null]), []);
});

test('a sheet finds its recording by the race time, else by place and car', () => {
  const [sheet] = readRaceSheets(SHEET_CSV);
  const byTime = raceTake(Array.from({ length: 61 }, () => 2), 121.3);
  assert.deepEqual([pairSheet(sheet, [byTime])?.row, pairSheet(sheet, [byTime])?.matchedBy], [1, 'time']);
  const byPlace = raceTake(Array.from({ length: 61 }, () => 2), 90);
  assert.equal(pairSheet(sheet, [byPlace])?.matchedBy, 'place');
  assert.equal(pairSheet({ ...sheet, track: '4001' }, [byTime]), null);
  assert.equal(pairSheet({ ...sheet, timestampUtc: new Date(RACE_END + 3600e3).toISOString() }, [byTime]), null);
  assert.equal(ownRow(sheet, null, 'bob'), 0);
  assert.equal(ownRow(sheet, null, ''), -1);
});

test('the name in a recording finds the row before anything else', () => {
  const [sheet] = readRaceSheets(SHEET_CSV);
  const run = Object.assign(raceTake(Array.from({ length: 61 }, () => 1), 120), { driver: 'Ann   the fast' });
  assert.deepEqual([pairSheet(sheet, [run])?.row, pairSheet(sheet, [run])?.matchedBy], [1, 'name']);
  const stranger = Object.assign(raceTake(Array.from({ length: 61 }, () => 2), 121.3), { driver: 'Nobody here' });
  assert.equal(pairSheet(sheet, [stranger])?.matchedBy, 'time');
});

test('the race story counts real passes, not two cars flickering side by side', () => {
  const places = [...Array(20).fill(3), ...Array(20).fill(2), ...Array(20).fill(1)];
  const story = raceStoryOf(raceTake(places));
  assert.deepEqual(story?.changes.map((change) => [change.from, change.to]), [[3, 2], [2, 1]]);
  assert.equal(story?.finish, 1);
  assert.deepEqual(story?.laps.map((entry) => entry.lap), [2]);
  assert.equal(story?.lastPlace, 4);
  const flicker = raceStoryOf(raceTake([...Array(30).fill(2), 1, ...Array(29).fill(2)]));
  assert.deepEqual(flicker?.changes, []);
});

test('a take without rivals has no story', () => {
  const text = ['time_s,speed_mps,pos_x,pos_y,race_position,race_time_s,race_gap_ahead_ms', ...Array.from({ length: 40 }, (_, i) => `${i},20,${i * 20},0,1,${i + 1},`)].join('\n');
  assert.equal(raceStoryOf(makeRun({ id: 's', name: 's.csv', text })), null);
});

test('times and places in words', () => {
  assert.deepEqual([sheetTime(0), sheetTime(59999), sheetTime(121300)], ['–', '59.999', '2:01.300']);
  assert.deepEqual([1, 2, 3, 4, 11, 22].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '22nd']);
});


test('race sheet readers are versioned compat pipelines', () => {
  const csvPipeline = raceSheetPipelines.detect(SHEET_CSV);
  assert.equal(csvPipeline?.descriptor.id, 'site-race-sheet-csv-v1');
  assert.equal(csvPipeline?.descriptor.format, 'site-race-sheet-csv');
  assert.equal(csvPipeline?.descriptor.version, 1);
  const json = JSON.stringify({ schemaVersion: 1, sheetId: 'J', results: [{ place: 1, name: 'A', totalMs: 1, status: 'finished' }] });
  const jsonPipeline = raceSheetPipelines.detect(json);
  assert.equal(jsonPipeline?.descriptor.id, 'site-race-sheet-json-v1');
  assert.equal(jsonPipeline?.descriptor.format, 'site-race-sheet-json');
  assert.equal(jsonPipeline?.descriptor.version, 1);
  const newer = JSON.stringify({ schemaVersion: 2, sheetId: 'J2', results: [{ place: 1, name: 'A' }] });
  assert.equal(isRaceSheet(newer), false);
  assert.throws(() => readRaceSheets(newer), /not a supported race sheet/);
  const extraColumn = HEAD + ',extra\r\n' + row(1, 'Bob', 'SKYLINE', 120000) + ',x';
  assert.equal(isRaceSheet(extraColumn), false);
});

test('quoted line breaks in a race sheet CSV stay in one cell', () => {
  const csv = [HEAD, row(1, 'Line\nBreak', 'MIATA', 120000)].join('\r\n');
  const [sheet] = readRaceSheets(csv);
  assert.equal(sheet.results.length, 1);
  assert.equal(sheet.results[0].name, 'LineBreak');
});
