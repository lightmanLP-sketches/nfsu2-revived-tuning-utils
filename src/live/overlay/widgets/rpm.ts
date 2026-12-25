import { WidgetDefinition } from '../WidgetDefinition';
import type { LiveWidget, WidgetRenderContext } from '../Widget';

export class RpmWidget implements LiveWidget {
  readonly definition = new WidgetDefinition('rpm', 'RPM bar', 32, [
    { id: 'bar', label: 'Bar', height: 32 },
    { id: 'lights', label: 'Shift lights', height: 34 },
  ]);

  render(context: WidgetRenderContext): void {
    if (context.look === 'lights') this.drawLights(context);
    else this.drawBar(context);
  }

  private drawBar({ surface, telemetry, width }: WidgetRenderContext): void {
    const car = telemetry.car;
    const { colors: C } = surface;
    const bands = telemetry.revs(car);
    const zone = telemetry.revZone(car);
    surface.bar(8, 3, width - 16, 9, telemetry.number(car.rpm) / bands.limit, zone === 2 ? C.stop : zone === 1 ? surface.amber : C.cool);
    surface.text(`${Math.round(telemetry.number(car.rpm))} / ${Math.round(bands.limit)} rpm`, 8, 26, 8, C.soft);
  }

  private drawLights({ surface, telemetry, width }: WidgetRenderContext): void {
    const car = telemetry.car;
    const g = surface.context;
    const { colors: C } = surface;
    const bands = telemetry.revs(car);
    const zones = telemetry.revZones(car);
    const rpm = telemetry.number(car.rpm);
    const now = telemetry.revZone(car) === 2;
    const hot = zones.yellow;
    const red = zones.red;
    const end = Math.max(red, bands.shift);
    const start = hot * 0.6;
    const lightCount = 12;
    const lightWidth = (width - 16 - (lightCount - 1) * 3) / lightCount;
    const threshold = (index: number): number => (
      index < 6
        ? start + ((hot - start) * (index + 1)) / 6
        : index < 9
          ? hot + ((red - hot) * (index - 5)) / 4
          : red + ((end - red) * (index - 9)) / 3
    );
    for (let index = 0; index < lightCount; index++) {
      const on = rpm >= threshold(index);
      const color = index < 6 ? C.go : index < 9 ? surface.amber : C.stop;
      g.fillStyle = on ? (now ? Math.floor(telemetry.now / 90) % 2 ? C.stop : '#fff' : color) : C.track;
      g.beginPath();
      if (g.roundRect) g.roundRect(8 + index * (lightWidth + 3), 3, lightWidth, 11, 3);
      else g.rect(8 + index * (lightWidth + 3), 3, lightWidth, 11);
      g.fill();
    }
    surface.text(`${Math.round(rpm)} rpm`, width - 8, 29, 7, C.soft, 'right');
  }
}
