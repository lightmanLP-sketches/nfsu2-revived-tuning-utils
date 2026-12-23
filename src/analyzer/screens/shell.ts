// The screen shell every tab draws into: the view element, the toast line, the
// picked-lap rule, and the heading / select / card / tile string helpers. The state
// it reads (S, SEGS, VALID, REF, isCircuit) travels in as the `sel` struct and the
// picked laps and card target as `viewState`; both are owned by app.ts.
import type { Action, ElementLookup, EscapeHtml, HtmlBuilder, LabelText, RefMode, SegmentNumber, SegmentPick, Sel, TextBuilder, TimeText, View } from '../contracts';
import type { Segment } from '../model';

type CreateShellDeps = {
  document: Document;
  $: ElementLookup;
  /** the settings, the lap lists and the reference lap */
  sel: Sel;
  /** the picked laps and the element a card is appended to */
  viewState: View;
  circuit: () => boolean;
  refState: RefMode;
  esc: EscapeHtml;
  label: LabelText;
  fmtT: TimeText;
  med: (values: number[]) => number | null;
  newest: SegmentPick;
  fastest: SegmentPick;
  theoretical: SegmentNumber;
};

export function createShell(deps: CreateShellDeps) {
  const { sel, viewState } = deps;
  const { document, $, circuit, refState, esc, label, fmtT, med, newest, fastest, theoretical } = deps;

  const view = () => $('view');
  let toastTimer = 0,
    undoFn = null;
  const msg = (t: string): void => toast(t);
  /* messages ending in … stay until something replaces them */
  function toast(t: string, undo?: Action): void {
    clearTimeout(toastTimer);
    undoFn = undo || null;
    $('msg').textContent = t || '';
    $('toast').hidden = !t;
    $('undo').hidden = !undo;
    if (t && !/…$/.test(t)) toastTimer = setTimeout(() => toast(''), undo ? 10000 : Math.max(4000, t.length * 70));
  }
  function selected() {
    if (viewState.picked) {
      const l = sel.SEGS.filter((s) => viewState.picked.has(s.key));
      if (l.length) return l;
    }
    const n = Math.max(1, sel.S.charted),
      top = [...sel.VALID].sort((a, b) => a.time - b.time).slice(0, Math.max(1, n - 1)),
      set = new Set([...top, newest(sel.VALID), sel.REF].filter(Boolean));
    if (refState() === 'none' && set.size > n) set.delete(sel.REF);
    return sel.SEGS.filter((s) => set.has(s)).slice(0, n + 1);
  }
  const h: TextBuilder = (title, sub) => '<h2>' + title + '</h2>' + (sub ? '<p class="sub">' + sub + '</p>' : '');
  /* a part of a merged screen: a second-level title that is never folded away */
  const part = (title: string, sub?: string): HTMLDivElement =>
    add(
      '<div class="parthead"><h2 class="part" id="part-' +
        title.toLowerCase().replace(/[^a-z]+/g, '-') +
        '">' +
        title +
        '</h2>' +
        (sub ? '<p class="sub">' + sub + '</p>' : '') +
        '</div>',
    );
  const h3: TextBuilder = (title, sub) => '<h3>' + title + '</h3>' + (sub ? '<p class="sub">' + sub + '</p>' : '');
  const opts = (list: Segment[], cur: string | null): string =>
    list
      .map(
        (s) =>
          '<option value="' +
          esc(s.key) +
          '"' +
          (s.key === cur ? ' selected' : '') +
          '>' +
          esc(label(s)) +
          ' (' +
          (s.complete ? fmtT(s.time) : 'incomplete') +
          ')</option>',
      )
      .join('');
  const add: HtmlBuilder = (html) => {
    const d = document.createElement('div');
    d.innerHTML = html;
    (viewState.target || view()).appendChild(d);
    return d;
  };
  const tiles = (list: [string, string, string][]): string =>
    '<div class="tiles">' +
    list
      .map(
        ([l, v, s]) =>
          '<div class="card"><span class="dim">' +
          esc(l) +
          '</span><b>' +
          v +
          '</b><span class="dim">' +
          esc(s) +
          '</span></div>',
      )
      .join('') +
    '</div>';
  function summaryTiles(): [string, string, string][] {
    const best = fastest(sel.VALID),
      last = newest(sel.VALID),
      theory = theoretical(sel.VALID),
      word = circuit() ? 'lap' : 'run';
    return [
      ['Fastest ' + word, best ? fmtT(best.time) : '–', best ? label(best) : 'nothing complete yet'],
      [
        'Newest ' + word,
        last ? fmtT(last.time) : '–',
        last && best
          ? last === best
            ? 'your best so far'
            : '+' + (last.time - best.time).toFixed(2) + ' s off the best'
          : '',
      ],
      [
        'Typical ' + word,
        sel.VALID.length ? fmtT(med(sel.VALID.map((s) => s.time))) : '–',
        'middle of ' + sel.VALID.length + ' complete',
      ],
      [
        'Best possible',
        theory ? fmtT(theory) : '–',
        theory && best
          ? best.time - theory < 0.005 ? 'your best already matches it' : (best.time - theory).toFixed(2) + ' s under your best'
          : sel.VALID.length < 2 ? 'needs two complete ' + word + 's' : 'from fastest sections',
      ],
    ];
  }
  function card(title?: string, key?: string): HTMLCanvasElement {
    const d = add(
      '<div class="card">' +
        (title ? '<b>' + title + '</b>' : '') +
        (key ? ' <span class="dim">' + key + '</span>' : '') +
        '<canvas></canvas></div>',
    );
    d.style.marginTop = '10px';
    return d.querySelector('canvas') as HTMLCanvasElement;
  }
  /* the toast timer and the undo action are owned here; app.ts' teardown and undo
     button reach them through these two */
  const clearTimer = () => clearTimeout(toastTimer);
  const getUndo = () => undoFn;

  return { view, toast, msg, selected, h, h3, part, opts, add, tiles, summaryTiles, card, clearTimer, getUndo };
}
