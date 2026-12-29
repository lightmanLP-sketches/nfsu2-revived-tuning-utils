// Driving tab: technique numbers, input detection, nitrous use, gears & shifting.
import type { CanvasFit, CanvasText, CurrentRoute, EscapeHtml, HtmlBuilder, LabelText, NumberText, PartBuilder, Seg, SegmentPick, Sel, SelectedSegments, SpeedText, TableBuilder, TableCell, TableModel, TableRow, TextBuilder, UnitText } from '../contracts';
import type { Run } from '../model';
import type { ThemePalette } from '../model';
import { interp } from '../features/gears';
import { RoadPowerView } from './road-power';

type CreateDrivingDeps = {
  sel: Sel;
  add: HtmlBuilder;
  h: TextBuilder;
  h3: TextBuilder;
  esc: EscapeHtml;
  htmlTable: (table: TableModel) => string;
  part: PartBuilder;
  carView: () => void;
  techTable: TableBuilder;
  nosTable: (list: import('../model').Segment[], jumps?: boolean, slim?: boolean) => TableModel;
  selected: SelectedSegments;
  circuit: () => boolean;
  nosBursts: (segment: import('../model').Segment) => import('../model').NosBurst[];
  gearData: (runs: import('../model').Run[]) => import('../features/gears').GearData;
  bestShift: (data: import('../features/gears').GearData, gear: number) => import('../features/gears').ShiftSuggestion | null;
  who: (segment: Seg) => { t: string; sw: string };
  label: LabelText;
  fastest: SegmentPick;
  newest: SegmentPick;
  spd: SpeedText;
  unit: UnitText;
  num: NumberText;
  fit: CanvasFit;
  card: (title?: string, key?: string) => HTMLCanvasElement;
  text: CanvasText;
  getTheme: () => ThemePalette;
  curRoute: CurrentRoute;
  /** the race starts of this route; draws nothing without any */
  raceStarts: import('./race-starts').RaceStarts;
};

