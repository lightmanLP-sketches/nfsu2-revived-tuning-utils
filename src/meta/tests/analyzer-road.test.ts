// The road, the ideal line and the apexes, on a made-up track: a straight, a hairpin to
// the left and a straight back. Its exact shape is known, so every answer can be checked.
import assert from 'node:assert/strict';
import test from 'node:test';
import { CornerGeometry } from '../../analyzer/analysis/corner-geometry';
import type { AtQuery, DetailQuery } from '../../analyzer/contracts';
import type { Corner, RunColumns, Segment } from '../../analyzer/model';
import { IdealLine } from '../../analyzer/replay/ideal-line';
import { createRoad, GAME_HALF_M, ROAD_M, type BandPoint } from '../../analyzer/replay/road';
import { isOffRoad, offRoadSurfaces } from '../../analyzer/replay/road-surface';
import { TrackCentre } from '../../analyzer/replay/track-centre';
import { DEF } from '../../analyzer/settings/defaults';

const STRAIGHT_M = 200;
const RADIUS_M = 30;
const BEND_M = Math.PI * RADIUS_M;
const LENGTH_M = 2 * STRAIGHT_M + BEND_M;
const MIDDLE_OF_BEND_M = STRAIGHT_M + BEND_M / 2;

/** The middle of the road `metres` along, and the direction pointing to the inside of the bend. */
function roadAt(metres: number): { x: number; y: number; inX: number; inY: number } {
  if (metres <= STRAIGHT_M) return { x: metres, y: 0, inX: 0, inY: 1 };
  if (metres >= STRAIGHT_M + BEND_M) return { x: STRAIGHT_M - (metres - STRAIGHT_M - BEND_M), y: 2 * RADIUS_M, inX: 0, inY: -1 };
  const angle = (metres - STRAIGHT_M) / RADIUS_M - Math.PI / 2;
  return { x: STRAIGHT_M + RADIUS_M * Math.cos(angle), y: RADIUS_M + RADIUS_M * Math.sin(angle), inX: -Math.cos(angle), inY: -Math.sin(angle) };
}

/** A lap driven `inside(metres)` metres to the inside of the road's middle, one point a metre. */
function lap(key: string, inside: (metres: number) => number, surface: (metres: number) => string = () => 'ASPHALT'): Segment {
  const metres = Array.from({ length: Math.floor(LENGTH_M) + 1 }, (_, i) => i);
  const points = metres.map((at) => ({ ...roadAt(at), by: inside(at) }));
  const c = {
    pos_x: points.map((point) => point.x + point.inX * point.by),
    pos_y: points.map((point) => point.y + point.inY * point.by),
    ...Object.fromEntries([0, 1, 2, 3].map((wheel) => ['wheel_surface_' + wheel, metres.map(surface)])),
  } as unknown as RunColumns;
  return { key, n: metres.length, x: metres, d: metres, c } as unknown as Segment;
}

const at: AtQuery = (segment, values, x) => {
  if (!values || x < segment.x[0] || x > segment.x[segment.n - 1]) return null;
  const i = segment.x.findIndex((value) => value >= x);
  const before = Math.max(0, i - 1);
  const share = i === before ? 0 : (x - segment.x[before]) / (segment.x[i] - segment.x[before]);
  return Number(values[before]) + (Number(values[i]) - Number(values[before])) * share;
};

/** The game's outline: a point every 25 m or so, as its route message has it. */
const outlinePoints = (): [number, number][] =>
  Array.from({ length: Math.round(LENGTH_M / 20) + 1 }, (_, i) => {
    const { x, y } = roadAt((i * LENGTH_M) / Math.round(LENGTH_M / 20));
    return [x, y];
  });

function trackOf(laps: Segment[], { track = 'Test', points = outlinePoints() as [number, number][] | null, tracks = ['Test'] } = {}) {
  const run = { id: 'r', c: { track: tracks }, outline: points && { track, closed: false, points, sectorShares: [] } };
  for (const each of laps) Object.assign(each, { run });
  const reference = laps[0];
  const centre = new TrackCentre({ ref: () => reference, runs: () => [run] as never });
  const road = createRoad({ ref: () => reference, len: () => LENGTH_M, at, S: () => DEF, theme: () => ({ fg: '#fff' }) as never, centre });
  return { reference, centre, road };
}

