// The "Boost and nitrous" part of the live overlay.
// Turbo boost and what is left of the nitrous.
import { LivePart } from './part';
import type { DrawingKit } from '../kit';
import type { CarMessage, PartStyle } from '../types';

export class BoostPart extends LivePart {
  readonly id = 'boost';
  readonly name = 'Boost and nitrous';
  readonly height = 30;
  readonly styles: readonly PartStyle[] = [
    { id: 'bars', label: 'Bars', height: 32 },
    { id: 'numbers', label: 'Numbers', height: 32 },
    { id: 'rings', label: 'Rings', height: 62 },
  ];

  protected render(styleId: string, kit: DrawingKit, car: CarMessage, width: number): void {
    if (styleId === 'numbers') this.drawNumbers(kit, car, width);
    else if (styleId === 'rings') this.drawRings(kit, car, width);
    else this.drawBars(kit, car, width);
  }

  private nitrousMax(kit: DrawingKit): number {
    return (kit.carInfo && kit.num(kit.carInfo.nitrousMax)) || Math.max(1, kit.nosSeen);
  }

  private drawBars(kit: DrawingKit, car: CarMessage, width: number): void {
    const { C, label, bar, num } = kit;
    label('BOOST', 8, 12, 9, C.soft);
    bar(52, 4, width - 60, 8, num(car.boost), C.cool);
    label('NOS', 8, 26, 9, car.nitrousOn ? '#f472b6' : C.soft, 'left', car.nitrousOn ? 800 : 600);
    bar(52, 18, width - 60, 8, num(car.nitrous) / this.nitrousMax(kit), '#f472b6');
  }

  private drawNumbers(kit: DrawingKit, car: CarMessage, width: number): void {
    const { C, text, label, num } = kit;
    const maximum = this.nitrousMax(kit);
    label('BOOST', 8, 11, 8, C.soft);
    text(`${Math.round(num(car.boost) * 100)}%`, 8, 28, 15, C.cool, 'left', 800);
    label('NOS', width / 2, 11, 8, car.nitrousOn ? '#f472b6' : C.soft);
    text(`${Math.round((num(car.nitrous) / maximum) * 100)}%${car.nitrousOn ? ' ON' : ''}`, width / 2, 28, 15, '#f472b6', 'left', 800);
  }

  private drawRings(kit: DrawingKit, car: CarMessage, width: number): void {
    const { g, C, text, label, num, clamp } = kit;
    const maximum = this.nitrousMax(kit);
    const rings: Array<[number, number, string, string]> = [
      [width / 2 - 50, num(car.boost), C.cool, 'BOOST'],
      [width / 2 + 50, num(car.nitrous) / maximum, '#f472b6', car.nitrousOn ? 'NOS ON' : 'NOS'],
    ];
    rings.forEach(([cx, value, color, name]) => {
      g.lineWidth = 6;
      g.strokeStyle = C.track;
      g.beginPath();
      g.arc(cx, 24, 19, 0, 7);
      g.stroke();
      g.strokeStyle = color;
      g.beginPath();
      g.arc(cx, 24, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(value));
      g.stroke();
      text(`${Math.round(clamp(value) * 100)}`, cx, 28, 11, '#fff', 'center', 800);
      label(name, cx, 59, 8, C.soft, 'center', 700);
    });
  }
}
