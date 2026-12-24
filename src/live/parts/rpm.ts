// The "RPM bar" part of the live overlay.
// Revs as a bar, or as shift lights. Green below peak torque, amber in the power band,
// red when it is time to change up; lights flash then. The scale ends at the real limit.
import { LivePart } from './part';
import type { DrawingKit } from '../kit';
import type { CarMessage, PartStyle } from '../types';

export class RpmPart extends LivePart {
  readonly id = 'rpm';
  readonly name = 'RPM bar';
  readonly height = 32;
  readonly styles: readonly PartStyle[] = [
    { id: 'bar', label: 'Bar', height: 32 },
    { id: 'lights', label: 'Shift lights', height: 34 },
  ];

  protected render(styleId: string, kit: DrawingKit, car: CarMessage, width: number): void {
    if (styleId === 'lights') this.drawLights(kit, car, width);
    else this.drawBar(kit, car, width);
  }

  private drawBar(kit: DrawingKit, car: CarMessage, width: number): void {
    const { C, text, bar, num, revs, revZone } = kit;
    const bands = revs(car);
    const zone = revZone(car);
    bar(8, 3, width - 16, 9, num(car.rpm) / bands.limit, zone === 2 ? C.stop : zone === 1 ? kit.amber : C.cool);
    text(`${Math.round(num(car.rpm))} / ${Math.round(bands.limit)} rpm`, 8, 26, 8, C.soft);
  }

  private drawLights(kit: DrawingKit, car: CarMessage, width: number): void {
    const { g, C, text, num, revs, revZone } = kit;
    const bands = revs(car);
    const rpm = num(car.rpm);
    const now = revZone(car) === 2;
    const hot = bands.shift - bands.limit * 0.03;
    const start = bands.peak * 0.6;
    const lightCount = 12;
    const lightWidth = (width - 16 - (lightCount - 1) * 3) / lightCount;
    const threshold = (index: number): number => (
      index < 6
        ? start + ((bands.peak - start) * (index + 1)) / 6
        : index < 9
          ? bands.peak + ((hot - bands.peak) * (index - 5)) / 4
          : hot + ((bands.shift - hot) * (index - 9)) / 3
    );
    for (let index = 0; index < lightCount; index++) {
      const on = rpm >= threshold(index);
      const color = index < 6 ? C.go : index < 9 ? kit.amber : C.stop;
      g.fillStyle = on ? (now ? (Math.floor(performance.now() / 90) % 2 ? C.stop : '#fff') : color) : C.track;
      g.beginPath();
      if (g.roundRect) g.roundRect(8 + index * (lightWidth + 3), 3, lightWidth, 11, 3);
      else g.rect(8 + index * (lightWidth + 3), 3, lightWidth, 11);
      g.fill();
    }
    text(`${Math.round(num(car.rpm))} rpm`, width - 8, 29, 7, C.soft, 'right');
  }
}
