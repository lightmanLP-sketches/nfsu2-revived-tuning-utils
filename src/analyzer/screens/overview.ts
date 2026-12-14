// The Overview tab: the header line, the leaderboard with its reference picker,
// the biggest losses, the lap-time bars and the track map. Painting helpers and the
// live state it reads (in the `sel` struct) are all handed in through deps.
import type { Sel } from '../contracts';

type CreateOverviewDeps = {
  /** the lap lists, the reference lap, the route length and the library */
  sel: Sel;
  add: any;
  h: any;
  h3: any;
  esc: (v: any) => string;
  htmlTable: any;
  boardTable: any;
  lossRows: any;
  lossTable: any;
  libraryTable: any;
  tiles: any;
  summaryTiles: any;
  selected: () => any[];
  card: any;
  barsChart: any;
  mapCard: any;
  fit: any;
  refState: () => string;
  curRoute: () => any;
  km: any;
  circuit: () => boolean;
};

export function createOverview(deps: CreateOverviewDeps) {
  const { sel } = deps;
  const { add, h, h3, esc, htmlTable, boardTable, lossRows, lossTable, libraryTable } = deps;
  const { tiles, summaryTiles, selected, card, barsChart, mapCard, fit, refState } = deps;
  const { curRoute, km, circuit } = deps;

  const view = () => {
    add(
      h(
        'Overview',
        esc(curRoute().name) +
          ' · ' +
          km(sel.LEN) +
          ' km ' +
          (circuit() ? 'per lap' : '') +
          ' · ' +
          sel.SEGS.length +
          (circuit() ? ' laps' : ' runs'),
      ) + tiles(summaryTiles()),
    );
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
    add(
      h3(
        'Leaderboard',
        'Click a column to sort. Press Set to measure everything against that ' + (circuit() ? 'lap' : 'run') + '.',
      ) + htmlTable(board),
    );
    const lost = lossRows(selected());
    if (lost.length)
      add(
        h3('Where to find time', 'Press ▶ to watch the moment in the replay.') +
          htmlTable(lossTable(selected(), 5, true)),
      );
    if (sel.VALID.length > 1) {
      const cv = card(circuit() ? 'Lap times in order' : 'Run times in order', 'higher is faster');
      barsChart(...fit(cv, 210), 210);
    }
    mapCard(() => ({ mode: 'speed', hits: selected() }), 'Track');
    if (sel.library.length > 1)
      add(h3('Personal bests: every route and car', 'Click a row to open it.') + htmlTable(libraryTable()));
  };
  return { view };
}
