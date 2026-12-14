// Head to head: any two laps or runs of one route, corner by corner.
// The only screen that installs the map's cursor hook from inside split's side() callback.
export function createVersus(deps) {
  const {
    add, h, h3, esc, circuit, getSEGS, getVALID, getVA, getVB, setVA, setVB, refState, getREF, newest, cornerRows,
    getLEN, diffChannel, segment, cornerName, reasons, watchBtn, label, split, legend, chart, unit, series, spd,
    getTheme, versusTable, lead, htmlTable, mapCard, setOnCursor, km,
  } = deps;
  const view = () => {
    add(h('Head to head', 'Any two ' + (circuit() ? 'laps' : 'runs') + ', corner by corner.'));
    if (getSEGS().length < 2) {
      add('<p class="card">Add a second ' + (circuit() ? 'lap' : 'run') + ' of this route to compare two.</p>');
      return;
    }
    const fast = [...getVALID()].sort((a, b) => a.time - b.time);
    const A = getSEGS().find((s) => s.key === getVA()) || (refState() === 'lap' ? getREF() : fast[0]) || getSEGS()[0];
    let B = getSEGS().find((s) => s.key === getVB());
    if (!B || B === A) {
      const n = newest(getVALID());
      B = n && n !== A ? n : fast.find((s) => s !== A) || getSEGS().find((s) => s !== A);
    }
    setVA(A.key);
    setVB(B.key);
    const a = { ...A },
      b = { ...B, color: B.color === A.color ? '#f0a04b' : B.color };
    const rows = cornerRows(a, b),
      end = Math.min(getLEN(), A.x[A.n - 1], B.x[B.n - 1]),
      gap = diffChannel(a, b),
      g0 = segment(a, 0, end),
      g1 = segment(b, 0, end),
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
          : '<b><span style="color:' +
            W.color +
            '">' +
            esc(label(W)) +
            '</span> is ' +
            Math.abs(total).toFixed(2) +
            ' s faster</b> than ' +
            esc(label(L)) +
            (end < getLEN() - 5 ? ' over the first ' + km(end) + ' km' : '') +
            '.') +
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
        (inC * sign).toFixed(2) +
        ' s of the difference, the stretches between them for ' +
        ((total - inC) * sign).toFixed(2) +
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
        const remap = mapCard(() => ({ mode: 'diff', lap: a, other: b }), 'Track map');
        setOnCursor(remap);
      },
    );
  };
  return { view };
}
