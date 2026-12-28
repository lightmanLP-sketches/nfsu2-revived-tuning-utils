// The tune planner on Tuning: the Dyno's sliders for a recorded car or one of a save, and what the
// engine, the gears and the brakes become when they are moved. The arithmetic is in
// analysis/tune-plan.ts; nothing here is written back to a recording. With a save loaded, the plan
// can be written into a copy of it.
import { automaticShifts } from '../features/gearbox';
import { raceStoryOf } from '../features/race-story';
import type { HistoryEntry } from '../features/history';
import type { TorqueScreen } from '../features/dyno-card';
import { TORQUE_STEP, horsepower } from '../features/dyno-card';
import { type Outcome, type PlannedSlider, type SliderKey, TunePlan, columnKey, stepOf } from '../analysis/tune-plan';
import { COLUMNS, sliderFor } from '../analysis/game-tuning';
import { moveColumn } from '../analysis/torque-columns';
import { SAME_TORQUE, SAME_VALUE, movedSliders } from '../analysis/tune-sliders';
import type { SavedChoice } from '../features/save-shelf';
import { SAVED_ID, slidersOf, tuneOf } from '../features/saved-car';
import { RACE_TYPES, TUNE_ORDER, type Tune, byteOf } from '../game-save';
import { SAVE_WARNING } from './save-help';
import type { Run } from '../model';
import { esc } from '../format';
import { torqueGraph } from './dyno-card';

type PlannerDeps = {
  runHistory: (car: string) => HistoryEntry[];
  tuneName: (run: Run) => string;
  dated: (run: Run) => string;
  speed: (metresPerSecond: number) => number;
  unit: () => string;
  copyText: (title: string, text: string) => unknown;
  /** the tune picked in the loaded save, if there is one */
  saved: () => SavedChoice | null;
  saveFile: (name: string, blob: Blob) => Promise<unknown>;
};

interface Field {
  key: SliderKey;
  name: string;
  ends: [string, string];
  digits?: number;
  unit?: string;
}
const FIELDS: readonly [title: string, fields: Field[]][] = [
  ['Gearing, brakes, steering, tires, aero, nitrous', [
    { key: 'final_drive', name: 'Final drive', ends: ['top speed', 'acceleration'] },
    { key: 'brake_bias', name: 'Brake bias', ends: ['“rear”', '“front”'] },
    { key: 'steering_ratio', name: 'Steering ratio', ends: ['less', 'more'] },
    { key: 'front_tire_grip', name: 'Front tire grip', ends: ['weak', 'strong'] },
    { key: 'rear_tire_grip', name: 'Rear tire grip', ends: ['weak', 'strong'] },
    { key: 'front_downforce', name: 'Front downforce', ends: ['weak', 'strong'] },
    { key: 'rear_downforce', name: 'Rear downforce', ends: ['weak', 'strong'] },
    { key: 'nos_duration', name: 'Nitrous', ends: ['power', 'duration'], digits: 1, unit: ' s' },
  ]],
  ['Suspension', [
    { key: 'front_springs', name: 'Front springs', ends: ['soft', 'hard'] },
    { key: 'rear_springs', name: 'Rear springs', ends: ['soft', 'hard'] },
    { key: 'front_shocks', name: 'Front shocks', ends: ['soft', 'hard'] },
    { key: 'rear_shocks', name: 'Rear shocks', ends: ['soft', 'hard'] },
    { key: 'front_sway_bar', name: 'Front sway bar', ends: ['soft', 'hard'] },
    { key: 'rear_sway_bar', name: 'Rear sway bar', ends: ['soft', 'hard'] },
    { key: 'front_lowering', name: 'Front lowering, cm', ends: ['low', 'high'] },
    { key: 'rear_lowering', name: 'Rear lowering, cm', ends: ['low', 'high'] },
  ]],
];
const SCREENS: readonly [slider: 'ecu' | 'turbo', name: string][] = [['ecu', 'ECU'], ['turbo', 'Turbo']];
const RPM_TO_RAD_S = (2 * Math.PI) / 60;
/** the words by which a recording names the Dyno slot it was driven with, in the order of RACE_TYPES; anything else is the first */
const RACE_WORDS: readonly [RegExp, number][] = [[/drag/i, 1], [/drift/i, 2], [/street/i, 3], [/url/i, 4]];
const raceOf = (run: Run): number => RACE_WORDS.find(([word]) => word.test(run.info?.dyno_setup ?? ''))?.[1] ?? 0;
const isSaved = (run: Run): boolean => run.id.startsWith(SAVED_ID);
/** the nitrous screen has one slider, kept as two that mirror each other */
const NITROUS = { slider: 'nos_duration', mirror: 'nos_torque', sum: 200 };
const GRAPH = { width: 450, height: 120, top: 8 };

