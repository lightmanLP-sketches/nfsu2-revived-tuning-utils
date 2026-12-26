// The road, the ideal line and the apexes, on a made-up track: a straight, a hairpin to
// the left and a straight back. Its exact shape is known, so every answer can be checked.
import assert from 'node:assert/strict';
import test from 'node:test';
import { CornerGeometry } from '@nfsu2/analyzer/analysis/corner-geometry';
import type { AtQuery, DetailQuery } from '@nfsu2/analyzer/contracts';
import type { Corner, RunColumns, Segment } from '@nfsu2/analyzer/model';
import { IdealLine } from '@nfsu2/analyzer/replay/ideal-line';
import { CAR_HALF_M, drivenRoad, sidewaysOf } from '@nfsu2/analyzer/replay/driven-road';
import { createRoad, GAME_HALF_M, ROAD_M, SPREAD_M, type BandPoint } from '@nfsu2/analyzer/replay/road';
import { isOffRoad, offRoadSurfaces } from '@nfsu2/analyzer/replay/road-surface';
import { TrackCentre } from '@nfsu2/analyzer/replay/track-centre';
import { DEF } from '@nfsu2/analyzer/settings/defaults';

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

function trackOf(laps: Segment[], { track = 'Test', points = outlinePoints() as [number, number][] | null, tracks = ['Test'] } = {}, known: Segment[] = laps) {
  const run = { id: 'r', c: { track: tracks }, outline: points && { track, closed: false, points, sectorShares: [] } };
  for (const each of laps) Object.assign(each, { run });
  const reference = laps[0];
  const centre = new TrackCentre({ ref: () => reference, runs: () => [run] as never });
  const road = createRoad({ ref: () => reference, len: () => LENGTH_M, at, S: () => DEF, theme: () => ({ fg: '#fff' }) as never, centre, laps: () => known });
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

test('the outline is used when the take began on another track (REG-0072)', () => {
  assert.ok(trackOf([middle], { tracks: ['', 'Lobby', 'Lobby', 'Test', 'Test'] }).centre.points());
});

test('no driven line leaves the road, with and without the outline, at every line difference', () => {
  const wide = lap('wide', (metres) => -11 * Math.sin(metres / 40));
  const tight = lap('tight', (metres) => 7 * Math.sin(metres / 25));
  for (const points of [outlinePoints(), null]) {
    const { road } = trackOf([middle, wide, tight], { points });
    for (const difference of [1, 2, 4]) {
      const band = road.roadBand([middle, wide, tight], 0, LENGTH_M, 2, difference).whole;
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
  const widest = Math.max(...road.roadBand([middle, cut], 0, LENGTH_M, 2).whole.map(([, , extra]) => (ROAD_M + extra) / 2));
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

/** The course the game's outline gives, a point every 4 m, as the road uses it. */
const courseOf = (): [number, number][] =>
  Array.from({ length: Math.floor(LENGTH_M / 4) }, (_, i) => [roadAt(i * 4).x, roadAt(i * 4).y]);

test('the recordings tell where the road is and where it ends (REG-90006)', () => {
  const course = courseOf();
  // on the straight, left of the road's direction is its inside: this lap runs 3 m to it, and
  // from 60 to 100 m along its left wheels are on the sidewalk
  const isOnSidewalk = (metres: number): boolean => metres > 60 && metres < 100;
  const inside = lap('inside', (metres) => (isOnSidewalk(metres) ? 5 : 3));
  for (const wheel of [0, 2]) (inside.c as Record<string, unknown>)['wheel_surface_' + wheel] = inside.x.map((metres) => (isOnSidewalk(metres) ? 'SIDEWALK' : 'ROAD'));
  const known = drivenRoad(course, sidewaysOf(course, false), [middle, inside], 0, 4);
  const place = 20 / 4;
  assert.ok(Math.abs(known.left[place] - 3) < 0.1 && Math.abs(known.right[place]) < 0.1);
  assert.equal(known.leftEnd[place], Infinity);
  assert.ok(Math.abs(known.leftEnd[80 / 4] - (5 + CAR_HALF_M)) < 0.1, `the sidewalk begins at ${known.leftEnd[80 / 4]}`);
  assert.ok(Math.abs(known.left[80 / 4]) < 0.1, 'a car half on the sidewalk is not a car on the road');
});

test('the assumed width is cut back where a wheel found the end of the road (REG-90006)', () => {
  const side = lap('side', () => 5);
  for (const wheel of [0, 2]) (side.c as Record<string, unknown>)['wheel_surface_' + wheel] = side.x.map((metres) => (metres > 90 && metres < 130 ? 'SIDEWALK' : 'ROAD'));
  const { road } = trackOf([middle]);
  const plain = road.roadBand([middle], 0, 180, 2).whole;
  const { road: told } = trackOf([middle], {}, [middle, side]);
  const cut = told.roadBand([middle], 0, 180, 2).whole;
  const widthAt = (band: BandPoint[], metres: number): number => ROAD_M + band[metres / 2][2];
  assert.ok(Math.abs(widthAt(plain, 110) - 2 * GAME_HALF_M) < 0.2);
  assert.ok(Math.abs(widthAt(cut, 110) - (GAME_HALF_M + 5 + CAR_HALF_M)) < 0.4, `${widthAt(cut, 110).toFixed(1)} m wide`);
});

test('only what cars drove is drawn as known road', () => {
  const wide = lap('wide', () => -6);
  const { road } = trackOf([middle], {}, [middle, wide]);
  const { driven } = road.roadBand([middle], 0, LENGTH_M, 2);
  assert.ok(driven);
  assert.ok(Math.abs(ROAD_M + driven[40][2] - (6 + 2 * CAR_HALF_M)) < 0.5, `${(ROAD_M + driven[40][2]).toFixed(1)} m`);
  assert.equal(trackOf([middle], { points: null }).road.roadBand([middle], 0, LENGTH_M, 2).driven, null);
});

test('the ideal line runs wide, cuts to the apex, runs wide again and stays where cars drove', () => {
  const laps = [middle, lap('inner', () => 6), lap('outer', () => -6)];
  const { road } = trackOf(laps);
  let isWanted = true;
  const idealOf = (used: Segment[]): IdealLine =>
    new IdealLine({ ref: () => middle, len: () => LENGTH_M, laps: () => used, circuit: () => false, at, road, isWanted: () => isWanted, lineScale: () => 1 });
  const insideOf = (ideal: IdealLine) => (metres: number): number => {
    const line = ideal.line();
    assert.ok(line);
    const { x, y, inX, inY } = roadAt(metres);
    const i = Math.round(metres / 4);
    return (line.c.pos_x[i] - x) * inX + (line.c.pos_y[i] - y) * inY;
  };
  const ideal = idealOf(laps);
  const insideAt = insideOf(ideal);
  assert.ok(insideAt(MIDDLE_OF_BEND_M) > 4, `apex ${insideAt(MIDDLE_OF_BEND_M).toFixed(1)} m to the inside`);
  assert.ok(insideAt(STRAIGHT_M - 40) < -2, `entry ${insideAt(STRAIGHT_M - 40).toFixed(1)}`);
  assert.ok(insideAt(STRAIGHT_M + BEND_M + 40) < -2, `exit ${insideAt(STRAIGHT_M + BEND_M + 40).toFixed(1)}`);
  const OUTLINE_ERROR_M = 1.6;
  for (let metres = 0; metres < LENGTH_M - 8; metres += 4) assert.ok(Math.abs(insideAt(metres)) <= 6 + OUTLINE_ERROR_M, `${metres} m`);
  const alone = insideOf(idealOf([middle]));
  for (let metres = 0; metres < LENGTH_M - 8; metres += 4) assert.ok(Math.abs(alone(metres)) <= OUTLINE_ERROR_M, 'one lap leaves no room beside it');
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

/** The road's width over the bend, on average (m). */
const widthOf = (band: BandPoint[]): number => band.reduce((sum, [, , extra]) => sum + ROAD_M + extra, 0) / band.length;

test('a line difference widens the road only where the lines need it (REG-90010)', () => {
  const near = lap('near', (metres) => (metres > STRAIGHT_M ? 1.5 : 0));
  const { road } = trackOf([middle, near]);
  const bandAt = (lines: Segment[], mult: number): BandPoint[] => road.roadBand(lines, 0, LENGTH_M, 3, mult).whole;
  const real = widthOf(bandAt([middle, near], 1));
  // lines that agree leave the road as it is, at any difference
  for (const mult of [2, 4]) assert.ok(Math.abs(widthOf(bandAt([middle], mult)) - real) < 0.5);
  // and one that is 1.5 m beside the other still fits
  assert.ok(widthOf(bandAt([middle, near], 4)) < real * 1.2);
});

test('lines spread by a difference stay on the road, and never move further than the limit', () => {
  const wide = lap('wide', (metres) => 6 * Math.sin(metres / 25));
  const { road } = trackOf([middle, wide]);
  for (const mult of [2, 4]) {
    const band = road.roadBand([middle, wide], 0, LENGTH_M, 3, mult).whole;
    for (const [x, y, metres] of road.linePoints(wide, 0, LENGTH_M, 5, mult)) {
      assert.ok(outsideOf(band, x, y) <= 0.1, `x${mult} at ${metres} m`);
      const own = road.linePoints(wide, metres, metres, 1, 1)[0];
      assert.ok(Math.hypot(x - own[0], y - own[1]) <= SPREAD_M + 0.01);
    }
  }
});

test('the road fill leaves open subpaths for fill() to close, not closePath per point', () => {
  const calls: string[] = [];
  const g = {
    beginPath: () => calls.push('beginPath'),
    moveTo: () => calls.push('moveTo'),
    arc: () => calls.push('arc'),
    lineTo: () => calls.push('lineTo'),
    closePath: () => calls.push('closePath'),
    fill: () => calls.push('fill'),
  } as unknown as CanvasRenderingContext2D;
  const { road } = trackOf([middle]);
  road.roadDraw(g, { whole: [[0, 0, 5], [30, 0, 5], [60, 0, 5]], driven: null }, (x, y) => [x * 2, y * 2], 1);
  assert.equal(calls.filter((call) => call === 'closePath').length, 0);
  assert.equal(calls.filter((call) => call === 'fill').length, 2);
});

test('marks across the road and barriers follow the road as it is drawn', () => {
  const wide = lap('wide', () => 6);
  const { road } = trackOf([middle, wide]);
  const { left, right } = road.edgesAt(100, 4, [middle, wide]);
  const [x, y] = road.linePoints(wide, 100, 100, 1, 4)[0];
  const across = Math.hypot(left[0] - right[0], left[1] - right[1]);
  assert.ok(Math.hypot(x - left[0], y - left[1]) < across && Math.hypot(x - right[0], y - right[1]) < across);
});
