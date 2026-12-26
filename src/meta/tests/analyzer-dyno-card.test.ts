// The Dyno card's readings, its text and HTML, and how tunes are told apart by the
// sliders and the parts. The game's raw slider numbers are never on it (REG-0046).
import assert from 'node:assert/strict';
import test from 'node:test';
import { makeRun } from '@nfsu2/analyzer/parse';
import type { Run } from '@nfsu2/analyzer/model';
import { type DynoCard, buildDynoCard, frontBrakeShare, thousandsOfRevs } from '@nfsu2/analyzer/features/dyno-card';
import { dynoCardText } from '@nfsu2/analyzer/features/dyno-text';
import { dynoCardHtml } from '@nfsu2/analyzer/screens/dyno-card';
import { gearData } from '@nfsu2/analyzer/features/gears';
import { tuneChanges, tuneKey } from '@nfsu2/analyzer/analysis/tuning';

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

const TYPED = { 'Front spring': '3.65', 'Rear spring': '9.96', 'Front lowering': '-4.13', 'Rear lowering': '0,38', 'Brake bias': '0.26', 'Front tire grip': '10' };
const typedIn = (run: Run, setup: Record<string, string>): Run => Object.assign(run, { setup });

test("the game's raw slider numbers are not shown, and the card says how to add the real ones", () => {
  // a car the game's tables do not have: what its sliders mean is not known
  const run = take({ ...SLIDERS, ...PARTS });
  run.car = 'SOMETHING NEW';
  const card = cardOf(run);
  assert.deepEqual([card.suspension, card.tires], [[], []]);
  assert.equal(card.isIncomplete, true);
  const shown = dynoCardHtml(card, KMH, 'km/h') + dynoCardText('x', card, String);
  for (const raw of ['0.54', '0.19', '0.40', 'ECU <', 'class="dyk']) assert.ok(!shown.includes(raw), raw);
  assert.match(shown, /Your own setup values/);
  assert.ok(card.specs.some(([name, value]) => name === 'Brake balance' && value === '25% front · 75% rear'));
  assert.deepEqual(card.parts.map((part) => [part.name, part.tier, part.isUnique]), [['Engine', 3, true], ['Tires', 0, false]]);
});

test('with the parts recorded, the card shows the values of the Dyno screens by itself', () => {
  const card = cardOf(take({ ...SLIDERS, ...PARTS, 'info_upgrades_suspension': 3, 'info_upgrades_brakes': 3, 'info_upgrades_ecu': 3 }));
  const springs = card.suspension.find((row) => row.name === 'Springs')?.readings;
  assert.equal(springs?.length, 2);
  for (const reading of springs ?? []) assert.match(reading?.text ?? '', /^\d+\.\d\d$/);
  assert.ok(card.tires.some((row) => row.name === 'Brake bias'));
  assert.doesNotMatch(dynoCardHtml(card, KMH, 'km/h'), /-0\.54|−0\.54/);
});

test('typed Dyno values are shown at the place they have in the game', () => {
  const card = cardOf(typedIn(take({ ...SLIDERS, ...PARTS }), TYPED));
  const row = (name: string) => [...card.suspension, ...card.tires].find((each) => each.name === name)?.readings;
  assert.deepEqual(row('Springs')?.map((reading) => [reading?.text, reading?.position?.toFixed(3)]), [['3.65', '0.365'], ['9.96', '0.996']]);
  assert.deepEqual(row('Springs')?.[0]?.ends, ['soft', 'hard']);
  // the game's range is not known for these: the number, and no knob
  assert.deepEqual(row('Lowering, cm')?.map((reading) => [reading?.text, reading?.position]), [['-4.13', null], ['0,38', null]]);
  assert.equal(row('Brake bias')?.[0]?.position, null);
  assert.deepEqual(row('Tire grip')?.map((reading) => reading?.position ?? null), [1, null]);
  assert.equal(row('Shocks'), undefined);
  const html = dynoCardHtml(cardOf(typedIn(take(SLIDERS), { 'Front spring': '12', 'Rear spring': '<b>' })), KMH, 'km/h');
  assert.ok(html.includes('&lt;b&gt;') && !html.includes('class="dyk'), 'out of range or no number: no knob');
});