export function createDriving(deps: CreateDrivingDeps) {
  const { sel } = deps;
  const { add, h, h3, part, esc, htmlTable, techTable, nosTable, carView } = deps;
  const { selected, circuit, nosBursts, gearData, bestShift, who, label, fastest, newest } = deps;
  const { spd, unit, num, fit, card, text, getTheme, curRoute } = deps;
  const withId = (id, html) => html.replace('<h3>', '<h3 id="' + id + '">');
  const pick = (id, q, list, val) =>
    '<label>' +
    q +
    ' <select id="' +
    id +
    '">' +
    list.map(([v, t]) => '<option value="' + v + '"' + (String(v) === String(val) ? ' selected' : '') + '>' + t + '</option>').join('') +
    '</select></label>';
  const MED = (a) => {
    const s = [...a].sort((x, y) => x - y);
    return s.length ? s[Math.floor(s.length / 2)] : null;
  };
  const gearColor = (g) => ['#6f8cf0', '#4fc3d9', '#4cc38a', '#f0a04b', '#e5668a', '#c084fc'][(g - 1) % 6];

  const onTheRoad = new RoadPowerView({
    add, h3, htmlTable, card, fit, text, num, getTheme,
    gearColour: gearColor,
    fullAt: () => Math.min(0.999, (sel.S.fullAt ?? 95) / 100),
  });

  function pullChart(curves) {
    const cv = card('Acceleration (m/s²) against speed (' + unit() + ')');
    const [g, w] = fit(cv, 260);
    const H = 260,
      TH = getTheme();
    const xs = curves.flatMap((q) => q.p.map((p) => p[0]));
    const ys = curves.flatMap((q) => q.p.map((p) => p[1]));
    if (!xs.length) return;
    const x0 = Math.min(...xs) - 5,
      x1 = Math.max(...xs) + 5,
      y0 = Math.min(0, ...ys),
      y1 = Math.max(1, ...ys) * 1.05;
    const X = (v) => 44 + ((w - 54) * (v - x0)) / (x1 - x0 || 1),
      Y = (v) => H - 28 - ((H - 44) * (v - y0)) / (y1 - y0 || 1);
    g.strokeStyle = TH.line;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(44, H - 28);
    g.lineTo(w - 6, H - 28);
    g.moveTo(44, 8);
    g.lineTo(44, H - 28);
    g.stroke();
    for (let i = 0; i <= 4; i++) {
      const v = y0 + ((y1 - y0) * i) / 4;
      text(g, v.toFixed(1), 40, Y(v) + 4, 10, TH.dim, 400, 'right');
    }
    for (let i = 0; i <= 5; i++) {
      const v = x0 + ((x1 - x0) * i) / 5;
      text(g, Math.round(v).toString(), X(v), H - 10, 10, TH.dim, 400, 'center');
    }
    for (const q of curves) {
      g.strokeStyle = q.color;
      g.lineWidth = 2;
      g.beginPath();
      q.p.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))));
      g.stroke();
    }
    add(
      '<div class="row">' +
        curves.map((q) => '<span><span class="sw" style="background:' + q.color + '"></span>' + esc(q.name) + '</span>').join('') +
        '</div>',
    );
  }

  const kwAt = (nm: number, rpm: number) => (nm * rpm) / 9549,
    hpOf = (kw: number) => (kw * 1000) / 745.7;

  function engineChart(pts: number[][], d: import('../features/gears').GearData): void {
    const note = d.max && d.red && d.max > d.red
      ? " · the game's red line is " + Math.round(d.red) + ' rpm, but the engine revs on to its limiter at ' + Math.round(d.max)
      : '';
    const cv = card('Torque (Nm) and power (hp) against rpm' + note);
    const [g, w] = fit(cv, 240);
    const H = 240,
      TH = getTheme();
    if (!pts.length) return;
    const xs = pts.map((p) => p[0]),
      x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      y1 = Math.max(...pts.map((p) => Math.max(p[1], p[2]))) * 1.08 || 1;
    const X = (v: number) => 44 + ((w - 54) * (v - x0)) / (x1 - x0 || 1),
      Y = (v: number) => H - 28 - ((H - 44) * v) / y1;
    g.strokeStyle = TH.line;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(44, H - 28);
    g.lineTo(w - 6, H - 28);
    g.moveTo(44, 8);
    g.lineTo(44, H - 28);
    g.stroke();
    for (let i = 0; i <= 4; i++) {
      const v = (y1 * i) / 4;
      text(g, Math.round(v).toString(), 40, Y(v) + 4, 10, TH.dim, 400, 'right');
    }
    for (let i = 0; i <= 5; i++) {
      const v = x0 + ((x1 - x0) * i) / 5;
      text(g, Math.round(v).toString(), X(v), H - 10, 10, TH.dim, 400, 'center');
    }
    if (d.max || d.red) {
      const lim = d.max || d.red;
      if (lim >= x0 && lim <= x1) {
        g.strokeStyle = '#ffb020';
        g.setLineDash([4, 4]);
        g.beginPath();
        g.moveTo(X(lim), 8);
        g.lineTo(X(lim), H - 28);
        g.stroke();
        g.setLineDash([]);
      }
    }
    for (const [col, idx] of [['#4cc38a', 1], ['#6f8cf0', 2]] as [string, number][]) {
      g.strokeStyle = col;
      g.lineWidth = 2;
      g.beginPath();
      pts.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[idx])) : g.moveTo(X(p[0]), Y(p[idx]))));
      g.stroke();
    }
    add(
      '<div class="row">' +
        '<span><span class="sw" style="background:#4cc38a"></span>Torque (Nm)</span>' +
        '<span><span class="sw" style="background:#6f8cf0"></span>Power (hp)</span>' +
        ((d.max || d.red) ? '<span><span class="sw" style="background:#ffb020"></span>Limit ' + Math.round(d.max || d.red) + ' rpm</span>' : '') +
        '</div>',
    );
  }

  function engineCard(d: import('../features/gears').GearData): void {
    const E = d.info,
      top = E.curve_rpm[E.curve_rpm.length - 1],
      pts: number[][] = [];
    for (let r = E.curve_rpm[0]; r <= top + 0.01; r += 50) {
      const t = interp(E.curve_rpm, E.curve_torque, r);
      pts.push([r, t, hpOf(kwAt(t, r))]);
    }
    const pi = E.curve_torque.indexOf(Math.max(...E.curve_torque)),
      pt = [E.curve_rpm[pi], E.curve_torque[pi]],
      pp = pts.reduce((a, b) => (b[2] > a[2] ? b : a)),
      peakHp = E.power ? hpOf(E.power / 1000) : pp[2];
    add(
      h3(
        'Engine',
        'The torque curve the game reports for this car, and the power it makes at each rpm (power = torque × rpm). ' +
          'Peak torque ' + Math.round(pt[1]) + ' Nm at about ' + Math.round(pt[0] / 50) * 50 + ' rpm, peak power ' +
          Math.round(peakHp) + ' hp (' + Math.round(peakHp * 0.7457) + ' kW) at about ' + Math.round(pp[0] / 50) * 50 + ' rpm.',
      ),
    );
    engineChart(pts, d);
    const rows = E.curve_rpm.map((r: number, i: number) => {
      const kw = kwAt(E.curve_torque[i], r);
      return { cells: [Math.round(r) + ' rpm', Math.round(E.curve_torque[i]) + ' Nm', Math.round(hpOf(kw)) + ' hp', Math.round(kw) + ' kW'] };
    });
    add('<details class="card"><summary>The curve point by point</summary>' + htmlTable({ cols: ['Engine speed', 'Torque', 'Power', 'Power (kW)'], rows }) + '</details>');
  }

  function gearSection() {
    const cars: string[] = [...new Set(sel.ALL.map((r) => r.car))];
    if (!cars.includes(sel.S.gearCar)) sel.S.gearCar = sel.carSel !== 'all' ? sel.carSel : curRoute().runs[0].car;
    const car = sel.S.gearCar;
    const runs = sel.ALL.filter((r) => r.car === car),
      d = gearData(runs);
    part(
      'Gears & shifting',
      'Where to change up, from ' +
        (d.info
          ? 'the engine curve and gear ratios the game reported'
          : 'how hard the car actually pulled in each gear (full throttle, straight, no nitrous)') +
        '. Uses every recording of the car.',
    );
    add(
      '<div class="row">' +
        pick('gearCar', 'Car', cars.map((c) => [esc(c), esc(c)]), esc(car)) +
        (d.info
          ? '<span class="dim">' +
            esc(
              [d.info.drivetrain, d.info.mass && Math.round(d.info.mass) + ' kg', d.info.power && Math.round(d.info.power / 1000) + ' kW (' + Math.round(d.info.power / 745.7) + ' hp)']
                .filter(Boolean)
                .join(' · '),
            ) +
            '</span>'
          : '<span class="dim">Recordings made with the new recorder also carry the engine curve, which makes this exact.</span>') +
        '</div>',
    );
    if (d.info && d.info.curve_rpm.length > 3 && d.info.curve_torque.length === d.info.curve_rpm.length) engineCard(d);
    const gears = Object.keys(d.k).map(Number).sort((a, b) => a - b);
    if (!gears.length) {
      add('<p class="card">No gear and rpm data for this car.</p>');
      return;
    }
    const rows = gears
      // a change needs the gear after it: driven, or in the car's ratios (they count from first gear)
      .filter((g) => gears.includes(g + 1) || d.info?.gear_ratios[g] != null)
      .map((g) => {
        const b = bestShift(d, g),
          mine = d.shifts[g] ? MED(d.shifts[g]) : null;
        let advice: TableCell = {
          t: 'to measure: hold gear ' + g + ' to the limiter once, and change into ' + (g + 1) + ' early once, both at full throttle',
          dim: true,
          wrap: true,
        };
        if (b && mine != null) {
          const diff = mine - b.rpm;
          advice = Math.abs(diff) < 200 ? { t: 'about right', best: true } : { t: 'shift about ' + Math.round(Math.abs(diff) / 50) * 50 + ' rpm ' + (diff > 0 ? 'earlier' : 'later') };
        } else if (b) advice = { t: 'no upshift from this gear seen', dim: true };
        return {
          cells: [
            g + ' → ' + (g + 1),
            b ? (b.limit ? 'hold to the limit, ' + Math.round(b.rpm) : Math.round(b.rpm)) + ' rpm' : '–',
            b ? Math.round(b.after) + ' rpm' : '–',
            b?.how || '–',
            mine == null ? '–' : Math.round(mine) + ' rpm',
            String(d.shifts[g]?.length || 0),
            advice,
          ],
        };
      });
    add(htmlTable({ cols: ['Change', 'Shift at', 'Lands at', 'Worked out from', 'You shift at', 'Times seen', 'Advice'], rows }));
    const curves = gears.filter((g) => d.curve[g]?.length > 1).map((g) => ({ name: 'Gear ' + g, color: gearColor(g), p: d.curve[g].map(([v, a]) => [spd(v * 3.6), a]) }));
    if (curves.length) {
      add(
        h3(
          'Pull in each gear',
          'Measured acceleration at full throttle, hills taken out. Where a higher gear sits above a lower one, you should already be in it.',
        ),
      );
      pullChart(curves);
    }
    if (d.info?.mass && d.info.curve_rpm.length > 3) onTheRoad.view(runs);
    add(
      h3('Gearing') +
        htmlTable({
          cols: ['Gear', ...(d.info ? ['Ratio'] : []), 'rpm per ' + unit(), 'Speed at the limit', 'Full-throttle samples'],
          rows: gears.map((g) => ({
            cells: [
              'Gear ' + g,
              ...(d.info ? [num(d.info.gear_ratios[g - 1], 3)] : []),
              num(d.k[g] / spd(3.6), 1),
              d.max || d.red ? num(spd(((d.max || d.red) / d.k[g]) * 3.6), 0) + ' ' + unit() : '–',
              String(d.n[g] || 0),
            ],
          })),
        }),
    );
    if (d.info?.final_drive.length) add('<p class="dim">Final drive: front ' + num(d.info.final_drive[0], 2) + ', rear ' + num(d.info.final_drive[1], 2) + '.</p>');
  }

  const view = () => {
    const shown = selected();
    const best = fastest(sel.VALID),
      last = newest(sel.VALID);
    add(
      h(
        'Driving & car',
        'Everything the recordings say about your driving, the gearing and the car itself. Jump to ' +
          (deps.raceStarts.isRecorded() ? '<button class="link" data-part="part-start">Start</button> · ' : '') +
          '<button class="link" data-part="part-gears-shifting">Gears &amp; shifting</button> · <button class="link" data-part="part-car-grip">Car &amp; grip</button>',
      ),
    );
    part('Technique', 'Technique numbers for every ' + (circuit() ? 'lap' : 'run') + '.');
    add(
      '<p class="dim">' +
        (!best
          ? 'No complete ' + (circuit() ? 'lap' : 'run') + ' yet.'
          : best === last
            ? 'Your newest is also your fastest (★).'
            : '<span class="warnkey">Red</span> cells: where your newest (' +
              esc(label(last)) +
              ') is clearly worse than your fastest ★ (' +
              esc(label(best)) +
              '). Hover one for a tip.') +
        '</p>',
    );
    const inp = [...new Set(shown.map((s) => s.run))].map(
      (r: import('../model').Run) =>
        esc(r.name) + ': ' + (r.input.pedals ? 'analog pedals' : 'on/off pedals') + ', ' + (r.input.steer ? 'analog steering' : 'on/off steering'),
    );
    add(
      '<p class="dim note">Input detected. ' +
        inp.join(' · ') +
        '. A pedal counts as pressed from ' +
        sel.S.pedalOn +
        '% and as floored from ' +
        sel.S.fullAt +
        '% (change in Settings).</p>',
    );
    add(h3('All of them') + htmlTable(techTable(sel.SEGS)));
    const nos = nosTable(shown, true);
    if (nos.rows.length) {
      const sum = shown
        .map((s) => {
          const b = nosBursts(s);
          return {
            cells: [
              who(s),
              String(b.length),
              b.reduce((a, q) => a + q.dur, 0).toFixed(1) + ' s',
              '+' + num(spd(b.reduce((a, q) => a + Math.max(0, s.kmh[q.j] - s.kmh[q.i]), 0)), 0) + ' ' + unit(),
            ],
          };
        })
        .filter((r) => r.cells[1] !== '0');
      add(
        withId('part-nitrous', h3('Nitrous use', 'How each ' + (circuit() ? 'lap' : 'run') + ' used it. Charts & map draws the bursts on the track.')) +
          htmlTable({ cols: [circuit() ? 'Lap' : 'Run', 'Bursts', 'Time on nitrous', 'Speed gained'], rows: sum }) +
          '<details class="card"><summary>Every burst (' +
          nos.rows.length +
          ')</summary>' +
          htmlTable(nos) +
          '</details>',
      );
    }
    deps.raceStarts.view();
    gearSection();
    carView();
  };
  return { view };
}
