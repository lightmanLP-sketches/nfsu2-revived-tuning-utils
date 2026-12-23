// The per-wheel charts of Driving & car: suspension travel, brake temperature, the
// game's grip multiplier, and the surface under each axle. Every wheel has its own
// line; the right wheels are dashed, so a pair that overlaps still shows both colours.
import type { AtQuery, CanvasFit, CanvasText, ChartSeries, EscapeHtml, HtmlBuilder, Sel, TableBuilder, TableModel, TextBuilder, View } from '../contracts';
import type { Segment, ThemePalette } from '../model';

export const WHEELS: [name: string, colour: string][] = [
  ['front left', '#4f8cff'],
  ['front right', '#2fd27a'],
  ['rear left', '#ff9f1a'],
  ['rear right', '#ff4fa0'],
];
const BRAKE_TEMPERATURE = ['brake_temp_fl', 'brake_temp_fr', 'brake_temp_rl', 'brake_temp_rr'];
const GRIP = [0, 1, 2, 3].map((wheel) => 'wheel_grip_' + wheel);
const TRAVEL = [0, 1, 2, 3].map((wheel) => 'wheel_susp_' + wheel);
const NITROUS_COLOUR = '#ff4fd8';
/** where the nitrous dashes run on the grip chart, just under its usual 1.0 */
const NITROUS_LEVEL = 0.93;
const SURFACE_COLOURS: Record<string, string> = {
  DIRT: '#a0703c', GRAVEL: '#b89a6a', SIDEWALK: '#e8d36a', GRASS: '#4caf50', WATER: '#3b9fe0', AIR: '#8fd3ff',
};
const OTHER_SURFACE = '#b45cff';
const ROAD = 'ROAD';
const PAIR_NOTE =
  '<p class="dim small note">Each wheel has its own line. Left and right often read nearly the same, so the right wheels are drawn dashed: where a pair overlaps, both colours show.</p>';

const isRight = (wheel: number): boolean => wheel % 2 === 1;
const swatch = (colour: string, isDashed: boolean): string =>
  isDashed ? 'repeating-linear-gradient(90deg,' + colour + ' 0 5px,transparent 5px 8px)' : colour;

type WheelChartsDeps = {
  sel: Sel;
  viewState: View;
  add: HtmlBuilder;
  h3: TextBuilder;
  esc: EscapeHtml;
  opts: (list: Segment[], current: string | null) => string;
  htmlTable: (table: TableModel) => string;
  suspensionTable: TableBuilder;
  brakeTable: TableBuilder;
  chart: import('../contracts').ChartKit['chart'];
  card: (title?: string, key?: string) => HTMLCanvasElement;
  view: () => HTMLElement;
  fit: CanvasFit;
  text: CanvasText;
  at: AtQuery;
  getTheme: () => ThemePalette;
  circuit: () => boolean;
};

export class WheelCharts {
  constructor(private readonly deps: WheelChartsDeps) {}

  suspension(fallback: Segment): void {
    if (!fallback.c.wheel_susp_0) return;
    const { sel, viewState, add, h3, htmlTable, suspensionTable, circuit } = this.deps;
    const lap = this.lapFor(viewState.suspKey, fallback);
    add(
      h3('Suspension', 'Travel of each wheel for one ' + (circuit() ? 'lap' : 'run') + '. Spikes are bumps or hard landings; up is compressed.') +
        this.controls('susp', lap) + PAIR_NOTE,
    );
    const toMillimetres = (metres: number): number => metres * 1000;
    this.chart('Front travel (mm)', lap, TRAVEL, [0, 1], 150, toMillimetres);
    this.chart('Rear travel (mm)', lap, TRAVEL, [2, 3], 150, toMillimetres);
    add(htmlTable(suspensionTable(sel.SEGS)));
  }

  tiresAndBrakes(shown: Segment[]): void {
    const { sel, viewState, add, h3, htmlTable, brakeTable, at } = this.deps;
    if (!shown.some((lap) => lap.c.brake_temp_fl || lap.c.wheel_grip_0)) return;
    const lap = this.lapFor(viewState.brakeKey, shown[0]);
    add(
      h3(
        'Tires and brakes',
        "What the game reports per wheel. Brake temperature: hot brakes fade, so where they peak is a corner to brake a little earlier or lighter for. Traction: the game's grip multiplier (1 is normal; it rises while nitrous burns: the pink dashes along the bottom). The surface strip shows where each axle left the road.",
      ) + this.controls('brk', lap) + PAIR_NOTE,
    );
    this.chart('Brake temperature (°C)', lap, BRAKE_TEMPERATURE, [0, 1, 2, 3], 170);
    const nitrous = lap.c.nitrous_on;
    this.chart(
      "Traction (the game's grip multiplier, 1 is normal)", lap, GRIP, [0, 1, 2, 3], 150, undefined,
      nitrous ? [{ color: NITROUS_COLOUR, dash: [4, 3], f: (x) => ((at(lap, nitrous, x) ?? 0) > 0.5 ? NITROUS_LEVEL : null) }] : [],
    );
    this.surfaceStrip(lap);
    add(htmlTable(brakeTable(sel.SEGS)));
  }

