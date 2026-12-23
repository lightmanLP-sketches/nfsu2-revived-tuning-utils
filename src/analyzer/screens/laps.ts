// The Laps & sections tab: lap table, recordings, section grid (matrix), average
// speed grid, section bars and the section map.
import type { AtQuery, CanvasFit, CanvasText, Corner, EscapeHtml, HtmlBuilder, LabelText, MatrixData, Seg, SegmentQuery, Sel, SpeedText, TableBuilder, TableModel, TextBuilder, TimeText, UnitText, View, WatchButton } from '../contracts';
import type { ThemePalette } from '../model';
import type { ConsistencyReport, GameSectorTime } from '../analysis/game-sectors';

type CreateLapsDeps = {
  sel: Sel;
  viewState: View;
  add: HtmlBuilder;
  h: TextBuilder;
  h3: TextBuilder;
  esc: EscapeHtml;
  htmlTable: (table: TableModel) => string;
  lapTimeTable: TableBuilder;
  mapCard: import('../contracts').MapCard;
  label: LabelText;
  fmtT: TimeText;
  circuit: () => boolean;
  sections: () => [number, number][];
  gameSectorsKnown: () => boolean;
  usesGameSectors: () => boolean;
  sectorReport: () => ConsistencyReport | null;
  segment: SegmentQuery;
  at: AtQuery;
  startAffected: (segment: Seg, corner: Corner) => boolean;
  matrixData: () => MatrixData;
  refState: () => string;
  tuneName: (segment: Seg) => string;
  who: (segment: Seg) => { t: string; sw: string };
  fit: CanvasFit;
  card: (title?: string, key?: string) => HTMLCanvasElement;
  text: CanvasText;
  getTheme: () => ThemePalette;
  nosBursts: (segment: import('../model').Segment) => import('../model').NosBurst[];
  spd: SpeedText;
  watchBtn: WatchButton;
  unit: UnitText;
};

