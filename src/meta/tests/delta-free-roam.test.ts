// Delta times in free roam: fixed gates across Bayview's streets, a time per stretch between two of
// them, and a delta that is right to the hundredth on a real drive (dataset/tests/telemetry.csv).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DeltaLapStore } from '@nfsu2/delta/DeltaLapStore';
import { DeltaTracker } from '@nfsu2/delta/DeltaTracker';
import { readCarMessage } from '@nfsu2/delta/DeltaMessage';
import { RoamGates, gatesOf } from '@nfsu2/delta/roam/RoamGates';
import { ROAM_CITIES } from '@nfsu2/delta/roam/gates-data';
import { ROAM_RECORD_PREFIX, type RoamDrive, RoamStore, isStretch } from '@nfsu2/delta/roam/RoamStore';
import { RoamTracker } from '@nfsu2/delta/roam/RoamTracker';
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import type { DeltaTarget } from '@nfsu2/delta/DeltaTypes';

interface Step { time: number; x: number; y: number; z: number; speed: number }

const DRIVE: Step[] = (() => {
  const [head, ...rows] = readFileSync('dataset/tests/telemetry.csv', 'utf8').split(/\r?\n/).filter((line) => line && !line.startsWith('#'));
  const names = head.split(',');
  const [time, x, y, z, speed] = ['time_s', 'pos_x', 'pos_y', 'pos_z', 'speed_mps'].map((name) => names.indexOf(name));
  const began = Number(rows[0].split(',')[time]);
  return rows.map((row) => row.split(',')).map((cells) => ({ time: +cells[time] - began, x: +cells[x], y: +cells[y], z: +cells[z], speed: +cells[speed] }));
})();

const message = (step: Step, more: Record<string, unknown> = {}) => ({
  nfsu2: 'car', carKey: 'miata', carModel: 'Mazda Miata MX5', map: 'bayview', track: '4000',
  time: step.time, pos: [step.x, step.y, step.z], speed: step.speed, race: { kind: 'none', name: '' }, state: { driving: true, roam: true }, ...more,
});

/** Drives a way at a share of its times, beginning at `from` seconds. */
function drive(tracker: RoamTracker, way: Step[], from: number, share = 1, seen?: (state: DeltaState, step: Step) => void): void {
  for (const step of way) {
    const car = readCarMessage(message({ ...step, time: from + step.time * share, speed: step.speed / share }));
    assert.ok(car);
    tracker.handle(car);
    seen?.(tracker.read(), step);
  }
}

const roaming = (mode: DeltaTarget['mode'] = 'best') => {
  const store = new RoamStore(false);
  return { store, tracker: new RoamTracker(store, () => ({ mode, pick: '' })) };
};
const last = (list: DeltaState[]): DeltaState => list[list.length - 1];

test('the gates are fixed: whole numbers in one order, every name once, and none meets another on its level', () => {
  assert.deepEqual(ROAM_CITIES.map(({ city, track }) => [city, track]), [['bayview', 4000], ['ug1', 5002], ['rockport', 6001], ['palmont', 7001]]);
  for (const { city, gates: numbers } of ROAM_CITIES) {
    assert.equal(numbers.length % 5, 0);
    assert.ok(numbers.length > 90 * 5 && numbers.every(Number.isInteger), city);
    const gates = Array.from({ length: numbers.length / 5 }, (_, i) => numbers.slice(i * 5, i * 5 + 5));
    assert.equal(new Set(gates.map(([x1, y1, x2, y2]) => Math.round((x1 + x2) / 2) + ',' + Math.round((y1 + y2) / 2))).size, gates.length);
    const sorted = [...gates].sort((a, b) => a.reduce((order, value, i) => order || value - b[i], 0));
    assert.deepEqual(gates, sorted);
    for (const [x1, y1, x2, y2, z] of gates) {
      const others = new RoamGates(gates.filter((other) => other[0] !== x1 || other[1] !== y1).flat());
      const met = others.crossed({ x: x1, y: y1, z }, { x: x2, y: y2, z });
      assert.equal(met, null, `${city} ${x1},${y1} meets ${met?.key}`);
    }
  }
});

