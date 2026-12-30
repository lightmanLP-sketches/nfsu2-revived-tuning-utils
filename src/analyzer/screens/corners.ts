// The Corners tab: corner strip, interactive close-up stage, corner table,
// speed chart, average speeds, losses, consistency and hand-picked stretches.
import type { AtQuery, CanvasFit, CanvasText, Corner, DetailQuery, HtmlBuilder, KmText, LabelText, LossRow, NumberText, Seg, SegmentQuery, Sel, SelectedSegments, SpeedText, TableBuilder, TableModel, TextBuilder, UnitText, View, WatchButton } from '../contracts';
import type { Corner as CornerModel, Segment, ThemePalette } from '../model';
import type { ChartKit, Projector } from '../contracts';
import type { createDraw } from '../draw';
import type { createReplayGraphics } from '../replay';
import type { createRoad } from '../replay/road';

type DrawApi = ReturnType<typeof createDraw>;
type ReplayApi = ReturnType<typeof createReplayGraphics>;
import { createCornerStage } from '../stage/corner';
import type { Apex } from '../analysis/corner-geometry';
import type { TableCell } from '../model';
import { EXPERIMENTAL_BADGE } from './setup-advice';
import { MapZoom, mapViewOf, zoomButtons } from '../ui/map-zoom';

type CreateCornersDeps = {
  sel: Sel;
  viewState: View;
  allCorners: () => Corner[];
  selected: SelectedSegments;
  add: HtmlBuilder;
  h: TextBuilder;
  h3: TextBuilder;
  lossRows: (list: Seg[]) => LossRow[];
  lossTable: TableBuilder;
  consistencyTable: TableBuilder;
  htmlTable: (table: TableModel) => string;
  card: (title?: string, key?: string) => HTMLCanvasElement;
  fit: CanvasFit;
  text: CanvasText;
  cornerName: (corner: Corner) => string;
  detail: DetailQuery;
  segment: SegmentQuery;
  startAffected: (segment: Seg, corner: Corner) => boolean;
  who: (segment: Seg) => { t: string; sw: string };
  num: NumberText;
  spd: SpeedText;
  km: KmText;
  unit: UnitText;
  at: AtQuery;
  projector: Projector;
  watchBtn: WatchButton;
  getTheme: () => ThemePalette;
  circuit: () => boolean;
  label: LabelText;
  keep: () => void;
  render: () => void;
  drawMap: DrawApi['drawMap'];
  series: ChartKit['series'];
  drawLines: DrawApi['drawLines'];
  road: () => ReturnType<typeof createRoad>;
  idealLine: import('../replay/ideal-line').IdealLine;
  cornerGeometry: import('../analysis/corner-geometry').CornerGeometry;
  roadEdges: import('../analysis/road-edges').RoadEdges;
  sectorCuts: () => number[] | null;
  tireLegend: () => string;
  replay: () => Pick<ReplayApi, 'carTags' | 'offRoadLabels' | 'dashboard'>;
  pedalCol: () => ReplayApi['pedalCol'];
  drawCar: () => ReplayApi['drawCar'];
  drawNos: () => ReplayApi['drawNos'];
  brakeGlow: () => ReplayApi['brakeGlow'];
  pedalBars: () => ReplayApi['pedalBars'];
  PEDAL: () => ReplayApi['PEDAL'];
  refPoints: DrawApi['refPoints'];
  getTorn: () => boolean;
};

/** within this the car was at the edge, not over it (m) */
const INSIDE_EXACT_M = 0.3;
const INSIDE_NOTE =
  '<b>Inside</b>: the least room between the car\'s side and the inside edge of the road (or the barrier in front of it) around each tightest point, to about half a metre. Little room means the apex was used; “over” means the car hung over the edge.';

/** The room left on the inside, one number per tightest point. */
function insideCell(gaps: (number | null)[]): TableCell {
  if (!gaps.some((gap) => gap !== null)) return { t: '–', dim: true };
  const words = gaps.map((gap) => (gap === null ? '–' : gap < -INSIDE_EXACT_M ? Math.abs(gap).toFixed(1) + ' over' : Math.max(0, gap).toFixed(1)));
  return { t: words.join(' · ') };
}

