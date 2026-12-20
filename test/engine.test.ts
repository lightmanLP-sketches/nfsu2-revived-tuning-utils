// The rev bands of the live overlay's gauges (src/live/engine.ts), on the
// Mustang GT that showed the old red line was wrong: the game says rpmRedline 7000,
// but the engine revs to its limiter at 7500 and its curve goes up to it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { revsOf, bestShift, curveOf, torqueAt } from '../src/live/engine';

const mustang = {
  curve: {
    rpm: [800, 1637.5, 2475, 3312.5, 4150, 4987.5, 5825, 6662.5, 7500],
    torque: [245.18, 289.08, 533.88, 614.58, 662.36, 662.68, 658.48, 589.88, 526.08],
  },
  gearRatios: [3.38, 2.1, 1.4, 1.08, 0.94, 0.8],
};
const car = (gear, rpm = 5000) => ({ rpm, gear, rpmRedline: 7000, rpmMax: 7500 });

test('the real limit is the limiter, not the game red line', () => {
  const r = revsOf(car(3), mustang);
  assert.equal(r.limit, 7500);
  assert.equal(r.known, true);
});

test('the power band starts at peak torque', () => {
  assert.equal(revsOf(car(2), mustang).peak, 4987.5);
});

test('a flat curve: hold each gear to the limiter, and top gear has nowhere to go', () => {
  for (const g of [1, 2, 3, 4, 5]) assert.equal(revsOf(car(g), mustang).shift, 7500, `gear ${g}`);
  assert.equal(revsOf(car(6), mustang).shift, 7500);
});

test('a peaky engine: change up where the next gear pulls harder', () => {
  const peaky = { curve: { rpm: [1000, 4000, 6000, 8000, 9000], torque: [150, 300, 420, 260, 120] }, gearRatios: [3.2, 2.1, 1.5, 1.15] };
  const s = bestShift(curveOf(peaky), peaky.gearRatios, 1, 9000);
  assert.ok(s > 6000 && s < 9000, `shift at ${s}`);
  const after = (s * 2.1) / 3.2;
  assert.ok(torqueAt(curveOf(peaky), after) * 2.1 >= torqueAt(curveOf(peaky), s) * 3.2 - 1e-6);
  assert.equal(revsOf({ rpm: 0, gear: 1, rpmMax: 9000 }, peaky).shift, s);
});

test('no curve yet: rough shares of the limit, and a curve that makes no sense is ignored', () => {
  const r = revsOf(car(2), null);
  assert.equal(r.known, false);
  assert.equal(r.limit, 7500);
  assert.equal(revsOf(car(2), { curve: { rpm: [3000, 2000, 1000], torque: [1, 2, 3] } }).known, false);
  assert.equal(revsOf({ rpm: 1000 }, null).limit, 8000);
});
