// Laps and canyon drives in free roam (ISSUE-0021, ISSUE-0028): loops through the real gates, and
// 28 real drives of Deadfall Junction (dataset/junction).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { DeltaLapStore } from '@nfsu2/delta/DeltaLapStore';
import { DeltaTracker } from '@nfsu2/delta/DeltaTracker';
import { ROAM_CITIES } from '@nfsu2/delta/roam/gates-data';
import { SPRINT_ROADS } from '@nfsu2/delta/roam/sprint-data';
import { GAME_MAPS } from '@nfsu2/analyzer/replay/game-tracks-data';
import { roadsOfMap } from '@nfsu2/analyzer/replay/game-tracks';

type Told = { phase: string; race?: string | null; time?: number; invalid?: boolean; standing?: boolean };
interface Spot { time: number; x: number; y: number; z?: number; speed: number; resets?: number }

const told: Told[] = [];
Object.assign(globalThis, {
  window: { dispatchEvent: (event: CustomEvent<Told>) => { told.push(event.detail); return true; } },
  document: { documentElement: { setAttribute: () => undefined } },
});

const newTracker = (): { store: DeltaLapStore; tracker: DeltaTracker } => {
  told.length = 0;
  const store = new DeltaLapStore();
  return { store, tracker: new DeltaTracker(store) };
};

const message = ({ time, x, y, z = NaN, speed, resets = 0 }: Spot, more: Record<string, unknown> = {}) => ({
  nfsu2: 'car', carKey: 'miata', carModel: 'Mazda Miata MX5', map: 'bayview', track: 4000, district: 'City Core',
  time, pos: [x, y, z], speed, throttle: 1, events: { resets }, race: { kind: 'none', name: '' }, state: { driving: true, roam: true }, ...more,
});

/** Drives along corner points at a steady speed; gives the time it was over. */
function drive(tracker: DeltaTracker, corners: readonly (readonly number[])[], from: number, speed: number, more = {}, seen?: (state: DeltaState) => void): number {
  let time = from;
  for (let at = 1; at < corners.length; at++) {
    const [[x0, y0], [x1, y1]] = [corners[at - 1], corners[at]];
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (speed / 30));
    for (let step = 1; step <= steps; step++) {
      time += Math.hypot(x1 - x0, y1 - y0) / steps / speed;
      tracker.handleCarMessage(message({ time, x: x0 + (x1 - x0) * step / steps, y: y0 + (y1 - y0) * step / steps, speed }, more));
      seen?.(tracker.readState());
    }
  }
  return time;
}

/** a round way across Bayview's gates; as the car's height is not told, bridges do not matter */
const RADIUS = 700;
const PARTS = 360;
const CORNERS = Array.from({ length: PARTS }, (_, at): [number, number] => [-900 + RADIUS * Math.cos(2 * Math.PI * at / PARTS), 300 + RADIUS * Math.sin(2 * Math.PI * at / PARTS)]);
const LENGTH = PARTS * 2 * RADIUS * Math.sin(Math.PI / PARTS);
const around = (from: number, rounds: number, way = CORNERS): [number, number][] =>
  Array.from({ length: Math.round(rounds * way.length) + 1 }, (_, at) => way[(from + at) % way.length]);
const lapsOf = (store: DeltaLapStore) => store.refs.filter(({ kind }) => kind === 'lap');

test('coming back to where one was is a lap, to the hundredth, and the next one is raced against it', () => {
  const { store, tracker } = newTracker();
  const states: DeltaState[] = [];
  drive(tracker, around(0, 3.5), 100, 40, {}, (state) => states.push(state));
  const laps = lapsOf(store);
  assert.equal(laps.length, 3);
  for (const { time, len } of laps) {
    assert.ok(Math.abs((time ?? 0) - LENGTH / 40) < 0.02, `${time} against ${LENGTH / 40}`);
    assert.ok(Math.abs((len ?? 0) - LENGTH) < 5, `${len} against ${LENGTH}`);
  }
  assert.equal(new Set(laps.map(({ rkey }) => rkey)).size, 1, 'one loop');
  assert.equal(laps[0].race, 'City Core loop 4.4 km, counterclockwise|f');
  assert.equal(store.refs.filter(({ kind }) => kind !== 'lap').length, 1, 'and one best');
  const raced = states.filter(({ status, stretch }) => status === 'ok' && !stretch);
  assert.ok(raced.length > 5000);
  assert.ok(raced.every(({ delta }) => Math.abs(delta ?? NaN) < 0.06), 'level with itself');
});

