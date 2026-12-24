import { HISTORY_MS } from '../TelemetryFrame';
import type { LiveWidget, WidgetRenderContext } from '../Widget';
import { WidgetDefinition } from '../WidgetDefinition';

type SeriesKey = 'v' | 'r' | 't' | 'b';
type Series = readonly [SeriesKey, string, string];

export class HistoryGraphWidget implements LiveWidget {
  readonly definition = new WidgetDefinition('graph', 'Last 8 seconds graph', 96, [
    { id: 'all', label: 'Speed over pedals', height: 96 },
    { id: 'pedals', label: 'Pedals only', height: 81 },
    { id: 'speed', label: 'Speed only', height: 81 },
  ]);

  render(context: WidgetRenderContext): void {
    const { surface, telemetry, width } = context;
    const g = surface.context;
    const { colors: C } = surface;
    const top = Math.max(100, ...telemetry.history.map((sample) => sample.speed));
    const valueOf = (sample: (typeof telemetry.history)[number], key: SeriesKey): number => {
      if (key === 'v') return sample.speed / top;
      if (key === 'r') return sample.r;
      if (key === 't') return sample.t;
      return sample.b;
    };
    const plot = (topY: number, height: number, series: readonly Series[]): void => {
      const now = telemetry.now;
      g.fillStyle = 'rgba(148,163,184,.10)';
      g.fillRect(8, topY, width - 16, height);
      series.forEach(([key, color]) => {
        g.strokeStyle = color;
        g.lineWidth = 1.3;
        g.beginPath();
        telemetry.history.forEach((sample, index) => {
          const x = 8 + (width - 16) * (1 - (now - sample.time) / HISTORY_MS);
          const y = topY + height - 1 - (height - 3) * telemetry.clamp(valueOf(sample, key));
          if (index) g.lineTo(Math.max(8, x), y);
          else g.moveTo(Math.max(8, x), y);
        });
        g.stroke();
      });
    };
    const legend = (y: number, series: readonly Series[], right?: string): void => {
      let x = 8;
      series.forEach(([, color, name]) => {
        surface.label(name, x, y, 8, color);
        x += 64;
      });
      if (right) surface.text(right, width - 8, y, 8, C.fg, 'right', 700);
    };
    const speedSeries: readonly Series[] = [['v', C.fg, 'speed'], ['r', C.cool, 'rpm']];
    const pedalSeries: readonly Series[] = [['t', C.go, 'throttle'], ['b', C.stop, 'brake']];
    if (context.look === 'pedals') {
      plot(2, 58, pedalSeries);
      legend(75, pedalSeries);
      return;
    }
    if (context.look === 'speed') {
      plot(2, 58, speedSeries.slice(0, 1));
      legend(75, speedSeries.slice(0, 1), `${telemetry.speedOf(telemetry.number(telemetry.car.speed))} ${telemetry.unitText()}`);
      return;
    }
    plot(2, 32, speedSeries);
    legend(47, speedSeries);
    plot(53, 26, pedalSeries);
    legend(93, pedalSeries);
  }
}
