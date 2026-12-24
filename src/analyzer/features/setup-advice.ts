// Setup advice (experimental): suggestions for a car's tune, each one from something
// its recordings measured (analysis/setup-evidence.ts).
//
// The change that goes with a finding comes from two places, named under the advice:
// what Need for Speed Underground 2's Performance Tuning menu says each setting does,
// and the usual cause and effect of race-car setup. The game's handling model is not
// published, so every item says how sure it is, and nothing is suggested without a
// measured reason.
import type { HistoryEntry } from './history';
import type { BalanceResult, Run, Segment, SegmentStats } from '../model';
import type { CarInfo } from '../car-info';
import { mean, num } from '../format';
import {
  axleLockSeconds, brakeFade, fullThrottleShares, highestGear, isKeyboardSteering, limiterSeconds, nitrousUse,
  offRoadSeconds, suspensionAtEnd,
} from '../analysis/setup-evidence';

export type Area = 'Brakes' | 'Suspension' | 'Traction' | 'Balance' | 'Gearing' | 'Engine' | 'Nitrous' | 'Steering';
export type Confidence = 'high' | 'medium' | 'low';
export type AdviceSource = 'race' | 'game' | 'both';

/** One change to try. `slider` and `direction` let two findings be checked against each other. */
interface Move {
  text: string;
  slider?: string;
  /** +1 or -1 along the slider; 0 when only the setting is named */
  direction?: number;
  /** the finding this setting answers directly: it keeps the setting when two pull it apart */
  isDirect?: boolean;
}
export interface Advice {
  area: Area;
  title: string;
  why: string;
  moves: Move[];
  /** suggestions left out because a surer finding points the other way */
  dropped: string[];
  confidence: Confidence;
  source: AdviceSource;
}
export interface SetupAdvice {
  run: Run;
  items: Advice[];
}

type AdviceDeps = {
  runHistory: (car: string) => HistoryEntry[];
  balanceOf: (segment: Segment, lo?: number, hi?: number) => BalanceResult | null;
  stats: (segment: Segment) => SegmentStats;
  /** the measured front share of the reported brake torque */
  frontBrakeShare: (run: Run) => number | null;
};

const AREA_ORDER: Area[] = ['Brakes', 'Suspension', 'Traction', 'Balance', 'Gearing', 'Engine', 'Nitrous', 'Steering'];
const CONFIDENCE_RANK: Record<Confidence, number> = { high: 3, medium: 2, low: 1 };
/** the upgrade the game wants before a setting can be tuned */
const NEEDED_PART: Record<string, string> = {
  front_springs: 'suspension', rear_springs: 'suspension', front_sway_bar: 'suspension', rear_sway_bar: 'suspension',
  front_lowering: 'suspension', rear_lowering: 'suspension', steering_ratio: 'suspension', final_drive: 'transmission',
  front_downforce: 'aero', rear_downforce: 'aero', front_tire_grip: 'tires', rear_tire_grip: 'tires', brake_bias: 'brakes',
  nos_duration: 'nitrous', nos_torque: 'nitrous',
};
const SETTING_WORDS: Record<string, [less: string, more: string]> = {
  brake_bias: ['brake bias toward the front', 'brake bias toward the rear'],
  front_springs: ['softer front springs', 'stiffer front springs'],
  rear_springs: ['softer rear springs', 'stiffer rear springs'],
  front_sway_bar: ['a softer front sway bar', 'a stiffer front sway bar'],
  rear_sway_bar: ['a softer rear sway bar', 'a stiffer rear sway bar'],
  front_tire_grip: ['less front tire grip', 'more front tire grip'],
  rear_tire_grip: ['less rear tire grip', 'more rear tire grip'],
  front_downforce: ['less front downforce', 'more front downforce'],
  rear_downforce: ['less rear downforce', 'more rear downforce'],
};
type Step = [slider: string, direction: 1 | -1];
/** What usually answers each imbalance, by corner phase, most direct first. */
const BALANCE_STEPS: Record<'Oversteer' | 'Understeer', Record<'entry' | 'mid' | 'exit', Step[]>> = {
  Oversteer: {
    entry: [['brake_bias', -1], ['front_sway_bar', 1], ['rear_sway_bar', -1]],
    mid: [['rear_sway_bar', -1], ['front_sway_bar', 1], ['rear_tire_grip', 1], ['front_tire_grip', -1]],
    exit: [['rear_springs', -1], ['rear_sway_bar', -1], ['rear_tire_grip', 1]],
  },
  Understeer: {
    entry: [['brake_bias', 1], ['front_springs', -1], ['front_sway_bar', -1], ['front_tire_grip', 1]],
    mid: [['front_sway_bar', -1], ['rear_sway_bar', 1], ['front_tire_grip', 1]],
    exit: [['rear_sway_bar', 1], ['rear_springs', 1], ['front_sway_bar', -1], ['front_tire_grip', 1]],
  },
};
const percent = (share: number): number => Math.round(100 * share);
const listRevs = (revs: number[]): string => revs.map((rpm) => Math.round(rpm).toLocaleString('en')).join(', ');

