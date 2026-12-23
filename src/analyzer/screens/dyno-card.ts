// The Dyno card as HTML, for Tuning: engine and transmission on the left, suspension
// and tires on the right, like the game's menus. The readings come from
// features/dyno-card.ts; the styles are in app.css under "Dyno card".
import { esc } from '../format';
import type { DynoCard, EngineCurve, NotchRow, SliderReading, SliderRow } from '../features/dyno-card';
import { DYNO_NOTE, MAX_TIER, NOTCHES, horsepower, notchRange } from '../features/dyno-card';

const CURVE_WIDTH = 450;
const CURVE_HEIGHT = 110;
const revs = (rpm: number): string => Math.round(rpm).toLocaleString('en');
const percent = (share: number): string => (100 * share).toFixed(1) + '%';
const attribute = (name: string, value: string): string => (value ? ' ' + name + '="' + esc(value) + '"' : '');

function knob(reading: SliderReading | null): string {
  if (!reading) return '<span class="dyk empty"></span><em></em>';
  const { position, before, text, ends } = reading;
  return (
    '<span class="dyk' + (before === null ? '' : ' moved') + '"' + attribute('title', text) + '><span class="trk">' +
    (before === null ? '' : '<b style="left:' + percent(before) + '"></b>') + '<i style="left:' + percent(position) +
    '"></i></span><span class="ends"><span>' + ends[0] + '</span><span>' + ends[1] + '</span></span></span><em>' + text + '</em>'
  );
}

function sliderRow(row: SliderRow): string {
  if (row.fact) return '<div class="dline"><i>' + row.name + '</i>' + row.fact + '</div>';
  const isMoved = row.readings.some((reading) => reading?.before != null);
  return (
    '<div class="drow' + (row.readings.length > 1 ? ' pair' : '') + (isMoved ? ' moved' : '') + '"><span>' + row.name + '</span>' +
    row.readings.map(knob).join('') + '</div>'
  );
}

const sliderRows = (rows: SliderRow[]): string =>
  rows.length
    ? '<div class="dfr"><span></span><span>front</span><span></span><span>rear</span><span></span></div><div class="drows">' + rows.map(sliderRow).join('') + '</div>'
    : '';

/** Nine bars pulled down or up, like the game's ECU and turbo screens; the line across is 0. */
function notchBars(row: NotchRow, revLimit: number): string {
  const bars = row.levels.map((level, notch) => {
    const before = row.before[notch];
    const tip = row.name + ', ' + notchRange(notch, revLimit) + ' thousand rpm: ' + row.texts[notch];
    return (
      '<i' + (before === null ? '' : ' class="m"') + attribute('title', tip) + '><b style="height:' + percent(Math.max(level, 0.015)) + '"></b>' +
      (before === null ? '' : '<u style="bottom:' + percent(before) + '"></u>') + '</i>'
    );
  });
  return '<span class="dlab">' + row.name + '</span><span class="dbars">' + bars.join('') + '</span>';
}

function curveGraph(curve: EngineCurve, card: DynoCard): string {
  const { points, peakTorque, peakPower } = curve;
  const x = (rpm: number): number => (CURVE_WIDTH * rpm) / card.revLimit;
  const y = (share: number): number => CURVE_HEIGHT - 6 - (CURVE_HEIGHT - 14) * share;
  const path = (share: (point: EngineCurve['points'][number]) => number): string =>
    points.map((point, i) => (i ? 'L' : 'M') + x(point.rpm).toFixed(1) + ' ' + y(share(point)).toFixed(1)).join(' ');
  const grid = Array.from({ length: NOTCHES - 1 }, (_, i) => {
    const at = ((CURVE_WIDTH * (i + 1)) / NOTCHES).toFixed(1);
    return '<line x1="' + at + '" x2="' + at + '" y1="0" y2="' + CURVE_HEIGHT + '"/>';
  }).join('');
  const hasRedZone = card.redLine > 0 && card.redLine < card.revLimit;
  const redZone = hasRedZone
    ? '<rect class="red" x="' + x(card.redLine).toFixed(1) + '" y="0" width="' + (CURVE_WIDTH - x(card.redLine)).toFixed(1) + '" height="' + CURVE_HEIGHT +
      '"><title>Past the red line (' + revs(card.redLine) + ' rpm) to the rev limit</title></rect>'
    : '';
  const dot = (kind: string, rpm: number): string =>
    '<span class="dot ' + kind + '" style="left:' + percent(rpm / card.revLimit) + ';top:' + percent(y(1) / CURVE_HEIGHT) + '"></span>';
  return (
    '<span class="dlab"></span><span class="dgraph"><svg class="dcurve" viewBox="0 0 ' + CURVE_WIDTH + ' ' + CURVE_HEIGHT +
    '" preserveAspectRatio="none" role="img" aria-label="Engine curve">' + redZone + '<g class="grid">' + grid + '</g><path d="' +
    path((point) => point.torque / peakTorque.value) + '" class="t"/><path d="' + path((point) => point.power / peakPower.value) + '" class="p"/></svg>' +
    dot('t', peakTorque.rpm) + dot('p', peakPower.rpm) + '</span>'
  );
}

