// The screen shell every tab draws into: the view element, the toast line, the
// picked-lap rule, and the heading / select / card / tile string helpers. The state
// it reads (S, SEGS, VALID, REF, isCircuit, picked, target) is owned by app.ts
// because it is reassigned rather than mutated, so it arrives as deps.
export function createShell(deps) {
  const {
    document,
    $,
    getTarget,
    getS,
    getSEGS,
    getVALID,
    getREF,
    circuit,
    getPicked,
    refState,
    esc,
    label,
    fmtT,
    med,
    newest,
    fastest,
    theoretical,
  } = deps;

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
    if (getPicked()) {
      const l = getSEGS().filter((s) => getPicked().has(s.key));
      if (l.length) return l;
    }
    const n = Math.max(1, getS().charted),
      top = [...getVALID()].sort((a, b) => a.time - b.time).slice(0, Math.max(1, n - 1)),
      set = new Set([...top, newest(getVALID()), getREF()].filter(Boolean));
    if (refState() === 'none' && set.size > n) set.delete(getREF());
    return getSEGS().filter((s) => set.has(s)).slice(0, n + 1);
  }
  const h = (title, sub) => '<h2>' + title + '</h2>' + (sub ? '<p class="sub">' + sub + '</p>' : '');
  const h3 = (title, sub) => '<h3>' + title + '</h3>' + (sub ? '<p class="sub">' + sub + '</p>' : '');
  const opts = (list, sel) =>
    list
      .map(
        (s) =>
          '<option value="' +
          esc(s.key) +
          '"' +
          (s.key === sel ? ' selected' : '') +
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
    (getTarget() || view()).appendChild(d);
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
    const best = fastest(getVALID()),
      last = newest(getVALID()),
      theory = theoretical(getVALID()),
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
        getVALID().length ? fmtT(med(getVALID().map((s) => s.time))) : '–',
        'middle of ' + getVALID().length + ' complete',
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