/** How far a point is outside the band as drawn; 0 or less is on it. */
const outsideOf = (band: BandPoint[], x: number, y: number): number =>
  Math.min(...band.map(([bx, by, extra]) => Math.hypot(x - bx, y - by) - (ROAD_M + extra) / 2));

const middle = lap('middle', () => 0);

test("the game's outline is smoothed to the road's real course", () => {
  const points = trackOf([middle]).centre.points();
  assert.ok(points);
  for (let metres = 0; metres <= LENGTH_M; metres += 7) {
    const { x, y } = roadAt(metres);
    const nearest = points[TrackCentre.nearest(points, x, y, null)];
    assert.ok(Math.hypot(nearest[0] - x, nearest[1] - y) < 1.6, `${metres} m is ${Math.hypot(nearest[0] - x, nearest[1] - y).toFixed(1)} m off`);
  }
});

test("another track's outline, or one that is elsewhere, is not used", () => {
  assert.equal(trackOf([middle], { track: 'Another' }).centre.points(), null);
  assert.equal(trackOf([middle], { points: outlinePoints().map(([x, y]): [number, number] => [x + 90, y + 90]) }).centre.points(), null);
  assert.equal(trackOf([middle], { points: null }).centre.points(), null);
});

test('the outline is used when the take began on another track (REG-0050)', () => {
  assert.ok(trackOf([middle], { tracks: ['', 'Lobby', 'Lobby', 'Test', 'Test'] }).centre.points());
});

test('no driven line leaves the road, with and without the outline, at every line difference', () => {
  const wide = lap('wide', (metres) => -11 * Math.sin(metres / 40));
  const tight = lap('tight', (metres) => 7 * Math.sin(metres / 25));
  for (const points of [outlinePoints(), null]) {
    const { road } = trackOf([middle, wide, tight], { points });
    for (const difference of [1, 2, 4]) {
      const band = road.roadBand([middle, wide, tight], 0, LENGTH_M, 2, difference);
      for (const each of [middle, wide, tight])
        for (const [x, y] of road.linePoints(each, 0, LENGTH_M, 1, difference))
          assert.ok(outsideOf(band, x, y) <= 0.5, `${each.key} ×${difference} ${points ? 'outline' : 'laps'}: ${outsideOf(band, x, y).toFixed(1)} m outside`);
    }
  }
});

test('the road is not widened for a car that left it', () => {
  const isOnGrass = (metres: number): boolean => metres > 60 && metres < 100;
  const cut = lap('cut', (metres) => (isOnGrass(metres) ? 20 : 0), (metres) => (isOnGrass(metres) ? 'GRASS' : 'ASPHALT'));
  const { road } = trackOf([middle, cut]);
  const widest = Math.max(...road.roadBand([middle, cut], 0, LENGTH_M, 2).map(([, , extra]) => (ROAD_M + extra) / 2));
  assert.ok(widest < GAME_HALF_M + 1, `half the road is ${widest.toFixed(1)} m`);
});

test('grass is off the road only where it is the exception on the route', () => {
  const allGrass = lap('all grass', () => 0, () => 'GRASS');
  const oneSpot = lap('one spot', () => 0, (metres) => (metres > 60 && metres < 80 ? 'GRASS' : 'ASPHALT'));
  assert.equal(offRoadSurfaces([allGrass]).size, 0);
  assert.equal(isOffRoad(allGrass.c, 70, offRoadSurfaces([allGrass])), false);
  assert.deepEqual([...offRoadSurfaces([oneSpot])], ['GRASS']);
  assert.equal(isOffRoad(oneSpot.c, 70, offRoadSurfaces([oneSpot])), true);
  assert.equal(isOffRoad(oneSpot.c, 100, offRoadSurfaces([oneSpot])), false);
});

