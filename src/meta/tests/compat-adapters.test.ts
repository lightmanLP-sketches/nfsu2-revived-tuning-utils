// Compat adapters: every version reads and writes both CSV and JSONL, and both
// official naming sets plus legacy Blackbox names are accepted in both formats.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  blackboxV4JsonlAdapter,
  detectAdapter,
  telemetryRecorderCsvAdapter,
  telemetryRecorderJsonlAdapter,
  v1BlackboxAdapter,
  v2BlackboxAdapter,
  v3BlackboxAdapter,
  type CanonicalTake,
} from '../../common/telemetry/compat';

function take(): CanonicalTake {
  return {
    n: 2,
    columns: {
      time_s: [0, 0.1],
      dt_s: ['', 0.1],
      speed_mps: [10, 11],
      pos_x: [0, 1],
      pos_y: [0, 0],
      pos_z: [0, 0],
      steer_deg: [5, 10],
      slip_deg: [2, 1],
    },
  };
}

test('Built-in site Telemetry recorder CSV and JSONL naming sets read in both formats', () => {
  const csvRecorder = [
    'time_s,speed_mps,pos_x,pos_y,pos_z,steer_deg,slip_deg',
    '0,10,0,0,0,5,2',
    '0.1,11,1,0,0,10,1',
  ].join('\n');
  const csvJsonlNames = [
    'time,speed,pos_x,pos_y,pos_z,steer_angle,slip_angle',
    '0,10,0,0,0,0.0872665,0.0349066',
    '0.1,11,1,0,0,0.1745329,0.0174533',
  ].join('\n');
  const jsonlSiteKeys = [
    JSON.stringify({ trace: 'rig-telemetry', version: 8, fields: ['time_s', 'speed_mps', 'pos_x', 'pos_y', 'pos_z'] }),
    JSON.stringify({ time_s: 0, speed_mps: 10, pos_x: 0, pos_y: 0, pos_z: 0 }),
    JSON.stringify({ time_s: 0.1, speed_mps: 11, pos_x: 1, pos_y: 0, pos_z: 0 }),
  ].join('\n');
  const jsonlRigKeys = [
    JSON.stringify({ trace: 'rig-telemetry', version: 8, fields: ['time', 'speed', 'pos', 'steer_angle', 'slip_angle'] }),
    JSON.stringify({ time: 0, speed: 10, pos: [0, 0, 0], steer_angle: 0.0872665, slip_angle: 0.0349066 }),
    JSON.stringify({ time: 0.1, speed: 11, pos: [1, 0, 0], steer_angle: 0.1745329, slip_angle: 0.0174533 }),
  ].join('\n');

  for (const [text, source] of [
    [csvRecorder, 'telemetry-recorder.csv'],
    [csvJsonlNames, 'csv-jsonl-names.csv'],
    [jsonlSiteKeys, 'jsonl-site.jsonl'],
    [jsonlRigKeys, 'jsonl-rig.jsonl'],
  ]) {
    const read = telemetryRecorderCsvAdapter.read(text, source);
    assert.equal(read.n, 2, source);
    assert.deepEqual(read.columns.time_s, [0, 0.1], source);
    assert.deepEqual(read.columns.speed_mps, [10, 11], source);
    assert.deepEqual(read.columns.pos_x, [0, 1], source);
  }
  const csvDeg = telemetryRecorderCsvAdapter.read(csvRecorder, 'telemetry-recorder.csv');
  assert.deepEqual(csvDeg.columns.steer_deg, [5, 10]);
  const jsonlDeg = telemetryRecorderCsvAdapter.read(jsonlRigKeys, 'jsonl-rig.jsonl');
  assert.ok(Math.abs((jsonlDeg.columns.steer_deg as number[])[1] - 10) < 1e-5);
});

test('every adapter writes and reads back both CSV and JSONL', () => {
  const t = take();
  for (const adapter of [telemetryRecorderCsvAdapter, telemetryRecorderJsonlAdapter, v1BlackboxAdapter, v2BlackboxAdapter, v3BlackboxAdapter]) {
    for (const encoding of ['csv', 'jsonl'] as const) {
      const text = adapter.write(t, encoding);
      const back = adapter.read(text, adapter.id + '.' + encoding);
      assert.equal(back.n, t.n, adapter.id + ' ' + encoding);
      assert.deepEqual(back.columns.time_s, t.columns.time_s, adapter.id + ' ' + encoding);
      assert.deepEqual(back.columns.speed_mps, t.columns.speed_mps, adapter.id + ' ' + encoding);
      assert.deepEqual(back.columns.pos_x, t.columns.pos_x, adapter.id + ' ' + encoding);
    }
  }
});

