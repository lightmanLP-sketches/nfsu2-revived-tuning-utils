// The screen shell every tab draws into: the view element, the toast line, the
// picked-lap rule, and the heading / select / card / tile string helpers. The state
// it reads (S, SEGS, VALID, REF, isCircuit) travels in as the `sel` struct and the
// picked laps and card target as `viewState`; both are owned by app.ts.
import type { Sel, View } from '../contracts';

type CreateShellDeps = {
  document: any;
  $: (id: string) => any;
  /** the settings, the lap lists and the reference lap */
  sel: Sel;
  /** the picked laps and the element a card is appended to */
  viewState: View;
  circuit: () => boolean;
  refState: () => any;
  esc: (v: any) => string;
  label: (s: any) => string;
  fmtT: (v: any) => string;
  med: (list: any[]) => number;
  newest: (list: any[]) => any;
  fastest: (list: any[]) => any;
  theoretical: (list: any[]) => any;
};

export function createShell(deps: CreateShellDeps) {
  const { sel, viewState } = deps;
  const { document, $, circuit, refState, esc, label, fmtT, med, newest, fastest, theoretical } = deps;

  const view = () => $('view');
  let toastTimer = 0,
    undoFn = null;
  const msg = (t) => toast(t);
  /* messages ending in … stay until something replaces them */
  function toast(t, undo?) {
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
  const h = (title, sub) => '<h2>' + title + '</h2>' + (sub ? '<p class="sub">' + sub + '</p>' : '');
  const h3 = (title, sub) => '<h3>' + title + '</h3>' + (sub ? '<p class="sub">' + sub + '</p>' : '');
  const opts = (list, cur) =>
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
  const add = (html) => {
    const d = document.createElement('div');
    d.innerHTML = html;
    (viewState.target || view()).appendChild(d);
    return d;
  };
  const tiles = (list) =>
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
  function summaryTiles() {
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
        theory && best ? (best.time - theory).toFixed(2) + ' s under your best' : 'from fastest sections',
      ],
    ];
  }
  function card(title, key) {
    const d = add(
      '<div class="card">' +
        (title ? '<b>' + title + '</b>' : '') +
        (key ? ' <span class="dim">' + key + '</span>' : '') +
        '<canvas></canvas></div>',
    );
    d.style.marginTop = '10px';
    return d.querySelector('canvas');
  }
  /* the toast timer and the undo action are owned here; app.ts' teardown and undo
     button reach them through these two */
  const clearTimer = () => clearTimeout(toastTimer);
  const getUndo = () => undoFn;

  return { view, toast, msg, selected, h, h3, opts, add, tiles, summaryTiles, card, clearTimer, getUndo };
}