test('the ideal line runs wide, cuts to the apex, runs wide again and stays on the road', () => {
  const { road } = trackOf([middle]);
  let isWanted = true;
  const ideal = new IdealLine({ ref: () => middle, len: () => LENGTH_M, laps: () => [middle], circuit: () => false, at, road, isWanted: () => isWanted, lineScale: () => 1 });
  const line = ideal.line();
  assert.ok(line);
  const insideAt = (metres: number): number => {
    const { x, y, inX, inY } = roadAt(metres);
    const i = Math.round(metres / 4);
    return (line.c.pos_x[i] - x) * inX + (line.c.pos_y[i] - y) * inY;
  };
  assert.ok(insideAt(MIDDLE_OF_BEND_M) > 4, `apex ${insideAt(MIDDLE_OF_BEND_M).toFixed(1)} m to the inside`);
  assert.ok(insideAt(STRAIGHT_M - 40) < -2, `entry ${insideAt(STRAIGHT_M - 40).toFixed(1)}`);
  assert.ok(insideAt(STRAIGHT_M + BEND_M + 40) < -2, `exit ${insideAt(STRAIGHT_M + BEND_M + 40).toFixed(1)}`);
  for (let metres = 0; metres < LENGTH_M - 8; metres += 4) assert.ok(Math.abs(insideAt(metres)) <= GAME_HALF_M, `${metres} m`);
  assert.equal(ideal.isShown(), true);
  assert.equal(ideal.among([middle]).length, 2);
  isWanted = false;
  assert.equal(ideal.isShown(), false);
  assert.equal(ideal.among([middle]).length, 1);
});

test('without the outline there is no ideal line', () => {
  const { road } = trackOf([middle], { points: null });
  const ideal = new IdealLine({ ref: () => middle, len: () => LENGTH_M, laps: () => [middle], circuit: () => false, at, road, isWanted: () => true, lineScale: () => 1 });
  assert.equal(ideal.isPossible(), false);
  assert.equal(ideal.line(), null);
});

const hairpin: Corner = { a: STRAIGHT_M - 80, b: STRAIGHT_M + BEND_M + 60, core: [STRAIGHT_M, STRAIGHT_M + BEND_M], side: 'left', turn: 180 };

function geometryOf(laps: Segment[]): CornerGeometry {
  const { road } = trackOf(laps);
  return new CornerGeometry({ ref: () => laps[0], len: () => LENGTH_M, road, at, detail: (() => null) as unknown as DetailQuery });
}

/** A lap closest to the inside `metres` along. */
const apexLap = (metres: number): Segment => lap('apex ' + metres, (x) => 6 * Math.exp(-(((x - metres) / 18) ** 2)) - 3);

test('a lap that touches the inside before or after the tightest point has an early or a late apex', () => {
  const [early, late] = [apexLap(MIDDLE_OF_BEND_M - 35), apexLap(MIDDLE_OF_BEND_M + 35)];
  const geometry = geometryOf([middle, early, late]);
  const [a, b] = [geometry.apexOf(early, hairpin), geometry.apexOf(late, hairpin)];
  assert.ok(a && b);
  assert.ok(b.offset - a.offset > 50, `${a.offset} m and ${b.offset} m`);
  assert.equal(a.measuredOn, 'road');
});

test('a corner that turns both ways, a hand-made one and a long sweeper have no apex verdict', () => {
  const geometry = geometryOf([middle]);
  assert.equal(geometry.apexOf(middle, { ...hairpin, side: null }), null);
  assert.equal(geometry.apexOf(middle, { ...hairpin, manual: true }), null);
  assert.equal(geometry.apexOf(middle, { ...hairpin, turn: 90, core: [STRAIGHT_M - 100, STRAIGHT_M + BEND_M] }), null);
});

test('every corner has a tightest point, inside its turn and on the right side', () => {
  const points = geometryOf([middle]).tightest(hairpin);
  assert.ok(points.length >= 1);
  for (const point of points) {
    assert.equal(point.side, 'left');
    assert.ok(point.at >= STRAIGHT_M && point.at <= STRAIGHT_M + BEND_M);
  }
});