test('a legacy Blackbox take is read by both official sets and detected', () => {
  const csv = [
    'time,speed,pos.0,pos.1,pos.2,steerAngle,race.reverse',
    '0,10,0,0,0,0.0872665,0',
    '0.1,11,1,0,0,0.1745329,0',
  ].join('\n');
  const read = telemetryRecorderCsvAdapter.read(csv, 'blackbox.csv');
  assert.deepEqual(read.columns.pos_x, [0, 1]);
  assert.ok(Math.abs((read.columns.steer_deg as number[])[1] - 10) < 1e-5);
  assert.equal(detectAdapter(csv)?.id, 'v1-blackbox');
});

test('v3-blackbox uses site snake names plus our extras in the same style', async () => {
  const { v3BlackboxAdapter } = await import('../../common/telemetry/compat');
  const csv = [
    'time_s,speed_mps,pos_x,pos_y,track,district,laps_completed,burnout,lights,cruise_target,wheel_spin_2,race_standing_start,hydraulics_state,wheel_grip_0',
    '0,10,0,0,Olympic,City,1,0.5,2,20,15.5,1,2,1.1',
    '0.1,11,1,0,Olympic,City,1,0.6,2,20,16.5,1,2,1.2',
  ].join('\n');
  const take = v3BlackboxAdapter.read(csv, 'v3.csv');
  assert.deepEqual(take.columns.laps_completed, [1, 1]);
  assert.deepEqual(take.columns.burnout, [0.5, 0.6]);
  assert.deepEqual(take.columns.wheel_spin_2, [15.5, 16.5]);
  assert.deepEqual(take.columns.race_standing_start, [1, 1]);
  assert.deepEqual(take.columns.hydraulics_state, [2, 2]);
  assert.deepEqual(take.columns.wheel_grip_0, [1.1, 1.2]);
  const outCsv = v3BlackboxAdapter.write(take, 'csv');
  assert.match(outCsv.split('\n')[0], /time_s,speed_mps,pos_x,pos_y/);
  assert.match(outCsv.split('\n')[0], /burnout/);
  const outJsonl = v3BlackboxAdapter.write(take, 'jsonl');
  const round = v3BlackboxAdapter.read(outJsonl, 'v3.jsonl');
  assert.deepEqual(round.columns.burnout, [0.5, 0.6]);
  assert.deepEqual(round.columns.hydraulics_state, [2, 2]);
  assert.deepEqual(round.columns.wheel_grip_0, [1.1, 1.2]);
});

test('JSONL array forms and info_* columns read and round-trip', async () => {
  const { telemetryRecorderJsonlAdapter } = await import('../../common/telemetry/compat');
  const head = JSON.stringify({
    trace: 'rig-telemetry',
    version: 9,
    fields: ['time', 'speed', 'pos', 'ang_vel', 'wheel_slip_long', 'brake_temp', 'info_power'],
  });
  const sample = (i: number) =>
    JSON.stringify({
      time: i * 0.1,
      speed: 10 + i,
      pos: [i, 0, 0],
      ang_vel: [0.1, 0.2, 0.3],
      wheel_slip_long: [1, 2, 3, 4],
      brake_temp: [100, 110, 120, 130],
      'info_power': i === 0 ? 150000 : '',
    });
  const text = [head, sample(0), sample(1)].join('\n') + '\n';
  const take = telemetryRecorderJsonlAdapter.read(text, 'arrays.jsonl');
  assert.deepEqual(take.columns.ang_vel_x, [0.1, 0.1]);
  assert.deepEqual(take.columns.wheel_slip_long_3, [4, 4]);
  assert.deepEqual(take.columns.brake_temp_rr, [130, 130]);
  assert.deepEqual(take.columns['info_power'], [150000, '']);
  const out = blackboxV4JsonlAdapter.write(take, 'jsonl');
  const header = JSON.parse(out.split('\n')[0]);
  assert.equal(header.version, 4);
  assert.equal(header.temporary, undefined);
  assert.equal(header.syntax, 'v4-blackbox');
  const back = telemetryRecorderJsonlAdapter.read(out, 'arrays-out.jsonl');
  assert.deepEqual(back.columns['info_power'], [150000, '']);
  assert.deepEqual(back.columns.wheel_slip_long_2, [3, 3]);
});

