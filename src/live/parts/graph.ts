// The "Last 8 seconds graph" part of the live overlay.
// Speed and revs over throttle and brake for the last 8 seconds.
import { LivePart } from './part';
import { HISTORY_MS, type DrawingKit } from '../kit';
import type { CarMessage, HistoryPoint, PartStyle } from '../types';

type SeriesKey = 'v' | 'r' | 't' | 'b';
type Series = readonly [SeriesKey, string, string];

export class GraphPart extends LivePart {
  readonly id = 'graph';
  readonly name = 'Last 8 seconds graph';
  readonly height = 96;
  readonly styles: readonly PartStyle[] = [
    { id: 'all', label: 'Speed over pedals', height: 96 },
    { id: 'pedals', label: 'Pedals only', height: 81 },
    { id: 'speed', label: 'Speed only', height: 81 },
  ];

  protected render(styleId: string, kit: DrawingKit, car: CarMessage, width: number): void {
    const { g, C, text, label, clamp, speedOf, unitText } = kit;
    const top = Math.max(100, ...kit.history.map((sample) => sample.speed));
    const valueOf = (sample: HistoryPoint, key: SeriesKey): number => {
      if (key === 'v') return sample.speed / top;
      if (key === 'r') return sample.r;
      if (key === 't') return sample.t;
      return sample.b;
    };
    const plot = (topY: number, height: number, series: readonly Series[]): void => {
      const now = performance.now();
      g.fillStyle = 'rgba(148,163,184,.10)';
      g.fillRect(8, topY, width - 16, height);
      series.forEach(([key, color]) => {
        g.strokeStyle = color;
        g.lineWidth = 1.3;
        g.beginPath();
        kit.history.forEach((sample, index) => {
          const x = 8 + (width - 16) * (1 - (now - sample.time) / HISTORY_MS);
          const y = topY + height - 1 - (height - 3) * clamp(valueOf(sample, key));
          if (index) g.lineTo(Math.max(8, x), y);
          else g.moveTo(Math.max(8, x), y);
        });
        g.stroke();
      });
    };
    const legend = (y: number, series: readonly Series[], right?: string): void => {
      let x = 8;
      series.forEach(([, color, name]) => {
        label(name, x, y, 8, color);
        x += 64;
      });
      if (right) text(right, width - 8, y, 8, C.fg, 'right', 700);
    };
    const speedSeries: readonly Series[] = [['v', C.fg, 'speed'], ['r', C.cool, 'rpm']];
    const pedalSeries: readonly Series[] = [['t', C.go, 'throttle'], ['b', C.stop, 'brake']];
    if (styleId === 'pedals') {
      plot(2, 58, pedalSeries);
      legend(75, pedalSeries);
      return;
    }
    if (styleId === 'speed') {
      plot(2, 58, speedSeries.slice(0, 1));
      legend(75, speedSeries.slice(0, 1), `${speedOf(kit.num(car.speed))} ${unitText()}`);
      return;
    }
    plot(2, 32, speedSeries);
    legend(47, speedSeries);
    plot(53, 26, pedalSeries);
    legend(93, pedalSeries);
  }
}
