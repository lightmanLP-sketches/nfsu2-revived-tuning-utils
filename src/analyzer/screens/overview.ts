// The Overview tab: header line, tip of the session, leaderboard, losses, best
// possible, lap-time bars, track map and personal bests.
import type { CanvasFit, ChartKit, Corner, CurrentRoute, EscapeHtml, HtmlBuilder, KmText, LabelText, LossRow, MapCard, Seg, SegmentPick, Sel, SelectedSegments, TableBuilder, TableModel, TextBuilder, TimeText } from '../contracts';
import type { BestLine } from '../analysis/best-possible';
import type { ConsistencyReport } from '../analysis/game-sectors';
import type { Run } from '../model';

type CreateOverviewDeps = {
  sel: Sel;
  add: HtmlBuilder;
  h: TextBuilder;
  h3: TextBuilder;
  esc: EscapeHtml;
  htmlTable: (table: TableModel) => string;
  boardTable: TableBuilder;
  lossRows: (list: Seg[]) => LossRow[];
  lossTable: TableBuilder;
  libraryTable: TableBuilder;
  tiles: (list: [string, string, string][]) => string;
  summaryTiles: () => [string, string, string][];
  selected: SelectedSegments;
  card: (title?: string, key?: string) => HTMLCanvasElement;
  barsChart: ChartKit['barsChart'];
  mapCard: MapCard;
  fit: CanvasFit;
  refState: () => string;
  curRoute: CurrentRoute;
  km: KmText;
  circuit: () => boolean;
  newest: SegmentPick;
  fastest: SegmentPick;
  label: LabelText;
  cornerName: (corner: Corner) => string;
  bestLine: (list: Seg[], mode: string, join: boolean) => BestLine | null;
  who: (segment: Seg) => { t: string; sw: string };
  fmtT: TimeText;
  sectorReport: () => ConsistencyReport | null;
  /** one line per race sheet of these recordings */
  raceLines: (runs: Run[]) => void;
};

