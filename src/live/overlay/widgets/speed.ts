import { WidgetDefinition } from '../WidgetDefinition';
import type { LiveWidget, WidgetRenderContext } from '../Widget';

export class SpeedWidget implements LiveWidget {
  readonly definition = new WidgetDefinition('speed', 'Digital speed and gear', 58, [
    { id: 'big', label: 'Speed and gear', height: 58 },
    { id: 'stacked', label: 'Stacked', height: 82 },
    { id: 'small', label: 'One line', height: 26 },
  ]);

  render(context: WidgetRenderContext): void {
    if (context.look === 'stacked') this.drawStacked(context);
    else if (context.look === 'small') this.drawSmall(context);
    else this.drawBig(context);
  }

  private drawBig({ surface, telemetry, width }: WidgetRenderContext): void {
    const car = telemetry.car;
    const { colors: C } = surface;
    surface.text(String(telemetry.speedOf(telemetry.number(car.speed))), 8, 44, 44, '#fff', 'left', 800);
    surface.text(telemetry.unitText(), 96, 44, 12, C.soft);
    surface.text(telemetry.gearText(car), width - 10, 46, 46, telemetry.revZone(car) === 2 ? '#f87171' : C.go, 'right', 800);
  }

  private drawStacked({ surface, telemetry, width }: WidgetRenderContext): void {
    const car = telemetry.car;
    const { colors: C } = surface;
    surface.text(String(telemetry.speedOf(telemetry.number(car.speed))), width / 2, 42, 44, '#fff', 'center', 800);
    surface.text(telemetry.unitText(), width / 2, 54, 10, C.soft, 'center');
    surface.text(`GEAR ${telemetry.gearText(car)}`, width / 2, 76, 16, telemetry.revZone(car) === 2 ? '#f87171' : C.go, 'center', 800);
  }

  private drawSmall({ surface, telemetry, width }: WidgetRenderContext): void {
    const car = telemetry.car;
    const { colors: C } = surface;
    surface.text(`${telemetry.speedOf(telemetry.number(car.speed))} ${telemetry.unitText()}`, 8, 19, 15, '#fff', 'left', 800);
    surface.text(`G ${telemetry.gearText(car)}`, width - 8, 19, 15, telemetry.revZone(car) === 2 ? '#f87171' : C.go, 'right', 800);
  }
}
