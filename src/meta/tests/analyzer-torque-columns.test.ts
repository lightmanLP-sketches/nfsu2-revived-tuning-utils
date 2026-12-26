// The ECU and turbo columns against moves made by the game's own code (REG-90011).
import assert from 'node:assert/strict';
import test from 'node:test';
import type { CarInfo } from '@nfsu2/analyzer/car-info';
import { CarTuning } from '@nfsu2/analyzer/analysis/game-tuning';
import { moveColumn } from '@nfsu2/analyzer/analysis/torque-columns';

const rulesOf = (car: string, tiers: Record<string, number>, screen: 'ecu' | 'turbo') => {
  const rules = CarTuning.of(car, { upgrades: { tiers, uniques: [] } } as unknown as CarInfo)?.[screen]();
  assert.ok(rules);
  return rules;
};
const total = (values: number[]): number => values.reduce((sum, value) => sum + value, 0);
const isNear = (values: number[], expected: number[], margin = 0.3): void =>
  values.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) < margin, 'column ' + (i + 1) + ': ' + value + ', in the game ' + expected[i]));

test('moving a column down pulls its neighbour along and raises the others, as in the game', () => {
  const rules = rulesOf('240SX', { engine: 3, ecu: 3 }, 'ecu');
  const start = rules.map(({ middle }) => middle);
  // two columns are at their most already and cannot take any
  isNear(moveColumn(rules, start, 3, 250), [215, 230, 245, 250, 295, 324, 304.5, 260, 230]);
});

test('a move on a car with other parts comes out the same', () => {
  const start = [236.9, 273.05, 296.13, 319.82, 348.6, 343.51, 331.66, 284.28, 248.75];
  isNear(moveColumn(rulesOf('IS300', { engine: 2, ecu: 2 }, 'ecu'), start, 8, 229.26), [241.77, 277.92, 301, 324.69, 348.6, 348.38, 331.66, 279.41, 229.26]);
});

test('the total stays, no column leaves its range, and nothing moved is nothing changed', () => {
  for (const screen of ['ecu', 'turbo'] as const) {
    const rules = rulesOf('SKYLINE', { engine: 3, ecu: 3, turbo: 3 }, screen);
    const start = rules.map(({ middle, least, most }) => Math.min(most, Math.max(least, middle)));
    assert.deepEqual(moveColumn(rules, start, 4, start[4]), start);
    rules.forEach((rule, column) => {
      for (const target of [rule.least, (rule.least + rule.most) / 2, rule.most]) {
        const after = moveColumn(rules, start, column, target);
        assert.ok(Math.abs(total(after) - total(start)) < 0.5, screen + ' ' + column + ': ' + (total(after) - total(start)));
        after.forEach((value, i) => assert.ok(value >= rules[i].least && value <= rules[i].most));
      }
    });
  }
});

test('a degenerate row or an out-of-range column does not hang or invent columns', () => {
  const rules = rulesOf('240SX', { engine: 3, ecu: 3 }, 'ecu');
  const start = rules.map(({ middle }) => middle);
  assert.deepEqual(moveColumn(rules, [], 0, 1), []);
  assert.deepEqual(moveColumn(rules, [start[0]], 0, rules[0].most), [rules[0].most]);
  assert.deepEqual(moveColumn(rules, start, -1, rules[0].most), start);
  assert.deepEqual(moveColumn(rules, start, rules.length, rules[0].most), start);
});
