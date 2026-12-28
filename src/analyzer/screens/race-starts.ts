// The Start section on Driving & car: every race start on this route side by side.
import type { CanvasFit, CanvasText, HtmlBuilder, PartBuilder, SpeedText, TableModel, UnitText } from '../contracts';
import type { RaceStart } from '../analysis/race-start';
import { MOST_STARTS, START_COLOURS, type StartTable } from '../features/race-starts';
import type { ThemePalette } from '../model';
import { EXPERIMENTAL_BADGE } from './setup-advice';

type RaceStartsDeps = {
  add: HtmlBuilder;
  part: PartBuilder;
  htmlTable: (table: TableModel) => string;
  starts: StartTable;
  spd: SpeedText;
  unit: UnitText;
  fit: CanvasFit;
  card: (title?: string, key?: string) => HTMLCanvasElement;
  text: CanvasText;
  getTheme: () => ThemePalette;
};

const CHART_S = 6;
/** the speeds the chart's lines may be apart */
const LINES = [10, 20, 50, 100, 200];
const MOST_LINES = 5;
const CHART = { height: 230, left: 44, right: 10, top: 10, bottom: 28 };
const KMH_PER_MPS = 3.6;

export class RaceStarts {
  constructor(private readonly deps: RaceStartsDeps) {}

  isRecorded(): boolean {
    return this.deps.starts.isRecorded();
  }

  /** Draws the section; nothing without a recorded race start. */
  view(): void {
    const { add, part, htmlTable } = this.deps;
    const compared = this.deps.starts.compared();
    if (!compared) return;
    part('Start', 'Experimental. Every race start recorded on this route, timed from the moment the race clock starts, so your reaction counts. What the car does from standstill by itself, on any road, is under <button class="link" data-tab="tuning" data-heading="Performance tests">Performance tests</button>.');
    add(
      '<p class="dim note">' + EXPERIMENTAL_BADGE('Experimental: measured from the recordings, but new and tried on few starts.') +
        ' ★ is the quickest to 100 m, then the newest ' + MOST_STARTS + '. A start with a hit is no fair comparison.</p>',
    );
    this.chart(compared.shown.slice(0, START_COLOURS.length));
    add('<div class="below">' + htmlTable(compared.table) + '</div>');
    if (compared.phases)
      add(
        '<p class="dim note"><b>Where the time went.</b> Rating: the best start with the same car and tune took this share of its time to 100 m. ' +
          'The times of the four parts add up to it, with the difference to that best start. Seen is what the recording shows, not why it was slower.</p>' +
          htmlTable(compared.phases),
      );
    else add('<p class="dim note">A rating needs two starts to 100 m without a hit, with the same car and tune.</p>');
  }

  /** Speed against time for the first seconds. */
  private chart(starts: RaceStart[]): void {
    const { card, fit, text, getTheme, spd, unit } = this.deps;
    const { height, left, right, top, bottom } = CHART;
    const theme = getTheme();
    const curves = starts.map((start) => start.curve.filter(([at]) => at <= CHART_S).map(([at, speed]) => [at, spd(speed * KMH_PER_MPS)]));
    const fastest = Math.max(...curves.flat().map(([, speed]) => speed), 1);
    const step = LINES.find((each) => fastest / each <= MOST_LINES) ?? LINES[LINES.length - 1];
    const most = Math.ceil(fastest / step) * step;
    const [g, width] = fit(card('Speed after the go (' + unit() + ')'), height);
    const x = (at: number): number => left + ((width - left - right) * at) / CHART_S;
    const y = (speed: number): number => height - bottom - ((height - top - bottom) * speed) / most;
    g.lineWidth = 1;
    g.strokeStyle = theme.line;
    for (let speed = 0; speed <= most; speed += step) {
      g.beginPath();
      g.moveTo(left, y(speed));
      g.lineTo(width - right, y(speed));
      g.stroke();
      text(g, String(speed), left - 5, y(speed) + 4, 11, theme.dim, 400, 'right');
    }
    for (let at = 0; at <= CHART_S; at++) text(g, at + ' s', x(at), height - 8, 11, theme.dim, 400, at === CHART_S ? 'right' : 'center');
    // the best start is drawn last, over the others
    [...curves.keys()].reverse().forEach((i) => {
      g.strokeStyle = START_COLOURS[i];
      g.lineWidth = i ? 1.75 : 2.75;
      g.beginPath();
      curves[i].forEach(([at, speed], k) => (k ? g.lineTo(x(at), y(speed)) : g.moveTo(x(at), y(speed))));
      g.stroke();
    });
  }
}