/** Presses of the game's own slider away from where it was; a press past an end stops there. */
const pressesTo = (slider: PlannedSlider, value: number): number => {
  const presses = (value - slider.was) / stepOf(slider);
  return Math.sign(presses) * Math.ceil(Math.abs(presses) - 0.01);
};
const valueAfter = (slider: PlannedSlider, presses: number): number =>
  Math.max(slider.rule.least, Math.min(slider.rule.most, slider.was + presses * stepOf(slider)));

const signed = (value: number, digits = 0): string => (value > 0 ? '+' : value < 0 ? '−' : '±') + Math.abs(value).toFixed(digits);
const powerAt = (outcome: Outcome, i: number): number => (outcome.torque[i] * outcome.revs[i] * RPM_TO_RAD_S) / 1000;
const peakPower = (outcome: Outcome): number => horsepower(Math.max(...outcome.revs.map((_, i) => powerAt(outcome, i))));

export class TunePlanner {
  /** the sliders moved so far, per recording */
  private readonly plans = new Map<string, Map<SliderKey, number>>();
  /** the recording started from, per car */
  private readonly chosen = new Map<string, string>();
  /** the race type a plan goes to in the save, once picked; else the one it comes from */
  private readonly targets = new Map<string, number>();

  constructor(private readonly deps: PlannerDeps) {}

  private planOf(run: Run): TunePlan | null {
    return TunePlan.of(run.car, run.info, run.c.rpm_redline?.[0] || 0);
  }

  /** The tune of the save when it is this car's, for a plan to start from and to go to. */
  private savedOf(car: string): SavedChoice | null {
    const saved = this.deps.saved();
    return saved?.car.model === car ? saved : null;
  }

  /** What a plan can start from: the tune in the save, then the recordings, newest first. */
  private starts(car: string): Run[] {
    const recorded = this.deps.runHistory(car).map((entry) => entry.r).reverse();
    const saved = this.savedOf(car);
    return [...(saved ? [saved.run] : []), ...recorded].filter((run) => this.planOf(run));
  }

  private static keyOf(run: Run): string {
    return run.id + ':' + run.info_snapshots.findIndex((snapshot) => snapshot.info === run.info);
  }

  /** The section's card; empty when neither a recording nor the save says how the car was set. */
  html(car: string): string {
    const starts = this.starts(car);
    if (!starts.length) return '';
    const run = this.current(car, starts);
    const plan = this.planOf(run) as TunePlan;
    const nameOf = (start: Run): string =>
      isSaved(start) ? 'Your save: ' + start.name : start.name + ' · ' + this.deps.tuneName(start) + ' · ' + this.deps.dated(start);
    const options = starts.map((start) =>
      '<option value="' + esc(TunePlanner.keyOf(start)) + '"' + (start === run ? ' selected' : '') + '>' + esc(nameOf(start)) + '</option>');
    return (
      '<div class="card planner" data-planner="' + esc(car) + '"><div class="row" style="margin-top:0"><label>Start from <select data-plan-start>' + options.join('') +
      '</select></label><button data-plan-reset title="Put every slider back to where it was">Undo my moves</button><button data-plan-copy>Copy as text</button></div>' +
      '<div data-plan-results>' + this.results(plan, this.movedOf(run)) + '</div>' + TunePlanner.conditions(run) + '<div class="dgrid">' +
      SCREENS.map(([slider, name]) => plan.sliders.has(columnKey(slider, 0))
        ? '<div class="dbox"><h4>' + name + '</h4><div class="plangraph" data-plan-graph="' + slider + '">' + this.graph(plan, slider, name, this.movedOf(run)) + '</div></div>'
        : '').join('') +
      FIELDS.map(([title, fields]) => this.fieldBox(title, fields, plan, this.movedOf(run))).join('') +
      '</div>' + this.exportBox(car, run, plan) + '<p class="dim small note">Drag a column of the ECU or turbo graph, or move a slider. As in the game, the ECU and turbo only move torque about: what one column gains the others give up. Engine, gears, top speed and brakes are worked out the way the game does it. Springs, shocks, sway bars, ride height, steering, tire grip and downforce have no figure here: how much they change the handling is not known, so they are only for writing down a whole tune. The gears keep their own ratios.</p></div>'
    );
  }

