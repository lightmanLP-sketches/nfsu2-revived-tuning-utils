// Cooperative export: CSV, JSONL and compressed ZIP+Parquet must match their
// synchronous outputs while yielding to the event loop between work slices.
import assert from 'node:assert/strict';
import test from 'node:test';
import { unzipSync, strFromU8 } from 'fflate';
import {
  blackboxV4JsonlAdapter,
  CooperativeWork,
  readZip,
  telemetryRecorderCsvAdapter,
  writeZip,
  writeZipAsync,
  type CanonicalTake,
} from '@nfsu2/common/telemetry/compat/index';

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


function sampleTake(rows = 4): CanonicalTake {
  const columns: CanonicalTake['columns'] = {
    time_s: [], speed_mps: [], pos_x: [], pos_y: [], dt_s: [],
    car_model: [], wheel_surface_0: [], recorded_at: [], best_lap: [],
    info_power: [], info_driver: [], info_dyno_setup: [],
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
    columns.info_power.push(index === 0 ? 150000 : '');
    columns.info_driver.push(index === 0 ? 'Ann' : '');
    columns.info_dyno_setup.push(index === 0 ? 'circuit' : '');
  }
  return { n: rows, columns };
}

test('async CSV write and read match the synchronous path', async () => {
  const take = sampleTake();
  const csv = telemetryRecorderCsvAdapter.write(take, 'csv');
  assert.equal(await telemetryRecorderCsvAdapter.writeAsync(take, 'csv', new CooperativeWork({ budgetMs: 0 })), csv);
  const syncRead = telemetryRecorderCsvAdapter.read(csv, 'take.csv');
  const asyncRead = await telemetryRecorderCsvAdapter.readAsync(csv, 'take.csv', new CooperativeWork({ budgetMs: 0 }));
  assert.equal(asyncRead.n, syncRead.n);
  same(asyncRead.columns, syncRead.columns);
});

test('cooperative work yields through animation frames in a visible browser', async () => {
  const globals = globalThis as Record<string, unknown>;
  const previous = globals.requestAnimationFrame;
  let frames = 0;
  globals.requestAnimationFrame = ((callback: (now: number) => void) => {
    frames++;
    setTimeout(() => callback(0), 0);
    return frames;
  }) as typeof requestAnimationFrame;
  try {
    await new CooperativeWork({ budgetMs: 0 }).checkpoint(true);
    assert.ok(frames > 0, 'the export must hand the frame back to the browser');
  } finally {
    if (previous === undefined) delete globals.requestAnimationFrame;
    else globals.requestAnimationFrame = previous;
  }
});

test('async JSONL write matches the synchronous path', async () => {
  const take = sampleTake();
  const jsonl = blackboxV4JsonlAdapter.write(take, 'jsonl');
  const asyncJsonl = await blackboxV4JsonlAdapter.writeAsync(take, 'jsonl', new CooperativeWork({ budgetMs: 0 }));
  assert.equal(asyncJsonl, jsonl);
});

test('async compressed ZIP matches v3/v4 entries and round-trips', async () => {
  const take = sampleTake(6);
  take.columns.sector_crossings = [0, 1, 1, 1, 1, 1];
  take.columns.sector_ms = [0, 49900, 49900, 49900, 49900, 49900];
  take.columns['info_route_track'] = ['4062', '', '', '', '', ''];
  take.columns['info_route_closed'] = ['true', '', '', '', '', ''];
  take.columns['info_route_points'] = ['0.00 0.00 100.00 5.00', '', '', '', '', ''];
  take.columns['info_route_sectors'] = ['0.3333 0.6667', '', '', '', '', ''];

  for (const version of [3, 4]) {
    const syncZip = writeZip(take, version);
    const asyncZip = await writeZipAsync(take, version, new CooperativeWork({ budgetMs: 0 }));
    const syncFiles = unzipSync(syncZip);
    const asyncFiles = unzipSync(asyncZip);
    same(Object.keys(asyncFiles).sort(), Object.keys(syncFiles).sort());
    for (const name of Object.keys(syncFiles)) {
      if (name.endsWith('.parquet')) continue;
      assert.equal(strFromU8(asyncFiles[name]), strFromU8(syncFiles[name]), name);
    }
    const back = await readZip(asyncZip);
    assert.equal(back.n, take.n);
    for (const [name, values] of Object.entries(take.columns)) {
      same(back.columns[name], values, name);
    }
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
      4,
      new CooperativeWork({ budgetMs: 0 }),
    );
    assert.ok(zip.byteLength > 0);
    assert.ok(heartbeats > 0, 'the event loop must keep running during export');
  } finally {
    clearInterval(timer);
  }
});