function engine(card: DynoCard): string {
  const { curve, notches, revLimit } = card;
  if (!revLimit || (!curve && !notches.length)) return '';
  const readout = curve
    ? '<div class="dread"><span><b>' + horsepower(curve.peakPower.value) + '</b> hp @ ' + revs(curve.peakPower.rpm) + ' rpm</span><span><b>' +
      Math.round(curve.peakTorque.value) + '</b> N·m @ ' + revs(curve.peakTorque.rpm) +
      ' rpm</span><span class="dkey"><span class="t">torque</span><span class="p">power</span></span></div>'
    : '';
  const axis = Array.from({ length: NOTCHES }, (_, notch) => '<i>' + notchRange(notch, revLimit) + '</i>').join('');
  return (
    readout + '<div class="dplot">' + (curve ? curveGraph(curve, card) : '') + notches.map((row) => notchBars(row, revLimit)).join('') +
    '<span class="dlab"></span><span class="daxis">' + axis + '</span></div><p class="dcap">rpm ×1000' +
    (notches.length ? "<span class=\"note\"> · bars: each notch's value as the game reports it (the line across is 0)</span>" : '') + '</p>'
  );
}

function transmission(card: DynoCard, speed: (metresPerSecond: number) => number, unit: string): string {
  const hasSpeeds = card.gears.some((gear) => gear.topSpeed !== null);
  const tiles = card.gears.map((gear, i) => {
    const ratio = gear.ratio.toFixed(2);
    return (
      '<span' + (gear.isMoved ? ' class="m"' : '') + '><i>' + (i + 1) + '</i>' +
      (gear.topSpeed === null ? '<b>' + ratio + '</b>' : '<b>' + Math.round(speed(gear.topSpeed)) + '</b><em>' + ratio + '</em>') + '</span>'
    );
  });
  const caption = hasSpeeds
    ? 'top speed in each gear (' + unit + ' at the ' + revs(card.gearRevs) + " rpm red line, as the game's Gear Ratios screen counts it) and its ratio"
    : 'gear ratios';
  return (
    (tiles.length ? '<div class="dgears">' + tiles.join('') + '</div><p class="dcap">' + caption + '</p>' : '') +
    (card.finalDrive ? '<div class="dline' + (card.isFinalDriveMoved ? ' moved' : '') + '"><i>Final drive</i>' + card.finalDrive + '</div>' : '') +
    (card.revLimit
      ? '<div class="dline"><i>Rev limit</i>' + revs(card.revLimit) + ' rpm' +
        (card.redLine && card.redLine < card.revLimit ? ' <span class="dim">· red line ' + revs(card.redLine) + ' rpm</span>' : '') + '</div>'
      : '')
  );
}

function parts(card: DynoCard): string {
  if (!card.parts.length) return '';
  const tierText = (tier: number): string => (tier ? 'level ' + tier : 'stock');
  const items = card.parts.map(({ name, tier, isUnique, before }) => {
    const tip = name + ': ' + tierText(tier) + (isUnique ? ', with a Unique part' : '') + (before === null ? '' : ' (before: ' + tierText(before) + ')');
    const steps = Array.from({ length: MAX_TIER }, (_, step) => '<u' + (step < tier ? ' class="on"' : '') + '></u>').join('');
    return '<span' + (before === null ? '' : ' class="moved"') + attribute('title', tip) + '><i>' + name + (isUnique ? ' ★' : '') + '</i><b>' + steps + '</b></span>';
  });
  return '<div class="dparts">' + items.join('') + '</div>';
}

/** The whole card; `speed` turns m/s into the unit in use. */
export function dynoCardHtml(card: DynoCard, speed: (metresPerSecond: number) => number, unit: string): string {
  const box = (title: string, body: string, kind = ''): string =>
    body ? '<div class="dbox' + kind + '"><h4>' + title + '</h4>' + body + '</div>' : '';
  const boxes =
    box('Engine', engine(card)) +
    box('Suspension', sliderRows(card.suspension)) +
    box('Transmission', transmission(card, speed, unit)) +
    box('Tires, brakes, aero' + (card.hasNitrous ? ', nitrous' : ''), sliderRows(card.tires)) +
    box('Parts', parts(card), ' wide');
  const notes = [
    card.hasSliders ? '' : 'No Dyno sliders or parts in this recording: they are in recordings made with BLACKBOX 5 or later.',
    card.isCompared ? 'Lit: different from the recording before (its value is the small tick).' : '',
    card.hasSliders ? DYNO_NOTE : '',
  ].filter(Boolean);
  return (
    '<div class="dyno"><div class="dtitle">Dyno card <span class="xbadge"' + attribute('title', DYNO_NOTE) + '>Experimental</span></div><div class="dspec">' +
    card.specs.map(([name, value, tip]) => '<span' + attribute('title', tip) + '><i>' + name + '</i>' + esc(value) + '</span>').join('') + '</div>' +
    (boxes ? '<div class="dgrid">' + boxes + '</div>' : '') +
    (card.labels ? '<p class="dim small dlabels" title="Shown for reference: the Dyno slot is a name for the tune and the stance only changes the looks, so neither counts as a change of tune.">' + esc(card.labels) + '</p>' : '') +
    notes.map((note) => '<p class="dim small note">' + note + '</p>').join('') + '</div>'
  );
}