  /** What about the recording a plan starts from limits its figures. */
  private static conditions(run: Run): string {
    const notes: string[] = [];
    const automatic = automaticShifts(run);
    const redLine = run.c.rpm_redline?.[0];
    if (automatic)
      notes.push('Automatic gearbox: in this recording it changed up at about ' + Math.round(automatic.revs / 50) * 50 + ' rpm' + (redLine ? ' (red line ' + redLine + ')' : '') +
        '. What the engine makes above that only counts in top gear, whatever the peak says.');
    if (raceStoryOf(run))
      notes.push('Recorded in an online race: there the site can limit the ECU and turbo and even out the cars, so the engine here may be weaker than on your Dyno.');
    return notes.map((note) => '<p class="dim small">' + note + '</p>').join('');
  }

  private current(car: string, starts: Run[]): Run {
    return starts.find((run) => TunePlanner.keyOf(run) === this.chosen.get(car)) ?? starts[0];
  }

  private movedOf(run: Run): Map<SliderKey, number> {
    const key = TunePlanner.keyOf(run);
    const moved = this.plans.get(key) ?? new Map<SliderKey, number>();
    this.plans.set(key, moved);
    return moved;
  }

  private fieldBox(title: string, fields: Field[], plan: TunePlan, moved: Map<SliderKey, number>): string {
    const rows = fields.flatMap((field) => {
      const slider = plan.sliders.get(field.key);
      if (!slider || slider.rule.most <= slider.rule.least) return [];
      const now = moved.get(field.key) ?? slider.was;
      const [from, to] = [pressesTo(slider, slider.rule.least), pressesTo(slider, slider.rule.most)];
      return [
        '<label class="planrow' + (moved.has(field.key) ? ' moved' : '') + '"><span>' + field.name + '</span><span class="planslider"><input type="range" data-plan="' + field.key +
        '" min="' + from + '" max="' + to + '" value="' + pressesTo(slider, now) + '"><span class="ends"><span>' + field.ends[0] + '</span><span>' + field.ends[1] + '</span></span></span><em>' + this.text(field, now) + '</em></label>',
      ];
    });
    return rows.length ? '<div class="dbox"><h4>' + title + '</h4>' + rows.join('') + '</div>' : '';
  }

  private text(field: Field, value: number): string {
    return value.toFixed(field.digits ?? 2) + (field.unit ?? '');
  }

  private graph(plan: TunePlan, slider: string, name: string, moved: Map<SliderKey, number>): string {
    const columns: TorqueScreen['columns'] = Array.from({ length: COLUMNS }, (_, i) => {
      const planned = plan.sliders.get(columnKey(slider, i)) as PlannedSlider;
      const now = moved.get(columnKey(slider, i));
      return { value: now ?? planned.was, least: planned.rule.least, most: planned.rule.most, before: now === undefined ? null : planned.was };
    });
    return torqueGraph({ name, columns, top: Math.ceil(Math.max(...columns.map((column) => column.most)) / TORQUE_STEP) * TORQUE_STEP }, true);
  }

