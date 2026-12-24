// The tune planner on Tuning: the Dyno's sliders for a recorded car, and what the engine,
// the gears and the brakes become when they are moved. The arithmetic is in
// analysis/tune-plan.ts; nothing here is written back to a recording.
import type { HistoryEntry } from '../features/history';
import type { TorqueScreen } from '../features/dyno-card';
import { TORQUE_STEP, horsepower } from '../features/dyno-card';
import { type Outcome, type PlannedSlider, type SliderKey, TunePlan, columnKey } from '../analysis/tune-plan';
import { COLUMNS } from '../analysis/game-tuning';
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
};

interface Field {
  key: SliderKey;
  name: string;
  ends: [string, string];
  digits?: number;
  unit?: string;
}
const FIELDS: readonly [title: string, fields: Field[]][] = [
  ['Tires, brakes, aero, gearing, nitrous', [
    { key: 'final_drive', name: 'Final drive', ends: ['top speed', 'acceleration'] },
    { key: 'brake_bias', name: 'Brake bias', ends: ['“rear”', '“front”'] },
    { key: 'front_tire_grip', name: 'Front tire grip', ends: ['weak', 'strong'] },
    { key: 'rear_tire_grip', name: 'Rear tire grip', ends: ['weak', 'strong'] },
    { key: 'front_downforce', name: 'Front downforce', ends: ['weak', 'strong'] },
    { key: 'rear_downforce', name: 'Rear downforce', ends: ['weak', 'strong'] },
    { key: 'nos_duration', name: 'Nitrous', ends: ['power', 'duration'], digits: 1, unit: ' s' },
  ]],
  ['Suspension and steering', [
    { key: 'front_springs', name: 'Front springs', ends: ['soft', 'hard'] },
    { key: 'rear_springs', name: 'Rear springs', ends: ['soft', 'hard'] },
    { key: 'front_shocks', name: 'Front shocks', ends: ['soft', 'hard'] },
    { key: 'rear_shocks', name: 'Rear shocks', ends: ['soft', 'hard'] },
    { key: 'front_sway_bar', name: 'Front sway bar', ends: ['soft', 'hard'] },
    { key: 'rear_sway_bar', name: 'Rear sway bar', ends: ['soft', 'hard'] },
    { key: 'front_lowering', name: 'Front lowering, cm', ends: ['low', 'high'] },
    { key: 'rear_lowering', name: 'Rear lowering, cm', ends: ['low', 'high'] },
    { key: 'steering_ratio', name: 'Steering ratio', ends: ['less', 'more'] },
  ]],
];
const SCREENS: readonly [slider: 'ecu' | 'turbo', name: string][] = [['ecu', 'ECU'], ['turbo', 'Turbo']];
/** the game moves a slider in hundredths */
const NOTCHES = 100;
/** closer than this to where it was, a slider shows the same number: N·m on the graphs, and the rest */
const SAME_TORQUE = 0.5;
const SAME_VALUE = 0.005;
const RPM_TO_RAD_S = (2 * Math.PI) / 60;
const GRAPH = { width: 450, height: 120, top: 8 };

const notchOf = ({ rule }: PlannedSlider, value: number): number => (rule.span ? Math.round(((value - rule.middle) / rule.span) * NOTCHES) : 0);
const valueAt = ({ rule }: PlannedSlider, notch: number): number =>
  Math.max(rule.least, Math.min(rule.most, rule.middle + (notch / NOTCHES) * rule.span));

const signed = (value: number, digits = 0): string => (value > 0 ? '+' : value < 0 ? '−' : '±') + Math.abs(value).toFixed(digits);
const powerAt = (outcome: Outcome, i: number): number => (outcome.torque[i] * outcome.revs[i] * RPM_TO_RAD_S) / 1000;
const peakPower = (outcome: Outcome): number => horsepower(Math.max(...outcome.revs.map((_, i) => powerAt(outcome, i))));

export class TunePlanner {
  /** the sliders moved so far, per recording */
  private readonly plans = new Map<string, Map<SliderKey, number>>();
  /** the recording started from, per car */
  private readonly chosen = new Map<string, string>();

  constructor(private readonly deps: PlannerDeps) {}

  private planOf(run: Run): TunePlan | null {
    return TunePlan.of(run.car, run.info, run.c.rpm_redline?.[0] || 0);
  }

  /** The recordings of a car a plan can start from, newest first; one per tune is enough. */
  private starts(car: string): Run[] {
    return this.deps.runHistory(car).map((entry) => entry.r).filter((run) => this.planOf(run)).reverse();
  }

  private static keyOf(run: Run): string {
    return run.id + ':' + run.info_snapshots.findIndex((snapshot) => snapshot.info === run.info);
  }