test('the same loop is known again another day, joined anywhere, with any car; the other way round is another', () => {
  const { store, tracker } = newTracker();
  let time = drive(tracker, around(0, 1.5), 0, 30);
  const [first] = lapsOf(store);
  time = drive(tracker, around(200, 3), time + 500, 33);
  assert.deepEqual([...new Set(lapsOf(store).map(({ rkey }) => rkey))], [first.rkey]);
  const quicker = lapsOf(store).at(-1)!;
  assert.ok(Math.abs((quicker.time ?? 0) - LENGTH / 33) < 0.02);
  assert.ok(Math.hypot(quicker.x0 - first.x0, quicker.y0 - first.y0) < 1, 'timed from its own line, not from where it was joined');
  time = drive(tracker, around(90, 3), time + 500, 35, { carKey: 'golf' });
  assert.equal(lapsOf(store).at(-1)!.car, 'golf');
  assert.equal(lapsOf(store).at(-1)!.rkey, first.rkey);
  drive(tracker, around(0, 1.5, [...CORNERS].reverse()), time + 500, 30);
  const back = lapsOf(store).at(-1)!;
  assert.notEqual(back.rkey, first.rkey);
  assert.equal(back.race, 'City Core loop 4.4 km, clockwise|f');
});

test('a quicker second lap is ahead by just what it gains, and may be picked, or stitched into an ideal lap', async () => {
  const { store, tracker } = newTracker();
  const time = drive(tracker, around(0, 1.2), 0, 30);
  const deltas: number[] = [];
  store.setTarget('best', '');
  drive(tracker, around(PARTS / 5, 1), time, 33, {}, ({ status, delta, stretch }) => { if (status === 'ok' && !stretch) deltas.push(delta ?? NaN); });
  const line = deltas.indexOf(Math.min(...deltas));
  assert.ok(deltas.slice(0, line).every((delta, at) => at === 0 || delta <= deltas[at - 1] + 0.05), 'more and more ahead');
  // the first fifth of the way was driven as before, less what lay before the line
  const whole = LENGTH / 30 - LENGTH / 33;
  assert.ok(deltas[line] < -whole * 0.8 && deltas[line] > -whole, `${deltas[line]} of ${whole} at the line`);
  store.setTarget('ideal', '');
  drive(tracker, around(PARTS / 5, 0.1), time + LENGTH / 33, 33);
  await tracker.whenIdle();
  drive(tracker, around(PARTS / 5 + PARTS / 10, 0.1), time + LENGTH / 33 * 1.1, 33);
  assert.equal(tracker.readState().tag, 'ideal');
});

test('a stop, a jump on the map, a reset, turning back and the switch all end a loop; leaving it gives the delta back to the streets', () => {
  const half = around(0, 0.6);
  const rest = around(Math.round(PARTS * 0.6), 0.6);
  const [x, y] = rest[0];
  const lapsWith = (spoil: string): number => {
    const { store, tracker } = newTracker();
    if (spoil === 'off') tracker.setRoamLaps(false);
    let time = drive(tracker, half, 0, 30);
    let more = {};
    if (spoil === 'stop') for (let i = 0; i < 40; i++) tracker.handleCarMessage(message({ time: time += 0.1, x, y, speed: 0 }));
    if (spoil === 'jump') tracker.handleCarMessage(message({ time: time += 0.02, x: x + 90, y, speed: 30 }));
    if (spoil === 'reset') {
      more = { events: { resets: 1 } };
      tracker.handleCarMessage(message({ time: time += 0.02, x: x + 10, y, speed: 0, resets: 1 }));
    }
    if (spoil === 'back') time = drive(tracker, [...around(Math.round(PARTS * 0.3), 0.3)].reverse(), time, 30);
    if (spoil === 'back') time = drive(tracker, around(Math.round(PARTS * 0.3), 0.3), time, 30);
    drive(tracker, rest, time, 30, more);
    return lapsOf(store).length;
  };
  assert.equal(lapsWith('nothing'), 1);
  for (const spoil of ['stop', 'jump', 'reset', 'off']) assert.equal(lapsWith(spoil), 0, spoil);
  assert.equal(lapsWith('back'), 0, 'the way there and back is no part of a loop');

  const { store, tracker } = newTracker();
  const time = drive(tracker, around(0, 1.2), 0, 30);
  assert.equal(lapsOf(store).length, 1);
  assert.ok(!tracker.readState().stretch, 'a lap under way');
  const [x1, y1] = around(0, 1.2).at(-1)!;
  drive(tracker, [[x1, y1], [x1 + 600, y1 + 600]], time, 30);
  assert.ok(tracker.readState().stretch, 'back to the streets');
  assert.deepEqual(told.map(({ phase }) => phase), ['abandon', 'end', 'start', 'abandon']);
});

const roadOf = (track: number) => roadsOfMap(GAME_MAPS.find(({ tracks }) => tracks[0] === track)!)[0];

