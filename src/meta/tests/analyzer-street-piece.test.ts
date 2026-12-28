// The piece of the city drawn around a free roam drive: which streets, and where they are cut.
import assert from 'node:assert/strict';
import test from 'node:test';
import { GAME_MAPS } from '@nfsu2/analyzer/replay/game-tracks-data';
import { streetNetwork, type RoadPoint, type StreetNetwork } from '@nfsu2/analyzer/replay/game-tracks';
import { cutStreets, type DrivenPlace, type StreetStrip } from '@nfsu2/analyzer/replay/street-piece';

const HALF_M = 5;
const road = (...places: [x: number, y: number, z?: number][]): RoadPoint[] => places.map(([x, y, z = 0]) => ({ x, y, z, left: HALF_M, right: HALF_M }));
/** a drive along x from 0 to 400 m, on a road 10 m wide */
const drive: DrivenPlace[] = Array.from({ length: 101 }, (_, i) => ({ x: i * 4, y: 0, z: 0, alongX: 1, alongY: 0, right: -HALF_M, left: HALF_M }));
const main = road([0, 0], [200, 0], [400, 0]);
const network = (roads: RoadPoint[][], joints: StreetNetwork['joints'] = []): StreetNetwork => ({ roads: [main, ...roads], joints });
const furthest = (strips: StreetStrip[], axis: 0 | 1): number => Math.max(...strips.flat().map((place) => Math.abs(place[axis])));

test('a side street leads out of the crossing and ends a short way after it', () => {
  const strips = cutStreets(network([road([200, 0], [200, 100], [200, 300])], [[0, 1, 1, 0]]), drive);
  assert.equal(strips.length, 1, 'the road driven is drawn already');
  const reach = furthest(strips, 1);
  assert.ok(reach > 25 && reach < 60, 'ends at ' + reach);
  assert.ok(strips[0].every(([x, , width]) => Math.abs(x - 200) < 0.5 && width === 2 * HALF_M));
});

test('a street that is cut ends before the next crossing', () => {
  const side = road([200, 0], [200, 60], [200, 300]);
  const across = road([100, 60], [200, 60], [300, 60]);
  const strips = cutStreets(network([side, across], [[0, 1, 1, 0], [1, 1, 2, 1]]), drive);
  assert.equal(strips.length, 1);
  assert.ok(furthest(strips, 1) < 60 - HALF_M);
});

test('a bridge over the road driven is no crossing', () => {
  assert.deepEqual(cutStreets(network([road([200, -100, 8], [200, 0, 8], [200, 100, 8])]), drive), []);
});

test('the lanes of one street end on one line', () => {
  // the second lane joins further out, so its own reach would end at another place
  const strips = cutStreets(network([road([200, 0], [200, 100], [200, 300]), road([200, 0], [210, 14], [210, 300])], [[0, 1, 1, 0], [0, 1, 2, 0]]), drive);
  assert.equal(strips.length, 2);
  const ends = strips.map((strip) => Math.max(...strip.map(([, y]) => y)));
  assert.ok(Math.abs(ends[0] - ends[1]) < 1, 'ends at ' + ends.join(' and '));
});

test('the other carriageway goes along with the road, a street further off does not', () => {
  const strips = cutStreets(network([road([0, 18], [400, 18]), road([0, 60], [400, 60])]), drive);
  assert.equal(strips.length, 1);
  assert.ok(strips[0].every(([, y]) => y === 18));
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
