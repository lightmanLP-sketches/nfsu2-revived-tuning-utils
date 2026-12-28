// The game's sector lines, track outline and parts: recorded, and read back by
// the analyzer from both the v3 take and an older feed-named one.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createRecorder } from '@nfsu2/blackbox/recorder/Recorder';
import { makeRun, makeRunFromTake, makeRunFromTakeInSlices } from '@nfsu2/analyzer/parse';
import { buildRecorderTelemetryTakeAsync, buildRecorderTelemetryViewAsync } from '@nfsu2/blackbox/recorder/RecorderTelemetry';
import { readZip, telemetryRecorderCsvAdapter, writeZipAsync } from '@nfsu2/common/telemetry/compat/index';

const plain = (value: unknown): unknown => {
  if (value instanceof Float64Array) return Array.from(value);
  if (Array.isArray(value)) return value.map(plain);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) out[key] = plain(item);
    return out;
  }
  return value;
};
const same = (actual: unknown, expected: unknown, message?: string): void => {
  assert.deepEqual(plain(actual), plain(expected), message);
};


const carMessage = (row: number) => ({
  nfsu2: 'car', time: row * 0.1, speed: 20, pos: [row * 2, 0, 0], car: true, carKey: 7, carModel: '240SX',
  track: 4062,
  race: { kind: 'circuit', name: 'Loop', reverse: true, lap: 1, laps: 2, position: 2, length: 3000, routeKey: 'bayview:4062:r', standingStart: true, lapValid: row < 6, aborted: false },
});

function sampleRecorder() {
  const recorder = createRecorder({ mode: 'off' });
  recorder.start();
  recorder.handleCarInfo({
    nfsu2: 'car-info', carKey: 7, power: 300000,
    dyno: { setup: 'circuit', custom: true, sliders: { front_springs: -0.54, ecu: [-0.5, 0.25] } },
    upgrades: { engine: 3, tires: 2, uniqueMask: 1, uniques: ['weight'] },
  });
  recorder.handleStandings({ rows: [{ name: 'Someone', self: false }, { name: 'Ann, "the fast"', self: true }] });
  recorder.handleStandings({ rows: [] });
  recorder.handleRoute({ track: 4062, closed: true, points: [[0, 0], [100.04, 5]], sectorFracs: [0.3333, 0.6667, 1] });
  for (let row = 0; row < 10; row++) {
    if (row === 4) recorder.handleSector({ lap: 1, sector: 1, sectorCount: 3, sectorTimeMs: 49900, pb: true, valid: true });
    recorder.handleCarMessage(carMessage(row));
  }
  recorder.stop();
  return recorder;
}

function recordedTake(): string {
  return sampleRecorder().state.csv;
}

test('a sector line is latched: every row holds the newest crossing', () => {
  const lines = recordedTake().trim().split('\r\n');
  const head = lines[0].split(',');
  const column = (name: string) => lines.slice(1).map((line) => line.split(',')[head.indexOf(name)]);
  same(column('sector_crossings'), ['', '', '', '', '1', '1', '1', '1', '1', '1']);
  assert.equal(column('sector_ms')[9], '49900');
  lines.forEach((line) => assert.equal(line.split(',').length, head.length));
});

test('the analyzer reads the sliders, the parts and the outline of a take', () => {
  const run = makeRun({ id: 'a', name: 'a.csv', text: recordedTake() });
  same(run.info?.sliders, { front_springs: -0.54, ecu: [-0.5, 0.25] });
  same(run.info?.upgrades, { tiers: { engine: 3, tires: 2 }, uniques: ['weight'] });
  same(run.outline, { track: '4062', closed: true, points: [[0, 0], [100, 5]], sectorShares: [0.3333, 0.6667] });
  assert.equal(run.c.race_route_key?.[9], 'bayview:4062:r');
  same(run.c.race_lap_valid?.slice(4, 8), [1, 1, 0, 0]);
});

test('car-info columns are snake_case, never dotted (REG-0063)', () => {
  const head = recordedTake().split('\r\n')[0].split(',');
  assert.equal(head.some((name) => name.startsWith('info.')), false);
  for (const name of ['info_power', 'info_dyno_setup', 'info_dyno_sliders_front_springs', 'info_upgrades_engine', 'info_route_track', 'info_driver']) {
    assert.ok(head.includes(name), name);
  }
});

test('legacy dotted car-info columns still read as canonical snake_case', () => {
  const text = [
    'time,speed,pos.0,pos.1,info.power,info.gearRatios.0,info.dyno.setup,info.dyno.sliders.frontSprings',
    '0,10,0,0,150000,3.2,circuit,-0.54',
    '1,11,1,0,,,,',
  ].join('\n');
  const run = makeRun({ id: 'legacy', name: 'legacy.csv', text });
  assert.equal(run.info?.power, 150000);
  same(run.info?.gear_ratios, [3.2]);
  assert.equal(run.info?.dyno_setup, 'circuit');
  assert.equal(run.info?.sliders?.front_springs, -0.54);
});

