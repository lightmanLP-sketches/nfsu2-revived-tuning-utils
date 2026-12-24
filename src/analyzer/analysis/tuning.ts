// Tune identity and change summaries from the optional car data the 4.2
// recorder saves (see car-info.ts). A take without car-info has `info: null`:
// there are no facts to compare and the tune is unknown. A take can hold
// several snapshots (one row per car/tune change): segment calls resolve the
// snapshot active at the segment's start; run calls use their own `.info`
// (the first snapshot unless a caller supplies a per-tune view).
//
// The game reports the numbers a tune really changes (engine and gearing);
// suspension values typed by the driver count as part of the tune too.

import { infoAt, type CarInfo, type Upgrades } from '../car-info';
import { movedSliders, shownSliders, sliderChanges, sliderSetName } from './tune-sliders';
import { PART_NAMES, SAME_RATIO } from './tuning-catalog';
import { num } from '../format';
import type { Run, Segment } from '../model';
import { SETUP as DEFAULT_SETUP } from '../settings/defaults';

type TuneSubject = Run | Segment;

const runOf = (x: TuneSubject | null | undefined): Run => (x && 'run' in x ? x.run : (x as Run));
const infoOf = (x: TuneSubject | null | undefined): CarInfo | null => {
  if (!x) return null;
  if ('run' in x) return infoAt(x.run, x.i0 ?? 0);
  return x.info ?? null;
};
export const activeInfo = (x: TuneSubject | null | undefined): CarInfo | null => infoOf(x);

interface Fact {
  name: string;
  text: string;
  /** full-precision spelling used only when two display strings collide */
  exact: string;
  /** exact canonical identity for tune keys and change detection */
  key: string;
  label?: boolean;
  /** one of the Dyno's sliders */
  isSlider?: boolean;
}

const SLIDERS = 'Dyno sliders';

/**
 * A number as it counts for telling tunes apart. A compressed recording keeps six decimals
 * and a CSV all of them: the same car must not become two tunes over that.
 */
const steady = (value: number | null): number => Number((value ?? 0).toPrecision(7));

/** "Engine 3, ECU 2★, …": the tier of every part, a star on a Unique one. */
function partsFact(upgrades: Upgrades): Fact {
  const text = PART_NAMES.filter(([part]) => upgrades.tiers[part] !== undefined)
    .map(([part, name]) => name + ' ' + (upgrades.tiers[part] || 'stock') + (upgrades.uniques.includes(part) ? '★' : ''))
    .join(', ');
  return { name: 'Parts', text, exact: text, key: 'parts:' + text };
}

/** Each slider as the Dyno shows it; a name for the whole set when that is not known. */
function sliderFacts(car: string, info: CarInfo): Fact[] {
  const shown = shownSliders(car, info);
  if (shown.length) return shown.map(({ name, text, key }) => ({ name, text, exact: text, key: name + ':' + key, isSlider: true }));
  const set = sliderSetName(info);
  return set ? [{ name: SLIDERS, text: set, exact: set, key: set, isSlider: true }] : [];
}