test('legacy dotted info columns normalize to snake_case in both containers (REG-0063)', () => {
  const csv = [
    'time_s,speed_mps,pos_x,pos_y,pos_z,info.power,info.gearRatios.0,info.dyno.sliders.frontSprings',
    '0,10,0,0,0,150000,3.2,-0.54',
    '0.1,11,1,0,0,,,,',
  ].join('\n');
  const fromCsv = telemetryRecorderCsvAdapter.read(csv, 'legacy.csv');
  assert.deepEqual(fromCsv.columns.info_power, [150000, '']);
  assert.deepEqual(fromCsv.columns.info_gear_ratios_0, [3.2, '']);
  assert.deepEqual(fromCsv.columns.info_dyno_sliders_front_springs, [-0.54, '']);
  const jsonl = [
    JSON.stringify({ trace: 'rig-telemetry', version: 8, fields: ['time_s', 'speed_mps', 'pos_x', 'pos_y', 'pos_z', 'info.power', 'info.dyno.setup'] }),
    JSON.stringify({ time_s: 0, speed_mps: 10, pos_x: 0, pos_y: 0, pos_z: 0, 'info.power': 150000, 'info.dyno.setup': 'circuit' }),
    JSON.stringify({ time_s: 0.1, speed_mps: 11, pos_x: 1, pos_y: 0, pos_z: 0 }),
  ].join('\n');
  const fromJsonl = telemetryRecorderJsonlAdapter.read(jsonl, 'legacy.jsonl');
  assert.deepEqual(fromJsonl.columns.info_power, [150000, '']);
  assert.deepEqual(fromJsonl.columns.info_dyno_setup, ['circuit', '']);
});

test('stable v4 JSONL identifies itself, while built-in site Telemetry recorder JSONL stays locked v7', () => {
  const sample = take();
  sample.columns.sector_crossings = [0, 1];
  sample.columns.sector_ms = [0, 49900];
  const site = telemetryRecorderJsonlAdapter.write(sample, 'jsonl');
  const siteHeader = JSON.parse(site.split('\n')[0]);
  assert.equal(siteHeader.version, 7);
  assert.equal(siteHeader.temporary, undefined);
  assert.equal(siteHeader.fields.includes('sector_crossings'), false);
  const ours = blackboxV4JsonlAdapter.write(sample, 'jsonl');
  const ourHeader = JSON.parse(ours.split('\n')[0]);
  assert.equal(ourHeader.version, 4);
  assert.equal(ourHeader.syntax, 'v4-blackbox');
  assert.equal(ourHeader.temporary, undefined);
  assert.equal(ourHeader.fields.includes('sector_crossings'), true);
  assert.equal(telemetryRecorderJsonlAdapter.detect(ours), false);
  assert.equal(blackboxV4JsonlAdapter.detect(ours), true);
});

test('analyzer reads JSONL carInfo header and newer array fields', async () => {
  const { parse } = await import('../../analyzer/parse');
  const head = JSON.stringify({
    trace: 'rig-telemetry',
    version: 9,
    fields: ['time', 'speed', 'pos'],
    carInfo: { carModel: 'COROLLA', drivetrain: 'FWD', rearShare: 0.2, power: 150000, gearRatios: [3, 2], dyno: { setup: 'circuit', custom: true } },
  });
  const text = [
    head,
    JSON.stringify({ time: 0, speed: 10, pos: [0, 0, 0] }),
    JSON.stringify({ time: 0.1, speed: 11, pos: [1, 0, 0] }),
  ].join('\n') + '\n';
  const c = parse(text, 'carinfo_jsonl');
  assert.equal(c['info_power'][0], 150000);
  assert.equal(c['info_power'][1], '');
  assert.equal(c['info_drivetrain'][0], 'FWD');
  assert.equal(c['info_gear_ratios_0'][0], 3);
  assert.equal(c['info_dyno_setup'][0], 'circuit');
  assert.equal(c['info_dyno_custom'][0], 'true');
});


