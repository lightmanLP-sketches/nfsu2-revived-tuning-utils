import assert from 'node:assert/strict';
import test from 'node:test';
import { brakeTableOf } from '../../analyzer/tables/data';

const deps = { isCircuit: true, label: () => 'L1' } as any;

const segment = (columns: Record<string, any[]>) =>
  ({
    c: {
      handbrake: [0, 0],
      wheel_surface_0: ['ROAD', 'ROAD'],
      wheel_surface_1: ['ROAD', 'ROAD'],
      wheel_surface_2: ['ROAD', 'ROAD'],
      wheel_surface_3: ['ROAD', 'ROAD'],
      ...columns,
    },
    t: [0, 1],
    n: 2,
  }) as any;

// what the game sends at full pedal for a 240SX: the same at every press, 4 in all
test('the brake table shows the split of the brake torque, not its constant numbers', () => {
  const table = brakeTableOf(deps, [
    segment({
      wheel_brake_torque_0: [0.62, 0.62],
      wheel_brake_torque_1: [0.62, 0.62],
      wheel_brake_torque_2: [1.38, 1.38],
      wheel_brake_torque_3: [1.38, 1.38],
    }),
  ]);
  assert.deepEqual(table.cols, [
    'Lap',
    'Brake balance front / rear',
    'Off road (s)',
    'In the air (s)',
  ]);
  assert.deepEqual(table.rows[0].cells, [{ t: 'L1', sw: undefined }, '31% / 69%', '0.0', '0.0']);
});

test('brake temperature alone no longer creates a brake table row', () => {
  const table = brakeTableOf(deps, [{ c: { brake_temp_fl: [800, 850] }, t: [0, 1], n: 2 } as any]);
  assert.equal(table.rows.length, 0);
});
