import type { CanvasSurface } from '../CanvasSurface';
import type { TelemetryFrame } from '../TelemetryFrame';
import { WidgetDefinition } from '../WidgetDefinition';
import type { LiveWidget, WidgetRenderContext } from '../Widget';

export class BoostWidget implements LiveWidget {
  readonly definition = new WidgetDefinition('boost', 'Boost and nitrous', 30, [
    { id: 'bars', label: 'Bars', height: 32 },
    { id: 'numbers', label: 'Numbers', height: 32 },
    { id: 'rings', label: 'Rings', height: 62 },
  ]);

  render(context: WidgetRenderContext): void {
    if (context.look === 'numbers') this.drawNumbers(context);
    else if (context.look === 'rings') this.drawRings(context);
    else this.drawBars(context);
  }

  private nitrousMaximum(telemetry: TelemetryFrame): number {
    return telemetry.nitrousMaximum();
  }

  private drawBars({ surface, telemetry, width }: WidgetRenderContext): void {
    const car = telemetry.car;
    const { colors: C } = surface;
    surface.label('BOOST', 8, 12, 9, C.soft);
    surface.bar(52, 1, width - 60, 11, telemetry.number(car.boost), C.cool);
    surface.label('NOS', 8, 26, 9, car.nitrousOn ? '#f472b6' : C.soft, 'left', car.nitrousOn ? 800 : 600);
    surface.bar(52, 15, width - 60, 11, telemetry.number(car.nitrous) / this.nitrousMaximum(telemetry), '#f472b6');
  }

  private drawNumbers({ surface, telemetry, width }: WidgetRenderContext): void {
    const car = telemetry.car;
    const { colors: C } = surface;
    const maximum = this.nitrousMaximum(telemetry);
    surface.label('BOOST', 8, 11, 8, C.soft);
    surface.text(`${Math.round(telemetry.number(car.boost) * 100)}%`, 8, 28, 15, C.cool, 'left', 800);
    surface.label('NOS', width / 2, 11, 8, car.nitrousOn ? '#f472b6' : C.soft);
    surface.text(`${Math.round((telemetry.number(car.nitrous) / maximum) * 100)}%${car.nitrousOn ? ' ON' : ''}`, width / 2, 28, 15, '#f472b6', 'left', 800);
  }

  private drawRings({ surface, telemetry, width }: WidgetRenderContext): void {
    const car = telemetry.car;
    const g = surface.context;
    const { colors: C } = surface;
    const maximum = this.nitrousMaximum(telemetry);
    const rings: Array<[number, number, string, string]> = [
      [width / 2 - 50, telemetry.number(car.boost), C.cool, 'BOOST'],
      [width / 2 + 50, telemetry.number(car.nitrous) / maximum, '#f472b6', car.nitrousOn ? 'NOS ON' : 'NOS'],
    ];
    rings.forEach(([cx, value, color, name]) => {
      g.lineWidth = 9;
      g.strokeStyle = C.track;
      g.beginPath();
      g.arc(cx, 24, 19, 0, 7);
      g.stroke();
      g.strokeStyle = color;
      g.beginPath();
      g.arc(cx, 24, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * telemetry.clamp(value));
      g.stroke();
      surface.text(`${Math.round(telemetry.clamp(value) * 100)}`, cx, 28, 11, '#fff', 'center', 800);
      surface.label(name, cx, 59, 8, C.soft, 'center', 700);
    });
  }
}
