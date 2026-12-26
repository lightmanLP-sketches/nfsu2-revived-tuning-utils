// The road's edges and barriers read from the game's track files.
import assert from 'node:assert/strict';
import test from 'node:test';
import { deflateSync } from 'fflate';
import { GAME_MAPS } from '@nfsu2/analyzer/replay/game-tracks-data';
import { GameTrack, gameTrack } from '@nfsu2/analyzer/replay/game-tracks';

const PLACES_PER_M = 8;
const WIDTHS_PER_M = 4;
const packed = (numbers: number[]): string => btoa(String.fromCharCode(...deflateSync(new Uint8Array(Int16Array.from(numbers).buffer))));
/** a straight road along x, 100 m, 6 m to the left and 4 m to the right of its points */
const SIDES = (6 * WIDTHS_PER_M) | ((4 * WIDTHS_PER_M) << 8);
const straight = [2, 0, 0, 0, SIDES, 100 * PLACES_PER_M, 0, 0, SIDES];
/** a barrier along the road from 40 to 60 m, 3 m to its left */
const barriers = [40, 3, 60, 3].map((metres) => metres * PLACES_PER_M);
const track = new GameTrack({ tracks: [1], isOriginal: true, roads: packed(straight), barriers: packed(barriers), barriersOf: { 1: packed([0]) } }, 1);

test('the road reaches as far as its two widths, wherever the car is on it', () => {
  const near = (actual: [number, number] | null, wanted: [number, number]): void => {
    assert.ok(actual);
    actual.forEach((side, i) => assert.ok(Math.abs(side - wanted[i]) < 0.05, side + ' is not ' + wanted[i]));
  };
  near(track.sides(50, 0, 0, 0, 1), [-4, 6]);
  near(track.sides(50, 2, 0, 0, 1), [-6, 4]);
  assert.equal(track.sides(5000, 0, 0, 0, 1), null);
});

test('a barrier closes the road behind it, but not the side a car drove on', () => {
  assert.deepEqual(track.closed([-4, 6], 50, 0, 0, 1, 0, 1), [-4, 3]);
  // the car was nearer to the barrier than a car is wide: it drove past or through it
  assert.deepEqual(track.closed([-4, 6], 50, 0, 0, 1, 2.5, 1), [-4, 6]);
});

test('every map opens, and holds each race once', () => {
  const races = GAME_MAPS.flatMap((map) => map.tracks);
  assert.equal(new Set(races).size, races.length);
  for (const map of GAME_MAPS) assert.ok(gameTrack(map.tracks[0]));
  assert.equal(gameTrack(1), null);
});
