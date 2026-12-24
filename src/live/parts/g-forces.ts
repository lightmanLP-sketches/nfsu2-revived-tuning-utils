// The "G forces" part of the live overlay.
// Side and forward/back g. Full scale is 5 g: this game corners far harder than a real car.
import { LivePart } from './part';
import type { DrawingKit } from '../kit';
import type { CarMessage, PartStyle } from '../types';

const GRAVITY = 9.81;
const FULL_SCALE_G = 5;
const PIXELS_PER_G = 8.4;

export class GForcePart extends LivePart {
  readonly id = 'g';
  readonly name = 'G forces';
  readonly height = 96;
  readonly styles: readonly PartStyle[] = [
    { id: 'circle', label: 'Circle', height: 98 },
    { id: 'bars', label: 'Bars', height: 42 },
    { id: 'numbers', label: 'Numbers only', height: 36 },
  ];

  protected render(styleId: string, kit: DrawingKit, car: CarMessage, width: number): void {
    if (styleId === 'bars') this.drawBars(kit, car, width);
    else if (styleId === 'numbers') this.drawNumbers(kit, car, width);
    else this.drawCircle(kit, car, width);
  }

  private acceleration(car: CarMessage): { longitudinal: number; lateral: number } {
    return {
      longitudinal: (car.accel?.[0] ?? 0) / GRAVITY,
      lateral: (car.accel?.[1] ?? 0) / GRAVITY,
    };
  }

  private drawCircle(kit: DrawingKit, car: CarMessage, width: number): void {
    const { g, C, text, mapRing, theme } = kit;
    const { longitudinal, lateral } = this.acceleration(car);
    const cx = width / 2;
    const cy = 48;
    g.strokeStyle = 'rgba(148,163,184,.35)';
    g.lineWidth = 1;
    if (theme() === 'map') {
      g.fillStyle = C.face;
      g.beginPath();
      g.arc(cx, cy, 44, 0, 7);
      g.fill();
      mapRing(cx, cy, 45);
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
    g.fillStyle = theme() === 'map' ? C.needle : C.go;
    g.beginPath();
    if (theme() === 'map') {
      g.moveTo(x, y - 8);
      g.lineTo(x + 6, y + 6);
      g.lineTo(x, y + 2);
      g.lineTo(x - 6, y + 6);
      g.closePath();
    } else {
      g.arc(x, y, 5, 0, 7);
    }
    g.fill();
    text(`side ${Math.abs(lateral).toFixed(2)} g`, 8, 14, 9, C.soft);
    text(`${longitudinal >= 0 ? 'accel' : 'brake'} ${Math.abs(longitudinal).toFixed(2)} g`, width - 8, 14, 9, C.soft, 'right');
  }

  private drawBars(kit: DrawingKit, car: CarMessage, width: number): void {
    const { g, C, text, label, clamp } = kit;
    const { longitudinal, lateral } = this.acceleration(car);
    const middle = width / 2;
    const half = (width - 90) / 2;
    const rows: Array<[string, number, string, number]> = [
      ['SIDE', lateral, C.cool, 4],
      [longitudinal >= 0 ? 'ACCEL' : 'BRAKE', longitudinal, longitudinal >= 0 ? C.go : C.stop, 22],
    ];
    rows.forEach(([name, value, color, y]) => {
      label(name, 8, y + 9, 8, C.soft);
      g.fillStyle = C.track;
      g.fillRect(middle - half + 20, y, half * 2, 10);
      const barWidth = clamp(Math.abs(value) / FULL_SCALE_G) * half;
      g.fillStyle = color;
      g.fillRect(value >= 0 ? middle + 20 : middle + 20 - barWidth, y, barWidth, 10);
      g.fillStyle = C.fg;
      g.fillRect(middle + 19, y - 1, 2, 12);
      text(`${Math.abs(value).toFixed(2)} g`, width - 8, y + 9, 9, C.fg, 'right', 700);
    });
  }

  private drawNumbers(kit: DrawingKit, car: CarMessage, width: number): void {
    const { C, text, label } = kit;
    const { longitudinal, lateral } = this.acceleration(car);
    label('SIDE', 8, 11, 8, C.soft);
    text(`${Math.abs(lateral).toFixed(2)} g`, 8, 28, 15, C.cool, 'left', 800);
    label(longitudinal >= 0 ? 'ACCEL' : 'BRAKE', width / 2, 11, 8, C.soft);
    text(`${Math.abs(longitudinal).toFixed(2)} g`, width / 2, 28, 15, longitudinal >= 0 ? C.go : C.stop, 'left', 800);
  }
}