  private results(plan: TunePlan, moved: Map<SliderKey, number>): string {
    const [was, now] = [plan.outcome(), plan.outcome(moved)];
    const { speed, unit } = this.deps;
    const kilometres = (value: number): number => Math.round(speed(value));
    const tile = (name: string, value: string, change: number, digits: number, tip: string): string => {
      const isSame = Math.abs(change) < 0.5 * 10 ** -digits;
      return '<span title="' + esc(tip) + '"><i>' + name + '</i><b>' + value + '</b><em>' + (isSame ? '' : signed(change, digits)) + '</em></span>';
    };
    const peak = (outcome: Outcome): number => Math.max(...outcome.torque);
    const top = (outcome: Outcome): number => Math.min(outcome.topSpeed, outcome.limiterSpeed);
    const isLimited = now.limiterSpeed < now.topSpeed;
    const brakes = now.frontBrakes === null || was.frontBrakes === null
      ? ''
      : tile('Brakes', Math.round(100 * now.frontBrakes) + ' / ' + Math.round(100 * (1 - now.frontBrakes)), Math.round(100 * now.frontBrakes) - Math.round(100 * was.frontBrakes), 0, 'percent of the braking on the front / rear wheels; the change is the front’s');
    return (
      '<div class="planout">' +
      tile('Power, hp', String(peakPower(now)), peakPower(now) - peakPower(was), 0, 'peak power, without nitrous') +
      tile('Torque, N·m', peak(now).toFixed(0), peak(now) - peak(was), 0, 'peak torque, without nitrous') +
      tile('Top speed, ' + unit(), String(kilometres(top(now))), kilometres(top(now)) - kilometres(top(was)), 0,
        isLimited ? 'at the rev limiter in top gear; the engine could push to ' + kilometres(now.topSpeed) : 'where the air pushes back as hard as the engine pushes') +
      brakes + '</div><div class="plancurve">' + this.curve(was, now) + '<div><div class="dgears">' +
      now.gearSpeeds.map((gearSpeed, i) => {
        const [value, before] = [kilometres(gearSpeed), kilometres(was.gearSpeeds[i])];
        return '<span' + (value === before ? '' : ' class="m"') + '><i>' + (i + 1) + '</i><b>' + value + '</b><em>' + (value === before ? now.ratios[i].toFixed(2) : signed(value - before)) + '</em></span>';
      }).join('') +
      '</div><p class="dcap">' + unit() + ' at the red line in each gear · final drive ' + now.finalDrive.toFixed(2) + '</p></div></div>' + this.changes(plan, moved)
    );
  }

  /** Torque and power as planned, over the recording's. */
  private curve(was: Outcome, now: Outcome): string {
    const { width, height, top } = GRAPH;
    const end = now.revs[now.revs.length - 1];
    const [torqueTop, powerTop] = [Math.max(...was.torque, ...now.torque), Math.max(...was.revs.map((_, i) => Math.max(powerAt(was, i), powerAt(now, i))))];
    const path = (outcome: Outcome, share: (i: number) => number, kind: string): string =>
      '<path class="' + kind + '" d="' + outcome.revs.map((rpm, i) => (i ? 'L' : 'M') + ((width * rpm) / end).toFixed(1) + ' ' + (height - (height - top) * share(i)).toFixed(1)).join(' ') + '"/>';
    const grid = Array.from({ length: Math.floor(end / 1000) }, (_, i) => {
      const x = ((width * (i + 1) * 1000) / end).toFixed(1);
      return '<line x1="' + x + '" x2="' + x + '" y1="0" y2="' + height + '"/>';
    });
    const axis = Array.from({ length: Math.floor(end / 1000) }, (_, i) => '<i style="left:' + ((100 * (i + 1) * 1000) / end).toFixed(1) + '%">' + (i + 1) + '</i>');
    return (
      '<div class="dplot"><span class="dgraph"><svg class="dcurve" viewBox="0 0 ' + width + ' ' + height + '" preserveAspectRatio="none" role="img" aria-label="Engine curve as planned"><g class="grid">' + grid.join('') + '</g>' +
      path(was, (i) => was.torque[i] / torqueTop, 't was') + path(was, (i) => powerAt(was, i) / powerTop, 'p was') +
      path(now, (i) => now.torque[i] / torqueTop, 't') + path(now, (i) => powerAt(now, i) / powerTop, 'p') +
      '</svg></span><span class="daxis">' + axis.join('') + '</span><div class="dkey"><span class="t">torque</span><span class="p">power</span><span class="w">before</span></div></div>'
    );
  }

