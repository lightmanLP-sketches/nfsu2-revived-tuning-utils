import assert from 'node:assert/strict';
import test from 'node:test';
import { type Box, covered, placeLabel } from '@nfsu2/analyzer/replay/label-place';

const AREA: Box = [0, 0, 1000, 600];
const SIZES: [number, number][] = [[120, 36], [80, 17]];
type Car = { u: number; v: number };
const boxesOf = (cars: Car[]): number[][] => cars.map(({ u, v }) => [u - 10, v - 10, 20, 20]);

function placeAll(cars: Car[], area = AREA) {
  const taken = boxesOf(cars);
  return cars.map((car) => {
    const placed = placeLabel(car, SIZES, area, taken);
    const cost = covered(placed.box, taken);
    taken.push(placed.box);
    return { ...placed, cost };
  });
}

test('one car gets the full label right above it', () => {
  const [{ box, size }] = placeAll([{ u: 500, v: 300 }]);
  assert.equal(size, 0);
  assert.deepEqual(box, [440, 248, 120, 36]);
});

test('eight cars in a tight pack keep their labels apart', () => {
  const pack = Array.from({ length: 8 }, (_, i) => ({ u: 480 + (i % 4) * 16, v: 290 + Math.floor(i / 4) * 18 }));
  assert.deepEqual(placeAll(pack).map(({ cost }) => cost), Array(8).fill(0));
});

test('at the edge of the picture a label stays inside and off its own car', () => {
  for (const car of [{ u: 5, v: 5 }, { u: 995, v: 595 }, { u: 5, v: 595 }]) {
    const [{ box: [x, y, w, h], cost }] = placeAll([car]);
    assert.ok(x >= 0 && y >= 0 && x + w <= 1000 && y + h <= 600);
    assert.equal(cost, 0);
  }
});

test('with no room for the full label the small one is used', () => {
  const car = { u: 60, v: 50 };
  const [{ size, cost }] = placeAll([car], [0, 0, 124, 84]);
  assert.equal(size, 1);
  assert.equal(cost, 0);
});

test('a label keeps its side of the car while that is free, and moves when it is not', () => {
  const start = { u: 500, v: 300 };
  const first = placeLabel(start, SIZES, AREA, boxesOf([start]));
  const moved = { u: 520, v: 310 };
  const before = { ...first, box: [560, 290, 120, 36] as Box, car: start };
  assert.deepEqual(placeLabel(moved, SIZES, AREA, boxesOf([moved]), before).box, [580, 300, 120, 36]);
  assert.notDeepEqual(placeLabel(moved, SIZES, AREA, [...boxesOf([moved]), [580, 300, 50, 50]], before).box, [580, 300, 120, 36]);
});