export function createLaps(deps: CreateLapsDeps) {
  const { sel, viewState } = deps;
  const { add, h, h3, esc, htmlTable, lapTimeTable, mapCard } = deps;
  const { label, fmtT, circuit, sections, segment, at, startAffected, matrixData, refState } = deps;
  const { gameSectorsKnown, usesGameSectors } = deps;
  const { tuneName, who, fit, card, text, getTheme, spd, watchBtn, unit } = deps;
  const pick = (id, q, list, val) =>
    '<label>' +
    q +
    ' <select id="' +
    id +
    '">' +
    list.map(([v, t]) => '<option value="' + v + '"' + (String(v) === String(val) ? ' selected' : '') + '>' + t + '</option>').join('') +
    '</select></label>';
  const fold = (key, summary, items, hint) =>
    '<details class="card fold" data-fold="' + key + '"><summary>' + esc(summary) + ' <span class="dim">' + esc(hint || '') + '</span></summary>' + items + '</details>';

  const sortOf = () => (viewState.mxSort ||= { c: -1, dir: 1 });

  const SEC_TITLES: Record<string, [string, string]> = {
    time: ['Time in each section', 'seconds'],
    gap: ['Lost to the fastest in each section', 'seconds behind'],
    ref: ['Against the reference in each section', 'seconds, + is slower'],
    avg: ['Average speed in each section', 'speed'],
    top: ['Top speed in each section', 'speed'],
    min: ['Lowest speed in each section', 'speed'],
  };

  function gridValue(s, c, view, ref) {
    if (c.c && startAffected(s, c.c)) return null;
    const r = segment(s, c.a, c.b);
    if (!r) return null;
    if (view === 'time' || view === 'gap') return r.time;
    if (view === 'ref') {
      const q = ref && segment(ref, c.a, c.b);
      return q ? r.time - q.time : null;
    }
    if (view === 'avg') return r.time > 0 ? spd(((Math.min(c.b, sel.LEN) - c.a) / r.time) * 3.6) : null;
    let v = view === 'top' ? -1e9 : 1e9;
    for (let x = c.a; x <= c.b; x += 4) {
      const q = at(s, s.kmh, x);
      if (q != null) v = view === 'top' ? Math.max(v, q) : Math.min(v, q);
    }
    return Math.abs(v) < 1e8 ? spd(v) : null;
  }

  /** "0.0 to 1.2 km: 24.310 s, as the game timed it · …" */
  function cellTip(place: string, time: number | null, game: GameSectorTime | null): string {
    if (time == null) return esc(place);
    if (!game) return esc(place) + ': ' + time.toFixed(2) + ' s';
    return (
      esc(place) + ': ' + time.toFixed(3) + ' s, as the game timed it' +
      (game.isSessionBest ? ' · ★ a new best for this sector in that session' : '') +
      (game.isClean ? '' : ' · not clean (a reset, a tow or autopilot)')
    );
  }

  /** The game's sector times over all laps: best, typical, spread and what is there to gain. */
  function sectorConsistency() {
    const report = deps.sectorReport();
    if (!report) return;
    const rows = report.sectors.map((entry) => ({
      cells: [
        'S' + entry.sector,
        { t: entry.best.toFixed(3), best: true },
        entry.typical.toFixed(3),
        entry.spread.toFixed(2),
        { t: '+' + entry.toGain.toFixed(2) + ' s', color: entry === report.weakest ? '#e5a23d' : null },
        String(entry.laps),
      ],
    }));
    add(
      h3(
        'Sector consistency',
        "The game's own sector times, lap by lap: your best in each sector, your typical time, how far your times spread, and what is there to gain. Laps the game called not clean are left out.",
      ) +
        htmlTable({
          cols: ['Sector', 'Best', 'Typical', 'Spread ±s', 'To gain', 'Laps'],
          rows: [
            ...rows,
            {
              cells: [
                { t: 'Best possible lap', best: true },
                { t: fmtT(report.possible), best: true },
                fmtT(report.typical),
                '',
                '+' + (report.typical - report.possible).toFixed(2) + ' s',
                '',
              ],
            },
          ],
        }) +
        (report.weakest
          ? '<p class="dim">Most to gain in <b>S' + report.weakest.sector + '</b>: your typical time there is ' +
            report.weakest.toGain.toFixed(2) + ' s off your best. Section by section above shows which laps lost it.</p>'
          : ''),
    );
  }

  function sectionGrid() {
    const view = sel.S.secView;
    const speed = ['avg', 'top', 'min'].includes(view);
    const W = circuit() ? 'lap' : 'run';
    const [secTitle, secUnit] = SEC_TITLES[view] || SEC_TITLES.time;
    add(
      h3(
        'Section by section',
        secTitle + ' (' + (speed ? unit() : secUnit) + '). Blue is the best in that column; redder is worse.',
      ) +
        '<div class="row">' +
        pick('secView', 'Value', [['time', 'Time (s)'], ['gap', 'Behind the fastest (s)'], ['ref', 'Against reference (s)'], ['avg', 'Average speed'], ['top', 'Top speed'], ['min', 'Lowest speed']], view) +
        pick('matrixCols', 'Columns', [['sections', 'Sections'], ['corners', 'Corners']], sel.S.matrixCols) +
        (sel.S.matrixCols === 'sections'
          ? pick(
              'mxsec',
              'Section length',
              [
                ...(gameSectorsKnown() ? [['game', "The game's sectors"]] : []),
                ...[100, 200, 250, 500, 1000].map((v) => [v, v + ' m']),
              ],
              usesGameSectors() ? 'game' : sel.S.section,
            )
          : '') +
        pick('matrixRows', 'Rows', [['all', 'Every ' + W], ['best', 'Best per recording'], ['setup', 'Best per tune'], ['car', 'Best per car']], sel.S.matrixRows) +
        '<button data-act="png-sections">Save as image</button><button data-act="csv-matrix">Save as CSV</button></div>',
    );
    const d = matrixData();
    if (!d.rows.length) {
      add('<p class="card">No complete ' + W + ' yet.</p>');
      return;
    }
    const ref = view === 'ref' ? (refState() === 'lap' ? sel.REF : d.fast) : null;
    const vals =
      view === 'time' || view === 'gap'
        ? d.vals
        : d.rows.map((s) => d.cols.map((c) => gridValue(s, c, view, ref)));
    const best = d.cols.map((_, j) => {
      const v = vals.map((r, i) => (d.game[i][j]?.isClean === false ? null : r[j])).filter((v) => v != null);
      return v.length ? (speed ? Math.max(...v) : Math.min(...v)) : null;
    });
    const shown = (v, j) => (view === 'gap' ? v - d.mins[j] : v);
    const fmt = (v) => (speed ? v.toFixed(0) : view === 'time' ? v.toFixed(2) : (v > 0.0049 ? '+' : v < -0.0049 ? '−' : '') + Math.abs(v).toFixed(2));
    const label_ = (s) =>
      sel.S.matrixRows === 'car' ? s.car + ' (' + label(s) + ')' : sel.S.matrixRows === 'setup' ? label(s) + ' · ' + tuneName(s) : label(s);
    const mxSort = sortOf();
    const order = d.rows.map((_, i) => i).sort((a, b) => {
      const v = (i) => (mxSort.c < 0 ? d.rows[i].time : vals[i][mxSort.c] ?? (speed ? -1e9 : 1e9));
      return (v(a) - v(b)) * mxSort.dir * (speed && mxSort.c >= 0 ? -1 : 1);
    });
    const arrow = (c) => (mxSort.c === c ? (mxSort.dir > 0 ? ' ▲' : ' ▼') : '');
    add(
      '<div class="card tw mx"><table><tr><th data-mx="-1">' +
        (circuit() ? 'Lap' : 'Run') +
        '</th><th data-mx="-1">Time' +
        arrow(-1) +
        '</th>' +
        d.cols
          .map((c, j) => '<th data-mx="' + j + '" title="' + esc(c.tip) + '">' + c.t + arrow(j) + '</th>')
          .join('') +
        '</tr>' +
        order
          .map((i) => {
            const s = d.rows[i];
            return (
              '<tr><td><span class="sw" style="background:' +
              s.color +
              '"></span>' +
              esc(label_(s)) +
              '</td><td' +
              (s === d.fast ? ' class="best"' : '') +
              '>' +
              fmtT(s.time) +
              (s === d.fast ? '' : ' <span class="dim">+' + (s.time - d.fast.time).toFixed(2) + '</span>') +
              '</td>' +
              vals[i]
                .map((v, j) => {
                  if (v == null) return '<td class="dim">–</td>';
                  const l = speed ? (best[j] - v) / 20 : v - best[j];
                  const game = d.game[i][j];
                  const tip = cellTip(d.cols[j].tip, d.vals[i][j], game);
                  if (game && !game.isClean)
                    return '<td class="dim" title="' + tip + '">' + fmt(shown(v, j)) + ' <span class="notclean">not clean</span></td>';
                  return (
                    '<td title="' +
                    tip +
                    '" style="background:' +
                    (Math.abs(l) < (speed ? 0.03 : 0.005)
                      ? 'rgba(111,140,240,.3)'
                      : 'rgba(229,72,77,' + Math.min(0.65, 0.04 + Math.max(0, l)).toFixed(2) + ')') +
                    '">' +
                    fmt(shown(v, j)) +
                    (game?.isSessionBest ? ' <span class="best">★</span>' : '') +
                    '</td>'
                  );
                })
                .join('') +
              '</tr>'
            );
          })
          .join('') +
        (view === 'time' && d.rows.length > 1
          ? '<tr><td class="best">Best of each</td><td>' +
            fmtT(d.mins.reduce((a, b) => a + (isFinite(b) ? b : 0), 0)) +
            '</td>' +
            d.mins.map((m) => '<td>' + (isFinite(m) ? m.toFixed(2) : '–') + '</td>').join('') +
            '</tr>'
          : '') +
        '</table></div>',
    );
    add('<p class="dim note">Click a heading to sort by it. Point at a cell for where it is and the time itself.' +
      (d.game.some((row) => row.some(Boolean))
        ? " Sector times are the game's own, at its sector lines; ★ is a new best for that sector in the game's session, and a sector it called not clean is never the best of a column."
        : '') +
      '</p>');
    if (d.rows.length > 1) {
      add(
        h3('Where the time goes', 'The column where each row loses most against the fastest.') +
          htmlTable({
            cols: [circuit() ? 'Lap' : 'Run', 'Biggest loss at', 'Seconds', 'Watch'],
            rows: order
              .filter((i) => d.rows[i] !== d.fast)
              .slice(0, 20)
              .map((i) => {
                const s = d.rows[i];
                let w = -1,
                  v = 0;
                d.vals[i].forEach((t, j) => {
                  if (t != null && t - d.mins[j] > v) {
                    v = t - d.mins[j];
                    w = j;
                  }
                });
                if (w < 0) return { cells: [who(s), '–', '0.00', ''] };
                const c = d.cols[w];
                return {
                  cells: [
                    who(s),
                    { t: c.t + ' · ' + c.tip, wrap: true },
                    v.toFixed(2),
                    {
                      t: '',
                      html: watchBtn(s.key, d.fast.key, c.a - 60, c.b + 60, c.t, 'Watch'),
                    },
                  ],
                };
              }),
          }),
      );
    }
  }

  function sectionBars(list) {
    const secs = sections();
    const vals = list.map((s) => secs.map(([a, b]) => segment(s, a, b)?.time ?? null));
    const mins = secs.map((_, j) => Math.min(...vals.map((r) => r[j] ?? Infinity)));
    const n = secs.length,
      H = 230,
      wrap = card('Time lost per section (seconds behind the fastest section, lower is better)');
    const [g, w] = fit(wrap, H),
      TH = getTheme();
    const gap = vals.map((r) => r.map((v, j) => (v == null ? null : v - mins[j])));
    const hi = Math.max(0.1, ...gap.flat().filter((v) => v != null));
    const gw = (w - 50) / n,
      bw = Math.max(1, (gw - 6) / list.length);
    for (let i = 0; i <= 4; i++) {
      const y = H - 24 - ((H - 36) * i) / 4;
      g.strokeStyle = TH.line;
      g.beginPath();
      g.moveTo(44, y);
      g.lineTo(w, y);
      g.stroke();
      text(g, ((hi * i) / 4).toFixed(2) + ' s', 40, y + 4, 11, TH.dim, 400, 'right');
    }
    secs.forEach((_s, j) => {
      list.forEach((l, i) => {
        const v = gap[i][j];
        if (v == null) return;
        const h = ((H - 36) * v) / hi;
        g.fillStyle = l.color;
        g.fillRect(48 + j * gw + i * bw, H - 24 - Math.max(2, h), Math.max(1, bw - 1), Math.max(2, h));
      });
      if (j % Math.ceil(n / 16) === 0) text(g, 'S' + (j + 1), 48 + j * gw + (gw - 6) / 2, H - 4, 11, TH.dim, 400, 'center');
    });
  }

  const view = () => {
    add(
      h(
        circuit() ? 'Laps & sections' : 'Runs & sections',
        circuit()
          ? 'Laps are timed each time the car passes the point where the first recording started. Lap 1 includes the standing start. Use the Laps button at the top to leave a lap out of bests and averages.'
          : 'Use the Runs button at the top to leave a run out of bests and averages.',
      ),
    );
    add(
      '<div class="row">' +
        pick('lapView', 'Show', [['time', 'Time'], ['gap', 'Gap to fastest'], ['avg', 'Average speed']], sel.S.lapView) +
        pick('lapOrder', 'Order', [['order', 'As recorded'], ['time', 'Fastest first']], sel.S.lapOrder) +
        '</div>' +
        htmlTable(lapTimeTable()),
    );
    {
      const recs: import('../model').Run[] = [...new Set(sel.SEGS.map((q) => q.run))];
      const item = (r) =>
        '<span class="card recitem"><input data-name="' +
        r.id +
        '" value="' +
        esc(r.name) +
        '" size="14" aria-label="Recording name"><span class="dim">' +
        sel.SEGS.filter((s) => s.run === r).length +
        (circuit() ? ' laps' : ' runs') +
        '</span><button data-del="' +
        r.id +
        '">Delete</button></span>';
      add(
        h3('Recordings', 'Rename or delete the files behind these times.') +
          (recs.length > 4
            ? fold('recs-' + sel.routeId, recs.length + ' recordings on this route', '<div class="recs-list">' + recs.map(item).join('') + '</div>', 'rename or delete')
            : '<div class="row">' + recs.map(item).join('') + '</div>'),
      );
    }
    if (sel.SEGS.some((s) => s.excluded))
      add(
        '<p class="dim">' +
          sel.SEGS.filter((s) => s.excluded).length +
          ' ' +
          (circuit() ? 'lap' : 'run') +
          '(s) left out of bests and averages. Change it with the <b>' +
          (circuit() ? 'Laps' : 'Runs') +
          '</b> button at the top.</p>',
      );
    sectionGrid();
    sectorConsistency();
    if (sel.VALID.length && sel.S.level !== 'simple') sectionBars(sel.VALID.slice(0, 8));
    mapCard(() => ({ mode: 'sect', fixed: true }), 'Where each section is');
  };
  return { view };
}