function factEntriesOfInfo(i: CarInfo | null, car: string): Fact[] {
  if (!i) return [];
  const out: Fact[] = [];
  const n = (x: number | null): number | null => (x == null ? null : x);
  if (n(i.power)) {
    const hp = (n(i.power) as number) / 745.7;
    out.push({ name: 'Power', text: Math.round(hp) + ' hp', exact: num(hp, 2) + ' hp', key: 'power:' + steady(i.power) });
  }
  if (n(i.mass)) {
    out.push({ name: 'Weight', text: Math.round(n(i.mass) as number) + ' kg', exact: num(i.mass, 1) + ' kg', key: 'mass:' + steady(i.mass) });
  }
  if (i.drivetrain) {
    const rear = n(i.rear_share);
    const text = i.drivetrain + (rear != null && i.drivetrain === 'AWD' ? ' (' + Math.round(100 * rear) + '% rear)' : '');
    out.push({
      name: 'Drive',
      text,
      exact: i.drivetrain + (rear != null && i.drivetrain === 'AWD' ? ' (' + num(100 * rear, 1) + '% rear)' : ''),
      key: 'drive:' + i.drivetrain + ':' + (rear === null ? '' : steady(rear)),
    });
  }
  if (i.gear_ratios.length) {
    out.push({
      name: 'Gear ratios',
      text: i.gear_ratios.map((x) => num(x, 2)).join(' / '),
      exact: i.gear_ratios.map((x) => num(x, 3)).join(' / '),
      key: 'gears:' + i.gear_ratios.map(steady).join(','),
    });
  }
  if (i.final_drive.length) {
    const text =
      i.final_drive.length < 2 || Math.abs(i.final_drive[0] - i.final_drive[1]) < SAME_RATIO
        ? num(i.final_drive[0], 2)
        : 'front ' + num(i.final_drive[0], 2) + ', rear ' + num(i.final_drive[1], 2);
    const exact =
      i.final_drive.length < 2 || Math.abs(i.final_drive[0] - i.final_drive[1]) < SAME_RATIO
        ? num(i.final_drive[0], 3)
        : 'front ' + num(i.final_drive[0], 3) + ', rear ' + num(i.final_drive[1], 3);
    out.push({ name: 'Final drive', text, exact, key: 'final:' + i.final_drive.map(steady).join(',') });
  }
  if (i.nitrous_max != null) {
    const fitted = n(i.nitrous_max) > 0;
    out.push({ name: 'Nitrous', text: fitted ? 'fitted' : 'none', exact: fitted ? 'fitted' : 'none', key: 'nos:' + fitted });
  }
  if (n(i.boost_max)) {
    const boost = 100 * (n(i.boost_max) as number);
    out.push({
      name: 'Turbo',
      text: Math.round(boost) + '% peak boost',
      exact: num(boost, 2) + '% peak boost',
      key: 'boost:' + steady(i.boost_max),
    });
  }
  if (i.curve_torque.length && i.curve_rpm.length === i.curve_torque.length) {
    let k = 0;
    i.curve_torque.forEach((t, j) => {
      if (t > i.curve_torque[k]) k = j;
    });
    if (i.curve_torque[k] > 0)
      out.push({
        name: 'Peak torque',
        text: Math.round(i.curve_torque[k]) + ' Nm at ' + Math.round(i.curve_rpm[k]).toLocaleString('en') + ' rpm',
        exact: num(i.curve_torque[k], 1) + ' Nm at ' + num(i.curve_rpm[k], 0) + ' rpm',
        key: 'torque:' + steady(i.curve_torque[k]) + '@' + steady(i.curve_rpm[k]),
      });
  }
  out.push(...sliderFacts(car, i));
  if (i.upgrades) out.push(partsFact(i.upgrades));
  if (i.dyno_setup) {
    const text = i.dyno_setup + (i.dyno_custom ? ', custom' : '');
    out.push({ name: 'Dyno slot', text, exact: text, key: 'dyno:' + text, label: true });
  }
  return out;
}

/** What the recorder captured about the car, as [name, text] pairs. */
export function carFacts(x: TuneSubject): [string, string][] {
  return factEntriesOfInfo(infoOf(x), runOf(x).car).map((f) => [f.name, f.text]);
}

function evidenceEntries(i: CarInfo | null, car: string): Fact[] {
  return factEntriesOfInfo(i, car).filter((f) => !f.label);
}

function evidenceKeyOfInfo(i: CarInfo | null, car: string): string {
  return evidenceEntries(i, car)
    .map((f) => f.name + '=' + f.key)
    .join('\u0000');
}

/** Facts that tell tunes apart (engine, gearing; Dyno slot is a label). */
export function evidence(x: TuneSubject): [string, string][] {
  return evidenceEntries(infoOf(x), runOf(x).car).map((f) => [f.name, f.text]);
}

/** Optional labels (Dyno slot/custom) shown but never counted. */
export function labelsOf(x: TuneSubject): [string, string][] {
  return factEntriesOfInfo(infoOf(x), runOf(x).car)
    .filter((f) => f.label)
    .map((f) => [f.name, f.text]);
}

/** Labels that differ between two recordings; shown, not counted. */
export function labelChanges(a: TuneSubject, b: TuneSubject): string[] {
  const la = new Map(labelsOf(a)), lb = new Map(labelsOf(b)), out: string[] = [];
  if (la.size && lb.size)
    for (const k of new Set([...la.keys(), ...lb.keys()])) {
      const x = la.get(k), y = lb.get(k);
      if (x !== y) out.push(k + ' ' + (x ?? 'not set') + ' → ' + (y ?? 'not set'));
    }
  return out;
}

/** Typed setup values that count as part of the tune. */
export function typedFacts(x: TuneSubject, setupKeys: string[] = DEFAULT_SETUP): [string, string][] {
  const r = runOf(x);
  return setupKeys.filter((k) => r?.setup && r.setup[k]).map((k) => [k, r.setup[k]] as [string, string]);
}

