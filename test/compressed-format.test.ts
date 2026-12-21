// Compressed telemetry format: standard ZIP with meta.json + telemetry.parquet,
// lossless round-trip of canonical columns and separate car/info metadata.
import assert from 'node:assert/strict';
import test from 'node:test';
import { unzipSync, strFromU8 } from 'fflate';
import { parquetReadObjects } from 'hyparquet';
import { isZip, readZip, writeZip } from '../src/common/telemetry/compat/compressed';
import type { CanonicalTake } from '../src/common/telemetry/compat/canonical';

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
      'info.power': [150000, '', 160000],
      'info.dyno.setup': ['circuit', '', 'drag'],
    },
  };
}

test('a compressed take is a standard ZIP with meta.json and telemetry.parquet', async () => {
  const take = sampleTake();
  const zip = writeZip(take);
  assert.equal(isZip(zip), true);
  const files = unzipSync(zip);
  assert.deepEqual(Object.keys(files).sort(), ['meta.json', 'telemetry.parquet']);
  const meta = JSON.parse(strFromU8(files['meta.json']));
  assert.equal(meta.format, 'nfsu2-telemetry');
  assert.equal(meta.version, 3);
  assert.equal(meta.syntax, 'v3-blackbox');
  assert.deepEqual(meta.meta_columns['recorded_at'], take.columns.recorded_at);
  assert.deepEqual(meta.meta_columns['info.power'], take.columns['info.power']);

  // the frame table is a real Parquet file readable by a standard parser
  const parquet = files['telemetry.parquet'];
  const ab = parquet.buffer.slice(parquet.byteOffset, parquet.byteOffset + parquet.byteLength) as ArrayBuffer;
  const rows = await parquetReadObjects({ file: ab }) as Record<string, unknown>[];
  assert.equal(rows.length, 3);
  assert.equal('recorded_at' in rows[0], false, 'metadata lives in meta.json, not the frame table');
  assert.equal('info.power' in rows[0], false, 'info block lives in meta.json, not the frame table');
  assert.equal(rows[0].speed_mps, 10);
  assert.equal(rows[0].car_model, '240SX');
});

test('a compressed take round-trips losslessly through readZip', async () => {
  const take = sampleTake();
  const back = await readZip(writeZip(take));
  assert.equal(back.n, take.n);
  for (const [name, values] of Object.entries(take.columns)) {
    assert.deepEqual(back.columns[name], values, name);
  }
});

test('analyzer-style probe detects compressed telemetry ZIP and ignores other ZIPs', async () => {
  const { readZipIfCompressed } = await import('../src/common/telemetry/compat/compressed');
  const take = sampleTake();
  const back = await readZipIfCompressed(writeZip(take));
  assert.ok(back);
  assert.equal(back.n, 3);
  assert.deepEqual(back.columns['info.power'], take.columns['info.power']);
  const { zipSync } = await import('fflate');
  const other = zipSync({ 'backup.json': new TextEncoder().encode('{}') });
  assert.equal(await readZipIfCompressed(other), null);
});
