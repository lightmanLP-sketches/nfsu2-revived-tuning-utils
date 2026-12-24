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

test('the brake table reports real brake torque instead of brake temperature', () => {
  const table = brakeTableOf(deps, [
    segment({
      wheel_brake_torque_0: [30, 40],
      wheel_brake_torque_1: [30, 40],
      wheel_brake_torque_2: [10, 20],
      wheel_brake_torque_3: [10, 20],
    }),
  ]);
  assert.deepEqual(table.cols, [
    'Lap',
    'Peak brake torque front / rear',
    'Brake torque front / rear',
    'Off road (s)',
    'In the air (s)',
  ]);
  assert.deepEqual(table.rows[0].cells, [{ t: 'L1', sw: undefined }, '40 / 20', '70% / 30%', '0.0', '0.0']);
});

test('brake temperature alone no longer creates a brake table row', () => {
  const table = brakeTableOf(deps, [{ c: { brake_temp_fl: [800, 850] }, t: [0, 1], n: 2 } as any]);
  assert.equal(table.rows.length, 0);
});
