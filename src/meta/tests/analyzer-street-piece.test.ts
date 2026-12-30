// The piece of the city drawn around a free roam drive: which streets, and where they are cut.
import assert from 'node:assert/strict';
import test from 'node:test';
import { GAME_MAPS } from '@nfsu2/analyzer/replay/game-tracks-data';
import { streetNetwork, type RoadPoint, type StreetNetwork } from '@nfsu2/analyzer/replay/game-tracks';
import { cutStreets, type DrivenPlace, type StreetPart } from '@nfsu2/analyzer/replay/street-piece';

const HALF_M = 5;
const road = (...places: [x: number, y: number, z?: number][]): RoadPoint[] => places.map(([x, y, z = 0]) => ({ x, y, z, left: HALF_M, right: HALF_M }));
/** a drive along x from 0 to 400 m, on a road 10 m wide */
const drive: DrivenPlace[] = Array.from({ length: 101 }, (_, i) => ({ x: i * 4, y: 0, z: 0, alongX: 1, alongY: 0, right: -HALF_M, left: HALF_M }));
const main = road([0, 0], [200, 0], [400, 0]);
const network = (roads: RoadPoint[][], joints: StreetNetwork['joints'] = []): StreetNetwork => ({ roads: [main, ...roads], joints });
const placesOf = (parts: StreetPart[]): (StreetPart['places'][number] & { fade?: number })[] => parts.flatMap(({ places }) => places);
const furthest = (parts: StreetPart[], axis: 0 | 1): number => Math.max(...placesOf(parts).map((place) => Math.abs(place[axis])));
/** the shade at a place, of the piece drawn last there */
const shadeAt = (parts: StreetPart[], x: number, y: number): number | undefined =>
  parts.filter(({ places }) => places.some((place) => Math.hypot(place[0] - x, place[1] - y) < 3)).at(-1)?.fade;

test('a side street is the road\'s own colour at the crossing and is gone a short way on, without an end to be seen', () => {
  const parts = cutStreets(network([road([200, 0], [200, 100], [200, 300])], [[0, 1, 1, 0]]), drive);
  assert.equal(shadeAt(parts, 200, 6), 0);
  const [near, middle, far] = [14, 20, 28].map((y) => shadeAt(parts, 200, y) ?? 1);
  assert.ok(near < middle && middle < far && far > 0.6, [near, middle, far].join(' '));
  assert.ok(furthest(parts, 1) < HALF_M + 34, 'gone at ' + furthest(parts, 1));
  assert.ok(placesOf(parts).every(([x, , width]) => Math.abs(x - 200) < 0.5 && Math.abs(width - 2 * HALF_M) < 2));
  assert.deepEqual(parts.map(({ fade }) => fade), parts.map(({ fade }) => fade).sort((a, b) => b - a), 'the palest first, so what is nearer covers it');
});

test('streets that cross are as pale as each other where they lie on one ground', () => {
  const side = road([200, 0], [200, 13], [200, 26], [200, 39], [200, 300]);
  const across = road([100, 26], [200, 26], [300, 26]);
  const parts = cutStreets(network([side, across], [[0, 1, 1, 0], [1, 2, 2, 1]]), drive);
  const here = parts.filter(({ places }) => places.some(([x, y]) => Math.hypot(x - 200, y - 26) < 1)).map(({ fade }) => fade);
  assert.ok(here.length > 1 && Math.max(...here) - Math.min(...here) < 0.2, here.join(' '));
});

test('a street that only runs along beside the road is gone before long, and one that is gone does not come back', () => {
  const along = road([200, 0], [215, 20], [260, 26], [400, 26]);
  const parts = cutStreets(network([along], [[0, 1, 1, 0]]), drive);
  assert.ok(Math.max(...placesOf(parts).map(([x]) => x)) < 290);
  const back = road([200, 0], [200, 60], [230, 60], [230, 9]);
  assert.ok(placesOf(cutStreets(network([back], [[0, 1, 1, 0]]), drive)).every(([x]) => x < 205));
});

test('where the game\'s road just ends it fades as well', () => {
  const parts = cutStreets(network([road([200, 0], [200, 24])], [[0, 1, 1, 0]]), drive);
  assert.ok((shadeAt(parts, 200, 22) ?? 1) > 0.5);
});

test('a bridge over the road driven is no crossing', () => {
  assert.deepEqual(cutStreets(network([road([200, -100, 8], [200, 0, 8], [200, 100, 8])]), drive), []);
});

test('the other carriageway goes along with the road, a street further off does not', () => {
  const parts = cutStreets(network([road([0, 18], [400, 18]), road([0, 60], [400, 60])]), drive);
  assert.ok(parts.length > 0 && parts.every(({ fade }) => fade === 0));
  assert.ok(placesOf(parts).every(([, y]) => y === 18));
});

test('a street behind ground the game does not describe is left out, not drawn floating', () => {
  assert.deepEqual(cutStreets(network([road([200, 30], [200, 60])], [[0, 1, 1, 0]]), drive), []);
});

test('each city knows its own streets, a race track has none', () => {
  const cities = GAME_MAPS.flatMap(({ freeRoam }) => freeRoam?.track ?? []);
  assert.deepEqual([...cities].sort(), [4000, 5002, 6001, 7001]);
  for (const city of cities) {
    const { roads, joints } = streetNetwork(city) ?? assert.fail('no streets for ' + city);
    assert.ok(joints.length > 1000);
    for (const [a, i, b, j] of joints) assert.ok(roads[a]?.[i] && roads[b]?.[j], city + ': a joint of a road that is not there');
  }
  assert.equal(streetNetwork(4001), null);
});

test('a roundabout is kept whole with its middle open, whichever way round it was driven', () => {
  for (const [city, [x, y, radius]] of [[4000, [-326, -545, 41]], [6001, [-1311, 1055, 49]]] as const) {
    const streets = streetNetwork(city) ?? assert.fail();
    // in from the right, a quarter of the way round, out again
    const drivenHere: DrivenPlace[] = Array.from({ length: 16 }, (_, i) => {
      const angle = i / 15 * Math.PI / 2;
      const near = streets.roads.flat().reduce((best, point) => {
        const distance = Math.hypot(point.x - x - radius * Math.cos(angle), point.y - y - radius * Math.sin(angle));
        return distance < best.distance ? { distance, z: point.z } : best;
      }, { distance: Infinity, z: 0 });
      return { x: x + radius * Math.cos(angle), y: y + radius * Math.sin(angle), z: near.z, alongX: -Math.sin(angle), alongY: Math.cos(angle), right: -5, left: 5 };
    });
    const whole = cutStreets(streets, drivenHere).filter(({ fade }) => fade === 0).flatMap(({ places }) => places);
    for (let degrees = 0; degrees < 360; degrees += 15) {
      const angle = degrees * Math.PI / 180;
      const [ringX, ringY] = [x + radius * Math.cos(angle), y + radius * Math.sin(angle)];
      assert.ok(whole.some((place) => Math.hypot(place[0] - ringX, place[1] - ringY) < place[2] / 2 + 6), `${city}: open at ${degrees} degrees`);
    }
    assert.ok(whole.every((place) => Math.hypot(place[0] - x, place[1] - y) > radius / 3), city + ': the middle stays open');
  }
});
