// The pinned toolbar: the dock above the scrolling view (reference picker, lap
// chips, versus and group pickers, corner exports, jump list), the zoom readout,
// the height measurement that keeps the view clear of it, and the smooth jump to
// a section. Nothing here touches app state directly: the selection and the view
// state travel in as the `sel` and `viewState` structs, while the host root (`view`)
// and the helpers stay plain deps.
import type { Sel, View } from '../contracts';
export function createToolbar(deps: {
  document: any;
  $: (id: string) => any;
  scroll: { to: (o: any) => void; get y(): number };
  view: () => any;
  selected: () => any[];
  opts: (list: any[], v: any) => string;
  esc: (v: any) => string;
  label: (s: any) => string;
  fmtT: (v: number) => string;
  km: (v: number) => string;
  groupPair: () => any[];
  refSelect: () => string;
  PICKS: string[];
  /** the loaded routes, laps and route length */
  sel: Sel;
  /** the tab, the zoom, the versus pair and the rest of the screen state */
  viewState: View;
}) {
  const { sel, viewState } = deps;
  const { document, $, scroll, view, selected, opts, esc, label, fmtT, km, groupPair, refSelect, PICKS } = deps;

  /* ================= pinned toolbar ================= */
  function renderDock() {
    const chosen = selected(),
      shown = new Set(chosen.map((s) => s.key));
    let h = refSelect();
    if (PICKS.includes(viewState.tab))
      h +=
        '<div class="lapsbox"><button data-act="laps" aria-expanded="' +
        viewState.lapsOpen +
        '">Laps shown: ' +
        chosen.length +
        ' ▾</button><div id="chips" class="pop"' +
        (viewState.lapsOpen ? '' : ' hidden') +
        '><div class="row"><button data-pick="auto">Auto</button><button data-pick="best">Best 3</button><button data-pick="latest">Latest 3</button><button data-pick="all">All</button></div>' +
        sel.SEGS
          .map(
            (s) =>
              '<label class="chip"><input type="checkbox" data-chip="' +
              esc(s.key) +
              '"' +
              (shown.has(s.key) ? ' checked' : '') +
              '><span class="sw" style="background:' +
              s.color +
              ';margin:0"></span>' +
              esc(label(s)) +
              ' <span class="dim">' +
              (s.complete ? fmtT(s.time) : 'incomplete') +
              '</span></label>',
          )
          .join('') +
        '</div></div>';
    if (viewState.tab === 'versus' && sel.SEGS.length > 1)
      h +=
        '<select id="va" aria-label="First">' +
        opts(sel.SEGS, viewState.va) +
        '</select><button data-act="swap" title="Swap the two">⇄</button><select id="vb" aria-label="Second">' +
        opts(sel.SEGS, viewState.vb) +
        '</select>';
    if (viewState.tab === 'groups') {
      const p = groupPair();
      if (p)
        h += ['ga', 'gb']
          .map(
            (id, i) =>
              '<label>' +
              (i ? 'against' : 'Compare') +
              ' <select id="' +
              id +
              '">' +
              sel.S
                .groups.map(
                  (g) =>
                    '<option value="' +
                    g.id +
                    '"' +
                    (g.id === p[i].g.id ? ' selected' : '') +
                    '>' +
                    esc(g.name) +
                    '</option>',
                )
                .join('') +
              '</select></label>',
          )
          .join('');
    }
    if (viewState.tab === 'corners')
      h +=
        '<button data-act="pdf-corners">Corners PDF</button><button data-act="pngr-corners">PNG</button><button data-act="csv-corners">CSV</button>';
    const heads = [...view().querySelectorAll('h3,.card>b')];
    if (heads.length > 2)
      h +=
        '<select id="jump" aria-label="Jump to a section"><option value="">Jump to…</option>' +
        heads.map((e, i) => '<option value="' + i + '">' + esc(e.textContent) + '</option>').join('') +
        '</select>';
    h += '<button id="dockzoom" class="primary" data-act="unzoom" hidden></button>';
    $('dock').innerHTML = h;
    zoomUI();
  }
  function zoomUI() {
    const b = $('dockzoom');
    if (!b) return;
    const on = viewState.zoom && viewState.linked.length;
    b.hidden = !on;
    if (on) b.textContent = '⤢ Zoom out (' + km(viewState.zoom[0]) + '–' + km(viewState.zoom[1]) + ' km)';
  }
  /* where the pinned things sit, so nothing hides behind them */
  function measure() {
    const root = document.documentElement.style,
      nav = $('nav'),
      top = innerWidth <= 760 ? nav.offsetHeight : 0,
      h = $('dock').offsetHeight;
    root.setProperty('--navh', top + 'px');
    root.setProperty('--dockh', top + h + 8 + 'px');
  }
  const jumpTo = (el) => {
    if (el)
      scroll.to({
        top:
          el.getBoundingClientRect().top +
          scroll.y -
          (parseFloat(document.documentElement.style.getPropertyValue('--dockh')) || 60) -
          4,
        behavior: 'smooth',
      });
  };

  return { renderDock, zoomUI, measure, jumpTo };
}