export function createOverview(deps: CreateOverviewDeps) {
  const { sel } = deps;
  const { add, h, h3, esc, htmlTable, boardTable, lossRows, lossTable, libraryTable } = deps;
  const { tiles, summaryTiles, selected, card, barsChart, mapCard, fit, refState } = deps;
  const { curRoute, km, circuit, newest, fastest, label, cornerName, bestLine, who, fmtT } = deps;
  const { sectorReport, raceLines } = deps;
  const pick = (id, text, list, val) =>
    '<label>' +
    text +
    ' <select id="' +
    id +
    '">' +
    list.map(([v, t]) => '<option value="' + v + '"' + (String(v) === String(val) ? ' selected' : '') + '>' + t + '</option>').join('') +
    '</select></label>';

  const tipCard = () => {
    const last = newest(sel.VALID);
    if (!last || sel.VALID.length < 2) return;
    const x = lossRows([last])[0];
    if (!x || x.loss < 0.08) return;
    const W = circuit() ? 'lap' : 'run';
    const mine = last === fastest(sel.VALID) ? 'your fastest ' + W : 'your newest ' + W;
    add(
      '<div class="card tipcard"><span class="tipbadge">Tip of the session</span><p><b>' +
        esc(cornerName(x.c)) +
        '</b>: ' +
        mine +
        ' (' +
        esc(label(last)) +
        ') loses <b>' +
        x.loss.toFixed(2) +
        ' s</b> to ' +
        esc(label(x.top)) +
        (x.why ? '. ' + esc(x.why.charAt(0).toUpperCase() + x.why.slice(1)) : '') +
        '.</p><div class="row">' +
        '<button data-corner="' +
        x.c.n +
        '">Open the corner</button></div></div>',
    );
  };

  /** The one sector with the most to gain, in a line. */
  const sectorTip = () => {
    const report = sectorReport();
    if (!report?.weakest) return;
    add(
      '<div class="card row sheetline"><span><b>Most to gain</b> · S' + report.weakest.sector +
        " of the game's sectors: your typical time there is " + report.weakest.toGain.toFixed(2) +
        ' s off your best. Best possible lap from your best sectors: ' + fmtT(report.possible) +
        '.</span><button data-gotab="laps">Laps &amp; sections</button></div>',
    );
  };

  const bestCard = () => {
    const list = sel.S.bestScope === 'shown' ? selected() : sel.VALID;
    const b = bestLine(list, sel.S.bestMode, sel.S.bestJoin);
    add(
      h3(
        'Best possible',
        'The fastest pieces from ' +
          (sel.S.bestScope === 'shown' ? 'the laps shown' : 'every complete lap') +
          ' added up. Pieces where a car left the road or was reset are not used.',
      ),
    );
    if (sel.S.level !== 'simple')
      add(
        '<div class="row">' +
          pick('bestMode', 'Split into', [['corners', 'Corners'], ['sections', 'Sections'], ['fine', 'Fine (100 m)']], sel.S.bestMode) +
          pick('bestScope', 'Use', [['all', 'all laps'], ['shown', 'laps shown']], sel.S.bestScope) +
          '<label title="A piece only follows another if it does not start more than 8 km/h faster than that one ended"><input type="checkbox" id="bestJoin"' +
          (sel.S.bestJoin ? ' checked' : '') +
          '> Only joins a car could really make</label></div>',
      );
    if (!b) {
      add('<p class="card">No complete ' + (circuit() ? 'lap' : 'run') + ' to build from.</p>');
      return;
    }
    const by = new Map();
    for (const p of b.pieces) {
      const q = by.get(p.s) || { n: 0, m: 0 };
      q.n++;
      q.m += p.b - p.a;
      by.set(p.s, q);
    }
    add(
      '<div class="card"><b style="font-size:24px">' +
        fmtT(b.time) +
        '</b> <span class="dim">' +
        (b.fast.time - b.time).toFixed(2) +
        ' s under the best real ' +
        (circuit() ? 'lap' : 'run') +
        ' (' +
        fmtT(b.fast.time) +
        ', ' +
        esc(label(b.fast)) +
        ')</span><div class="row">' +
        [...by]
          .sort((a, c) => c[1].m - a[1].m)
          .map(
            ([s, q]) =>
              '<span><span class="sw" style="background:' +
              s.color +
              '"></span>' +
              esc(label(s)) +
              ' <span class="dim">' +
              q.n +
              ' piece' +
              (q.n > 1 ? 's' : '') +
              ', ' +
              Math.round((100 * q.m) / sel.LEN) +
              '%</span></span>',
          )
          .join(' &nbsp; ') +
        '</div></div>',
    );
    if (sel.S.level !== 'simple')
      add(
        '<details class="card" style="margin-top:8px"><summary>Which lap supplies each piece</summary>' +
          htmlTable({
            cols: ['Piece', 'From km', 'To km', 'Seconds', 'Taken from'],
            rows: b.pieces.map((p, i) => ({
              cells: [String(i + 1), km(p.a), km(p.b), p.time.toFixed(2), who(p.s)],
            })),
          }) +
          '</details>',
      );
  };

  const view = () => {
    add(
      h('Overview') +
        // a fact line, not a description: it stays when the analyzer is decluttered
        '<p class="sub data">' +
        esc(curRoute().name) +
        ' · ' +
        km(sel.LEN) +
        ' km ' +
        (circuit() ? 'per lap' : '') +
        ' · ' +
        sel.SEGS.length +
        (circuit() ? ' laps' : ' runs') +
        '</p>' +
        tiles(summaryTiles()),
    );
    sectorTip();
    raceLines(curRoute().runs);
    tipCard();
    const board = boardTable(sel.SEGS, undefined, true),
      st = refState();
    board.cols.push('Reference');
    board.rows.forEach((r) => {
      const k = r.attr.match(/data-go="([^"]*)"/)[1],
        on = st === 'lap' && esc(sel.REF.key) === k;
      r.cells.push({
        t: '',
        html: '<button class="play" data-ref="' + (on ? '' : k) + '">' + (on ? '✓ Reference' : 'Set') + '</button>',
      });
      r.attr = r.attr.replace('data-go', 'data-row');
    });
    const long = board.rows.length > 12;
    if (long && !sel.S.boardAll) {
      const keepRef = board.rows.findIndex((r, i) => i >= 10 && r.cells.some((c) => typeof c === 'object' && c !== null && 'html' in c && c.html?.includes('✓')));
      board.rows = [...board.rows.slice(0, 10), ...(keepRef >= 0 ? [board.rows[keepRef]] : [])];
    }
    add(
      h3(
        'Leaderboard',
        'Click a column to sort. Press Set to measure everything against that ' + (circuit() ? 'lap' : 'run') + '.',
      ) +
        htmlTable(board) +
        (long
          ? '<div class="row"><button data-act="boardall">' +
            (sel.S.boardAll ? 'Show the top 10 only' : 'Show all ' + sel.SEGS.length) +
            '</button></div>'
          : ''),
    );
    const lost = lossRows(selected());
    if (lost.length)
      add(
        h3('Where to find time', 'Press ▶ to watch the moment in the replay.') +
          htmlTable(lossTable(selected(), 5, true)),
      );
    bestCard();
    if (sel.VALID.length > 1) {
      const lv = sel.S.lapView,
        ord = sel.S.lapOrder === 'time' ? ', fastest first' : ' in order',
        sub = lv === 'gap' ? 'gap to the fastest, seconds' : lv === 'avg' ? 'average speed, higher is faster' : 'higher is faster';
      const cv = card((circuit() ? 'Lap times' : 'Run times') + ord, sub);
      barsChart(...fit(cv, 210), 210);
    }
    mapCard(() => ({ mode: 'speed', hits: selected(), fixed: true }), 'Track');
    if (sel.library.length > 1)
      add(h3('Personal bests: every route and car', 'Click a row to open it.') + htmlTable(libraryTable()));
  };
  return { view };
}
