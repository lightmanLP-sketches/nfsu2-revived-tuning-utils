// The "Race and lap" part of the live overlay.
// The race, your place, the lap and its time (the district in free roam).
import { LivePart } from './part';
import type { DrawingKit } from '../kit';
import type { CarMessage, PartStyle } from '../types';

export class RacePart extends LivePart {
  readonly id = 'race';
  readonly name = 'Race and lap';
  readonly height = 30;
  readonly styles: readonly PartStyle[] = [
    { id: 'full', label: 'Full', height: 32 },
    { id: 'compact', label: 'One line', height: 22 },
  ];

  protected render(styleId: string, kit: DrawingKit, car: CarMessage, width: number): void {
    if (styleId === 'compact') this.drawCompact(kit, car, width);
    else this.drawFull(kit, car, width);
  }

  private positionText(kit: DrawingKit, car: CarMessage): string {
    const race = car.race;
    if (!race) return '';
    const position = race.position ? `P${race.position}/${race.racers || '?'}` : '';
    const laps = (race.laps ?? 0) > 1 ? `  L${race.lap || 1}/${race.laps}` : '';
    return `${position}${laps}`.trim();
  }

  private drawFull(kit: DrawingKit, car: CarMessage, width: number): void {
    const { C, text, lapClock } = kit;
    const race = car.race;
    if (!race || !race.kind || race.kind === 'none') {
      text(car.district || (car.state?.roam ? 'Free roam' : 'No race'), 8, 20, 11, C.soft);
      return;
    }
    text(`${String(race.name || race.kind).slice(0, 26)}`, 8, 11, 9, C.soft);
    text(this.positionText(kit, car) || '–', 8, 28, 12);
    text(lapClock(race.lapTime || race.raceTime || 0), width - 8, 28, 12, '#fff', 'right', 800);
  }

  private drawCompact(kit: DrawingKit, car: CarMessage, width: number): void {
    const { C, text, lapClock } = kit;
    const race = car.race;
    if (!race || !race.kind || race.kind === 'none') {
      text(car.district || 'Free roam', 8, 16, 10, C.soft);
      return;
    }
    text(
      this.positionText(kit, car) || String(race.name || race.kind).slice(0, 20),
      8,
      16,
      11,
      C.fg,
      'left',
      800,
    );
    text(lapClock(race.lapTime || race.raceTime || 0), width - 8, 16, 11, '#fff', 'right', 800);
  }
}
