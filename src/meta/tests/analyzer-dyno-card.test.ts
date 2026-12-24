// The Dyno card's readings, its text and HTML, and how tunes are told apart by the
// sliders and the parts.
import assert from 'node:assert/strict';
import test from 'node:test';
import { makeRun } from '../../analyzer/parse';
import type { Run } from '../../analyzer/model';
import { type DynoCard, buildDynoCard, frontBrakeShare, notchRange } from '../../analyzer/features/dyno-card';
import { dynoCardText } from '../../analyzer/features/dyno-text';
import { dynoCardHtml } from '../../analyzer/screens/dyno-card';
import { gearData } from '../../analyzer/features/gears';
import { tuneChanges, tuneKey } from '../../analyzer/analysis/tuning';

const RATIOS = [3, 2, 1];
const FINAL_DRIVE = 4;
const KMH = (metresPerSecond: number): number => metresPerSecond * 3.6;

/** A take of a car in second gear, its revs following its speed. */
function take(facts: Record<string, string | number>): Run {
  const car: Record<string, string | number> = {
    'info_mass': 1200, 'info_drivetrain': 'RWD', 'info_gears': 3, 'info_nitrous_max': 1, 'info_boost_max': 0,
    'info_final_drive_0': FINAL_DRIVE, 'info_final_drive_1': FINAL_DRIVE + 0.0001,
    ...Object.fromEntries(RATIOS.map((ratio, i) => ['info_gear_ratios_' + i, ratio])),
    ...Object.fromEntries([1000, 4000, 8000].flatMap((rpm, i) => [['info_curve_rpm_' + i, rpm], ['info_curve_torque_' + i, [200, 400, 300][i]]])),
    ...facts,
  };
  const names = Object.keys(car);
  const lines = Array.from({ length: 60 }, (_, i) => {
    const speed = 20 + i * 0.2;
    // 100 rpm per m/s and ratio
    return [i * 0.1, speed, i * 2, 0, 'MIATA', 2, (100 * RATIOS[1] * speed).toFixed(1), 9000, 8500, 0, ...[1, 1, 3, 3], ...names.map((name) => (i ? '' : car[name]))].join(',');
  });
  const head = ['time', 'speed', 'pos.0', 'pos.1', 'carModel', 'gear', 'rpm', 'rpmMax', 'rpmRedline', 'handbrake', ...[0, 1, 2, 3].map((wheel) => 'wheels.brakeTorque.' + wheel), ...names];
  return makeRun({ id: 'x', name: 'x.csv', text: [head.join(','), ...lines].join('\n') });
}

const SLIDERS = {
  'info_dyno_sliders_front_springs': -0.54, 'info_dyno_sliders_rear_springs': 0.19, 'info_dyno_sliders_brake_bias': 0.4,
  'info_dyno_sliders_steering_ratio': 0, 'info_dyno_sliders_nos_duration': 1, 'info_dyno_sliders_turbo_0': 0.5,
  ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => ['info_dyno_sliders_ecu_' + i, i === 0 ? -1 : 0])),
};
const PARTS = { 'info_upgrades_engine': 3, 'info_upgrades_tires': 0, 'info_upgrades_unique_mask': 1, 'info_upgrades_uniques_0': 'engine' };

const cardOf = (run: Run, before: Run | null = null): DynoCard => {
  const card = buildDynoCard(run, before, { gearData: (runs) => gearData(runs), speedText: (speed) => Math.round(KMH(speed)) + ' km/h', lapsOf: (of) => [of] });
  assert.ok(card);
  return card;
};

test('gear top speeds follow the speed per rpm of the recording, at the red line', () => {
  const card = cardOf(take(SLIDERS));
  assert.equal(card.gearRevs, 8500);
  assert.deepEqual(card.gears.map((gear) => Math.round(gear.topSpeed ?? 0)), RATIOS.map((ratio) => Math.round(8500 / (100 * ratio))));
  assert.equal(card.finalDrive, '4.00');
});