  /** What to set in the game, from where to where. */
  private changeList(plan: TunePlan, moved: Map<SliderKey, number>): [name: string, from: string, to: string][] {
    const single = FIELDS.flatMap(([, fields]) => fields).flatMap((field): [string, string, string][] => {
      const [slider, now] = [plan.sliders.get(field.key), moved.get(field.key)];
      return slider && now !== undefined ? [[field.name, this.text(field, slider.was), this.text(field, now)]] : [];
    });
    const columns = SCREENS.flatMap(([slider, name]) =>
      Array.from({ length: COLUMNS }, (_, i) => i).flatMap((i): [string, string, string][] => {
        const [planned, now] = [plan.sliders.get(columnKey(slider, i)), moved.get(columnKey(slider, i))];
        return planned && now !== undefined ? [[name + ' ' + (i + 1) + ',000 rpm', planned.was.toFixed(0) + ' N·m', now.toFixed(0) + ' N·m']] : [];
      }));
    return [...single, ...columns];
  }

  private changes(plan: TunePlan, moved: Map<SliderKey, number>): string {
    const list = this.changeList(plan, moved);
    return (
      '<p class="planlist">' +
      (list.length ? '<b>Set in the game:</b> ' + list.map(([name, from, to]) => '<span>' + esc(name) + ' ' + from + ' → <b>' + to + '</b></span>').join(' ') : '<span class="dim">Nothing moved yet.</span>') + '</p>'
    );
  }

