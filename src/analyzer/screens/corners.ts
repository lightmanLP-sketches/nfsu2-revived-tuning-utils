// The Corners tab: where the time goes, corner by corner, and the close-up map of
// the selected corner. closeupDraw paints the same picture in the PNG and PDF
// exports, so it is returned as well as the view.
export function createCorners(deps) {
  const { corners, selected, add, h, h3, lossRows, lossTable, consistencyTable, htmlTable } = deps;
  const { legend, card, fit, text, split, cornerName, detail, segment, startAffected, who } = deps;
  const { num, spd, km, unit, at, projector, watchBtn } = deps;
  const { getVALID, getTheme, getCornerSel, circuit } = deps;

  function closeupDraw(g, X, Y, W, H, c, list) {
    const lines = list.map((s) => {
      const p = [];
      for (let x = c.a; x <= c.b; x += 3) {
        const px = at(s, s.c['pos_x'], x),
          py = at(s, s.c['pos_y'], x);
        if (px != null) p.push([px, py, x]);
      }
      return p;
    });
    const P = projector(lines.flat(), X, Y, W, H, 30);
    lines.forEach((l, i) => {
      if (!l.length) return;
      const s = list[i];
      g.strokeStyle = s.color;
      g.lineWidth = 2;
      g.beginPath();
      l.forEach((p, j) => (j ? g.lineTo(...P(p[0], p[1])) : g.moveTo(...P(p[0], p[1]))));
      g.stroke();
      const d = detail(s, c.a, c.b);
      if (!d) return;
      const mark = (x, sq) => {
        if (x == null) return;
        const p = l.find((q) => q[2] >= x);
        if (!p) return;
        const [u, v] = P(p[0], p[1]);
        g.fillStyle = s.color;
        g.beginPath();
        sq ? g.rect(u - 5, v - 5, 10, 10) : g.arc(u, v, 5, 0, 7);
        g.fill();
      };
      mark(d.brake, true);
      mark(d.full, false);
    });
    if (lines[0]?.length) {
      const [u, v] = P(lines[0][0][0], lines[0][0][1]);
      text(g, 'entry', u + 8, v - 8, 12, getTheme().fg, 600);
    }
  }
  const view = () => {
    const list = corners(),
      sel = selected();
    add(h('Corners', "Where time is being lost, and why. Corners are found from the car's turning on the reference."));
    if (!list.length) {
      add('<p class="card">No corners found in this recording.</p>');
      return;
    }
    split(
      () => {
        add(
          h3('Biggest losses among the selected', 'Click a row for the close-up, or ▶ to watch it.') +
            (lossRows(sel).length
              ? htmlTable(lossTable(sel, 10, true))
              : '<p class="card">Nothing over 0.05 s. Select a slower one above, or add more.</p>'),
        );
        if (getVALID().length > 2)
          add(
            h3(
              'Consistency',
              'Across every complete ' +
                (circuit() ? 'lap' : 'run') +
                '. A wide spread is the easiest time to win back.',
            ) + htmlTable(consistencyTable()),
          );
        add(
          h3('Every corner') +
            htmlTable({
              cols: ['Corner', 'Fastest s', 'By'],
              rows: list.map((k) => {
                const best = getVALID().filter((s) => !startAffected(s, k))
                  .map((s) => ({ s, d: detail(s, k.a, k.b) }))
                  .filter((x) => x.d)
                  .sort((x, y) => x.d.time - y.d.time)[0];
                return {
                  attr: 'data-corner="' + k.n + '"',
                  cells: [cornerName(k), best ? best.d.time.toFixed(2) : '–', best ? who(best.s) : '–'],
                };
              }),
            }),
        );
      },
      () => {
        const c = list[getCornerSel()] || list[0];
        add(
          '<div id="closeup">' +
            h3('Close-up', 'Square: braking starts. Circle: back to full throttle.') +
            '<div class="row"><button data-act="cprev" title="Previous corner (←)">‹</button><select id="cornersel">' +
            list
              .map(
                (k) =>
                  '<option value="' + k.n + '"' + (k.n === c.n ? ' selected' : '') + '>' + cornerName(k) + '</option>',
              )
              .join('') +
            '</select><button data-act="cnext" title="Next corner (→)">›</button>' +
            (sel.length
              ? watchBtn(
                  (
                    sel
                      .filter((x) => !startAffected(x, c))
                      .sort((x, y) => (segment(y, c.a, c.b)?.time || 0) - (segment(x, c.a, c.b)?.time || 0))[0] ||
                    sel[0]
                  ).key,
                  '',
                  c.a - 80,
                  c.b + 80,
                  cornerName(c),
                  'Watch',
                )
              : '') +
            '<button data-act="png-corner" title="Save this corner as a picture">PNG</button></div></div>',
        );
        add(legend(sel));
        const cv = card('');
        const H = Math.max(200, Math.min(330, innerHeight - 420)),
          [g, w] = fit(cv, H);
        closeupDraw(g, 0, 0, w, H, c, sel);
        add(
          htmlTable({
            cols: [
              circuit() ? 'Lap' : 'Run',
              'Time s',
              'Entry ' + unit(),
              'Slowest ' + unit(),
              'Exit ' + unit(),
              'Brakes at',
              'Full throttle at',
            ],
            rows: sel.map((s) => {
              const d = detail(s, c.a, c.b);
              return {
                cells: [
                  who(s),
                  ...(d
                    ? [
                        d.time.toFixed(2),
                        num(spd(d.in), 0),
                        num(spd(d.min), 0),
                        num(spd(d.out), 0),
                        d.brake == null ? 'no brake' : km(d.brake) + ' km',
                        d.full == null ? '–' : km(d.full) + ' km',
                      ]
                    : ['–', '–', '–', '–', '–', '–']),
                ],
              };
            }),
          }),
        );
      },
    );
  };

  return { view, closeupDraw };
}
