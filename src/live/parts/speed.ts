// The "Digital speed and gear" part of the live overlay.
// Speed in the game's units (km/h or mph) and the gear.
import { LivePart } from './part';
import type { DrawingKit } from '../kit';
import type { CarMessage, PartStyle } from '../types';

export class SpeedPart extends LivePart {
  readonly id = 'speed';
  readonly name = 'Digital speed and gear';
  readonly height = 58;
  readonly styles: readonly PartStyle[] = [
    { id: 'big', label: 'Speed and gear', height: 58 },
    { id: 'stacked', label: 'Stacked', height: 82 },
    { id: 'small', label: 'One line', height: 26 },
  ];

  protected render(styleId: string, kit: DrawingKit, car: CarMessage, width: number): void {
    if (styleId === 'stacked') this.drawStacked(kit, car, width);
    else if (styleId === 'small') this.drawSmall(kit, car, width);
    else this.drawBig(kit, car, width);
  }

  private gearText(kit: DrawingKit, car: CarMessage): string {
    if (car.gear !== undefined && car.gear < 0) return 'R';
    if (car.gear === 0) return 'N';
    return String(kit.num(car.gear));
  }

  private drawBig(kit: DrawingKit, car: CarMessage, width: number): void {
    const { C, text, num, revZone, speedOf, unitText } = kit;
    text(String(speedOf(num(car.speed))), 8, 44, 44, '#fff', 'left', 800);
    text(unitText(), 96, 44, 12, C.soft);
    text(this.gearText(kit, car), width - 10, 46, 46, revZone(car) === 2 ? '#f87171' : C.go, 'right', 800);
  }

  private drawStacked(kit: DrawingKit, car: CarMessage, width: number): void {
    const { C, text, num, revZone, speedOf, unitText } = kit;
    text(String(speedOf(num(car.speed))), width / 2, 42, 44, '#fff', 'center', 800);
    text(unitText(), width / 2, 54, 10, C.soft, 'center');
    text(`GEAR ${this.gearText(kit, car)}`, width / 2, 76, 16, revZone(car) === 2 ? '#f87171' : C.go, 'center', 800);
  }

  private drawSmall(kit: DrawingKit, car: CarMessage, width: number): void {
    const { C, text, num, revZone, speedOf, unitText } = kit;
    text(`${speedOf(num(car.speed))} ${unitText()}`, 8, 19, 15, '#fff', 'left', 800);
    text(`G ${this.gearText(kit, car)}`, width - 8, 19, 15, revZone(car) === 2 ? '#f87171' : C.go, 'right', 800);
  }
}
