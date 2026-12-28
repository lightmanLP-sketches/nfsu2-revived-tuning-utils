import { WidgetDefinition } from '../WidgetDefinition';
import type { LiveWidget, WidgetRenderContext } from '../Widget';

export class RaceWidget implements LiveWidget {
  readonly definition = new WidgetDefinition('race', 'Race and lap', 30, [
    { id: 'full', label: 'Full', height: 32 },
    { id: 'compact', label: 'One line', height: 22 },
  ], 176);

  render(context: WidgetRenderContext): void {
    if (context.look === 'compact') this.drawCompact(context);
    else this.drawFull(context);
  }

  private positionText({ telemetry }: WidgetRenderContext): string {
    const race = telemetry.car.race;
    if (!race) return '';
    const position = race.position ? `P${race.position}/${race.racers || '?'}` : '';
    const laps = (race.laps ?? 0) > 1 ? `  L${race.lap || 1}/${race.laps}` : '';
    return `${position}${laps}`.trim();
  }

  private drawFull(context: WidgetRenderContext): void {
    const { surface, telemetry, width } = context;
    const car = telemetry.car;
    const { colors: C } = surface;
    const race = car.race;
    if (!race || !race.kind || race.kind === 'none') {
      surface.text(car.district || (car.state?.roam ? 'Free roam' : 'No race'), 8, 20, 11, C.soft);
      return;
    }
    surface.text(`${String(race.name || race.kind).slice(0, 26)}`, 8, 11, 9, C.soft);
    surface.text(this.positionText(context) || '–', 8, 28, 12);
    surface.text(telemetry.lapClock(race.lapTime || race.raceTime || 0), width - 8, 28, 12, '#fff', 'right', 800);
  }

  private drawCompact(context: WidgetRenderContext): void {
    const { surface, telemetry, width } = context;
    const car = telemetry.car;
    const { colors: C } = surface;
    const race = car.race;
    if (!race || !race.kind || race.kind === 'none') {
      surface.text(car.district || 'Free roam', 8, 16, 10, C.soft);
      return;
    }
    surface.text(
      this.positionText(context) || String(race.name || race.kind).slice(0, 20),
      8,
      16,
      11,
      C.fg,
      'left',
      800,
    );
    surface.text(telemetry.lapClock(race.lapTime || race.raceTime || 0), width - 8, 16, 11, '#fff', 'right', 800);
  }
}