test('what moved since the recording before is marked', () => {
  const before = typedIn(take({ ...SLIDERS, ...PARTS }), { 'Front spring': '5', 'Rear spring': '5' });
  const after = typedIn(take({ ...SLIDERS, ...PARTS, 'info_dyno_sliders_rear_springs': 0.5, 'info_upgrades_tires': 2, 'info_final_drive_0': 4.2, 'info_final_drive_1': 4.2 }), { 'Front spring': '5.0', 'Rear spring': '7' });
  const card = cardOf(after, before);
  const springs = card.suspension.find((row) => row.name === 'Springs')?.readings;
  assert.deepEqual(springs?.map((reading) => [reading?.isMoved, reading?.before]), [[false, null], [true, 0.5]]);
  assert.equal(card.isFinalDriveMoved, true);
  assert.equal(cardOf(before, before).isFinalDriveMoved, false);
  const tinyBefore = take({ info_final_drive_0: 4, info_final_drive_1: 4 });
  const tinyAfter = take({ info_final_drive_0: 4.004, info_final_drive_1: 4.004 });
  assert.equal(cardOf(tinyAfter, tinyBefore).isFinalDriveMoved, true, 'moves below 2-decimal display precision still count');
  assert.equal(card.parts.find((part) => part.name === 'Tires')?.before, 0);
  assert.notEqual(tuneKey(before), tuneKey(after));
  assert.ok(tuneChanges(before, after).includes('Dyno sliders changed: springs (rear)'));
});

test('a recording without sliders shows what it has', () => {
  const card = cardOf(take({}));
  assert.equal(card.isIncomplete, false);
  assert.deepEqual([card.suspension.length, card.tires.length, card.parts.length], [0, 0, 0]);
  assert.ok(card.specs.some(([name, value]) => name === 'Power' && value === Math.round(((300 * 8000 * 2 * Math.PI) / 60 / 1000) * 1.341) + ' hp'));
  assert.equal(buildDynoCard({ ...take({}), info: null } as Run, null, { gearData: (runs) => gearData(runs), speedText: String, lapsOf: (of) => [of] }), null);
});

test('text and HTML carry the same readings, and the experimental note', () => {
  const card = cardOf(typedIn(take({ ...SLIDERS, ...PARTS }), TYPED));
  const text = dynoCardText('MIATA (tune A)', card, (speed) => Math.round(KMH(speed)) + ' km/h');
  assert.match(text, /^BLACKBOX Dyno card \(experimental\): MIATA/);
  assert.match(text, /springs 3\.65 front \/ 9\.96 rear/);
  assert.match(text, /Engine 3★, Tires stock/);
  const html = dynoCardHtml(card, KMH, 'km/h');
  assert.match(html, /3\.65/);
  assert.match(html, /Experimental/);
  assert.ok(!html.includes('undefined') && !html.includes('NaN'));
});

test('the brake share ignores the handbrake and takes without the data', () => {
  assert.equal(frontBrakeShare([{ c: { time_s: [0] } as Run['c'], n: 1 }]), null);
  assert.deepEqual(thousandsOfRevs(9000), [1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000]);
  assert.equal(thousandsOfRevs(8500).length, 8, 'a column per 1000 rpm, not the limiter in nine');
});

test('removed rating/stance fields are not shown as analysis (REG-0061)', () => {
  const card = cardOf(take({ ...SLIDERS, 'info_rating': 712.4, 'info_stance_on': 'true', 'info_stance_front_camber': -2.5 }));
  assert.equal(card.specs.some(([name]) => name === 'Rating'), false);
  assert.doesNotMatch(card.labels, /Stance/);
});
