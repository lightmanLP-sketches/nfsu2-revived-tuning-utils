// Cooperative export: CSV, JSONL and compressed ZIP+Parquet must match their
// synchronous outputs while yielding to the event loop between work slices.
import assert from 'node:assert/strict';
import test from 'node:test';
import { strFromU8, unzipSync } from 'fflate';
import {
  CooperativeWork,
  readZip,
  siteCsvAdapter,
  siteJsonlAdapter,
  writeZip,
  writeZipAsync,
  type CanonicalTake,
} from '../../common/telemetry/compat';

function sampleTake(rows = 4): CanonicalTake {
  const columns: CanonicalTake['columns'] = {
    time_s: [], speed_mps: [], pos_x: [], pos_y: [], dt_s: [],
    car_model: [], wheel_surface_0: [], recorded_at: [], best_lap: [],
    'info.power': [], 'info.driver': [], 'info.dyno_setup': [],
  };
  for (let index = 0; index < rows; index++) {
    columns.time_s.push(index / 10);
    columns.speed_mps.push(10 + index * 0.5);
    columns.pos_x.push(index);
    columns.pos_y.push(index / 2);
    columns.dt_s.push(index === 0 ? '' : 0.1);
    columns.car_model.push(index % 2 ? '240SX' : 'Skyline, R34');
    columns.wheel_surface_0.push(index % 3 ? 'ASPHALT' : 'DIRT');
    columns.recorded_at.push(index === 0 ? '2026-12-21T10:00:00Z' : '');
    columns.best_lap.push(index === 0 ? '30.123' : '');
    columns['info.power'].push(index === 0 ? 150000 : '');
    columns['info.driver'].push(index === 0 ? 'Ann' : '');
    columns['info.dyno_setup'].push(index === 0 ? 'circuit' : '');
  }
  return { n: rows, columns };
}

test('async CSV write and read match the synchronous path', async () => {
  const take = sampleTake();
  const csv = siteCsvAdapter.write(take, 'csv');
  assert.equal(await siteCsvAdapter.writeAsync(take, 'csv', new CooperativeWork({ budgetMs: 0 })), csv);
  const syncRead = siteCsvAdapter.read(csv, 'take.csv');
  const asyncRead = await siteCsvAdapter.readAsync(csv, 'take.csv', new CooperativeWork({ budgetMs: 0 }));
  assert.equal(asyncRead.n, syncRead.n);
  assert.deepEqual(asyncRead.columns, syncRead.columns);
});

test('async JSONL write matches the synchronous path', async () => {
  const take = sampleTake();
  const jsonl = siteJsonlAdapter.write(take, 'jsonl');
  const asyncJsonl = await siteJsonlAdapter.writeAsync(take, 'jsonl', new CooperativeWork({ budgetMs: 0 }));
  assert.equal(asyncJsonl, jsonl);
});

test('async compressed ZIP matches sync entries and round-trips', async () => {
  const take = sampleTake(6);
  const syncZip = writeZip(take);
  const asyncZip = await writeZipAsync(take, new CooperativeWork({ budgetMs: 0 }));
  const syncFiles = unzipSync(syncZip);
  const asyncFiles = unzipSync(asyncZip);
  assert.deepEqual(Object.keys(asyncFiles).sort(), Object.keys(syncFiles).sort());
  for (const name of Object.keys(syncFiles)) {
    if (name.endsWith('.parquet')) continue;
    assert.equal(strFromU8(asyncFiles[name]), strFromU8(syncFiles[name]), name);
  }
  const back = await readZip(asyncZip);
  assert.equal(back.n, take.n);
  for (const [name, values] of Object.entries(take.columns)) {
    assert.deepEqual(back.columns[name], values, name);
  }
});

test('async compressed write yields to the event loop on large takes', async () => {
  const rows = 2000;
  const columns: CanonicalTake['columns'] = {
    time_s: [], speed_mps: [], pos_x: [], pos_y: [],
  };
  for (let index = 0; index < rows; index++) {
    columns.time_s.push(index / 60);
    columns.speed_mps.push(20 + Math.sin(index / 10));
    columns.pos_x.push(index * 0.1);
    columns.pos_y.push(index * 0.05);
  }
  for (let channel = 0; channel < 30; channel++) {
    columns['channel_' + channel] = Array.from({ length: rows }, (_, index) => (index + channel) * 0.25);
  }
  let heartbeats = 0;
  const timer = setInterval(() => { heartbeats++; }, 0);
  try {
    const zip = await writeZipAsync(
      { n: rows, columns },
      new CooperativeWork({ budgetMs: 0 }),
    );
    assert.ok(zip.byteLength > 0);
    assert.ok(heartbeats > 0, 'the event loop must keep running during export');
  } finally {
    clearInterval(timer);
  }
});