test('gates of different cities never share a name, and Bayview\'s keep the ones their times are saved under', () => {
  const nameOf = (city: string, track: number): string => {
    const [x1, y1, x2, y2, z] = ROAM_CITIES.find((each) => each.city === city)?.gates ?? [];
    const [x, y] = [(x1 + x2) / 2, (y1 + y2) / 2];
    const [sideX, sideY] = [(y2 - y1) / 10, (x1 - x2) / 10];
    return gatesOf(city, track)?.crossed({ x: x - sideX, y: y - sideY, z }, { x: x + sideX, y: y + sideY, z })?.key ?? 'none';
  };
  assert.match(nameOf('bayview', 4000), /^-?\d+,-?\d+[+-]$/);
  for (const [city, track] of [['ug1', 5002], ['rockport', 6001], ['palmont', 7001]] as const) {
    assert.match(nameOf(city, track), new RegExp('^' + city + ':-?\\d+,-?\\d+[+-]$'));
    const from = nameOf(city, track);
    const way = { time: 9, length: 300, when: 1, points: [[0, 0, 0], [1, 1, 9]] };
    assert.ok(isStretch({ car: 'miata', model: '', from, to: from.replace('+', '-'), best: way, newest: way }), 'and it is kept');
  }
});

test('a gate counts once, says which way it was crossed, and only on its own level', () => {
  const gates = new RoamGates([0, 0, 0, 20, 5]);
  const [west, on, east] = [{ x: -3, y: 10, z: 5 }, { x: 0, y: 10, z: 5 }, { x: 3, y: 10, z: 5 }];
  assert.deepEqual(gates.crossed(west, east), { key: '0,10+', gate: '0,10', share: 0.5 });
  assert.deepEqual(gates.crossed(east, west), { key: '0,10-', gate: '0,10', share: 0.5 });
  assert.equal([gates.crossed(west, on), gates.crossed(on, east)].filter(Boolean).length, 1, 'stopping on the line is one crossing');
  assert.equal(gates.crossed({ ...west, y: 21 }, { ...east, y: 21 }), null, 'past its end');
  assert.equal(gates.crossed({ ...west, z: 12 }, { ...east, z: 12 }), null, 'on the bridge above');
});

test('only the cities\' own streets have gates', () => {
  assert.ok(gatesOf('bayview', '4000'));
  assert.ok(gatesOf(undefined, 4000), 'a feed that does not name the city');
  assert.equal(gatesOf('bayview', '4705'), null, 'a race track driven in free roam');
  assert.equal(gatesOf('rockport', '2000'), null, 'the other game the site has, with a Rockport of its own');
  assert.equal(gatesOf('rockport', '4000'), null, 'names that do not go together');
  assert.equal(gatesOf(undefined, undefined), null);
});

test('a real drive over again: level when driven alike, and ahead by exactly what it is quicker', () => {
  const { store, tracker } = roaming();
  const first: DeltaState[] = [];
  drive(tracker, DRIVE, 0, 1, (state) => first.push(state));
  assert.ok(first.every(({ status }) => status === 'roam' || status === 'learning'), 'nothing to compare with yet');
  const { stretches } = store.summary();
  assert.ok(stretches === 3, stretches + ' stretches');

  const alike: number[] = [];
  drive(tracker, DRIVE, 1000, 1, ({ status, delta }) => { if (status === 'ok') alike.push(Math.abs(delta ?? NaN)); });
  assert.ok(alike.length > 500);
  // the recording's own unevenness: some of its places are a frame or two older than their time
  assert.ok(Math.max(...alike) < 0.05, 'off by ' + Math.max(...alike));
  assert.equal(store.summary().stretches, stretches, 'the same gates again');

  const whole = store.backup().reduce((sum, { best }) => sum + best.time, 0);
  let end: DeltaState | null = null;
  let worst = 0;
  let before = 0;
  drive(tracker, DRIVE, 2000, 0.95, (state) => {
    if (state.status !== 'ok') return;
    worst = Math.max(worst, (state.delta ?? 0) - before);
    before = state.delta ?? 0;
    end = state;
  });
  assert.ok(worst < 0.05, 'the lead only grows; it fell back by ' + worst);
  const split = (end as DeltaState | null)?.stretch?.split;
  assert.ok(split?.isBest);
  assert.ok(Math.abs(store.backup().reduce((sum, { best }) => sum + best.time, 0) - whole * 0.95) < 0.02);
});

