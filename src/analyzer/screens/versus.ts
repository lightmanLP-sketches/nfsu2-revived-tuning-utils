// Head to head: any two laps or runs of one route, corner by corner.
// The only screen that installs the map's cursor hook from inside split's side() callback.
// The laps travel in as `sel` and the two picks and the cursor hook as `viewState`.
import type { Corner, CornerRow, EscapeHtml, TableCell, HtmlBuilder, KmText, LabelText, Seg, SegmentPick, SegmentQuery, Sel, SpeedText, SplitLayout, TableBuilder, TableModel, TextBuilder, UnitText, View, WatchButton, SegmentDetail } from '../contracts';
import type { ThemePalette } from '../model';
import type { ChartKit, MapCard } from '../contracts';

type CreateVersusDeps = {
  /** the lap lists and the route length */
  sel: Sel;
  /** the two picks and the cursor hook */
  viewState: View;
  add: HtmlBuilder;
  h: TextBuilder;
  h3: TextBuilder;
  esc: EscapeHtml;
  circuit: () => boolean;
  refState: () => string;
  newest: SegmentPick;
  cornerRows: (A: Seg, B: Seg) => CornerRow[];
  shared: (segments: Seg[]) => { a: number; b: number };
  diffChannel: ChartKit['diffChannel'];
  segment: SegmentQuery;
  cornerName: (corner: Corner) => string;
  reasons: (me: SegmentDetail, best: SegmentDetail) => string;
  watchBtn: WatchButton;
  label: LabelText;
  split: SplitLayout;
  legend: ChartKit['legend'];
  chart: ChartKit['chart'];
  unit: UnitText;
  series: ChartKit['series'];
  spd: SpeedText;
  getTheme: () => ThemePalette;
  versusTable: TableBuilder;
  lead: (text: unknown, watch: string) => TableCell;
  htmlTable: (table: TableModel) => string;
  mapCard: MapCard;
  km: KmText;
};

export function createVersus(deps: CreateVersusDeps) {
  const { sel, viewState, shared } = deps;
  const { add, h, h3, esc, circuit, refState, newest, cornerRows, diffChannel, segment, cornerName, reasons, watchBtn, label, split, legend, chart, unit, series, spd, getTheme, versusTable, lead, htmlTable, mapCard, km } = deps;
  /* -0.00 is not a number anyone wants to read */
  const f2 = (v) => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2);
  const view = () => {
    add(h('Head to head', 'Any two ' + (circuit() ? 'laps' : 'runs') + ', corner by corner.'));
    if (sel.SEGS.length < 2) {
      add('<p class="card">Add a second ' + (circuit() ? 'lap' : 'run') + ' of this route to compare two.</p>');
      return;
    }
    const fast = [...sel.VALID].sort((a, b) => a.time - b.time);
    const A = sel.SEGS.find((s) => s.key === viewState.va) || (refState() === 'lap' ? sel.REF : fast[0]) || sel.SEGS[0];
    let B = sel.SEGS.find((s) => s.key === viewState.vb);
    if (!B || B === A) {
      const n = newest(sel.VALID);
      B = n && n !== A ? n : fast.find((s) => s !== A) || sel.SEGS.find((s) => s !== A);
    }
    viewState.va = A.key;
    viewState.vb = B.key;
    const a = { ...A },
      b = { ...B, color: B.color === A.color ? '#f0a04b' : B.color };
    const rows = cornerRows(a, b),
      // two recordings can only be compared over the road they both drove, so the
      // range here is their own shared stretch, not the screen's track window
      end = shared([a, b]).b,
      gap = diffChannel(a, b),
      start = shared([a, b]).a,
      g0 = segment(a, start, end),
      g1 = segment(b, start, end),
      total = g0 && g1 ? g1.time - g0.time : 0,
      sign = total >= 0 ? 1 : -1,
      W = sign > 0 ? a : b,
      L = sign > 0 ? b : a;
    const top = rows
        .filter((x) => x.d * sign > 0.02)
        .sort((x, y) => (y.d - x.d) * sign)
        .slice(0, 3),
      back = rows
        .filter((x) => x.d * sign < -0.02)
        .sort((x, y) => (x.d - y.d) * sign)
        .slice(0, 1),
      inC = rows.reduce((s, x) => s + x.d, 0);
    const see = (x) =>
      ' ' + watchBtn((sign > 0 ? b : a).key, (sign > 0 ? a : b).key, x.c.a - 80, x.c.b + 80, cornerName(x.c), 'Watch');
    add(
      '<div class="card">' +
        (Math.abs(total) < 0.05
          ? '<b>Too close to call:</b> within 0.05 s.'
          : '<b><strong style="color:' +
            W.color +
            '">' +
            esc(label(W)) +
            '</strong> is ' +
            Math.abs(total).toFixed(2) +
            ' s faster than ' +
            esc(label(L)) +
            (end < sel.LEN - 5 ? ' over the first ' + km(end) + ' km' : '') +
            '.</b>') +
        '<ul>' +
        top
          .map(
            (x) =>
              '<li>' +
              cornerName(x.c) +
              ': gains ' +
              Math.abs(x.d).toFixed(2) +
              ' s. Why: ' +
              reasons(sign > 0 ? x.b : x.a, sign > 0 ? x.a : x.b) +
              '.' +
              see(x) +
              '</li>',
          )
          .join('') +
        back
          .map(
            (x) =>
              '<li>' +
              esc(label(L)) +
              ' is better at ' +
              cornerName(x.c) +
              ' by ' +
              Math.abs(x.d).toFixed(2) +
              ' s. ' +
              watchBtn(W.key, L.key, x.c.a - 80, x.c.b + 80, cornerName(x.c), 'Watch') +
              '</li>',
          )
          .join('') +
        '<li>Corners account for ' +
        f2(inC * sign) +
        ' s of the difference, the stretches between them for ' +
        f2((total - inC) * sign) +
        ' s.</li></ul></div>',
    );
    split(
      () => {
        add(legend([a, b]));
        chart(
          'Speed (' + unit() + ')',
          series([a, b], (s) => s.kmh).map((q) => ({ ...q, f: (x) => spd(q.f(x)) })),
          230,
        );
        chart('Time gap (s): above 0 means ' + label(b) + ' is behind', [{ color: getTheme().fg, f: gap }], 140, true);
        chart(
          'Throttle',
          series([a, b], (s) => s.c.throttle),
          90,
        );
        chart(
          'Brake',
          series([a, b], (s) => s.c.brake),
          90,
        );
        const t = versusTable(a, b);
        t.rows.forEach(
          (r, i) =>
            (r.cells[0] = lead(
              r.cells[0],
              watchBtn(b.key, a.key, rows[i].c.a - 80, rows[i].c.b + 80, cornerName(rows[i].c)),
            )),
        );
        add(h3('Corner by corner', 'Click a row for the close-up, or ▶ to watch it.') + htmlTable(t));
      },
      () => {
        const remap = mapCard(() => ({ mode: 'diff', lap: a, other: b, fixed: true }), 'Who is faster where');
        viewState.onCursor = remap;
      },
    );
  };
  return { view };
}
