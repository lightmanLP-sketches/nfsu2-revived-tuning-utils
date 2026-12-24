// The Dyno card as HTML, for Tuning: engine and transmission, the ECU and turbo graphs, then
// the sliders and the parts, like the game's menus. The readings come from
// features/dyno-card.ts; the styles are in app.css under "Dyno card".
import { esc } from '../format';
import type { DynoCard, EngineCurve, SliderReading, SliderRow, TorqueScreen } from '../features/dyno-card';
import { DYNO_NOTE, MAX_TIER, horsepower, thousandsOfRevs } from '../features/dyno-card';

const CURVE_WIDTH = 450;
const CURVE_HEIGHT = 110;
const revs = (rpm: number): string => Math.round(rpm).toLocaleString('en');
const percent = (share: number): string => (100 * share).toFixed(1) + '%';
const attribute = (name: string, value: string): string => (value ? ' ' + name + '="' + esc(value) + '"' : '');

function knob(reading: SliderReading | null): string {
  if (!reading) return '<span></span><em class="dim">–</em>';
  const { position, before, text, ends, isMoved } = reading;
  const value = '<em' + (isMoved ? ' class="m"' : '') + '>' + esc(text) + '</em>';
  if (position === null) return '<span></span>' + value;
  return (
    '<span class="dyk' + (isMoved ? ' moved' : '') + '"><span class="trk"><s style="width:' + percent(position) + '"></s>' +
    (before === null ? '' : '<b style="left:' + percent(before) + '"></b>') + '<i style="left:' + percent(position) +
    '"></i></span><span class="ends"><span>' + ends[0] + '</span><span>' + ends[1] + '</span></span></span>' + value
  );
}

function sliderRow(row: SliderRow): string {
  const isMoved = row.readings.some((reading) => reading?.isMoved);
  return (
    '<div class="drow' + (row.readings.length > 1 ? ' pair' : '') + (isMoved ? ' moved' : '') + '"' + attribute('title', row.tip ?? '') + '><span>' + row.name + '</span>' +
    row.readings.map(knob).join('') + '</div>'
  );
}

const sliderRows = (rows: SliderRow[]): string =>
  rows.length
    ? '<div class="dfr"><span></span><span>front</span><span></span><span>rear</span><span></span></div><div class="drows">' + rows.map(sliderRow).join('') + '</div>'
    : '';

function curveGraph(curve: EngineCurve, card: DynoCard): string {
  const { points, peakTorque, peakPower } = curve;
  const x = (rpm: number): number => (CURVE_WIDTH * rpm) / card.revLimit;
  const y = (share: number): number => CURVE_HEIGHT - 6 - (CURVE_HEIGHT - 14) * share;
  const path = (share: (point: EngineCurve['points'][number]) => number): string =>
    points.map((point, i) => (i ? 'L' : 'M') + x(point.rpm).toFixed(1) + ' ' + y(share(point)).toFixed(1)).join(' ');
  const grid = thousandsOfRevs(card.revLimit).map((rpm) => {
    const at = x(rpm).toFixed(1);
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
    '<span class="dgraph"><svg class="dcurve" viewBox="0 0 ' + CURVE_WIDTH + ' ' + CURVE_HEIGHT +
    '" preserveAspectRatio="none" role="img" aria-label="Engine curve">' + redZone + '<g class="grid">' + grid + '</g><path d="' +
    path((point) => point.torque / peakTorque.value) + '" class="t"/><path d="' + path((point) => point.power / peakPower.value) + '" class="p"/></svg>' +
    dot('t', peakTorque.rpm) + dot('p', peakPower.rpm) + '</span>'
  );
}

function engine(card: DynoCard): string {
  const { curve, revLimit } = card;
  if (!revLimit || !curve) return '';
  const readout =
    '<div class="dread"><span><b>' + horsepower(curve.peakPower.value) + '</b> hp @ ' + revs(curve.peakPower.rpm) + ' rpm</span><span><b>' +
      Math.round(curve.peakTorque.value) + '</b> N·m @ ' + revs(curve.peakTorque.rpm) +
      ' rpm</span><span class="dkey"><span class="t">torque</span><span class="p">power</span></span></div>';
  const axis = thousandsOfRevs(revLimit).map((rpm) => '<i style="left:' + percent(rpm / revLimit) + '">' + rpm / 1000 + '</i>').join('');
  return (
    readout + '<div class="dplot">' + curveGraph(curve, card) +
    '<span class="daxis">' + axis + '</span></div><p class="dcap">rpm ×1000</p>'
  );
}

/** The game's ECU or turbo graph: how far each column can go, and where it is set. */
export function torqueGraph(screen: TorqueScreen, isAdjustable = false): string {
  const height = (value: number): string => percent(value / screen.top);
  const columns = screen.columns.map(({ value, least, most, before }, i) => {
    const tip = i + '-' + (i + 1) + ',000 rpm: ' + Math.round(value) + ' N·m (from ' + Math.round(least) + ' to ' + Math.round(most) + ')' + (before === null ? '' : ', before ' + Math.round(before));
    return (
      '<span' + (before === null ? '' : ' class="moved"') + ' title="' + tip + '"' +
      (isAdjustable ? ' data-column="' + i + '" tabindex="0" role="slider" aria-label="' + screen.name + ' ' + (i + 1) + ',000 rpm" aria-valuemin="' + Math.round(least) + '" aria-valuemax="' + Math.round(most) + '" aria-valuenow="' + Math.round(value) + '"' : '') + '><u style="height:' + height(most) + '"></u><s style="height:' + height(value) +
      '"></s><s class="least" style="height:' + height(least) + '"></s>' + (before === null ? '' : '<b style="bottom:' + height(before) + '"></b>') +
      '<i style="bottom:' + height(value) + '"></i></span>'
    );
  });
  const half = screen.top / 2;
  return (
    '<div class="dtorque"><div class="dscale"><span>' + screen.top + '</span><span>' + half + '</span><span>0</span></div><div class="dcolumns">' + columns.join('') +
    '</div><span></span><div class="dthousands">' + screen.columns.map((_, i) => '<span>' + (i + 1) + '</span>').join('') + '</div></div><p class="dcap">N·m by thousand revs</p>'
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
    box('Transmission', transmission(card, speed, unit)) +
    card.torqueScreens.map((screen) => box(screen.name, torqueGraph(screen), card.torqueScreens.length > 1 ? '' : ' wide')).join('') +
    box('Suspension', sliderRows(card.suspension), card.tires.length ? '' : ' wide') +
    box('Tires, brakes, aero, nitrous', sliderRows(card.tires), card.suspension.length ? '' : ' wide') +
    box('Parts', parts(card), ' wide');
  const notes = [
    card.isCompared ? 'Lit: different from the recording before.' : '',
    card.isIncomplete ? DYNO_NOTE : '',
  ].filter(Boolean);
  return (
    '<div class="dyno"><div class="dtitle">Dyno card <span class="xbadge">Experimental</span></div><div class="dspec">' +
    card.specs.map(([name, value, tip]) => '<span' + attribute('title', tip) + '><i>' + name + '</i>' + esc(value) + '</span>').join('') + '</div>' +
    (boxes ? '<div class="dgrid">' + boxes + '</div>' : '') +
    (card.labels ? '<p class="dim small dlabels" title="Shown for reference: the Dyno slot is a name for the tune and does not count as a change of tune.">' + esc(card.labels) + '</p>' : '') +
    notes.map((note) => '<p class="dim small note">' + note + '</p>').join('') + '</div>'
  );
}
