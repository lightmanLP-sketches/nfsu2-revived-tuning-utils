import { WidgetDefinition } from '../WidgetDefinition';
import type { LiveWidget, WidgetRenderContext } from '../Widget';

const GRAVITY = 9.81;
const FULL_SCALE_G = 5;
const PIXELS_PER_G = 8.4;

export class GForceWidget implements LiveWidget {
  readonly definition = new WidgetDefinition('g', 'G forces', 96, [
    { id: 'circle', label: 'Circle', height: 98 },
    { id: 'bars', label: 'Bars', height: 42 },
    { id: 'numbers', label: 'Numbers only', height: 36 },
  ], 220);

  render(context: WidgetRenderContext): void {
    if (context.look === 'bars') this.drawBars(context);
    else if (context.look === 'numbers') this.drawNumbers(context);
    else this.drawCircle(context);
  }

  private acceleration({ telemetry }: WidgetRenderContext): { longitudinal: number; lateral: number } {
    const car = telemetry.car;
    return {
      longitudinal: telemetry.number(car.accel?.[0]) / GRAVITY,
      lateral: telemetry.number(car.accel?.[1]) / GRAVITY,
    };
  }

  private drawCircle(context: WidgetRenderContext): void {
    const { surface, telemetry, width } = context;
    const g = surface.context;
    const { colors: C } = surface;
    const { longitudinal, lateral } = this.acceleration(context);
    const cx = width / 2;
    const cy = 48;
    g.strokeStyle = 'rgba(148,163,184,.35)';
    g.lineWidth = 1;
    if (surface.theme === 'map') {
      g.fillStyle = C.face;
      g.beginPath();
      g.arc(cx, cy, 44, 0, 7);
      g.fill();
      surface.mapRing(cx, cy, 45);
      g.strokeStyle = 'rgba(205,210,198,.35)';
      g.lineWidth = 1;
    }
    [21, 42].forEach((radius) => {
      g.beginPath();
      g.arc(cx, cy, radius, 0, 7);
      g.stroke();
    });
    g.beginPath();
    g.moveTo(cx - 44, cy);
    g.lineTo(cx + 44, cy);
    g.moveTo(cx, cy - 44);
    g.lineTo(cx, cy + 44);
    g.stroke();
    const clampG = (value: number): number => Math.max(-FULL_SCALE_G, Math.min(FULL_SCALE_G, value));
    const x = cx - clampG(lateral) * PIXELS_PER_G;
    const y = cy - clampG(longitudinal) * PIXELS_PER_G;
    g.fillStyle = surface.theme === 'map' ? C.needle : C.go;
    g.beginPath();
    if (surface.theme === 'map') {
      g.moveTo(x, y - 8);
      g.lineTo(x + 6, y + 6);
      g.lineTo(x, y + 2);
      g.lineTo(x - 6, y + 6);
      g.closePath();
    } else {
      g.arc(x, y, 5, 0, 7);
    }
    g.fill();
    surface.text(`side ${Math.abs(lateral).toFixed(2)} g`, 8, 14, 9, C.soft);
    surface.text(`${longitudinal >= 0 ? 'accel' : 'brake'} ${Math.abs(longitudinal).toFixed(2)} g`, width - 8, 14, 9, C.soft, 'right');
  }

  private drawBars(context: WidgetRenderContext): void {
    const { surface, telemetry, width } = context;
    const { colors: C } = surface;
    const { longitudinal, lateral } = this.acceleration(context);
    const middle = width / 2;
    const half = (width - 90) / 2;
    const rows: Array<[string, number, string, number]> = [
      ['SIDE', lateral, C.cool, 4],
      [longitudinal >= 0 ? 'ACCEL' : 'BRAKE', longitudinal, longitudinal >= 0 ? C.go : C.stop, 22],
    ];
    rows.forEach(([name, value, color, y]) => {
      surface.label(name, 8, y + 9, 8, C.soft, 'left', 500, 54);
      surface.context.fillStyle = C.track;
      surface.context.fillRect(middle - half + 20, y, half * 2, 10);
      const barWidth = telemetry.clamp(Math.abs(value) / FULL_SCALE_G) * half;
      surface.context.fillStyle = color;
      surface.context.fillRect(value >= 0 ? middle + 20 : middle + 20 - barWidth, y, barWidth, 10);
      surface.context.fillStyle = C.fg;
      surface.context.fillRect(middle + 19, y - 1, 2, 12);
      surface.text(`${Math.abs(value).toFixed(2)} g`, width - 8, y + 9, 9, C.fg, 'right', 700);
    });
  }

  private drawNumbers(context: WidgetRenderContext): void {
    const { surface, width } = context;
    const { colors: C } = surface;
    const { longitudinal, lateral } = this.acceleration(context);
    surface.label('SIDE', 8, 11, 8, C.soft);
    surface.text(`${Math.abs(lateral).toFixed(2)} g`, 8, 28, 15, C.cool, 'left', 800);
    surface.label(longitudinal >= 0 ? 'ACCEL' : 'BRAKE', width / 2, 11, 8, C.soft);
    surface.text(`${Math.abs(longitudinal).toFixed(2)} g`, width / 2, 28, 15, longitudinal >= 0 ? C.go : C.stop, 'left', 800);
  }
}
