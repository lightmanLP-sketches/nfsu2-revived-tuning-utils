// The Dyno card as plain lines, for a chat or a forum.
import type { DynoCard, SliderRow } from './dyno-card';
import { horsepower } from './dyno-card';

const revs = (rpm: number): string => Math.round(rpm).toLocaleString('en') + ' rpm';

const rowText = (row: SliderRow): string => {
  const [first, rear] = row.readings.map((reading) => reading?.text ?? '–');
  // a comma is what stands between the rows
  return row.name.toLowerCase().replace(', cm', ' (cm)') + ' ' + (row.readings.length > 1 ? first + ' front / ' + rear + ' rear' : first);
};

/** The whole card; `title` is the car, its tune, the route and the best lap. */
export function dynoCardText(title: string, card: DynoCard, speedText: (metresPerSecond: number) => string): string {
  const lines = ['BLACKBOX Dyno card (experimental): ' + title];
  if (card.specs.length) lines.push(card.specs.map(([name, value]) => name + ' ' + value).join(' · '));
  if (card.curve) {
    const { peakPower, peakTorque } = card.curve;
    lines.push(
      'Engine: ' + horsepower(peakPower.value) + ' hp @ ' + revs(peakPower.rpm) + ', ' + Math.round(peakTorque.value) + ' N·m @ ' + revs(peakTorque.rpm) +
        (card.revLimit ? ', rev limit ' + revs(card.revLimit) : '') + (card.redLine ? ' (red line ' + revs(card.redLine) + ')' : ''),
    );
  }
  if (card.gears.length)
    lines.push(
      'Gears: ' + card.gears.map((gear, i) => i + 1 + ': ' + (gear.topSpeed === null ? gear.ratio.toFixed(2) : speedText(gear.topSpeed) + ' (' + gear.ratio.toFixed(2) + ')')).join(', ') +
        (card.finalDrive ? ' · final drive ' + card.finalDrive : ''),
    );
  for (const { name, columns } of card.torqueScreens) lines.push(name + ' torque per 1,000 rpm (N·m): ' + columns.map((column) => Math.round(column.value)).join(' · '));
  if (card.suspension.length) lines.push('Suspension: ' + card.suspension.map(rowText).join(', '));
  if (card.tires.length) lines.push('Tires, brakes, aero, nitrous: ' + card.tires.map(rowText).join(', '));
  if (card.parts.length) lines.push('Parts: ' + card.parts.map((part) => part.name + ' ' + (part.tier || 'stock') + (part.isUnique ? '★' : '')).join(', '));
  if (card.labels) lines.push(card.labels);
  return lines.join('\n');
}
