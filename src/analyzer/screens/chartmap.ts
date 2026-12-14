// The Charts & map tab: the speed and channel charts in the main column, the track
// map in the side column, and the readout they share one cursor through.
export function createChartMap(deps) {
  const { selected, refState, add, h, legend, chart, unit, series, spd, diffChannel, label, mapCard } = deps;
  const { esc, km, num, fmtT, at, split, setOnCursor } = deps;
  const { getREF, getMapMode, getExtra, getCursor } = deps;

  const view = () => {
    const sel = selected(),
      st = refState(),
      keys = Object.keys(getREF().c)
        .filter((k) => typeof getREF().c[k][0] === 'number')
        .sort();
    add(h('Charts & map', 'Drag across a chart to zoom, double-click to zoom out. Charts and map share one cursor.'));
    let ro,
      remap = () => {};
    split(
      () => {
        add(legend(sel));
        ro = add('<div id="readout" class="dim">Point at a chart to read values.</div>');
        chart(
          'Speed (' + unit() + ')',
          series(sel, (s) => s.kmh).map((q) => ({ ...q, f: (x) => spd(q.f(x)) })),
          220,
        );
        if (st !== 'none' && (sel.length > 1 || sel[0] !== getREF()))
          chart(
            'Time gap to ' + label(getREF()) + ' (s): below 0 is ahead',
            sel.filter((s) => s !== getREF()).map((s) => ({ color: s.color, f: diffChannel(getREF(), s) })),
            140,
            true,
          );
        for (const [t, get, ht] of [
          ['Throttle', (s) => s.c.throttle, 90],
          ['Brake', (s) => s.c.brake, 90],
          ['Steering', (s) => s.c.steer, 110],
          ['RPM', (s) => s.c.rpm, 120],
          ['Gear', (s) => s.c.gear, 90],
          ['Front tyre side slip', (s) => s.slipF, 110],
          ['Rear tyre side slip', (s) => s.slipR, 110],
          ['Slide angle (°)', (s) => s.c.slip_deg, 110],
          ['Nitrous left (bottles)', (s) => s.c.nitrous, 90],
          ['Handbrake', (s) => s.c.handbrake, 70],
        ])
          if (sel.some(get)) chart(t, series(sel, get), ht);
        const box = add(
          '<div class="row"><label>Add another chart <select id="extra"><option value="">none</option>' +
            keys.map((k) => '<option' + (k === getExtra() ? ' selected' : '') + '>' + esc(k) + '</option>').join('') +
            '</select></label></div>',
        );
        box.id = 'extrabox';
        if (getExtra())
          chart(
            getExtra(),
            series(sel, (s) => s.c[getExtra()]),
            150,
          );
      },
      () => {
        remap = mapCard(
          () => ({
            mode: getMapMode(),
            lap: sel.find((s) => s === getREF()) || sel[0],
            other: sel.find((s) => s !== getREF()),
            hits: sel,
          }),
          'Track map',
        );
      },
    );
    setOnCursor(() => {
      remap();
      if (getCursor() == null) return;
      ro.firstChild.innerHTML =
        '<b>' +
        km(getCursor()) +
        ' km</b>' +
        sel
          .slice(0, 6)
          .map((s) => {
            const v = at(s, s.kmh, getCursor());
            if (v == null) return '';
            const f = (a, d) => (a ? num(+at(s, a, getCursor()), d) : '–');
            return (
              '<span style="margin-left:14px;color:' +
              s.color +
              '">' +
              esc(label(s)) +
              ': ' +
              num(spd(v), 0) +
              ' ' +
              unit() +
              ', gear ' +
              f(s.c.gear, 0) +
              ', throttle ' +
              f(s.c.throttle, 1) +
              ', brake ' +
              f(s.c.brake, 1) +
              ', ' +
              fmtT(at(s, s.t, getCursor())) +
              '</span>'
            );
          })
          .join('');
    });
  };

  return { view };
}