  /** Makes the card work; `redraw` draws the section again when another recording is picked. */
  bind(card: HTMLElement, redraw: () => void): void {
    const car = card.dataset.planner ?? '';
    const starts = this.starts(car);
    if (!starts.length) return;
    const run = this.current(car, starts);
    const plan = this.planOf(run) as TunePlan;
    const moved = this.movedOf(run);
    const show = (): void => {
      (card.querySelector('[data-plan-results]') as HTMLElement).innerHTML = this.results(plan, moved);
    };
    const keep = (key: SliderKey, value: number, same: number): number => {
      const slider = plan.sliders.get(key);
      if (!slider) return value;
      if (Math.abs(value - slider.was) < same) moved.delete(key);
      else moved.set(key, value);
      return moved.get(key) ?? slider.was;
    };
    const set = (key: SliderKey, presses: number): number => {
      const slider = plan.sliders.get(key);
      return slider ? keep(key, valueAfter(slider, presses), SAME_VALUE) : presses;
    };
    const setColumns = (slider: string, values: number[]): void =>
      values.forEach((value, i) => keep(columnKey(slider, i), value, SAME_TORQUE));
    const fields = new Map(FIELDS.flatMap(([, list]) => list).map((field) => [field.key, field]));
    card.addEventListener('input', (event) => {
      const input = event.target as HTMLInputElement;
      const field = fields.get(input.dataset.plan ?? '');
      if (!field) return;
      event.stopPropagation();
      const row = input.closest('.planrow') as HTMLElement;
      (row.querySelector('em') as HTMLElement).textContent = this.text(field, set(field.key, Number(input.value)));
      row.classList.toggle('moved', moved.has(field.key));
      show();
    });
    card.addEventListener('change', (event) => {
      event.stopPropagation();
      const select = event.target as HTMLSelectElement;
      if (select.dataset.planTarget !== undefined) {
        this.targets.set(TunePlanner.keyOf(run), Number(select.value));
        redraw();
      }
      if (select.dataset.planStart === undefined) return;
      this.chosen.set(car, select.value);
      redraw();
    });
    card.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('button');
      if (!button) return;
      event.stopPropagation();
      if (button.dataset.planReset !== undefined) {
        moved.clear();
        redraw();
      }
      if (button.dataset.planCopy !== undefined) this.deps.copyText('Tune plan', this.asText(run, plan, moved));
      if (button.dataset.planSave !== undefined) void this.exportSave(card, car, run, plan, moved, button.dataset.planSave === 'profile').catch((error) => this.showSaveError(card, error));
    });
    card.querySelectorAll<HTMLElement>('[data-plan-graph]').forEach((graph) => this.bindGraph(graph, plan, moved, setColumns, show));
  }

  private bindGraph(graph: HTMLElement, plan: TunePlan, moved: Map<SliderKey, number>, setColumns: (slider: string, values: number[]) => void, show: () => void): void {
    const slider = graph.dataset.planGraph ?? '';
    const name = SCREENS.find(([key]) => key === slider)?.[1] ?? '';
    const planned = Array.from({ length: COLUMNS }, (_, i) => plan.sliders.get(columnKey(slider, i))).flatMap((slider) => (slider ? [slider] : []));
    const rules = planned.map(({ rule }) => rule);
    const now = (): number[] => {
      const over = plan.unsettled(slider, moved);
      return planned.map(({ key, was }) => (moved.get(key) ?? was) - over);
    };
    const draw = (): void => {
      graph.innerHTML = this.graph(plan, slider, name, moved);
      show();
    };
    // a drag is one move from where it began, so that dragging back undoes it
    let drag: { column: number; from: number[] } | null = null;
    const follow = (event: PointerEvent): void => {
      if (!drag) return;
      const area = (graph.querySelector('.dcolumns') as HTMLElement).getBoundingClientRect();
      const top = Number((graph.querySelector('.dscale span') as HTMLElement).textContent);
      const [began, step] = [drag.from[drag.column], stepOf(planned[drag.column])];
      const wanted = top * (1 - (event.clientY - area.top) / area.height);
      setColumns(slider, moveColumn(rules, drag.from, drag.column, began + Math.round((wanted - began) / step) * step));
      draw();
    };
    graph.onpointerdown = (event) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>('[data-column]');
      if (!target) return;
      event.preventDefault();
      drag = { column: Number(target.dataset.column), from: now() };
      graph.setPointerCapture(event.pointerId);
      follow(event);
    };
    graph.onpointermove = follow;
    graph.onpointerup = graph.onpointercancel = () => (drag = null);
    graph.onkeydown = (event) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>('[data-column]');
      const step = { ArrowUp: 1, ArrowDown: -1 }[event.key];
      if (!target || !step) return;
      event.preventDefault();
      event.stopPropagation();
      const column = Number(target.dataset.column);
      const values = now();
      setColumns(slider, moveColumn(rules, values, column, values[column] + step * stepOf(planned[column])));
      draw();
      graph.querySelector<HTMLElement>('[data-column="' + target.dataset.column + '"]')?.focus();
    };
  }

  /** Where the plan goes in the save, and the buttons that write it into a copy. */
  private exportBox(car: string, run: Run, plan: TunePlan): string {
    const saved = this.savedOf(car);
    if (!saved) return '';
    const race = this.targetOf(run, saved);
    const races = RACE_TYPES.map((name, i) => '<option value="' + i + '"' + (i === race ? ' selected' : '') + '>' + name + '</option>').join('');
    const left = FIELDS.flatMap(([, fields]) => fields).filter(({ key }) => !plan.sliders.has(key) && saved.run.info?.fitted?.stageOf(key) === null).map(({ name }) => name.toLowerCase());
    return (
      '<div class="saveout"><h4>Put it in your save</h4><div class="row"><span>Goes to <b>' + esc(saved.save.name + ', ' + saved.car.place + ': ' + car) + '</b></span><label>Race type <select data-plan-target>' + races +
      '</select></label></div>' + this.differences(run, saved, race) +
      (left.length && isSaved(run) ? '<p class="dim small">Not shown, and left as they are in your save: ' + left.join(', ') + '. Only some parts of a stage are fitted, so their numbers are not known.</p>' : '') +
      SAVE_WARNING + '<div class="row"><button class="primary" data-plan-save="profile" title="A zip with this one profile: Restore leaves everything else alone">Save edited profile</button>' +
      '<button data-plan-save="all" title="The whole backup with this one tune changed: Restore replaces everything in that browser">Save full backup</button></div><p class="savedone" data-plan-saved role="status" hidden></p></div>'
    );
  }

  private targetOf(run: Run, saved: SavedChoice): number {
    return this.targets.get(TunePlanner.keyOf(run)) ?? (isSaved(run) ? saved.race : raceOf(run));
  }

  /** For a plan that starts from a recording: how that tune differs from the one it will replace. */
  private differences(run: Run, saved: SavedChoice, race: number): string {
    const { info } = run;
    if (isSaved(run) || !info?.sliders || !info.upgrades) return '';
    const names = movedSliders({ ...info, sliders: this.slidersIn(saved, race) }, info);
    const { tiers, uniques } = info.upgrades;
    const now = saved.run.info?.upgrades;
    const isOtherParts = Object.entries(tiers).some(([part, tier]) => now?.tiers[part] !== tier) || uniques.length !== now?.uniques.length || uniques.some((part) => !now.uniques.includes(part));
    return (
      '<p class="small">' + (names.length
        ? 'The recording’s tune replaces the one in your save. They differ in: ' + esc(names.join(', ')) + '. That is normal if you changed the tune since, or if it was driven in another race type.'
        : 'The recording’s tune is the same as the one in your save.') +
      (isOtherParts ? ' <b>The car had other parts when it was recorded</b>, so the same slider positions give other numbers on it now.' : '') + '</p>'
    );
  }

  private slidersIn(saved: SavedChoice, race: number) {
    return slidersOf(saved.save.tune(saved.car, race));
  }

  /** The whole tune: the one started from with the moved sliders put in. */
  private plannedTune(run: Run, plan: TunePlan, moved: Map<SliderKey, number>, saved: SavedChoice, race: number): Tune {
    const tune = isSaved(run) ? saved.save.tune(saved.car, saved.race) : tuneOf(run.info?.sliders ?? {}, saved.save.tune(saved.car, race));
    for (const [key, value] of moved) {
      const planned = plan.sliders.get(key);
      if (!planned) continue;
      const byte = byteOf(sliderFor(planned.rule, value));
      tune[TUNE_ORDER.indexOf(key)] = byte;
      if (key === NITROUS.slider) tune[TUNE_ORDER.indexOf(NITROUS.mirror)] = NITROUS.sum - byte;
    }
    return tune;
  }

  private async exportSave(card: HTMLElement, car: string, run: Run, plan: TunePlan, moved: Map<SliderKey, number>, isProfileOnly: boolean): Promise<void> {
    const saved = this.savedOf(car);
    if (!saved) return;
    const race = this.targetOf(run, saved);
    const zip = saved.save.withTune(saved.car, race, this.plannedTune(run, plan, moved, saved, race), isProfileOnly);
    const name = 'nfsu2-saves-' + (isProfileOnly ? saved.save.name.replace(/[^\w-]+/g, '-') : 'full') + '-tuned.zip';
    await this.deps.saveFile(name, new Blob([zip as Uint8Array<ArrayBuffer>], { type: 'application/zip' }));
    const said = card.querySelector<HTMLElement>('[data-plan-saved]');
    if (!said) return;
    said.hidden = false;
    said.innerHTML = '<b>Now, on nfsu2.xyz:</b> close the game, open Saves, press Restore and pick <b>' + esc(name) + '</b>. ' +
      (isProfileOnly ? 'It replaces the profile ' + esc(saved.save.name) + ' and nothing else.' : 'It replaces everything in that browser.') +
      ' To change another tune as well, load this new file here and go on from it.';
  }

  private showSaveError(card: HTMLElement, error: unknown): void {
    const said = card.querySelector<HTMLElement>('[data-plan-saved]');
    if (!said) return;
    said.hidden = false;
    said.textContent = 'Could not save the tuned copy: ' + (error instanceof Error ? error.message : String(error));
  }

  private asText(run: Run, plan: TunePlan, moved: Map<SliderKey, number>): string {
    const now = plan.outcome(moved);
    const list = this.changeList(plan, moved);
    return [
      'BLACKBOX tune plan (experimental): ' + run.car + ', from ' + run.name,
      ...(list.length ? list.map(([name, from, to]) => name + ': ' + from + ' → ' + to) : ['nothing moved']),
      peakPower(now) + ' hp, ' + Math.max(...now.torque).toFixed(0) + ' N·m, top speed ' + Math.round(this.deps.speed(Math.min(now.topSpeed, now.limiterSpeed))) + ' ' + this.deps.unit(),
      'Gears at the red line: ' + now.gearSpeeds.map((speed) => Math.round(this.deps.speed(speed))).join(' · ') + ' ' + this.deps.unit(),
    ].join('\n');
  }
}
