// The Dyno's sliders and the tune planner against a recorded 240SX whose Dyno screens were
// photographed: the shown values, torque curve, gears and top speed are the game's own.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { CarInfo } from '@nfsu2/analyzer/car-info';
import { CarTuning, shownValue, sliderFor } from '@nfsu2/analyzer/analysis/game-tuning';
import { TunePlan, stepOf } from '@nfsu2/analyzer/analysis/tune-plan';
import { automaticShifts } from '@nfsu2/analyzer/features/gearbox';
import { tuneChanges, tuneKey } from '@nfsu2/analyzer/analysis/tuning';
import type { Run } from '@nfsu2/analyzer/model';

const SLIDERS = {
  front_springs: -0.54, front_shocks: -0.93, front_sway_bar: 0.15, front_lowering: -0.14, rear_springs: 0.19, rear_shocks: -0.93,
  rear_sway_bar: -0.6, rear_lowering: 0.92, steering_ratio: 0.5, final_drive: 0.11, gears: [0, 0, 0, 0, 0, 0], nos_duration: 0, nos_torque: 0,
  brake_bias: 0.4, front_tire_grip: 0, rear_tire_grip: 0, front_downforce: 0.51, rear_downforce: 0.08,
  ecu: [-0.62, -0.5, 0.38, 0.38, 0.23, 0, 0, 0.11, 0.11], turbo: [0, 0.01, -0.55, -0.59, 0.24, 0.38, 0.38, 0, 0.01],
};
const TORQUE = [151.575, 183.425, 313.975, 358.625, 450.095, 501.675, 510.175, 471.115, 418.438];
const PARTS = ['weight', 'transmission', 'nitrous', 'engine', 'turbo', 'suspension', 'brakes', 'ecu', 'tires', 'aero'];
const RED_LINE = 8500;
const infoWith = (change: Partial<CarInfo> = {}): CarInfo =>
  ({
    upgrades: { tiers: Object.fromEntries(PARTS.map((part) => [part, 3])), uniques: ['weight', 'engine', 'ecu'] },
    sliders: SLIDERS,
    curve_torque: TORQUE,
    curve_rpm: [800, 1825, 2850, 3875, 4900, 5925, 6950, 7975, 9000],
    gear_ratios: [3.321, 1.902, 1.308, 1.09, 0.92, 0.77],
    gears: 6,
    final_drive: [3.98613, 3.98613],
    ...change,
  }) as unknown as CarInfo;

test('the sliders show what the game’s Dyno screens show', () => {
  const tuning = CarTuning.of('240SX', infoWith());
  const shown = (name: keyof typeof SLIDERS, part: string): string => {
    const rule = tuning?.slider(name, part);
    assert.ok(rule, name);
    return shownValue(rule, SLIDERS[name] as number).toFixed(2);
  };
  const screen = {
    front_springs: '3.35', rear_springs: '9.96', front_shocks: '0.03', rear_shocks: '0.03', front_sway_bar: '10.00', rear_sway_bar: '0.05',
    front_lowering: '-4.13', rear_lowering: '0.38', steering_ratio: '1.20',
  } as const;
  for (const [name, value] of Object.entries(screen)) assert.equal(shown(name as keyof typeof SLIDERS, 'suspension'), value, name);
  assert.equal(shown('final_drive', 'transmission'), '3.99');
  assert.equal(shown('brake_bias', 'brakes'), '0.38');
});

test('a car, a part level or a recording the tables do not cover gives nothing', () => {
  assert.equal(CarTuning.of('SOMETHING NEW', infoWith()), null);
  assert.equal(CarTuning.of('240SX', infoWith({ upgrades: undefined })), null);
  const stock = CarTuning.of('240SX', infoWith({ upgrades: { tiers: { suspension: 0 }, uniques: [] } as unknown as CarInfo['upgrades'] }));
  assert.equal(stock?.slider('front_springs', 'suspension'), null);
  assert.equal(stock?.slider('front_springs', 'missing part'), null);
});

test('a value and its slider lead back to each other', () => {
  const rule = { middle: 5, span: 4, least: 1, most: 8 };
  assert.equal(shownValue(rule, 1), 8);
  assert.equal(sliderFor(rule, 7), 0.5);
  assert.equal(shownValue(rule, sliderFor(rule, 7)), 7);
  assert.equal(sliderFor({ ...rule, span: 0 }, 7), 0);
});

const plan = (): TunePlan => {
  const made = TunePlan.of('240SX', infoWith(), RED_LINE);
  assert.ok(made);
  return made;
};

