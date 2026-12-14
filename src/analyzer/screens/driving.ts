// The Driving tab: what the technique numbers say, every lap in one table, the
// shift points and the nitrous bursts.
export function createDriving(deps) {
  const { add, h, h3, esc, htmlTable, techTable, shiftTable, nosTable } = deps;
  const { selected, tips, circuit, getSEGS } = deps;

  const view = () => {
    const sel = selected(),
      t = tips();
    add(
      h('Driving', 'Technique numbers for every ' + (circuit() ? 'lap' : 'run') + '.') +
        '<div class="card"><b>' +
        esc(t.title) +
        '</b>' +
        (t.list.length
          ? '<ul>' + t.list.map((x) => '<li>' + x + '</li>').join('') + '</ul>'
          : '<p>No clear technique difference in these measures.</p>') +
        '</div>',
    );
    add(h3('All of them') + htmlTable(techTable(getSEGS())));
    add(h3('Shift points', 'Typical engine speed when you shifted up.') + htmlTable(shiftTable(sel)));
    const nos = nosTable(sel, true);
    if (nos.rows.length)
      add(
        h3('Nitrous use', 'Every burst on the laps shown. The Charts & map tab draws them on the track.') +
          htmlTable(nos),
      );
  };
  return { view };
}
