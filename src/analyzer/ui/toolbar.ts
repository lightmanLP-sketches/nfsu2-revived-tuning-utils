// The pinned toolbar: the dock above the scrolling view (reference picker, lap
// chips, versus and group pickers, corner exports, jump list), the zoom readout,
// the height measurement that keeps the view clear of it, and the smooth jump to
// a section. Nothing here touches app state directly: the selection and the view
// state travel in as the `sel` and `viewState` structs, while the host root (`view`)
// and the helpers stay plain deps.
import { sourceText } from '@nfsu2/common/i18n/PageTranslator';
import type { ElementLookup, EscapeHtml, KmText, Sel, TuneComparison, View } from '../contracts';
import type { Segment } from '../model';
export function createToolbar(deps: {
  document: Document;
  $: ElementLookup;
  scroll: { to: (options: { top: number; behavior?: ScrollBehavior }) => void; get y(): number };
  view: () => HTMLElement;
  selected: () => Segment[];
  opts: (list: Segment[], current: string | null) => string;
  esc: EscapeHtml;
  km: KmText;
  groupPair: () => TuneComparison[] | null;
  refSelect: () => string;
  countMenu: () => string;
  dispMenu: () => string;
  /** the loaded routes, laps and route length */
  sel: Sel;
  /** the tab, the zoom, the versus pair and the rest of the screen state */
  viewState: View;
}) {
  const { sel, viewState } = deps;
  const { document, $, scroll, view, selected, opts, esc, km, groupPair, refSelect, countMenu, dispMenu } = deps;
  let jumpHeads: HTMLElement[] = [];

  /* ================= pinned toolbar ================= */
  function renderDock(): void {
    selected();
    let h = '<div class="dockglobal">' + refSelect() + dispMenu() + countMenu() + '</div>';
    if (viewState.tab === 'versus' && sel.SEGS.length > 1)
      h +=
        '<span class="bargroup" id="versuspair"><select id="va" aria-label="First">' +
        opts(sel.SEGS, viewState.va) +
        '</select><button data-act="swap" title="Swap the two">⇄</button><select id="vb" aria-label="Second">' +
        opts(sel.SEGS, viewState.vb) +
        '</select></span>';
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
    const heads = (jumpHeads = [...view().querySelectorAll<HTMLElement>('h2.part,h3,.card>b')].filter((e) => !e.closest('[hidden]')));
    const labelOf = (e: HTMLElement): string =>
      [...e.childNodes]
        .filter((n) => !(n instanceof Element && n.classList.contains('qi')))
        .map((n) => sourceText(n))
        .join('')
        .trim();
    if (heads.length > 2)
      h +=
        '<select id="jump" aria-label="Jump to a section"><option value="">Jump to…</option>' +
        heads.map((e, i) => '<option value="' + i + '">' + (e.matches('h2') ? '' : '\u00a0\u00a0') + esc(labelOf(e)) + '</option>').join('') +
        '</select>';
    h += '<button id="dockzoom" class="primary" data-act="unzoom" hidden></button>';
    $('dock').innerHTML = h;
    zoomUI();
  }
  function zoomUI(): void {
    const b = $('dockzoom');
    if (!b) return;
    const on = viewState.zoom && viewState.linked.length;
    b.hidden = !on;
    if (on) b.textContent = '⤢ Zoom out (' + km(viewState.zoom[0]) + '–' + km(viewState.zoom[1]) + ' km)';
  }
  /* where the pinned things sit, so nothing hides behind them */
  function measure(): void {
    const root = document.documentElement.style,
      nav = $('nav'),
      top = innerWidth <= 760 ? nav.offsetHeight : 0,
      h = $('dock').offsetHeight;
    root.setProperty('--navh', top + 'px');
    root.setProperty('--dockh', top + h + 8 + 'px');
  }
  const jumpTo = (el: HTMLElement | null): void => {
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

  return { renderDock, zoomUI, measure, jumpTo, jumpHeads: () => jumpHeads };
}
