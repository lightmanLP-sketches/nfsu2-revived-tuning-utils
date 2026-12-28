import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { FLOWN, LOST, lostGround } from '@nfsu2/analyzer/analysis/lost-ground';
import { makeRun } from '@nfsu2/analyzer/parse';
import { align, makeSeg } from '@nfsu2/analyzer/routes';
import { mapByRoads } from '@nfsu2/analyzer/replay/game-tracks';
import type { Run, StoredRun } from '@nfsu2/analyzer/model';

const JUNCTION = 'dataset/junction/blackbox-20261212_104342-278-mikk-corolla-deadfall-junction-uphill.csv';
/** the recordings are in Git LFS: without it only a pointer is here */
function hasJunction(): boolean {
  return existsSync(JUNCTION) && readFileSync(JUNCTION).length > 1000;
}

const RATE = 50;
const SPEED = 20;
type Place = [x: number, y: number, speed: number, airborne: number];

/** Straight along x at 20 m/s; `detour` puts other places in after 200 m. */
function drive(detour: Place[], metres = 600): string {
  const step = SPEED / RATE;
  const road = (from: number, to: number): Place[] =>
    Array.from({ length: Math.round((to - from) / step) }, (_, i): Place => [from + i * step, 0, SPEED, 0]);
  const places = [...road(0, 200), ...detour, ...road(detour.length ? 190 : 200, metres)];
  return ['time_s,pos_x,pos_y,speed_mps,airborne', ...places.map((place, i) => [i / RATE, ...place].join(','))].join('\n');
}

/** Off the road sideways, 1 s in the air, 1 s on the ground below, then back at x = 190. */
const FALL: Place[] = [
  ...Array.from({ length: RATE }, (_, i): Place => [200 + i * 0.3, i * 0.4, SPEED, 1]),
  ...Array.from({ length: RATE }, (): Place => [215, 20, 0, 0]),
];

const runOf = (text: string): Run => makeRun({ id: 'r', name: 'take.csv', text } as StoredRun);

test('a fall and the way back are not the track, and add no distance to it', () => {
  const straight = runOf(drive([]));
  const fallen = runOf(drive(FALL));
  const marks = fallen.offTrack!;
  const lost = [...marks.keys()].filter((i) => marks[i] === LOST);
  // from where the car first was at x = 190 to where it was put back there
  assert.ok(Math.abs(fallen.c.pos_x[lost[0]] - 190) < 1, 'starts at ' + fallen.c.pos_x[lost[0]]);
  assert.ok(Math.abs(fallen.c.pos_x[lost[lost.length - 1]] - 190) < 1);
  assert.equal(lost.length, lost[lost.length - 1] - lost[0] + 1, 'one stretch');
  assert.ok(Math.abs(fallen.d[fallen.n - 1] - straight.d[straight.n - 1]) < 1.5, 'the lap is as long as without the fall');
  assert.equal(straight.offTrack, null);
});

test('without speed or a flight to go by, a jump of the car only leaves out itself', () => {
  const marks = runOf(drive([[205, 60, SPEED, 0], [206, 60, SPEED, 0]], 400)).offTrack!;
  assert.ok(marks.some((mark) => mark === LOST));
});

test('a long jump along the lap is still its course, but says nothing about the road', () => {
  const jump = Array.from({ length: RATE }, (_, i): Place => [200 + i * 0.4, 0, SPEED, 1]);
  const text = drive([]).split('\n');
  const from = 1 + (200 / SPEED) * RATE;
  jump.forEach((_, i) => (text[from + i] = text[from + i].replace(/,0$/, ',1')));
  const run = runOf(text.join('\n'));
  assert.deepEqual([...new Set(run.offTrack!)].sort(), [0, FLOWN]);
  assert.ok(Math.abs(run.d[run.n - 1] - runOf(drive([])).d[run.n - 1]) < 0.01, 'its distance counts');
});

test('a fall stays at the place where the car left, also when another lap passes close by', () => {
  const [straight, fallen] = [runOf(drive([])), runOf(drive(FALL))].map((run) => makeSeg(run, 1, 0, run.n - 1, { time: 1, complete: true, standing: false }));
  align([straight, fallen], straight);
  const places = fallen.x.filter((_, i) => fallen.offTrack![i] === LOST);
  assert.ok(Math.max(...places) - Math.min(...places) < 1, 'it did not move along the lap');
  assert.ok(places[0] > 185 && places[0] < 201);
});

test('a recording that does not name its track is found by its course, and one of nowhere is not', () => {
  const shares = [0.2, 0.95];
  let asked = 0;
  const found = mapByRoads(() => shares[asked++] ?? 0, 0.8);
  assert.ok(found);
  assert.equal(found.barriers.length, 0, 'barriers belong to one race, which is not known');
  assert.equal(mapByRoads(() => 0.5, 0.8), null);
});

test('the Junction drives lose their falls (ISSUE-0009)', { skip: !hasJunction() }, () => {
  const run = runOf(readFileSync(JUNCTION, 'utf8'));
  const lost = [...run.offTrack!.keys()].filter((i) => run.offTrack![i] === LOST);
  const seconds = run.c.time_s[lost[lost.length - 1]] - run.c.time_s[lost[0]];
  assert.ok(seconds > 2 && seconds < 10, 'one fall of ' + seconds.toFixed(1) + ' s');
});
