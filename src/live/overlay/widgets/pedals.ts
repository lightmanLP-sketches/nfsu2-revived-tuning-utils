import { WidgetDefinition } from '../WidgetDefinition';
import type { LiveWidget, WidgetRenderContext } from '../Widget';

/** room for the name of a pedal, left of its bar */
const NAME_WIDTH = 26;

export class PedalsWidget implements LiveWidget {
  readonly definition = new WidgetDefinition('pedals', 'Throttle, brake, steering', 42, [
    { id: 'bars', label: 'Bars', height: 44 },
    { id: 'vertical', label: 'Upright bars', height: 72 },
    { id: 'numbers', label: 'Numbers only', height: 32 },
  ]);

  render(context: WidgetRenderContext): void {
    if (context.look === 'vertical') this.drawVertical(context);
    else if (context.look === 'numbers') this.drawNumbers(context);
    else this.drawBars(context);
  }

  private drawBars({ surface, telemetry, width }: WidgetRenderContext): void {
    const car = telemetry.car;
    const g = surface.context;
    const { colors: C } = surface;
    surface.label('THR', 8, 11, 9, C.soft, 'left', undefined, NAME_WIDTH);
    surface.bar(36, 3, width - 80, 9, telemetry.number(car.throttle), C.go);
    surface.text(`${Math.round(telemetry.number(car.throttle) * 100)}%`, width - 8, 11, 9, C.fg, 'right');
    surface.label('BRK', 8, 24, 9, C.soft, 'left', undefined, NAME_WIDTH);
    surface.bar(36, 16, width - 80, 9, telemetry.number(car.brake), C.stop);
    surface.text(`${Math.round(telemetry.number(car.brake) * 100)}%`, width - 8, 24, 9, C.fg, 'right');
    surface.label('STR', 8, 37, 9, C.soft, 'left', undefined, NAME_WIDTH);
    const middle = 36 + (width - 80) / 2;
    const steer = Math.max(-1, Math.min(1, telemetry.number(car.steer)));
    surface.bar(36, 29, width - 80, 9, 0, '#000');
    g.fillStyle = '#ffd23f';
    g.fillRect(Math.min(middle, middle + (steer * (width - 80)) / 2), 29, Math.abs((steer * (width - 80)) / 2), 9);
    g.fillStyle = C.fg;
    g.fillRect(middle - 1, 28, 2, 11);
    if (telemetry.number(car.handbrake) > 0.05) surface.text('HB', width - 8, 37, 9, '#f59e0b', 'right', 800);
  }

  private drawVertical({ surface, telemetry, width }: WidgetRenderContext): void {
    const car = telemetry.car;
    const g = surface.context;
    const { colors: C } = surface;
    const columns: Array<[string, number, string]> = [
      ['THR', telemetry.number(car.throttle), C.go],
      ['BRK', telemetry.number(car.brake), C.stop],
      ['HB', telemetry.number(car.handbrake), '#f59e0b'],
    ];
    columns.forEach(([name, value, color], index) => {
      const x = 14 + index * 34;
      g.fillStyle = C.track;
      g.fillRect(x, 6, 20, 50);
      g.fillStyle = color;
      g.fillRect(x, 6 + 50 * (1 - telemetry.clamp(value)), 20, 50 * telemetry.clamp(value));
      surface.label(name, x + 10, 68, 8, C.soft, 'center', undefined, 32);
    });
    const steer = Math.max(-1, Math.min(1, telemetry.number(car.steer)));
    const cx = width - 60;
    const cy = 33;
    g.strokeStyle = C.track;
    g.lineWidth = 6;
    g.beginPath();
    g.arc(cx, cy, 24, 0, 7);
    g.stroke();
    g.strokeStyle = '#ffd23f';
    g.lineWidth = 6;
    const start = -Math.PI / 2;
    g.beginPath();
    g.arc(cx, cy, 24, start, start + steer * 2.4, steer < 0);
    g.stroke();
    surface.text(`${Math.round(Math.abs(steer) * 100)}% ${steer < -0.02 ? 'L' : steer > 0.02 ? 'R' : ''}`, cx, cy + 4, 10, C.fg, 'center', 800);
  }

  private drawNumbers({ surface, telemetry, width }: WidgetRenderContext): void {
    const car = telemetry.car;
    const { colors: C } = surface;
    const steer = telemetry.number(car.steer);
    const items: Array<[string, string, string]> = [
      ['THR', `${Math.round(telemetry.number(car.throttle) * 100)}`, C.go],
      ['BRK', `${Math.round(telemetry.number(car.brake) * 100)}`, C.stop],
      ['STR', `${Math.round(Math.abs(steer) * 100)}${steer < -0.02 ? 'L' : steer > 0.02 ? 'R' : ''}`, '#ffd23f'],
    ];
    items.forEach(([name, value, color], index) => {
      const x = 8 + index * ((width - 16) / 3);
      surface.label(name, x, 11, 8, C.soft, 'left', undefined, (width - 16) / 3 - 6);
      surface.text(value, x, 28, 15, color, 'left', 800);
    });
  }
}