test('v4 JSONL pipeline preserves v4 race facts, sectors and metadata', async () => {
  const { blackboxV4JsonlAdapter, telemetryPipelines } = await import('../../common/telemetry/compat');
  const sample = take();
  Object.assign(sample.columns, {
    race_laps: [3, 3],
    race_position: [2, 1],
    race_route_key: ['city:track:f', 'city:track:f'],
    race_standing_start: [1, 1],
    race_lap_valid: [1, 0],
    race_aborted: [0, 0],
    race_gap_ahead_ms: [120, 90],
    race_gap_behind_ms: [300, 310],
    sector_crossings: [0, 1],
    sector_lap: [0, 1],
    sector_n: [0, 1],
    sector_count: [3, 3],
    sector_ms: [0, 49900],
    sector_pb: [0, 1],
    sector_valid: [1, 1],
    recorded_at: ['2026-01-01T00:00:00Z', ''],
    best_lap: [42.5, 42.5],
  });
  const text = blackboxV4JsonlAdapter.write(sample, 'jsonl');
  const header = JSON.parse(text.split('\n')[0]);
  for (const field of ['race_laps', 'race_position', 'race_route_key', 'race_standing_start', 'race_lap_valid', 'race_aborted', 'race_gap_ahead_ms', 'race_gap_behind_ms', 'recorded_at', 'best_lap', 'sector_crossings']) {
    assert.ok(header.fields.includes(field), field);
  }
  const pipeline = telemetryPipelines.detect(text);
  assert.ok(pipeline);
  assert.equal(pipeline.descriptor.id, 'v4-blackbox-jsonl');
  const back = await pipeline.read(text, 'v4.jsonl');
  assert.deepEqual(back.columns.race_laps, [3, 3]);
  assert.deepEqual(back.columns.race_position, [2, 1]);
  assert.deepEqual(back.columns.race_route_key, ['city:track:f', 'city:track:f']);
  assert.deepEqual(back.columns.race_standing_start, [1, 1]);
  assert.deepEqual(back.columns.race_lap_valid, [1, 0]);
  assert.deepEqual(back.columns.race_aborted, [0, 0]);
  assert.deepEqual(back.columns.race_gap_ahead_ms, [120, 90]);
  assert.deepEqual(back.columns.race_gap_behind_ms, [300, 310]);
  assert.deepEqual(back.columns.sector_crossings, [0, 1]);
  assert.deepEqual(back.columns.recorded_at, ['2026-01-01T00:00:00Z', '']);
  assert.deepEqual(back.columns.best_lap, [42.5, 42.5]);
});

test('converter detects both v4 ZIP and v4 JSONL inputs', async () => {
  const converter = (await import('node:fs')).readFileSync('src/converter/converter.ts', 'utf8');
  assert.match(converter, /compressedV4BlackboxZipPipeline/);
  assert.match(converter, /compressedV4BlackboxZipPipeline\.detect\(buffer\)/);
  assert.doesNotMatch(converter, /const pipeline = compressedV3BlackboxZipPipeline;/);
});

test('converter page selects container and format independently from the pipeline registry', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync('src/converter/index.html', 'utf8');
  assert.match(html, /<select id="container"><\/select>/);
  assert.match(html, /<select id="format"><\/select>/);
  assert.doesNotMatch(html, /id="target"/);
  const { telemetryPipelines } = await import('../../common/telemetry/compat');
  const { ExportCatalog } = await import('../../converter/ExportCatalog');
  const catalog = new ExportCatalog(telemetryPipelines.pipelines);
  assert.deepEqual(catalog.containers().sort(), [...new Set(telemetryPipelines.pipelines.map((pipeline) => pipeline.descriptor.container))].sort());
  const csvFormats = catalog.formatOptions('csv').map((option) => option.key);
  for (const key of ['v1-blackbox@1', 'v2-blackbox@2', 'v3-blackbox@3', 'v4-blackbox@4', 'site-telemetry-recorder-csv@1', 'site-lap-recorder-csv@1']) {
    assert.ok(csvFormats.includes(key), key);
  }
  const jsonlFormats = catalog.formatOptions('jsonl').map((option) => option.key);
  for (const key of ['v4-blackbox@4', 'site-telemetry-recorder-jsonl@7', 'site-telemetry-recorder-jsonl@8', 'site-telemetry-recorder-jsonl@9', 'site-telemetry-recorder-jsonl@10', 'site-telemetry-recorder-jsonl@11']) {
    assert.ok(jsonlFormats.includes(key), key);
  }
  const zipFormats = catalog.formatOptions('zip').map((option) => option.key);
  assert.deepEqual(zipFormats.sort(), ['nfsu2-telemetry@3', 'nfsu2-telemetry@4']);
  for (const option of catalog.formatOptions('csv')) {
    assert.ok(catalog.find('csv', option.key), option.key);
  }
  assert.match(readFileSync('src/converter/converter.ts', 'utf8'), /telemetryPipelines\.pipelines/);
});


test('analyzer reads v4 JSONL sector columns', async () => {
  const { parse } = await import('../../analyzer/parse');
  const sample = take();
  sample.columns.sector_crossings = [0, 1];
  sample.columns.sector_ms = [0, 49900];
  const text = blackboxV4JsonlAdapter.write(sample, 'jsonl');
  const c = parse(text, 'v4.jsonl');
  assert.deepEqual(c.sector_crossings, [0, 1]);
  assert.deepEqual(c.sector_ms, [0, 49900]);
});
