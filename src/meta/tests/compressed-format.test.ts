// Compressed telemetry format: standard ZIP with meta.json + telemetry.parquet,
// lossless round-trip of canonical columns and separate car/info metadata.
import assert from 'node:assert/strict';
import test from 'node:test';
import { unzipSync, zipSync, strFromU8 } from 'fflate';
import { parquetReadObjects } from 'hyparquet';
import { isZip, readZip, telemetryRecorderCsvAdapter, writeZip } from '@nfsu2/common/telemetry/compat/index';
import type { CanonicalTake } from '@nfsu2/common/telemetry/compat/index';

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


function sampleTake(): CanonicalTake {
  return {
    n: 3,
    columns: {
      time_s: [0, 0.1, 0.2],
      dt_s: ['', 0.1, 0.1],
      speed_mps: [10, 11.5, 12],
      pos_x: [0, 1, 2],
      pos_y: [0, 0.5, 1],
      pos_z: [0, 0, 0],
      car_model: ['240SX', '240SX', '240SX'],
      wheel_surface_0: ['ASPHALT', 'ASPHALT', 'DIRT'],
      recorded_at: ['2026-12-21T10:00:00Z', '', ''],
      best_lap: ['30.123', '', ''],
      'info_power': [150000, '', 160000],
      'info_driver': ['Ann', '', ''],
      'info_dyno_setup': ['circuit', '', 'drag'],
    },
  };
}

test('a compressed take is a standard ZIP with meta.json and telemetry.parquet', async () => {
  const take = sampleTake();
  const zip = writeZip(take);
  assert.equal(isZip(zip), true);
  const files = unzipSync(zip);
  same(Object.keys(files).sort(), ['meta.json', 'telemetry.parquet']);
  const meta = JSON.parse(strFromU8(files['meta.json']));
  assert.equal(meta.format, 'nfsu2-telemetry');
  assert.equal(meta.version, 3);
  assert.equal(meta.syntax, 'v3-blackbox');
  same(meta.meta_columns['recorded_at'], take.columns.recorded_at);
  same(meta.meta_columns['info_power'], take.columns['info_power']);
  same(meta.meta_columns['info_driver'], take.columns['info_driver']);

  // the frame table is a real Parquet file readable by a standard parser
  const parquet = files['telemetry.parquet'];
  const ab = parquet.buffer.slice(parquet.byteOffset, parquet.byteOffset + parquet.byteLength) as ArrayBuffer;
  const rows = await parquetReadObjects({ file: ab }) as Record<string, unknown>[];
  assert.equal(rows.length, 3);
  assert.equal('recorded_at' in rows[0], false, 'metadata lives in meta.json, not the frame table');
  assert.equal('info_power' in rows[0], false, 'info block lives in meta.json, not the frame table');
  assert.equal('info_driver' in rows[0], false, 'driver name lives in meta.json, not the frame table');
  assert.equal(rows[0].speed_mps, 10);
  assert.equal(rows[0].car_model, '240SX');
});

test('a compressed take round-trips losslessly through readZip', async () => {
  const take = sampleTake();
  const back = await readZip(writeZip(take));
  assert.equal(back.n, take.n);
  for (const [name, values] of Object.entries(take.columns)) {
    same(back.columns[name], values, name);
  }
});

test('analyzer-style probe detects compressed telemetry ZIP and ignores other ZIPs', async () => {
  const { readZipIfCompressed } = await import('@nfsu2/common/telemetry/compat/index');
  const take = sampleTake();
  const back = await readZipIfCompressed(writeZip(take));
  assert.ok(back);
  assert.equal(back.n, 3);
  same(back.columns['info_power'], take.columns['info_power']);
  const { zipSync } = await import('fflate');
  const other = zipSync({ 'backup.json': new TextEncoder().encode('{}') });
  assert.equal(await readZipIfCompressed(other), null);
});


test('writeZip writes the requested format version and keeps stable v4 sector fields', async () => {
  const take = sampleTake();
  take.columns.sector_crossings = [0, 1, 1];
  take.columns.sector_ms = [0, 49900, 49900];
  const zip = writeZip(take, 4);
  const files = unzipSync(zip);
  const meta = JSON.parse(strFromU8(files['meta.json']));
  assert.equal(meta.version, 4);
  assert.equal(meta.syntax, 'v4-blackbox');
  const back = await readZip(zip);
  same(back.columns.sector_crossings, take.columns.sector_crossings);
  same(back.columns.sector_ms, take.columns.sector_ms);
  assert.throws(() => writeZip(take, 5), /unsupported compressed telemetry version/);
});