test('an outline of another track is not recorded with the take', () => {
  const recorder = createRecorder({ mode: 'off' });
  recorder.start();
  recorder.handleRoute({ track: 4001, closed: true, points: [[0, 0], [1, 1]] });
  recorder.handleCarMessage(carMessage(0));
  recorder.stop();
  assert.ok(!recorder.state.csv.includes('info_route'));
});

test('the outline stays with a take that goes on after the race (REG-0072)', () => {
  const recorder = createRecorder({ mode: 'off' });
  recorder.start();
  recorder.handleRoute({ track: 4062, closed: true, points: [[0, 0], [1, 1]] });
  recorder.handleCarMessage(carMessage(0));
  recorder.handleCarMessage({ ...carMessage(1), track: 4000 });
  recorder.stop();
  assert.equal(makeRun({ id: 'a', name: 'a.csv', text: recorder.state.csv }).outline?.track, '4062');
});

test('race facts an older take wrote only on change are carried to every row', () => {
  const text = ['time,speed,pos.0,pos.1,race.lapValid,sector.n', '0,10,0,0,true,', '1,10,10,0,,', '2,10,20,0,false,1', '3,10,30,0,,'].join('\n');
  const run = makeRun({ id: 'b', name: 'b.csv', text });
  same(run.c.race_lap_valid, [1, 1, 0, 0]);
  same(run.c.sector_n, [null, null, 1, null]);
});

test('your own name in the standings goes along, nobody else\'s', () => {
  const text = recordedTake();
  assert.ok(!text.includes('Someone'));
  assert.equal(makeRun({ id: 'a', name: 'a.csv', text }).driver, 'Ann   the fast');
  assert.equal(makeRun({ id: 'b', name: 'b.csv', text: 'time,speed,pos.0,pos.1\n0,1,0,0\n1,1,1,0' }).driver, '');
});


test('the recorder builds its take straight from SoA columns and saves the same ZIP as CSV input', async () => {
  const recorder = sampleRecorder();
  const csv = recorder.state.csv;
  const fromCsv = telemetryRecorderCsvAdapter.read(csv, 'take.csv');
  const direct = recorder.telemetryTake('take.csv');
  const asyncTake = await recorder.telemetryTakeAsync('take.csv');
  same(direct.columns, fromCsv.columns);
  same(asyncTake.columns, fromCsv.columns);
  const zip = await writeZipAsync(asyncTake, 3);
  const back = await readZip(zip);
  assert.equal(back.n, fromCsv.n);
  same(back.columns, fromCsv.columns);
  const v4 = await readZip(await writeZipAsync(asyncTake, 4));
  assert.equal(v4.n, fromCsv.n);
  assert.equal(String(v4.columns.info_route_track?.[0]), '4062');
});


test('analyzer builds the same View run straight from a take without CSV', () => {
  const recorder = sampleRecorder();
  const csvRun = makeRun({ id: 'a', name: 'a.csv', text: recorder.state.csv });
  const take = recorder.telemetryTake('a.csv');
  const before = plain(take.columns);
  const liveRun = makeRunFromTake({ id: 'a', name: 'a.csv', text: '' }, take);
  same(liveRun.c, csvRun.c);
  same(liveRun.info, csvRun.info);
  same(liveRun.outline, csvRun.outline);
  assert.equal(liveRun.recorded_at, csvRun.recorded_at);
  assert.equal(liveRun.n, csvRun.n);
  assert.equal(liveRun.sourceTake, take);
  same(take.columns, before, 'the live take columns stay untouched');
});

test('View take is a zero-copy canonical view with sparse info columns', async () => {
  const recorder = sampleRecorder();
  const snapshot = recorder.takeSnapshot()!;
  const view = await buildRecorderTelemetryViewAsync(snapshot, 'a.csv');
  const full = await buildRecorderTelemetryTakeAsync(snapshot, 'a.csv');
  assert.ok(view.columns.time_s instanceof Float64Array);
  assert.ok(full.columns.time_s instanceof Float64Array);
  assert.equal((view.columns.time_s as Float64Array).buffer, (full.columns.time_s as Float64Array).buffer);
  assert.equal(view.columns.info_driver.length, view.n);
  assert.equal(Object.keys(view.columns.info_driver).length, 1, 'info column stays sparse');
  assert.deepEqual(view.infoRows, [0]);

  const csvRun = makeRun({ id: 'a', name: 'a.csv', text: recorder.state.csv });
  const before = plain(view.columns);
  const liveRun = makeRunFromTake({ id: 'a', name: 'a.csv', text: '' }, view);
  const slicedRun = await makeRunFromTakeInSlices({ id: 'a', name: 'a.csv', text: '' }, view);
  same(liveRun.c, csvRun.c);
  same(slicedRun.c, csvRun.c);
  same(slicedRun.info, csvRun.info);
  same(slicedRun.outline, csvRun.outline);
  same(view.columns, before, 'the view columns stay untouched');
  assert.equal(liveRun.c.time_s, view.columns.time_s, 'unchanged dense columns stay aliased');
});