/** A lap's apex for the table: early, on the apex or late, by how many metres. */
function apexCell(apex: Apex | null): TableCell {
  if (!apex?.verdict) return { t: '–', dim: true };
  if (apex.verdict === 'on') return { t: 'on the apex' };
  return { t: Math.round(Math.abs(apex.offset)) + ' m ' + apex.verdict, color: apex.verdict === 'early' ? '#e5a23d' : null };
}

const earlyApexNote = (apex: Apex): string =>
  (apex.measuredOn === 'road'
    ? "Apex is measured on the game's own road: where each line comes closest to the inside, against the point where the road bends most."
    : "Without the game's road for this track, the apex is each lap's slowest point, against where the reference lap turns most.") +
  ' It is judged in one-way corners only: an S-bend or a long sweeper has no single apex. An <b>early apex</b> (closest to the inside before the tightest point) leaves you running wide on the way out and back on the gas later: turn in a little later, so the apex comes after the tightest point.';

export function createCorners(deps: CreateCornersDeps) {
  const { sel, viewState } = deps;
  const { allCorners, selected, add, h, h3, lossRows, lossTable, consistencyTable, htmlTable } = deps;
  const { card, fit, text, cornerName, detail, segment, startAffected, who } = deps;
  const { num, spd, km, unit, at, projector, watchBtn, label, keep, render, drawMap } = deps;
  const { getTheme, circuit, series, drawLines, road, pedalCol, drawCar, drawNos, brakeGlow, pedalBars, PEDAL, refPoints, getTorn } = deps;
  const stage = createCornerStage({
    sel,
    viewState,
    road,
    PEDAL,
    drawCar,
    drawNos,
    brakeGlow,
    pedalBars,
    pedalCol,
    tireLegend: deps.tireLegend,
    idealLine: deps.idealLine,
    cornerGeometry: deps.cornerGeometry,
    sectorCuts: deps.sectorCuts,
    replay: deps.replay,
    fit,
    text,
    projector,
    refPoints,
    label,
    spd,
    unit,
    num,
    detail,
    at,
    keep,
    render,
    getTorn,
    getTheme,
  });

  const avgThrough = (s, c) => (startAffected(s, c) ? null : detail(s, c.a, c.b)?.avg ?? null);

  function manualCard() {
    const mine = (sel.S.manual && sel.S.manual[sel.routeId]) || [];
    add(
      h3(
        'Pick your own stretch',
        'Press the start point on the map, then the end point, or type the distances. It gets the same close-up and numbers as a detected turn.',
      ),
    );
    const box = add(
      '<div class="card" id="corner-manual"><div class="stagewrap"><canvas style="cursor:crosshair"></canvas>' + zoomButtons() + '</div><div class="row"><label>From <input type="number" id="mfrom" step="0.01" min="0" style="width:80px"></label><label>to <input type="number" id="mto" step="0.01" min="0" style="width:80px"> km</label><input id="mname" placeholder="Name (optional)" aria-label="Name" style="width:150px"><button class="primary" data-act="madd">Add</button></div><div class="dim" id="mhint"></div>' +
        (mine.length
          ? '<div class="row">' +
            mine
              .map(
                (m, i) =>
                  '<span class="chipbtn"><button data-mshow="' +
                  i +
                  '">M' +
                  (i + 1) +
                  ' ' +
                  (m.name || 'stretch').replace(/[<>&]/g, (x) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[x]) +
                  ' · ' +
                  km(m.a) +
                  '–' +
                  km(m.b) +
                  ' km</button><button data-mdel="' +
                  m.id +
                  '" title="Remove">×</button></span>',
              )
              .join('') +
            '</div>'
          : '') +
        '</div>',
    );
    const cv = box.querySelector('canvas'), hint = box.querySelector('#mhint');
    let manualPick: { a?: number; b?: number | null } | null = null,
      note = '',
      map: ReturnType<DrawApi['drawMap']> | null = null;
    const paint_ = () => {
      const [g, w] = fit(cv, 300);
      map = drawMap(g, 0, 0, w, 300, { mode: 'speed', width: 6, view });
      const p: { a?: number; b?: number | null } = manualPick || {};
      if (!p || !sel.REF) return;
      const pos = (x: number): [number, number] => {
        let i = sel.REF.d.findIndex((v) => v >= x);
        if (i < 0) i = sel.REF.n - 1;
        return map.P(sel.REF.c.pos_x[i], sel.REF.c.pos_y[i]);
      };
      const fg = getTheme().fg;
      if (p.b != null) {
        g.strokeStyle = fg; g.lineWidth = 8; g.beginPath();
        let first = true;
        for (const q of map.pts) {
          const d = sel.REF.d[q[2]];
          if (d < p.a || d > p.b) continue;
          const [u, v] = map.P(q[0], q[1]);
          first ? g.moveTo(u, v) : g.lineTo(u, v);
          first = false;
        }
        g.stroke();
      }
      for (const [x, t] of [[p.a, 'start'], [p.b, 'end']] as [number | undefined, string][]) {
        if (x == null) continue;
        const [u, v] = pos(x);
        g.fillStyle = fg; g.beginPath(); g.arc(u, v, 6, 0, 7); g.fill();
        text(g, t, u + 9, v + 4, 12, fg, 700);
      }
    };
    const fill = () => {
      const p: { a?: number; b?: number | null } = manualPick || {};
      (box.querySelector<HTMLInputElement>('#mfrom') as HTMLInputElement).value = p.a != null ? km(p.a) : '';
      (box.querySelector<HTMLInputElement>('#mto') as HTMLInputElement).value = p.b != null ? km(p.b) : '';
      hint.textContent = (p.a == null ? 'Press the start point.' : p.b == null ? 'Now press the end point.' : 'Press Add, or press the map to start again.') + (p.b != null ? note : '');
      paint_();
    };
    const view = mapViewOf(sel.routeId + '|manual');
    const zoom = new MapZoom(box.querySelector('.stagewrap') as HTMLElement, cv, view, () => paint_(), () => map?.frame ?? null);
    cv.onclick = (e) => {
      if (!map || !sel.REF || zoom.wasDragged()) return;
      const r = cv.getBoundingClientRect(),
        mx = e.clientX - r.left,
        my = e.clientY - r.top,
        c: [number, number][] = [];
      for (const p of map.pts) {
        const q = map.P(p[0], p[1]), dd = (q[0] - mx) ** 2 + (q[1] - my) ** 2;
        if (dd < 2500) c.push([dd, Math.min(sel.LEN, sel.REF.d[p[2]])]);
      }
      if (!c.length) return;
      c.sort((u, v) => u[0] - v[0]);
      const other = manualPick && manualPick.b == null ? manualPick.a : null;
      const close = c.filter((q) => q[0] <= c[0][0] + 600);
      const x = other == null ? close[0][1] : close.reduce((bst, q) => (Math.abs(q[1] - other) < Math.abs(bst - other) ? q[1] : bst), close[0][1]);
      note = '';
      if (other == null) manualPick = { a: x };
      else {
        let lo = Math.min(x, other), hi = Math.max(x, other);
        if (circuit() && hi - lo > sel.LEN / 2) {
          if (sel.LEN - hi >= lo) { lo = hi; hi = sel.LEN; } else { hi = lo; lo = 0; }
          note = ' It crossed the start/finish line, so it was cut at the line.';
        }
        manualPick = { a: lo, b: hi };
      }
      fill();
    };
    for (const id of ['mfrom', 'mto'])
      (box.querySelector('#' + id) as HTMLInputElement).onchange = (e) => {
        e.stopPropagation();
        manualPick ||= {};
        manualPick[id === 'mfrom' ? 'a' : 'b'] = Math.max(0, Math.min(sel.LEN, +(e.target as HTMLInputElement).value * 1000));
        paint_();
      };
    fill();
  }

  function avgSection(list, laps) {
    const mode = sel.S.avgMode || 'own';
    const avgWho = sel.S.avgWho || '';
    add(
      h3(
        'Average speed through each corner',
        mode === 'own'
          ? 'Each shown car or lap on its own.'
          : 'Everyone: the average of every complete ' +
              (circuit() ? 'lap' : 'run') +
              ' of every car loaded for this route. Pick one to see how much faster or slower it is.',
      ),
    );
    const cars = [...new Set(sel.VALID.map((s) => s.car))];
    const choices = [...cars.map((c) => ['car:' + c, 'Car: ' + c]), ...sel.VALID.map((s) => ['lap:' + s.key, label(s)])];
    const whoSel = choices.some((c) => c[0] === avgWho) ? avgWho : ((cars.length > 1 ? choices[0] : choices[choices.length - 1]) || [])[0] || '';
    add(
      '<div class="row"><div class="seg" id="avgmode"><button data-avg="own"' +
        (mode === 'own' ? ' class="on"' : '') +
        '>Each on its own</button><button data-avg="all"' +
        (mode === 'all' ? ' class="on"' : '') +
        ">Against everyone's average</button></div>" +
        (mode === 'all'
          ? '<label>Compare <select id="avgwho">' +
            choices
              .map(([v, t]) => '<option value="' + v + '"' + (v === whoSel ? ' selected' : '') + '>' + t + '</option>')
              .join('') +
            '</select></label>'
          : '') +
        '</div>',
    );
    if (mode === 'own') {
      add(
        htmlTable({
          cols: ['Corner', ...laps.map((s) => label(s) + ' (' + unit() + ')')],
          rows: list.map((c) => {
            const v = laps.map((s) => avgThrough(s, c));
            const top = Math.max(...v.filter((x) => x != null));
            return {
              attr: 'data-corner="' + c.n + '"',
              cells: [
                cornerName(c),
                ...v.map((x) => (x == null ? { t: '–', dim: true } : { t: num(spd(x), 1), best: list.length > 1 && x === top })),
              ],
            };
          }),
        }),
      );
      return;
    }
    const mine = whoSel.startsWith('car:')
      ? sel.VALID.filter((s) => s.car === whoSel.slice(4))
      : sel.VALID.filter((s) => s.key === whoSel.slice(4));
    const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
    const rows = list.map((c) => {
      const all = sel.VALID.map((s) => avgThrough(s, c)).filter((v) => v != null);
      const me = mine.map((s) => avgThrough(s, c)).filter((v) => v != null);
      const e = mean(all), m = mean(me);
      return { c, e, m, d: e != null && m != null ? spd(m) - spd(e) : null };
    });
    const hi = Math.max(1, ...rows.map((r) => Math.abs(r.d || 0)));
    add(
      htmlTable({
        cols: ['Corner', 'Everyone ' + unit(), 'Chosen ' + unit(), 'Difference', 'Slower ◀ ▶ faster'],
        rows: rows.map((r) => ({
          attr: 'data-corner="' + r.c.n + '"',
          cells: [
            cornerName(r.c),
            num(spd(r.e), 1),
            num(spd(r.m), 1),
            r.d == null
              ? '–'
              : Math.abs(r.d) < 0.05
                ? { t: 'same', dim: true }
                : { t: (r.d > 0 ? '+' : '−') + Math.abs(r.d).toFixed(1) + (r.d > 0 ? ' faster' : ' slower'), color: r.d > 0 ? '#4cc38a' : '#e5604d' },
            r.d == null
              ? ''
              : {
                  t: '',
                  html:
                    '<span class="dbar"><i style="' +
                    (r.d > 0 ? 'left:50%' : 'right:50%') +
                    ';width:' +
                    ((50 * Math.abs(r.d)) / (hi || 1)).toFixed(1) +
                    '%;background:' +
                    (r.d > 0 ? '#4cc38a' : '#e5604d') +
                    '"></i></span>',
                },
          ],
        })),
      }),
    );
  }

  const view = () => {
    const list = allCorners(), shown = selected().slice(0, 8);
    const stretch = viewState.stretch;
    add(h('Corners', 'Pick a corner, see who took which line, then why one was faster.'));
    if (!list.length && !stretch) {
      add('<p class="card">No corners found in this recording. You can still pick a stretch by hand.</p>');
      manualCard();
      return;
    }
    if (viewState.cornerSel >= list.length) viewState.cornerSel = 0;
    const c: Corner = stretch ? { a: stretch.a, b: stretch.b } : list[viewState.cornerSel] || list[0];
    const cname = stretch ? stretch.title : cornerName(c);
    const spreadOf = (k) => {
      const t = shown.filter((s) => !startAffected(s, k)).map((s) => segment(s, k.a, k.b)?.time).filter((v) => v != null);
      return t.length > 1 ? Math.max(...t) - Math.min(...t) : 0;
    };
    add(
      '<div class="strip">' +
        list
          .map((k) => {
            const v = spreadOf(k);
            return (
              '<button data-corner="' +
              k.n +
              '"' +
              (!stretch && k.n === c.n ? ' class="on"' : '') +
              ' title="' +
              String(cornerName(k)).replace(/"/g, '&quot;') +
              (v ? ' · ' + v.toFixed(2) + ' s between best and worst shown' : '') +
              '" style="border-bottom:4px solid rgba(229,72,77,' +
              Math.min(1, v / 0.8).toFixed(2) +
              ')">' +
              (k.manual ? 'M' + k.k : 'T' + (k.n + 1)) +
              '</button>'
            );
          })
          .join('') +
        '</div>',
    );
    add('<p class="dim stripkey note">The redder the underline, the more time there is between the laps shown in that corner.</p>');
    add(
      '<div id="closeup" class="row"><button data-act="cprev" title="Previous corner (←)">‹ Previous</button><h3 style="margin:0">' +
        cname +
        '</h3><button data-act="cnext" title="Next corner (→)">Next ›</button><span style="margin-left:auto"></span>' +
        (shown.length ? watchBtn(shown[0].key, '', c.a - 80, c.b + 80, cname, 'Whole field in replay') : '') +
        '<button data-act="png-corner">Save picture</button></div>',
    );
    const st = add(stage.markup(shown));
    stage.attach(st, c, shown);
    const apexes = shown.map((s) => deps.cornerGeometry.apexOf(s, c));
    const measured = shown.map((s) => deps.roadEdges.insideGaps(s, c));
    const gaps = measured.some((list) => list.some((gap) => gap !== null)) ? measured : null;
    const det = shown.map((s) => detail(s, c.a, c.b)), bestT = Math.min(...det.map((d) => d?.time ?? Infinity));
    add(
      htmlTable({
        cols: [
          circuit() ? 'Lap' : 'Run',
          'Time s',
          'Behind s',
          'Entry ' + unit(),
          'Slowest ' + unit(),
          'Exit ' + unit(),
          'Average ' + unit(),
          'Brakes at',
          'Full throttle at',
          'Apex',
          ...(gaps ? ['Inside m'] : []),
        ],
        rows: shown.map((s, i) => {
          const d = det[i];
          return {
            cells: [
              who(s),
              ...(d
                ? [
                    { t: d.time.toFixed(2), best: d.time === bestT },
                    d.time === bestT ? '–' : '+' + (d.time - bestT).toFixed(2),
                    num(spd(d.in), 0),
                    num(spd(d.min), 0),
                    num(spd(d.out), 0),
                    num(spd(d.avg), 0),
                    d.brake == null ? 'no brake' : km(d.brake) + ' km',
                    d.full == null ? '–' : km(d.full) + ' km',
                    apexCell(apexes[i]),
                    ...(gaps ? [insideCell(gaps[i])] : []),
                  ]
                : Array(gaps ? 10 : 9).fill('–')),
            ],
          };
        }),
      }),
    );
    if (gaps) add('<p class="dim note">' + EXPERIMENTAL_BADGE('Experimental: worked out from the road widths in the game\'s files.') + ' ' + INSIDE_NOTE + '</p>');
    const early = apexes.find((apex) => apex?.verdict === 'early');
    if (early) add('<p class="dim note">' + earlyApexNote(early) + '</p>');
    {
      const cv = card('Speed through the corner (' + unit() + ')');
      const [g, w] = fit(cv, 190);
      drawLines(
        g,
        0,
        0,
        w,
        190,
        series(shown, (q) => q.kmh).map((q) => ({ ...q, f: (x) => spd(q.f(x)) })),
        Math.max(0, c.a - 20),
        Math.min(sel.LEN, c.b + 20),
      );
    }
    avgSection(list, shown);
    add(
      h3('Biggest losses among the selected', 'Press ▶ to watch it.') +
        (lossRows(shown).length
          ? htmlTable(lossTable(shown, 10, true))
          : '<p class="card">Nothing over 0.05 s. Select a slower one above, or add more.</p>'),
    );
    if (sel.VALID.length > 2)
      add(
        h3('Consistency', 'Across every complete ' + (circuit() ? 'lap' : 'run') + '. A wide spread is the easiest time to win back.') +
          htmlTable(consistencyTable()),
      );
    manualCard();
  };

  return { view, pause: () => { stage.state.playing = false; stage.state.autoplay = false; } };
}