/** Looks at one recording of a car and collects the findings. */
class AdviceBuilder {
  readonly items: Advice[] = [];
  private readonly info: CarInfo | null;
  private readonly run: Run;
  private readonly laps: Segment[];
  private readonly best: Segment;

  constructor(entry: HistoryEntry, private readonly deps: AdviceDeps) {
    this.run = entry.r;
    this.info = entry.r.info;
    this.laps = entry.l;
    this.best = entry.best;
  }

  private perLap(total: number): number {
    return total / Math.max(1, this.laps.length);
  }

  private add(area: Area, title: string, why: string, moves: (Move | null)[], confidence: Confidence, source: AdviceSource): void {
    this.items.push({ area, title, why, moves: moves.filter((move): move is Move => move !== null), dropped: [], confidence, source });
  }

  /** A setting to move, with the upgrade it needs when the car has the part stock. */
  private move(slider: string, direction: number, text = SETTING_WORDS[slider]?.[direction > 0 ? 1 : 0] ?? '', isDirect = false): Move {
    const part = NEEDED_PART[slider];
    const isLocked = this.info?.upgrades?.tiers[part] === 0;
    return { slider, direction, isDirect, text: text + (isLocked ? ' (needs a ' + part + ' upgrade to tune)' : '') };
  }

  collect(): Advice[] {
    this.brakes();
    this.balance();
    this.traction();
    this.travel('front');
    this.travel('rear');
    this.offRoad();
    this.steering();
    this.gearing();
    this.engine();
    this.nitrous();
    settleConflicts(this.items);
    return this.items;
  }

  private brakes(): void {
    const front = this.deps.frontBrakeShare(this.run);
    const locks = axleLockSeconds(this.laps);
    const smallStep = ', a small step (about a tenth of the slider)';
    const over = ' over ' + this.laps.length + (this.laps.length > 1 ? ' laps' : ' lap');
    let isFrontLocking = false;
    let isRearLocking = false;
    if (front !== null && locks) {
      isRearLocking = locks.rear > Math.max(0.5, locks.front * 1.5) && percent(front) < 55;
      isFrontLocking = locks.front > Math.max(0.5, locks.rear * 1.5) && percent(front) > 55;
    }
    if (locks && front !== null && isRearLocking)
      this.add('Brakes', 'The rear wheels lock more than the fronts',
        num(locks.rear, 1) + ' s of rear lock-up against ' + num(locks.front, 1) + ' s front' + over + ', with ' + (100 - percent(front)) + '% of the reported brake torque on the rear.',
        [this.move('brake_bias', -1, 'move the brake bias toward the front' + smallStep, true)], locks.rear > 2 ? 'high' : 'medium', 'race');
    else if (locks && front !== null && isFrontLocking)
      this.add('Brakes', 'The front wheels lock more than the rears',
        num(locks.front, 1) + ' s of front lock-up against ' + num(locks.rear, 1) + ' s rear' + over + ', with ' + percent(front) + '% of the reported brake torque on the front.',
        [this.move('brake_bias', 1, 'move the brake bias toward the rear' + smallStep, true)], locks.front > 2 ? 'high' : 'medium', 'race');
    const fade = brakeFade(this.laps);
    if (!fade || fade.drop <= 0.06) return;
    this.add('Brakes', 'The brakes fade when hot',
      'On full brakes the car slows ' + percent(fade.drop) + '% less once the front brakes pass about ' + fade.hotFrom + ' °C (' + num(fade.hot, 1) + ' against ' + num(fade.cool, 1) + ' m/s²).',
      [
        { text: 'brake a little earlier where Tires and brakes shows the brakes peaking' },
        !isRearLocking && front !== null && front > 0.55 ? this.move('brake_bias', 1, 'a little more rear bias, to share the heat') : null,
      ],
      fade.drop > 0.12 ? 'high' : 'medium', 'race');
  }