function setupKeyOf(x: TuneSubject, setupKeys: string[] = DEFAULT_SETUP): string {
  const r = runOf(x);
  return setupKeys.map((k) => (r?.setup && r.setup[k]) || '').join('|');
}

function tuneKeyFor(x: TuneSubject, info: CarInfo | null, setupKeys: string[]): string {
  const r = runOf(x);
  return r.car + '|' + evidenceKeyOfInfo(info, r.car) + '|' + setupKeyOf(r, setupKeys);
}

export function tuneKey(x: TuneSubject, setupKeys: string[] = DEFAULT_SETUP): string {
  return tuneKeyFor(x, infoOf(x), setupKeys);
}

/** Tunes of one car get letters in the order they were first recorded. */
export function tuneName(x: TuneSubject, all: TuneSubject[], setupKeys: string[] = DEFAULT_SETUP): string {
  const run = runOf(x);
  if (!evidence(x).length && !typedFacts(x, setupKeys).length) return 'tune unknown';
  const entries: { run: Run; info: CarInfo | null; at: number }[] = [];
  for (const q of all) {
    const r = runOf(q);
    if (!r || r.car !== run.car) continue;
    if ('run' in q) entries.push({ run: r, info: infoOf(q), at: 0 });
    else if (r.info_snapshots?.length)
      for (const snap of r.info_snapshots) entries.push({ run: r, info: snap.info, at: snap.at });
    else entries.push({ run: r, info: r.info ?? null, at: 0 });
  }
  entries.sort(
    (a, b) =>
      (a.run.when ?? 0) - (b.run.when ?? 0) ||
      (a.run.id < b.run.id ? -1 : a.run.id > b.run.id ? 1 : 0) ||
      a.at - b.at,
  );
  const keys: string[] = [];
  for (const e of entries) {
    if (!evidenceEntries(e.info, e.run.car).length && !typedFacts(e.run, setupKeys).length) continue;
    const k = tuneKeyFor(e.run, e.info, setupKeys);
    if (!keys.includes(k)) keys.push(k);
  }
  let i = keys.indexOf(tuneKey(x, setupKeys));
  if (i < 0) i = keys.length;
  return 'tune ' + (i < 26 ? String.fromCharCode(65 + i) : i + 1);
}

function changesOfSliders(a: TuneSubject, b: TuneSubject): string[] {
  const [before, after] = [infoOf(a) as CarInfo, infoOf(b) as CarInfo];
  const [was, is] = [shownSliders(runOf(a).car, before), shownSliders(runOf(b).car, after)];
  if (was.length && is.length) return sliderChanges(was, is);
  const [setBefore, setAfter] = [sliderSetName(before), sliderSetName(after)];
  if (setBefore === setAfter) return [];
  if (!setBefore || !setAfter) return [SLIDERS + (setAfter ? ' recorded from here on' : ' not recorded here')];
  return [SLIDERS + ' changed: ' + movedSliders(before, after).join(', ')];
}

/** What is different between two recordings' car data and typed setups. */
export function tuneChanges(a: TuneSubject, b: TuneSubject, setupKeys: string[] = DEFAULT_SETUP): string[] {
  const ea = evidenceEntries(infoOf(a), runOf(a).car),
    eb = evidenceEntries(infoOf(b), runOf(b).car),
    // the sliders are compared on their own, below
    ca = new Map(ea.filter((f) => !f.isSlider).map((f) => [f.name, f])),
    cb = new Map(eb.filter((f) => !f.isSlider).map((f) => [f.name, f])),
    both = ca.size && cb.size,
    out: string[] = [];
  if (both)
    for (const k of new Set([...ca.keys(), ...cb.keys()])) {
      const x = ca.get(k),
        y = cb.get(k);
      if ((x?.key ?? '') !== (y?.key ?? '')) {
        const from = x ? (y && x.text === y.text ? x.exact : x.text) : 'not set';
        const to = y ? (x && x.text === y.text ? y.exact : y.text) : 'not set';
        out.push(k + ' ' + from + ' → ' + to);
      }
    }
  if (both) out.push(...changesOfSliders(a, b));
  const ta = new Map(typedFacts(a, setupKeys)),
    tb = new Map(typedFacts(b, setupKeys));
  for (const k of new Set([...ta.keys(), ...tb.keys()])) {
    const x = ta.get(k),
      y = tb.get(k);
    if (x !== y) out.push(k + ' ' + (x ?? 'not set') + ' → ' + (y ?? 'not set'));
  }
  return out;
}