test('a plan with nothing moved is the car as recorded', () => {
  const outcome = plan().outcome();
  outcome.torque.forEach((torque, i) => assert.ok(Math.abs(torque - TORQUE[i]) < 0.01));
  // the top speed the game reports for this tune, and the speeds of its gears
  assert.equal(outcome.topSpeed.toFixed(2), '100.58');
  assert.deepEqual(outcome.gearSpeeds.map((speed) => Math.round(speed * 3.6)), [76, 133, 193, 231, 274, 327]);
  assert.equal(outcome.frontBrakes?.toFixed(2), '0.31');
});

test('torque taken from one column is given to all nine alike', () => {
  const planned = plan();
  const first = planned.sliders.get('ecu.0');
  assert.ok(first);
  const [was, now] = [planned.outcome(), planned.outcome(new Map([['ecu.0', first.was + 90]]))];
  assert.ok(Math.abs(now.torque[0] - was.torque[0] - 80) < 0.01);
  for (let i = 1; i < was.torque.length; i++) assert.ok(Math.abs(now.torque[i] - was.torque[i] + 10) < 0.01);
});

test('a longer final drive raises every gear, and the brake slider shares the braking', () => {
  const planned = plan();
  const now = planned.outcome(new Map([['final_drive', 3.6], ['brake_bias', 0]]));
  planned.outcome().gearSpeeds.forEach((speed, i) => assert.ok(now.gearSpeeds[i] > speed * 1.1));
  assert.equal(now.frontBrakes, 0.5);
});

test('no plan without recorded sliders', () => {
  assert.equal(TunePlan.of('240SX', infoWith({ sliders: undefined }), RED_LINE), null);
  assert.equal(TunePlan.of('SOMETHING NEW', infoWith(), RED_LINE), null);
});

const carWith = (sliders: Partial<typeof SLIDERS>, change: Partial<CarInfo> = {}): Run =>
  ({ id: 'r', car: '240SX', setup: {}, info: infoWith({ sliders: { ...SLIDERS, ...sliders } as CarInfo['sliders'], ...change }) }) as unknown as Run;

test('a change of tune says from which value to which, and only the columns that moved', () => {
  const before = carWith({});
  const after = carWith({ rear_springs: -0.2, ecu: SLIDERS.ecu.map((value, i) => (i === 3 ? 0 : value)) });
  const changes = tuneChanges(before, after);
  assert.equal(changes.length, 2);
  assert.match(changes[0], /^Springs \(rear\) 9\.96 → \d\.\d\d$/);
  assert.match(changes[1], /^ECU 4,000 rpm \d+ → \d+ N·m$/);
  assert.deepEqual(tuneChanges(before, before), []);
});

test('a slider past its end is the same tune, as it is for the game', () => {
  const [a, b] = [carWith({ rear_springs: 0.5 }), carWith({ rear_springs: 0.9 })];
  assert.deepEqual(tuneChanges(a, b), []);
  assert.equal(tuneKey(a), tuneKey(b));
});

test('a recording without the sliders is not compared slider by slider', () => {
  const changes = tuneChanges(carWith({}, { sliders: undefined }), carWith({}));
  assert.deepEqual(changes, ['Dyno sliders recorded from here on']);
});

test('the same car saved as CSV and compressed is one tune', () => {
  const [full, short] = [1081.5302734375, 1081.530273];
  const ratios = [[3.321000099182129, 0.9200000762939453], [3.321, 0.92]];
  const as = (mass: number, gear_ratios: number[]): Run => carWith({}, { mass, gear_ratios } as Partial<CarInfo>);
  assert.equal(tuneKey(as(full, ratios[0])), tuneKey(as(short, ratios[1])));
  assert.deepEqual(tuneChanges(as(full, ratios[0]), as(short, ratios[1])), []);
  assert.notEqual(tuneKey(as(full, ratios[0])), tuneKey(as(full + 0.01, ratios[0])));
});

test('the planner moves sliders by the steps of the game', () => {
  const rule = { middle: 10, span: -4, least: 7, most: 12 };
  assert.ok(Math.abs(stepOf({ key: 'final_drive', rule, was: 10 }) - 0.12) < 1e-9, '3 hundredths of the span, whichever way it runs');
  assert.equal(stepOf({ key: 'ecu.3', rule, was: 10 }), 0.5, 'a tenth of the range on the graph screens');
  assert.equal(stepOf({ key: 'nos_duration', rule, was: 10 }), 0.5);
});

test('the revs at which the automatic gearbox changes up are read from the recording', () => {
  const gears = [1, 2, 2, 3, 3, 4, 4, 5, 5, 4];
  const run = (manual: number): Run => ({ n: gears.length, c: {
    gear: gears, rpm: [8600, 5000, 8300, 5000, 8350, 5000, 8400, 5000, 6000, 6000], manual: gears.map(() => manual), throttle: gears.map(() => 1),
  } } as unknown as Run);
  assert.deepEqual(automaticShifts(run(0)), { revs: 8350, count: 3 }, 'first gear, where the wheels spin, is left out');
  assert.equal(automaticShifts(run(1)), null);
});