  private balance(): void {
    const { balanceOf } = this.deps;
    const balance = balanceOf(this.best);
    if (!balance || (balance.word !== 'Oversteer' && balance.word !== 'Understeer')) return;
    const fast = balanceOf(this.best, 200, 1e9);
    const slow = balanceOf(this.best, 40, 120);
    // only in fast corners: aerodynamics, not the suspension
    const isAero = fast?.word === balance.word && slow?.word !== balance.word;
    const phase = (balance.where ?? 'mid') as 'entry' | 'mid' | 'exit';
    const steps: Step[] = [...BALANCE_STEPS[balance.word][phase]];
    if (isAero) steps.push(balance.word === 'Oversteer' ? ['rear_downforce', 1] : ['front_downforce', 1]);
    const share = balance.word === 'Oversteer' ? balance.over : balance.under;
    const where = balance.where ? ' on corner ' + balance.where : '';
    this.add('Balance', balance.word + where,
      balance.word + ' in ' + num(share, 0) + '% of cornering time on the best lap (' + num(balance.over, 0) + '% over, ' + num(balance.under, 0) + '% under)' +
        (balance.where ? ', strongest on ' + balance.where : '') + (isAero ? ', and mostly in fast corners (over 200 km/h)' : '') + '.',
      steps.map(([slider, direction]) => this.move(slider, direction)), share >= 25 ? 'high' : share >= 15 ? 'medium' : 'low', 'both');
  }

  private traction(): void {
    const spin = this.perLap(this.laps.reduce((sum, lap) => sum + (this.deps.stats(lap).spin ?? 0), 0));
    if (spin <= 1.5) return;
    const gentler: Move = { text: 'gentler throttle out of slow corners' };
    const moves = this.info?.drivetrain === 'FWD'
      ? [this.move('front_springs', -1), this.move('front_tire_grip', 1), gentler]
      : [this.move('rear_springs', -1), this.move('rear_sway_bar', -1), this.move('rear_tire_grip', 1),
          { text: 'less ECU torque low in the revs (pull the first ECU notches down), where the wheels spin as you leave slow corners' }, gentler];
    this.add('Traction', 'Wheelspin', num(spin, 1) + ' s of wheelspin per lap.', moves, spin > 3 ? 'high' : 'medium', 'race');
  }

  private travel(axle: 'front' | 'rear'): void {
    const end = suspensionAtEnd(this.laps, axle);
    if (!end || end.overall < 0.12) return;
    const isAtSpeed = end.fast !== null && end.fast >= end.overall * 1.5;
    this.add('Suspension', 'The ' + axle + ' suspension reaches its maximum recorded compression',
      'The ' + axle + ' wheels are at the maximum compression this take recorded ' + percent(end.overall) + '% of the time on the road' +
        (isAtSpeed ? ', rising to ' + percent(end.fast as number) + '% above 200 km/h, where downforce presses the car down' : '') +
        '. There the springs have nothing left to give, so bumps and weight transfer go straight into the car.',
      [
        this.move(axle + '_springs', 1, undefined, true),
        this.move(axle + '_lowering', 0, 'a little more ' + axle + ' ride height'),
        isAtSpeed ? this.move(axle + '_downforce', -1, undefined, true) : null,
      ],
      end.overall > 0.25 ? 'high' : 'medium', 'race');
  }

  private offRoad(): void {
    const off = this.perLap(offRoadSeconds(this.laps)?.off ?? 0);
    if (off <= 3) return;
    this.add('Suspension', 'Time off the road', num(off, 1) + ' s per lap with a wheel on a non-road surface.',
      [this.move('front_lowering', 0, 'a little more ride height (more clearance for bumps and kerbs)'),
        { text: 'or, if those are shortcuts you mean to take, keep it and enjoy them' }],
      'low', 'race');
  }

  private steering(): void {
    // with a keyboard every press is full lock
    if (isKeyboardSteering(this.laps)) return;
    const presses = mean(this.laps.map((lap) => this.deps.stats(lap).taps)) ?? 0;
    if (presses <= 1.2) return;
    this.add('Steering', 'Full lock, often', num(presses, 1) + ' presses to full steering lock per km: the car often needs all the steering it has.',
      [this.move('steering_ratio', 0, 'a steering ratio with more steering sensitivity')], presses > 2 ? 'medium' : 'low', 'game');
  }

