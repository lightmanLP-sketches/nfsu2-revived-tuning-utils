// Driving & car, Gears & shifting: the power that reached the road beside the engine's own curve. Apart
// from the Dyno card on purpose: that one is the game's Dyno screen, this one is measured from the driving.
import type { CanvasFit, CanvasText, HtmlBuilder, NumberText, TableModel, TextBuilder } from '../contracts';
import type { Run, ThemePalette } from '../model';
import type { RoadPower } from '../analysis/road-power';
import { roadPower } from '../analysis/road-power';
import { EXPERIMENTAL_BADGE } from './setup-advice';

type RoadPowerDeps = {
  add: HtmlBuilder;
  h3: TextBuilder;
  htmlTable: (table: TableModel) => string;
  card: (title?: string, key?: string) => HTMLCanvasElement;
  fit: CanvasFit;
  text: CanvasText;
  num: NumberText;
  getTheme: () => ThemePalette;
  gearColour: (gear: number) => string;
  /** the share of the pedal that counts as full throttle */
  fullAt: () => number;
};

const WATT_PER_HP = 745.7;
const CHART = { height: 260, left: 44, right: 10, top: 12, bottom: 28 };
const LINES_HP = 100;
const RPM_STEP = 1000;

const TITLE = 'Power on the road';
const ABOUT =
  'What it took to speed the car up the way it did: weight × acceleration × speed, hills taken out. Measured at full throttle on straights, without nitrous, wheelspin or hits. ' +
  'The line is the engine as the game reports it; the gap to it went into the air, the tires and the driveline. This is not the Dyno card: that one is the game’s own Dyno screen.';
const HOW_TO =
  'Nothing measured yet. Hold one gear at full throttle on a straight for a second or two, without nitrous, and do it twice: every rpm range needs two clean pulls that agree.';

export class RoadPowerView {
  constructor(private readonly deps: RoadPowerDeps) {}

  /** Draws the section for the recordings of one car whose engine the game reported. */
  view(runs: Run[]): void {
    const { add, h3, htmlTable, num } = this.deps;
    const measured = roadPower(runs, this.deps.fullAt());
    add(h3(TITLE, ABOUT) + '<p class="dim note">' + EXPERIMENTAL_BADGE('Experimental: measured from the recordings, but new and tried with few cars.') +
      (measured ? ` ${measured.used} of ${measured.of} recording${measured.of > 1 ? 's' : ''} of this car, the ones with the engine and weight (${Math.round(measured.mass)} kg) of the newest.` : ' ' + HOW_TO) + '</p>');
    if (!measured) return;
    this.chart(measured, runs);
    const hp = (watts: number): string => num(watts / WATT_PER_HP, 0);
    add('<div class="below">' + htmlTable({
      cols: ['Gear', 'rpm', 'Reached the road (hp)', 'Middle half', 'Engine (hp)', 'Share', 'Pulls'],
      rows: measured.gears.flatMap(({ gear, points }) => points.map((point) => ({
        cells: ['Gear ' + gear, num(point.rpm, 0), hp(point.power), hp(point.from) + ' – ' + hp(point.to), hp(point.engine), num((100 * point.power) / point.engine, 0) + ' %', String(point.pulls)],
      }))),
    }) + '</div>');
  }

  /** The engine as a line, what was measured as dots with the spread of their middle half. */
  private chart({ gears }: RoadPower, runs: Run[]): void {
    const { card, fit, text, getTheme, gearColour } = this.deps;
    const { height, left, right, top, bottom } = CHART;
    const theme = getTheme();
    const engine = this.engineOf(runs, gears);
    const most = Math.ceil((Math.max(...engine.map(([, power]) => power)) * 1.04) / LINES_HP) * LINES_HP;
    const [low, high] = [engine[0][0], engine[engine.length - 1][0]];
    const [g, width] = fit(card('Power (hp) against rpm'), height);
    const x = (rpm: number): number => left + ((width - left - right) * (rpm - low)) / (high - low || 1);
    const y = (power: number): number => height - bottom - ((height - top - bottom) * power) / most;
    g.lineWidth = 1;
    g.strokeStyle = theme.line;
    for (let power = 0; power <= most; power += LINES_HP) {
      g.beginPath();
      g.moveTo(left, y(power));
      g.lineTo(width - right, y(power));
      g.stroke();
      text(g, String(power), left - 5, y(power) + 4, 11, theme.dim, 400, 'right');
    }
    for (let rpm = Math.ceil(low / RPM_STEP) * RPM_STEP; rpm <= high; rpm += RPM_STEP) text(g, String(rpm), x(rpm), height - 9, 11, theme.dim, 400, 'center');
    g.strokeStyle = theme.dim;
    g.lineWidth = 2;
    g.beginPath();
    engine.forEach(([rpm, power], i) => (i ? g.lineTo(x(rpm), y(power)) : g.moveTo(x(rpm), y(power))));
    g.stroke();
    for (const { gear, points } of gears) {
      g.strokeStyle = g.fillStyle = gearColour(gear);
      for (const { rpm, power, from, to } of points) {
        g.lineWidth = 6;
        g.globalAlpha = 0.35;
        g.beginPath();
        g.moveTo(x(rpm), y(from / WATT_PER_HP));
        g.lineTo(x(rpm), y(to / WATT_PER_HP));
        g.stroke();
        g.globalAlpha = 1;
        g.beginPath();
        g.arc(x(rpm), y(power / WATT_PER_HP), 4.5, 0, 2 * Math.PI);
        g.fill();
      }
    }
    const key = (colour: string, name: string): string => `<span><span class="sw" style="background:${colour}"></span>${name}</span>`;
    this.deps.add('<div class="row">' + key(theme.dim, 'Engine, by the game') + gears.map(({ gear }) => key(gearColour(gear), 'Gear ' + gear + ', on the road')).join('') + '</div>');
  }

  private engineOf(runs: Run[], gears: RoadPower['gears']): [rpm: number, hp: number][] {
    const newest = runs.filter(({ info }) => info && info.curve_rpm.length > 3).reduce((a, b) => (a.id > b.id ? a : b)).info;
    const curve = newest!.curve_rpm.map((rpm, i): [number, number] => [rpm, (newest!.curve_torque[i] * rpm * 2 * Math.PI) / 60 / WATT_PER_HP]);
    const from = Math.min(...gears.flatMap(({ points }) => points.map(({ rpm }) => rpm)));
    // the low end nobody drives in would only press the rest together
    const first = Math.max(0, curve.findIndex(([rpm]) => rpm > from) - 3);
    return curve.slice(first);
  }
}
