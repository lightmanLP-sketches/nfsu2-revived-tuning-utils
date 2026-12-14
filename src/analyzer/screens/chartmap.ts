// The Charts & map tab: the speed and channel charts in the main column, the track
// map in the side column, and the readout they share one cursor through. The
// reference lap travels in as `sel`, the map mode, extra channel, cursor and its
// hook as `viewState`.
import type { Sel, View } from '../contracts';

type CreateChartMapDeps = {
  /** the reference lap */
  sel: Sel;
  /** the map mode, the extra chart channel, the cursor and its hook */
  viewState: View;
  selected: () => any;
  refState: () => string;
  add: any;
  h: any;
  legend: any;
  chart: any;
  unit: any;
  series: any;
  spd: any;
  diffChannel: any;
  label: any;
  mapCard: any;
  esc: (v: any) => string;
  km: any;
  num: any;
  fmtT: any;
  at: any;
  split: any;
};

export function createChartMap(deps: CreateChartMapDeps) {
  const { sel, viewState } = deps;
  const { selected, refState, add, h, legend, chart, unit, series, spd, diffChannel, label, mapCard } = deps;
  const { esc, km, num, fmtT, at, split } = deps;

  const view = () => {
    const shown = selected(),
      st = refState(),
      keys = Object.keys(sel.REF.c)
        .filter((k) => typeof sel.REF.c[k][0] === 'number')
        .sort();
    add(h('Charts & map', 'Drag across a chart to zoom, double-click to zoom out. Charts and map share one cursor.'));
    let ro,
      remap = () => {};
    split(
      () => {
        add(legend(shown));
        ro = add('<div id="readout" class="dim">Point at a chart to read values.</div>');
        chart(
          'Speed (' + unit() + ')',
          series(shown, (s) => s.kmh).map((q) => ({ ...q, f: (x) => spd(q.f(x)) })),
          220,
        );
        if (st !== 'none' && (shown.length > 1 || shown[0] !== sel.REF))
          chart(
            'Time gap to ' + label(sel.REF) + ' (s): below 0 is ahead',
            shown.filter((s) => s !== sel.REF).map((s) => ({ color: s.color, f: diffChannel(sel.REF, s) })),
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
          if (shown.some(get)) chart(t, series(shown, get), ht);
        const box = add(
          '<div class="row"><label>Add another chart <select id="extra"><option value="">none</option>' +
            keys.map((k) => '<option' + (k === viewState.extra ? ' selected' : '') + '>' + esc(k) + '</option>').join('') +
            '</select></label></div>',
        );
        box.id = 'extrabox';
        if (viewState.extra)
          chart(
            viewState.extra,
            series(shown, (s) => s.c[viewState.extra]),
            150,
          );
      },
      () => {
        remap = mapCard(
          () => ({
            mode: viewState.mapMode,
            lap: shown.find((s) => s === sel.REF) || shown[0],
            other: shown.find((s) => s !== sel.REF),
            hits: shown,
          }),
          'Track map',
        );
      },
    );
    viewState.onCursor = () => {
      remap();
      if (viewState.cursor == null) return;
      ro.firstChild.innerHTML =
        '<b>' +
        km(viewState.cursor) +
        ' km</b>' +
        shown
          .slice(0, 6)
          .map((s) => {
            const v = at(s, s.kmh, viewState.cursor);
            if (v == null) return '';
            const f = (a, d) => (a ? num(+at(s, a, viewState.cursor), d) : '–');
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
              fmtT(Math.max(0, at(s, s.t, viewState.cursor))) +
              '</span>'
            );
          })
          .join('');
    };
  };

  return { view };
}
