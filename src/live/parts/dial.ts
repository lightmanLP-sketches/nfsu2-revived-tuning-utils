// The "Dial: revs, gear, speed, nitrous" part of the live overlay.
// The rev counter with gear and speed, boost and nitrous on its rim (not in the clean look).
import { LivePart } from './part';
import type { DrawingKit } from '../kit';
import type { CarMessage, PartStyle } from '../types';

export class DialPart extends LivePart {
  readonly id = 'dial';
  readonly name = 'Dial: revs, gear, speed, nitrous';
  readonly height = 196;
  readonly styles: readonly PartStyle[] = [
    { id: 'full', label: 'Full dial', height: 196 },
    { id: 'clean', label: 'Clean dial', height: 194 },
    { id: 'mini', label: 'Half dial', height: 108 },
  ];

  protected render(styleId: string, kit: DrawingKit, car: CarMessage, width: number): void {
    if (styleId === 'mini') this.drawMini(kit, car, width);
    else this.drawFull(kit, car, width, styleId === 'clean');
  }

  private drawFull(kit: DrawingKit, car: CarMessage, width: number, clean: boolean): void {
    const { g, C, text, label, num, clamp, revs, revZone, mapRing, speedOf, unitText, theme, carInfo, nosSeen } = kit;
    const cx = width / 2;
    const cy = 98;
    const from = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    const bands = revs(car);
    const top = Math.max(bands.limit, 1000);
    const zone = revZone(car);
    const band = clamp(bands.peak / top);
    const red = clamp((bands.shift - bands.limit * 0.03) / top);
    const value = clamp(num(car.rpm) / top);
    const arc = (radius: number, start: number, end: number, color: string, lineWidth: number): void => {
      g.strokeStyle = color;
      g.lineWidth = lineWidth;
      g.beginPath();
      g.arc(cx, cy, radius, from + sweep * start, from + sweep * end);
      g.stroke();
    };
    g.fillStyle = C.face;
    g.beginPath();
    g.arc(cx, cy, 90, 0, 7);
    g.fill();
    arc(90, 0, 1, C.ring, 1.5);
    if (theme() === 'map') mapRing(cx, cy, 90);
    arc(78, 0, red, C.track, 10);
    arc(78, band, red, 'rgba(245,158,11,.28)', 10);
    arc(78, red, 1, 'rgba(255,59,48,.55)', 10);
    arc(78, 0, value, zone === 2 ? '#ff5a3c' : zone === 1 ? kit.amber : C.go, 10);
    const thousands = Math.floor(top / 1000);
    for (let index = 0; index <= thousands; index++) {
      const angle = from + (sweep * index * 1000) / top;
      const hot = index * 1000 >= red * top - 1;
      g.strokeStyle = hot ? '#ff5a3c' : C.fg;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(angle) * 66, cy + Math.sin(angle) * 66);
      g.lineTo(cx + Math.cos(angle) * 72, cy + Math.sin(angle) * 72);
      g.stroke();
      text(String(index), cx + Math.cos(angle) * 55, cy + Math.sin(angle) * 55 + 4, 9, hot ? '#ff5a3c' : C.soft, 'center', 800);
    }
    const needle = from + sweep * value;
    g.strokeStyle = C.needle;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(cx + Math.cos(needle) * 34, cy + Math.sin(needle) * 34);
    g.lineTo(cx + Math.cos(needle) * 74, cy + Math.sin(needle) * 74);
    g.stroke();
    const gear = formatGear(car.gear, num);
    text(gear, cx, cy + 4, 34, '#fff', 'center', 800);
    text(String(speedOf(num(car.speed))), cx, cy + 44, 30, '#fff', 'center', 800);
    text(unitText(), cx, cy + 58, 9, C.soft, 'center');
    if (clean) return;
    const nosMax = (carInfo && num(carInfo.nitrousMax)) || Math.max(1, nosSeen);
    const rim = (start: number, end: number, amount: number, color: string): void => {
      g.lineWidth = 6;
      g.strokeStyle = C.track;
      g.beginPath();
      g.arc(cx, cy, 102, start, end, end < start);
      g.stroke();
      g.strokeStyle = color;
      g.beginPath();
      g.arc(cx, cy, 102, start, start + (end - start) * clamp(amount), end < start);
      g.stroke();
    };
    rim(0.55, -0.55, num(car.nitrous) / nosMax, car.nitrousOn ? '#ffffff' : '#2f8dff');
    rim(Math.PI - 0.55, Math.PI + 0.55, num(car.boost), '#ffd23f');
    label('NOS', width - 8, 186, 9, car.nitrousOn ? '#fff' : '#2f8dff', 'right', 800);
    label('BOOST', 8, 186, 9, '#ffd23f', 'left', 800);
  }

  private drawMini(kit: DrawingKit, car: CarMessage, width: number): void {
    const { g, C, text, num, clamp, revs, revZone, speedOf, unitText } = kit;
    const cx = width / 2;
    const cy = 92;
    const bands = revs(car);
    const top = Math.max(bands.limit, 1000);
    const zone = revZone(car);
    const band = clamp(bands.peak / top);
    const red = clamp((bands.shift - bands.limit * 0.03) / top);
    const value = clamp(num(car.rpm) / top);
    const arc = (start: number, end: number, color: string, lineWidth: number): void => {
      g.strokeStyle = color;
      g.lineWidth = lineWidth;
      g.beginPath();
      g.arc(cx, cy, 80, Math.PI + Math.PI * start, Math.PI + Math.PI * end);
      g.stroke();
    };
    arc(0, red, C.track, 12);
    arc(band, red, 'rgba(245,158,11,.28)', 12);
    arc(red, 1, 'rgba(255,59,48,.55)', 12);
    arc(0, value, zone === 2 ? '#ff5a3c' : zone === 1 ? kit.amber : C.go, 12);
    const gear = formatGear(car.gear, num);
    text(gear, cx, cy - 34, 30, '#fff', 'center', 800);
    text(String(speedOf(num(car.speed))), cx, cy - 4, 24, '#fff', 'center', 800);
    text(unitText(), cx, cy + 9, 8, C.soft, 'center');
  }
}

function formatGear(gear: number | undefined, num: (value: unknown) => number): string {
  if (gear !== undefined && gear < 0) return 'R';
  if (gear === 0) return 'N';
  return String(num(gear));
}
