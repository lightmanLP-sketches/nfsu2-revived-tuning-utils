// The "Throttle, brake, steering" part of the live overlay.
// Throttle, brake and steering (and the handbrake when it is on).
import { LivePart } from './part';
import type { DrawingKit } from '../kit';
import type { CarMessage, PartStyle } from '../types';

export class PedalsPart extends LivePart {
  readonly id = 'pedals';
  readonly name = 'Throttle, brake, steering';
  readonly height = 42;
  readonly styles: readonly PartStyle[] = [
    { id: 'bars', label: 'Bars', height: 44 },
    { id: 'vertical', label: 'Upright bars', height: 72 },
    { id: 'numbers', label: 'Numbers only', height: 32 },
  ];

  protected render(styleId: string, kit: DrawingKit, car: CarMessage, width: number): void {
    if (styleId === 'vertical') this.drawVertical(kit, car, width);
    else if (styleId === 'numbers') this.drawNumbers(kit, car, width);
    else this.drawBars(kit, car, width);
  }

  private drawBars(kit: DrawingKit, car: CarMessage, width: number): void {
    const { g, C, text, label, bar, num } = kit;
    label('THR', 8, 11, 9, C.soft);
    bar(36, 3, width - 80, 9, num(car.throttle), C.go);
    text(`${Math.round(num(car.throttle) * 100)}%`, width - 8, 11, 9, C.fg, 'right');
    label('BRK', 8, 24, 9, C.soft);
    bar(36, 16, width - 80, 9, num(car.brake), C.stop);
    text(`${Math.round(num(car.brake) * 100)}%`, width - 8, 24, 9, C.fg, 'right');
    label('STR', 8, 37, 9, C.soft);
    const middle = 36 + (width - 80) / 2;
    const steer = Math.max(-1, Math.min(1, num(car.steer)));
    bar(36, 29, width - 80, 9, 0, '#000');
    g.fillStyle = '#ffd23f';
    g.fillRect(Math.min(middle, middle + (steer * (width - 80)) / 2), 29, Math.abs((steer * (width - 80)) / 2), 9);
    g.fillStyle = C.fg;
    g.fillRect(middle - 1, 28, 2, 11);
    if (num(car.handbrake) > 0.05) text('HB', width - 8, 37, 9, '#f59e0b', 'right', 800);
  }

  private drawVertical(kit: DrawingKit, car: CarMessage, width: number): void {
    const { g, C, text, label, num, clamp } = kit;
    const columns: Array<[string, number, string]> = [
      ['THR', num(car.throttle), C.go],
      ['BRK', num(car.brake), C.stop],
      ['HB', num(car.handbrake), '#f59e0b'],
    ];
    columns.forEach(([name, value, color], index) => {
      const x = 14 + index * 34;
      g.fillStyle = C.track;
      g.fillRect(x, 6, 20, 50);
      g.fillStyle = color;
      g.fillRect(x, 6 + 50 * (1 - clamp(value)), 20, 50 * clamp(value));
      label(name, x + 10, 68, 8, C.soft, 'center');
    });
    const steer = Math.max(-1, Math.min(1, num(car.steer)));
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
    text(`${Math.round(Math.abs(steer) * 100)}% ${steer < -0.02 ? 'L' : steer > 0.02 ? 'R' : ''}`, cx, cy + 4, 10, C.fg, 'center', 800);
  }

  private drawNumbers(kit: DrawingKit, car: CarMessage, width: number): void {
    const { C, text, label, num } = kit;
    const steer = num(car.steer);
    const items: Array<[string, string, string]> = [
      ['THR', `${Math.round(num(car.throttle) * 100)}`, C.go],
      ['BRK', `${Math.round(num(car.brake) * 100)}`, C.stop],
      ['STR', `${Math.round(Math.abs(steer) * 100)}${steer < -0.02 ? 'L' : steer > 0.02 ? 'R' : ''}`, '#ffd23f'],
    ];
    items.forEach(([name, value, color], index) => {
      const x = 8 + index * ((width - 16) / 3);
      label(name, x, 11, 8, C.soft);
      text(value, x, 28, 15, color, 'left', 800);
    });
  }
}