  private gearing(): void {
    const topGear = this.info?.gears || this.info?.gear_ratios.length || 0;
    if (!topGear) return;
    const limiter = this.perLap(limiterSeconds(this.laps, topGear));
    const used = highestGear(this.laps);
    if (limiter > 0.8)
      this.add('Gearing', 'On the rev limiter in top gear',
        num(limiter, 1) + ' s per lap at full throttle on the limiter in gear ' + topGear + ': the car could go faster on those straights.',
        [this.move('final_drive', 0, 'a longer final drive or top gear (toward top speed)')], limiter > 2 ? 'high' : 'medium', 'game');
    else if (topGear > 2 && used > 0 && used < topGear - 1)
      this.add('Gearing', 'The top gears are never used', 'The highest gear used is ' + used + ' of ' + topGear + '.',
        [this.move('final_drive', 0, 'a shorter final drive (toward acceleration), so every gear is used on this track')], 'low', 'game');
  }

  /** Where the engine works, not how the ECU is set: its slider positions are not known for certain. */
  private engine(): void {
    const revs = this.info?.curve_rpm ?? [];
    const shares = this.info?.sliders && revs.length ? fullThrottleShares(this.laps, revs) : null;
    if (!shares) return;
    const busiest = shares.map((share, i) => ({ share, rpm: revs[i] })).sort((a, b) => b.share - a.share).slice(0, 3);
    const busy = busiest.map(({ rpm }) => rpm).sort((a, b) => a - b);
    const idle = revs.filter((_, i) => shares[i] < 0.02);
    if (!idle.length) return;
    this.add('Engine', 'Where the engine spends its full-throttle time',
      percent(busiest.reduce((sum, { share }) => sum + share, 0)) + '% of full-throttle time is near ' + listRevs(busy) + ' rpm, and hardly any near ' + listRevs(idle) + ' rpm.',
      [{ text: "on the game's ECU screen, torque at " + listRevs(busy) + ' rpm, taken from ' + listRevs(idle) + ' rpm if any is there' }], 'low', 'game');
  }

  private nitrous(): void {
    const use = nitrousUse(this.run);
    if (!use) return;
    if (use.dryAt !== null && use.dryAt < 0.75)
      this.add('Nitrous', 'Nitrous runs out early', 'The nitrous was empty ' + percent(use.dryAt) + '% of the way through the race.',
        [this.move('nos_duration', 1, 'longer nitrous duration (the game: useful in longer races)'), { text: 'or save a burst for the last straights' }], 'medium', 'game');
    else if (use.left > 0.4)
      this.add('Nitrous', 'Nitrous left at the finish', percent(use.left) + '% of the nitrous was still there at the finish.',
        [this.move('nos_torque', 1, 'more nitrous power for a shorter burst'), { text: 'or use it earlier, out of slow corners' }], 'medium', 'game');
  }
}

/**
 * Never two directions for one setting. The finding a setting answers directly keeps it,
 * then the surer finding, then the earlier area; the other one says what was left out.
 */
function settleConflicts(items: Advice[]): void {
  const weight = (item: Advice, move: Move): number =>
    (move.isDirect ? 100 : 0) + CONFIDENCE_RANK[item.confidence] * 10 - AREA_ORDER.indexOf(item.area);
  const directed = items
    .flatMap((item) => item.moves.filter((move) => move.slider && move.direction).map((move) => ({ item, move })))
    .sort((a, b) => weight(b.item, b.move) - weight(a.item, a.move));
  const settled = new Map<string, { item: Advice; move: Move }>();
  for (const entry of directed) {
    const { item, move } = entry;
    const winner = settled.get(move.slider as string);
    if (!winner) settled.set(move.slider as string, entry);
    else if (winner.move.direction !== move.direction) {
      item.moves = item.moves.filter((other) => other !== move);
      item.dropped.push(move.text.replace(/ \(needs [^)]*\)$/, '') + ' (the finding "' + winner.item.title + '" points the other way)');
    }
  }
}

/** Advice for a car from its newest recording on this route; null without one. */
export function setupAdvice(car: string, deps: AdviceDeps): SetupAdvice | null {
  const history = deps.runHistory(car);
  const newest = history[history.length - 1];
  return newest ? { run: newest.r, items: new AdviceBuilder(newest, deps).collect() } : null;
}