  private lapFor(key: string | null, fallback: Segment): Segment {
    return this.deps.sel.SEGS.find((segment) => segment.key === key) ?? fallback;
  }

  /** The lap to draw, and a button per wheel to show or hide it. */
  private controls(id: string, lap: Segment): string {
    const { sel, viewState, opts } = this.deps;
    const wheels = WHEELS.map(
      ([name, colour], wheel) =>
        '<button class="wk' + (viewState.wheelsShown[wheel] ? ' on' : '') + '" data-wheel="' + wheel + '" title="Show or hide the ' + name + ' wheel' +
        (isRight(wheel) ? ' (drawn dashed)' : '') + '"><i style="background:' + swatch(colour, isRight(wheel)) + '"></i>' + name + '</button>',
    );
    return '<div class="row"><select id="' + id + '">' + opts(sel.SEGS, lap.key) + '</select><span class="wkey">' + wheels.join('') + '</span></div>';
  }

  private chart(
    title: string, lap: Segment, columns: string[], wheels: number[], height: number,
    scale: (value: number) => number = (value) => value, extra: ChartSeries[] = [],
  ): void {
    const { viewState, at, chart, view, esc } = this.deps;
    const drawn = wheels.filter((wheel) => viewState.wheelsShown[wheel] && lap.c[columns[wheel]]);
    if (!drawn.length) return;
    const lines = drawn.map((wheel): ChartSeries => {
      const values = (lap.c[columns[wheel]] as (number | null)[]).map((value) => (typeof value === 'number' ? scale(value) : value)) as number[];
      return { color: WHEELS[wheel][1], dash: isRight(wheel) ? [7, 5] : null, f: (x) => at(lap, values, x) };
    });
    chart(title, [...lines, ...extra], height);
    // under the chart: exactly which lines it draws
    const key = drawn.map((wheel) => {
      const [name, colour] = WHEELS[wheel];
      return '<span><i style="background:' + swatch(colour, isRight(wheel)) + '"></i>' + esc(name) + (isRight(wheel) ? ' (dashed)' : '') + '</span>';
    });
    view().lastElementChild?.querySelector('canvas')?.parentElement?.insertAdjacentHTML('beforeend', '<div class="legend chartkey">' + key.join('') + '</div>');
  }

  /** The surface under each axle along the lap: road, dirt, sidewalk, grass… or in the air. */
  private surfaceStrip(lap: Segment): void {
    if (!lap.c.wheel_surface_0) return;
    const { sel, card, fit, text, getTheme, esc } = this.deps;
    const theme = getTheme();
    const left = 46;
    const canvas = card('Surface under each axle');
    const [g, width] = fit(canvas, 46);
    const x = (metres: number): number => left + ((width - left - 4) * metres) / sel.LEN;
    const surfaceOf = (wheel: number, i: number): string => String(lap.c['wheel_surface_' + wheel]?.[i] ?? '');
    const seen = new Set<string>();
    ([['Front', 0, 1], ['Rear', 2, 3]] as const).forEach(([axle, leftWheel, rightWheel], row) => {
      const y = 6 + row * 18;
      text(g, axle, 2, y + 11, 11, theme.dim);
      g.fillStyle = theme.line;
      g.fillRect(left, y + 5, width - left - 4, 3);
      for (let i = 1; i < lap.n; i++) {
        // the wheel that left the road speaks for its axle
        const surface = [surfaceOf(leftWheel, i), surfaceOf(rightWheel, i)].find((name) => name !== '' && name !== ROAD);
        const [from, to] = [lap.x[i - 1], lap.x[i]];
        if (!surface || from == null || to == null || to < from) continue;
        seen.add(surface);
        g.fillStyle = SURFACE_COLOURS[surface] ?? OTHER_SURFACE;
        g.fillRect(x(from), y, Math.max(1.5, x(to) - x(from)), 13);
      }
    });
    const key = [...seen].map(
      (surface) =>
        '<span class="sw" style="background:' + (SURFACE_COLOURS[surface] ?? OTHER_SURFACE) + '"></span>' +
        (surface === 'AIR' ? 'in the air' : esc(surface.toLowerCase())),
    );
    canvas.parentElement?.insertAdjacentHTML('beforeend', '<div class="dim small">' + (key.join(' &nbsp; ') || 'On the road all the way') + '</div>');
  }
}