test('compressed v4 keeps the track outline in its own track.json', async () => {
  const take = sampleTake();
  take.columns['info_route_track'] = ['4062', '', ''];
  take.columns['info_route_closed'] = ['true', '', ''];
  take.columns['info_route_points'] = ['0.00 0.00 100.00 5.00', '', ''];
  take.columns['info_route_sectors'] = ['0.3333 0.6667', '', ''];
  const zip = writeZip(take, 4);
  const files = unzipSync(zip);
  same(Object.keys(files).sort(), ['meta.json', 'telemetry.parquet', 'track.json']);
  const meta = JSON.parse(strFromU8(files['meta.json']));
  assert.equal('info_route_track' in meta.meta_columns, false);
  assert.equal('info_route_points' in meta.meta_columns, false);
  const track = JSON.parse(strFromU8(files['track.json']));
  same(track, {
    track: '4062',
    closed: 'true',
    points: '0.00 0.00 100.00 5.00',
    sectors: '0.3333 0.6667',
  });
  const parquet = files['telemetry.parquet'];
  const ab = parquet.buffer.slice(parquet.byteOffset, parquet.byteOffset + parquet.byteLength) as ArrayBuffer;
  const rows = await parquetReadObjects({ file: ab }) as Record<string, unknown>[];
  assert.equal('info_route_track' in rows[0], false);
  const back = await readZip(zip);
  same(back.columns['info_route_track'], take.columns['info_route_track']);
  same(back.columns['info_route_closed'], take.columns['info_route_closed']);
  same(back.columns['info_route_points'], take.columns['info_route_points']);
  same(back.columns['info_route_sectors'], take.columns['info_route_sectors']);
});

test('stable compressed v3 still keeps route facts in meta.json and has no track.json', async () => {
  const take = sampleTake();
  take.columns['info_route_track'] = ['4062', '', ''];
  take.columns['info_route_points'] = ['0.00 0.00 100.00 5.00', '', ''];
  const zip = writeZip(take, 3);
  const files = unzipSync(zip);
  same(Object.keys(files).sort(), ['meta.json', 'telemetry.parquet']);
  const meta = JSON.parse(strFromU8(files['meta.json']));
  same(meta.meta_columns['info_route_track'], take.columns['info_route_track']);
  same(meta.meta_columns['info_route_points'], take.columns['info_route_points']);
});

test('older v4 compressed files with route columns in meta.json remain readable', async () => {
  const take = sampleTake();
  take.columns['info_route_track'] = ['4062', '', ''];
  take.columns['info_route_points'] = ['0.00 0.00 100.00 5.00', '', ''];
  const legacy = sampleTake();
  legacy.columns['info_route_track'] = take.columns['info_route_track'];
  legacy.columns['info_route_points'] = take.columns['info_route_points'];
  const legacyZip = writeZip(legacy, 3);
  const legacyFiles = unzipSync(legacyZip);
  const meta = JSON.parse(strFromU8(legacyFiles['meta.json']));
  meta.version = 4;
  meta.syntax = 'v4-blackbox';
  const rebuilt = zipSync({
    'meta.json': new TextEncoder().encode(JSON.stringify(meta)),
    'telemetry.parquet': legacyFiles['telemetry.parquet'],
  });
  const back = await readZip(rebuilt);
  same(back.columns['info_route_track'], take.columns['info_route_track']);
  same(back.columns['info_route_points'], take.columns['info_route_points']);
});

test('recorder CSV sector columns survive the v4 compressed round-trip', async () => {
  const csv = 'time_s,speed_mps,pos_x,pos_y,sector_crossings,sector_ms\n0,10,0,0,1,49900\n0.1,11,1,0,1,49900\n';
  const take = telemetryRecorderCsvAdapter.read(csv, 'take.csv');
  same(take.columns.sector_crossings, [1, 1]);
  same(take.columns.sector_ms, [49900, 49900]);
  const back = await readZip(writeZip(take, 4));
  same(back.columns.sector_crossings, [1, 1]);
  same(back.columns.sector_ms, [49900, 49900]);
});