test('every canyon has its lines across its one road, met once each way', () => {
  assert.deepEqual(SPRINT_ROADS.map(({ track }) => track), [7004, 7005, 7006, 7007, 7008, 7009, 7010, 7011, 7012, 7013]);
  for (const { track, length } of SPRINT_ROADS) {
    const { store, tracker } = newTracker();
    const road = roadOf(track);
    let time = 0;
    for (const way of [road, [...road].reverse()]) {
      time += 100;
      let before = way[0];
      for (const point of way) {
        const steps = Math.max(1, Math.ceil(Math.hypot(point.x - before.x, point.y - before.y)));
        for (let step = 1; step <= steps; step++) {
          const at = (a: number, b: number): number => a + (b - a) * step / steps;
          time += Math.hypot(point.x - before.x, point.y - before.y) / steps / 30;
          tracker.handleCarMessage(message({ time, x: at(before.x, point.x), y: at(before.y, point.y), z: at(before.z, point.z), speed: 30 }, { map: 'canyon', track }));
        }
        before = point;
      }
    }
    const laps = lapsOf(store);
    assert.deepEqual(laps.map(({ rkey }) => rkey).sort(), [`canyon:${track}:down`, `canyon:${track}:up`]);
    for (const { time: took } of laps) assert.ok(Math.abs((took ?? 0) - length / 30) < 0.5, `${track}: ${took} against ${length / 30}`);
  }
});

function recording(file: string): Spot[] {
  const [head, ...rows] = readFileSync('dataset/junction/' + file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter((line) => line && !line.startsWith('#'));
  const names = head.split(',');
  const [time, x, y, z, speed, resets] = ['time', 'pos.0', 'pos.1', 'pos.2', 'speed', 'events.resets'].map((name) => names.indexOf(name));
  return rows.map((row) => row.split(',')).map((cells) => ({ time: +cells[time], x: +cells[x], y: +cells[y], z: +cells[z], speed: +cells[speed], resets: +cells[resets] }));
}
const RECORDINGS = readdirSync('dataset/junction').filter((file) => file.endsWith('.csv'));

/** The recorders began when the car moved off; the game's feed is there before. */
const standing = ([first]: Spot[]): Spot[] => [0.04, 0.02].map((earlier) => ({ ...first, time: first.time - earlier, speed: 0 }));

test('real drives of Deadfall Junction: one time each, uphill and downhill apart, and the one its driver wrote down', () => {
  const { store, tracker } = newTracker();
  assert.equal(RECORDINGS.length, 28);
  let later = 0;
  for (const file of RECORDINGS) {
    told.length = 0;
    const spots = recording(file);
    for (const spot of [...standing(spots), ...spots]) tracker.handleCarMessage(message({ ...spot, time: later + spot.time - spots[0].time }, { map: 'canyon', track: 7007 }));
    later += 1000;
    const ends = told.filter(({ phase }) => phase === 'end');
    assert.equal(ends.length, 1, file);
    const [{ race, time = 0, invalid, standing: isStanding }] = ends;
    assert.equal(race, `Deadfall Junction ${file.includes('uphill') ? 'uphill' : 'downhill'}|f`, file);
    assert.equal(isStanding, true, file);
    assert.ok(time > 125 && time < 185, `${file}: ${time}`);
    const over = spots.find((spot) => spot.time - spots[0].time >= time)!;
    assert.equal(Boolean(invalid), over.resets !== spots[0].resets, `${file} ${time}: put back on the road on the way`);
    if (file.includes('2m16s840ms')) assert.ok(Math.abs(time - 136.84) < 0.1, String(time));
  }
  const bests = store.refs.filter(({ kind }) => kind !== 'lap');
  assert.deepEqual(bests.map(({ rkey }) => rkey).sort(), ['canyon:7007:down', 'canyon:7007:up'], 'a best each way');
  assert.ok(bests.every(({ inv }) => !inv));
});

test('a canyon driven again is raced all the way, right at the end by what it was slower', () => {
  const { store, tracker } = newTracker();
  const quick = recording('external-full-6speed-downhill-5.csv');
  const slow = recording('5speed-fullbuild-nowide-downhill.csv');
  const states: DeltaState[] = [];
  for (const [spots, from] of [[quick, 0], [slow, 1000]] as const)
    for (const spot of [...standing(spots), ...spots]) {
      tracker.handleCarMessage(message({ ...spot, time: from + spot.time - spots[0].time }, { map: 'canyon', track: 7007 }));
      if (from) states.push(tracker.readState());
    }
  const [first, second] = lapsOf(store).map(({ time }) => time ?? 0);
  const raced = states.filter(({ status }) => status === 'ok');
  assert.ok(raced.length / states.length > 0.8);
  assert.ok(Math.abs((raced.at(-1)?.delta ?? 0) - (second - first)) < 0.1, `${raced.at(-1)?.delta} against ${second - first}`);
  assert.ok(raced.every(({ stretch }) => !stretch), 'as in a race, so the braking point follows it too');
  assert.equal(states.at(-1)?.stretch?.note, 'sprint');
});