test('another car has times of its own, and against the newest means the drive before', () => {
  const { store, tracker } = roaming('newest');
  drive(tracker, DRIVE, 0, 1);
  drive(tracker, DRIVE, 1000, 1.2);
  const seen: DeltaState[] = [];
  drive(tracker, DRIVE, 2000, 1.1, (state) => { if (state.status === 'ok') seen.push(state); });
  assert.equal(last(seen).tag, 'newest');
  assert.ok((last(seen).delta ?? 0) < -1, 'quicker than the drive before');
  assert.equal(last(seen).stretch?.split?.isBest, false, 'and still no best');
  assert.equal(store.from('240sx', store.backup()[0].from).length, 0);
});

test('which way a crossing is left shows on the way: the drive that went there is taken', () => {
  const store = new RoamStore(false);
  const tracker = new RoamTracker(store, () => ({ mode: 'best', pick: '' }));
  drive(tracker, DRIVE, 0);
  const [stretch] = store.backup();
  // the same beginning, then off to the side by 200 m
  const half = Math.floor(stretch.best.points.length / 2);
  const points = stretch.best.points.map(([x, y, time], i): [number, number, number] => i < half ? [x, y, time] : [x + (i - half) * 8, y + (i - half) * 8, time]);
  store.keep(stretch.car, '', stretch.from, '9999,9999+', { ...stretch.best, when: Date.now() + 1000, points });
  const gaps: number[] = [];
  drive(tracker, DRIVE, 1000, 1, ({ status, delta }) => { if (status === 'ok') gaps.push(Math.abs(delta ?? NaN)); });
  assert.ok(Math.max(...gaps) < 1, 'off by ' + Math.max(...gaps));
  assert.ok(gaps[gaps.length - 1] < 0.05);
});

test('a stop, a reset, another car, a pause and a race', () => {
  const { store, tracker } = roaming();
  drive(tracker, DRIVE, 0);
  const middle = DRIVE.findIndex(({ time }) => time > DRIVE[DRIVE.length - 1].time * 0.6);
  const way = DRIVE.slice(0, middle);
  const at = way[way.length - 1];
  const say = (step: Partial<Step>, more: Record<string, unknown> = {}) => {
    const car = readCarMessage(message({ ...at, time: 1000 + at.time, ...step }, more));
    assert.ok(car);
    tracker.handle(car);
    return tracker.read().status;
  };
  drive(tracker, way, 1000);
  assert.equal(tracker.read().status, 'ok');
  assert.equal(say({ time: 1000 + at.time + 1, speed: 0 }), 'ok', 'a second against a wall is part of the run');
  assert.equal(say({ time: 1000 + at.time + 5, speed: 0 }), 'roam', 'a stop is its end');
  drive(tracker, way, 2000);
  assert.equal(say({ time: 2000 + at.time + 0.1, x: at.x + 200 }), 'roam', 'a reset');
  drive(tracker, way, 3000);
  assert.equal(say({ time: 3000 + at.time + 0.1 }, { carKey: '240sx' }), 'roam', 'another car');
  drive(tracker, way, 4000);
  assert.equal(say({ time: 4000 + at.time, x: 0, y: 0 }, { state: { paused: true, roam: true } }), 'ok', 'a pause');
  tracker.setOn(false);
  assert.deepEqual(tracker.read(), { status: 'roam', stretch: { note: 'off', split: null } });
  const { stretches } = store.summary();
  drive(tracker, way, 5000);
  assert.equal(store.summary().stretches, stretches, 'nothing is timed while it is off');
});

test('the delta is one: races are the lap\'s, free roam the stretch\'s, and a race ends a run', () => {
  const tracker = new DeltaTracker(new DeltaLapStore());
  const feed = (from: number, more: Record<string, unknown> = {}) => DRIVE.forEach((step) => tracker.handleCarMessage(message({ ...step, time: from + step.time }, more)));
  feed(0);
  feed(1000);
  const roam = tracker.readState();
  assert.ok(roam.roam);
  assert.ok(tracker.roamStore.summary().stretches === 3);
  const kept = JSON.stringify(tracker.roamStore.backup());
  feed(2000, { race: { kind: 'sprint', name: 'Somewhere', lap: 1, laps: 1 }, state: { driving: true } });
  assert.equal(tracker.readState().stretch, undefined);
  assert.equal(JSON.stringify(tracker.roamStore.backup()), kept, 'a race over the same streets is no free roam');
});