  /** The section's card; empty when no recording of the car says how it was set. */
  html(car: string): string {
    const starts = this.starts(car);
    if (!starts.length) return '';
    const run = this.current(car, starts);
    const plan = this.planOf(run) as TunePlan;
    const options = starts.map((start) =>
      '<option value="' + esc(TunePlanner.keyOf(start)) + '"' + (start === run ? ' selected' : '') + '>' + esc(start.name + ' · ' + this.deps.tuneName(start) + ' · ' + this.deps.dated(start)) + '</option>');
    return (
      '<div class="card planner" data-planner="' + esc(car) + '"><div class="row" style="margin-top:0"><label>Start from <select data-plan-start>' + options.join('') +
      '</select></label><button data-plan-reset>Back to the recording</button><button data-plan-copy>Copy as text</button></div>' +
      '<div data-plan-results>' + this.results(plan, this.movedOf(run)) + '</div><div class="dgrid">' +
      SCREENS.map(([slider, name]) => plan.sliders.has(columnKey(slider, 0))
        ? '<div class="dbox"><h4>' + name + '</h4><div class="plangraph" data-plan-graph="' + slider + '">' + this.graph(plan, slider, name, this.movedOf(run)) + '</div></div>'
        : '').join('') +
      FIELDS.map(([title, fields]) => this.fieldBox(title, fields, plan, this.movedOf(run))).join('') +
      '</div><p class="dim small note">Drag a column of the ECU or turbo graph, or move a slider. Engine, gears, top speed and brakes are worked out the way the game does it. Springs, shocks, sway bars, ride height, steering, tire grip and downforce have no figure here: how much they change the handling is not known, so they are only for writing down a whole tune. The gears keep their own ratios.</p></div>'
    );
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
      const [from, to] = [notchOf(slider, slider.rule.least), notchOf(slider, slider.rule.most)];
      return [
        '<label class="planrow' + (moved.has(field.key) ? ' moved' : '') + '"><span>' + field.name + '</span><span class="planslider"><input type="range" data-plan="' + field.key +
        '" min="' + from + '" max="' + to + '" value="' + notchOf(slider, now) + '"><span class="ends"><span>' + field.ends[0] + '</span><span>' + field.ends[1] + '</span></span></span><em>' + this.text(field, now) + '</em></label>',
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
      '</svg></span><span class="daxis">' + axis.join('') + '</span><div class="dkey"><span class="t">torque</span><span class="p">power</span><span class="w">as recorded</span></div></div>'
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
        return planned && now !== undefined ? [[name + ' ' + i + '–' + (i + 1) + ',000 rpm', planned.was.toFixed(0) + ' N·m', now.toFixed(0) + ' N·m']] : [];
      }));
    return [...single, ...columns];
  }

  private changes(plan: TunePlan, moved: Map<SliderKey, number>): string {
    const list = this.changeList(plan, moved);
    return (
      '<p class="planlist">' +
      (list.length ? '<b>Set in the game:</b> ' + list.map(([name, from, to]) => '<span>' + esc(name) + ' ' + from + ' → <b>' + to + '</b></span>').join(' ') : '<span class="dim">Nothing moved yet: this is the car as recorded.</span>') + '</p>'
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
    const set = (key: SliderKey, notch: number): number => {
      const slider = plan.sliders.get(key) as PlannedSlider;
      const value = valueAt(slider, notch);
      if (notch === notchOf(slider, slider.was) || Math.abs(value - slider.was) < (key.includes('.') ? SAME_TORQUE : SAME_VALUE)) moved.delete(key);
      else moved.set(key, value);
      return moved.get(key) ?? slider.was;
    };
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
    });
    card.querySelectorAll<HTMLElement>('[data-plan-graph]').forEach((graph) => this.bindGraph(graph, plan, moved, set, show));
  }

  private bindGraph(graph: HTMLElement, plan: TunePlan, moved: Map<SliderKey, number>, set: (key: SliderKey, notch: number) => number, show: () => void): void {
    const slider = graph.dataset.planGraph ?? '';
    const name = SCREENS.find(([key]) => key === slider)?.[1] ?? '';
    const draw = (): void => {
      graph.innerHTML = this.graph(plan, slider, name, moved);
      show();
    };
    let column: number | null = null;
    const follow = (event: PointerEvent): void => {
      if (column === null) return;
      const area = (graph.querySelector('.dcolumns') as HTMLElement).getBoundingClientRect();
      const top = Number((graph.querySelector('.dscale span') as HTMLElement).textContent);
      const planned = plan.sliders.get(columnKey(slider, column)) as PlannedSlider;
      const value = top * (1 - (event.clientY - area.top) / area.height);
      set(planned.key, notchOf(planned, Math.max(planned.rule.least, Math.min(planned.rule.most, value))));
      draw();
    };
    graph.onpointerdown = (event) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>('[data-column]');
      if (!target) return;
      event.preventDefault();
      column = Number(target.dataset.column);
      graph.setPointerCapture(event.pointerId);
      follow(event);
    };
    graph.onpointermove = follow;
    graph.onpointerup = graph.onpointercancel = () => (column = null);
    graph.onkeydown = (event) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>('[data-column]');
      const step = { ArrowUp: 1, ArrowDown: -1 }[event.key];
      if (!target || !step) return;
      event.preventDefault();
      event.stopPropagation();
      const planned = plan.sliders.get(columnKey(slider, Number(target.dataset.column))) as PlannedSlider;
      set(planned.key, notchOf(planned, moved.get(planned.key) ?? planned.was) + step);
      draw();
      graph.querySelector<HTMLElement>('[data-column="' + target.dataset.column + '"]')?.focus();
    };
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
