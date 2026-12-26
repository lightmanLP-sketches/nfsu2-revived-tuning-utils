// Setup advice: every item needs a measured reason, and two findings never move one
// setting both ways. And the table of what each change of tune did.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { BalanceResult, Run, Segment, SegmentStats } from '@nfsu2/analyzer/model';
import type { HistoryEntry } from '@nfsu2/analyzer/features/history';
import { setupAdvice } from '@nfsu2/analyzer/features/setup-advice';
import { TuneEffects } from '@nfsu2/analyzer/features/tune-effects';
import { setupAdviceHtml } from '@nfsu2/analyzer/screens/setup-advice';

const SAMPLES = 400;
const column = (value: number | ((i: number) => number)): number[] =>
  Array.from({ length: SAMPLES }, (_, i) => (typeof value === 'function' ? value(i) : value));

function lapWith(columns: Record<string, number[]>, time = 60): Segment {
  return {
    n: SAMPLES, t: column((i) => i * 0.1), kmh: column(150), time, c: { steer: column((i) => (i % 7) / 10), ...columns },
  } as unknown as Segment;
}
const run = (info: Record<string, unknown> = {}): Run =>
  ({ id: 'r', name: 'r', car: 'MIATA', n: SAMPLES, c: {}, info: { gears: 6, gear_ratios: [], curve_rpm: [], sliders: null, upgrades: null, ...info } }) as unknown as Run;
const entry = (lap: Segment, of = run()): HistoryEntry => ({ r: of, base: of, l: [lap], best: lap, typical: lap.time });
const balance = (word: string, where: string | null, over = 0, under = 0): BalanceResult => ({ word, where, over, under, q: (over - under) / 100, n: 99, phase: {}, gap: 0 });

function adviceFor(history: HistoryEntry[], { feel = balance('Balanced', null), front = null as number | null, spin = 0 } = {}) {
  const advice = setupAdvice('MIATA', {
    runHistory: () => history, balanceOf: () => feel, stats: () => ({ spin, taps: 0 }) as unknown as SegmentStats, frontBrakeShare: () => front,
  });
  assert.ok(advice);
  return advice.items;
}

test('nothing measured, nothing suggested', () => {
  assert.deepEqual(adviceFor([entry(lapWith({}))]), []);
  assert.equal(setupAdvice('MIATA', { runHistory: () => [], balanceOf: () => null, stats: () => ({}) as SegmentStats, frontBrakeShare: () => null }), null);
});

const rearLocks = {
  brake: column(1), wheel_slip_long_0: column(0), wheel_slip_long_1: column(0), wheel_slip_long_2: column(-3), wheel_slip_long_3: column(0),
};

test('rear lock-up asks for front brake bias, and keeps it when understeer wants the opposite', () => {
  const items = adviceFor([entry(lapWith(rearLocks))], { front: 0.3, feel: balance('Understeer', 'entry', 5, 40) });
  const brakes = items.find((item) => item.area === 'Brakes');
  const feel = items.find((item) => item.area === 'Balance');
  assert.equal(brakes?.title, 'The rear wheels lock more than the fronts');
  // the game's slider is the other way round: toward its “Rear” is more braking on the front
  assert.match(brakes?.moves[0].text ?? '', /more braking on the front wheels.*toward “Rear”/);
  assert.ok(!feel?.moves.some((move) => move.slider === 'brake_bias'));
  assert.match(feel?.dropped.join() ?? '', /points the other way/);
});

test('a suspension at the end of its travel is no advice: in this game nearly every car is', () => {
  const bottomed = lapWith({ wheel_susp_0: column(0.1), wheel_susp_2: column(0.11), wheel_ground_0: column(1), wheel_ground_2: column(1) });
  assert.deepEqual(adviceFor([entry(bottomed)]), []);
});

test('a setting whose part is stock says which upgrade it needs', () => {
  const stock = run({ upgrades: { tiers: { brakes: 0 }, uniques: [] } });
  const [item] = adviceFor([entry(lapWith(rearLocks), stock)], { front: 0.3 });
  assert.match(item.moves[0].text, /needs a brakes upgrade to tune/);
});

test('wheelspin advice fits the driven axle', () => {
  const [rear] = adviceFor([entry(lapWith({}))], { spin: 2 });
  assert.ok(rear.moves.some((move) => move.slider === 'rear_springs'));
  const [front] = adviceFor([entry(lapWith({}), run({ drivetrain: 'FWD' }))], { spin: 2 });
  assert.ok(front.moves.every((move) => !move.slider?.startsWith('rear')));
});

test('the advice reads as HTML with its method and confidence', () => {
  const html = setupAdviceHtml({ run: run(), items: adviceFor([entry(lapWith(rearLocks))], { front: 0.3 }) });
  assert.match(html, /Likely/);
  assert.doesNotMatch(html, /Strong/, 'nothing is certain: the game does not publish its handling');
  assert.match(html, /How this advice is made/);
});

test('each change of tune is compared best against best with the tune before', () => {
  const [a, b, c] = [run({ mass: 1 }), run({ mass: 1 }), run({ mass: 2 })];
  const history = [entry(lapWith({}, 62), a), entry(lapWith({}, 61), b), entry(lapWith({}, 60), c)];
  const effects = new TuneEffects({
    runHistory: () => history, tuneKey: (subject) => String(subject.info?.mass), tuneName: (subject) => 'tune ' + subject.info?.mass,
    tuneChanges: () => ['Weight 1 → 2', 'Final drive 3 → 4'], fastest: (laps) => [...laps].sort((x, y) => x.time - y.time)[0],
    sections: () => [[0, 100]], corners: () => [], startAffected: () => false,
    segment: (lap) => ({ time: lap.time / 2, in: 0, min: 100, out: 0 }), stats: () => ({ top: 200 }) as SegmentStats,
    balanceOf: () => null, spd: (v) => v, unit: () => 'km/h', num: (v) => String(v),
  });
  const table = effects.table('MIATA');
  assert.equal(table?.rows.length, 1, 'two recordings of one tune are one step');
  const cells = table?.rows[0].cells.map((cell) => (typeof cell === 'object' && cell ? cell.t : cell));
  assert.deepEqual(cells?.slice(0, 4), ['tune 1 → tune 2', 'Weight 1 → 2; Final drive 3 → 4 (several at once)', '−1.00', '−0.50']);
});