test('kept in the storage, read back, and a damaged record costs only itself', async () => {
  const stored = new Map<string, string>();
  await settingsStorage.open([], {
    load: async (keys) => Object.fromEntries(keys.flatMap((key) => stored.has(key) ? [[key, stored.get(key) ?? '']] : [])),
    loadAll: async (prefix) => Object.fromEntries([...stored].filter(([key]) => key.startsWith(prefix))),
    write: async (key, value) => { if (value === null) stored.delete(key); else stored.set(key, value); },
    watch: () => {},
  }, null);
  try {
    const way = (time: number, when: number, length = 300): RoamDrive => ({ time, length, when, points: [[0, 0, 0], [300, 0, time]] });
    const store = new RoamStore(true);
    assert.equal(store.keep('miata', 'MX5', '0,0+', '300,0+', way(9, 1)), true);
    assert.equal(store.keep('miata', 'MX5', '0,0+', '300,0+', way(10, 2)), false);
    assert.equal(store.keep('miata', 'MX5', '0,0+', '300,0+', way(60, 3, 900)), false);
    assert.deepEqual([store.find('miata', '0,0+', '300,0+')?.best.time, store.find('miata', '0,0+', '300,0+')?.newest.time], [9, 10], 'a detour is not the newest drive');
    await new Promise((resolve) => setTimeout(resolve, 20));
    await settingsStorage.settled();
    assert.equal(stored.size, 1);
    stored.set(ROAM_RECORD_PREFIX + 'broken', '{"car":');
    stored.set(ROAM_RECORD_PREFIX + 'odd', '{"car":"miata"}');

    const again = new RoamStore(true);
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(again.summary().stretches, 1);
    const backup = JSON.parse(JSON.stringify(again.backup()));
    again.clear();
    await settingsStorage.settled();
    assert.deepEqual([again.summary().stretches, stored.size], [0, 0]);
    assert.equal(again.restore([...backup, { car: 'x' }, null]), 1);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await settingsStorage.settled();
    assert.equal(again.restore(backup), 0, 'twice adds nothing');
    assert.equal(again.restore(undefined), 0, 'a backup from before free roam was timed');

    const session = new RoamStore(false);
    session.keep('miata', 'MX5', '0,0+', '900,0+', way(20, 5));
    await settingsStorage.settled();
    assert.equal(stored.size, 1, 'nothing is written while saving is off');
  } finally {
    await settingsStorage.open([], null, null);
  }
});

test('what is not a stretch is not taken', () => {
  const good = { car: 'miata', model: '', from: '0,0+', to: '-300,12-', best: { time: 9, length: 300, when: 1, points: [[0, 0, 0], [1, 1, 9]] }, newest: { time: 9, length: 300, when: 1, points: [[0, 0, 0], [1, 1, 9]] } };
  assert.ok(isStretch(good));
  for (const bad of [{ from: '<b>' }, { to: 5 }, { car: 'x'.repeat(200) }, { best: { ...good.best, time: 0 } }, { newest: { ...good.newest, points: [[0, 0, 0], ['1', 1, 9]] } }]) assert.ok(!isStretch({ ...good, ...bad }), JSON.stringify(bad));
});

test('free roam records are written in idle time, not synchronously on the finish path', async () => {
  const stored = new Map<string, string>();
  let writes = 0;
  await settingsStorage.open([], {
    load: async (keys) => Object.fromEntries(keys.flatMap((key) => stored.has(key) ? [[key, stored.get(key) ?? '']] : [])),
    loadAll: async (prefix) => Object.fromEntries([...stored].filter(([key]) => key.startsWith(prefix))),
    write: async (key, value) => {
      writes++;
      if (value === null) stored.delete(key);
      else stored.set(key, value);
    },
    watch: () => {},
  }, null);
  const callbacks: Array<() => void> = [];
  const previousIdle = (globalThis as any).requestIdleCallback;
  (globalThis as any).requestIdleCallback = (callback: () => void) => { callbacks.push(callback); return callbacks.length; };
  try {
    const store = new RoamStore(true);
    store.keep('miata', 'MX5', '0,0+', '300,0+', { time: 9, length: 300, when: 1, points: [[0, 0, 0], [300, 0, 9]] });
    assert.equal(writes, 0, 'nothing is serialized or written while finishing a stretch');
    assert.equal(callbacks.length, 1, 'one idle flush is scheduled');
    callbacks.shift()!();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await settingsStorage.settled();
    assert.equal(writes, 1, 'the record lands once the page is idle');
    assert.equal(stored.size, 1);
  } finally {
    if (previousIdle === undefined) delete (globalThis as any).requestIdleCallback;
    else (globalThis as any).requestIdleCallback = previousIdle;
    await settingsStorage.open([], null, null);
  }
});