test('every slider the game reports is on the card, with its value and its end words', () => {
  const card = cardOf(take({ ...SLIDERS, ...PARTS }));
  const springs = card.suspension.find((row) => row.name === 'Springs');
  assert.deepEqual(springs?.readings.map((reading) => reading?.text), ['−0.54', '+0.19']);
  assert.deepEqual(springs?.readings[0]?.ends, ['soft', 'hard']);
  const bias = card.tires.find((row) => row.name === 'Brake bias')?.readings[0];
  assert.equal(bias?.text, '+0.40');
  assert.ok(bias && Math.abs(bias.position - 0.3) < 1e-9, 'a positive bias sits toward the rear, at the left end');
  assert.equal(card.tires.find((row) => row.name === 'Brake force')?.fact, '25% front · 75% rear, measured');
  assert.deepEqual(card.notches.map((row) => row.name), ['ECU'], 'no turbo row without a turbo');
  assert.equal(card.notches[0].levels[0], 0);
  assert.deepEqual(card.parts.map((part) => [part.name, part.tier, part.isUnique]), [['Engine', 3, true], ['Tires', 0, false]]);
});

test('what moved since the recording before is marked', () => {
  const before = take({ ...SLIDERS, ...PARTS });
  const after = take({ ...SLIDERS, ...PARTS, 'info_dyno_sliders_rear_springs': 0.5, 'info_upgrades_tires': 2 });
  const card = cardOf(after, before);
  const springs = card.suspension.find((row) => row.name === 'Springs');
  assert.equal(springs?.readings[0]?.before, null);
  assert.ok(Math.abs((springs?.readings[1]?.before ?? 0) - 0.595) < 1e-9);
  assert.equal(card.parts.find((part) => part.name === 'Tires')?.before, 0);
  assert.notEqual(tuneKey(before), tuneKey(after));
  assert.deepEqual(tuneChanges(before, after), ['Dyno sliders changed: springs (rear)', 'Parts Engine 3★, Tires stock → Engine 3★, Tires 2']);
});

test('a recording without sliders shows what it has', () => {
  const card = cardOf(take({}));
  assert.equal(card.hasSliders, false);
  assert.deepEqual([card.suspension.length, card.notches.length, card.parts.length], [0, 0, 0]);
  assert.ok(card.specs.some(([name, value]) => name === 'Power' && value === Math.round(((300 * 8000 * 2 * Math.PI) / 60 / 1000) * 1.341) + ' hp'));
  assert.equal(buildDynoCard({ ...take({}), info: null } as Run, null, { gearData: (runs) => gearData(runs), speedText: String, lapsOf: (of) => [of] }), null);
});

test('text and HTML carry the same readings, and the experimental note', () => {
  const card = cardOf(take({ ...SLIDERS, ...PARTS }));
  const text = dynoCardText('MIATA (tune A)', card, (speed) => Math.round(KMH(speed)) + ' km/h');
  assert.match(text, /^BLACKBOX Dyno card \(experimental\): MIATA/);
  assert.match(text, /springs −0\.54 front \/ \+0\.19 rear/);
  assert.match(text, /Engine 3★, Tires stock/);
  const html = dynoCardHtml(card, KMH, 'km/h');
  assert.match(html, /−0\.54/);
  assert.match(html, /Experimental/);
  assert.ok(!html.includes('undefined') && !html.includes('NaN'));
});

test('the brake share ignores the handbrake and takes without the data', () => {
  assert.equal(frontBrakeShare([{ c: { time_s: [0] } as Run['c'], n: 1 }]), null);
  assert.equal(notchRange(0, 9000), '0–1');
  assert.equal(notchRange(8, 8500), '7.6–8.5');
});

test('removed rating/stance fields are not shown as analysis (REG-0061)', () => {
  const card = cardOf(take({ ...SLIDERS, 'info_rating': 712.4, 'info_stance_on': 'true', 'info_stance_front_camber': -2.5 }));
  assert.equal(card.specs.some(([name]) => name === 'Rating'), false);
  assert.doesNotMatch(card.labels, /Stance/);
});
