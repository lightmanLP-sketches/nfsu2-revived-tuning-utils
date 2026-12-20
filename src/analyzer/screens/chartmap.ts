// The Charts & map tab: speed and picked channels in the main column, the track
// map in the side column, and the readout they share one cursor through.
import type { AtQuery, ChartKit, EscapeHtml, HtmlBuilder, KmText, LabelText, MapCard, NumberText, Sel, SelectedSegments, SpeedText, SplitLayout, TextBuilder, TimeText, UnitText, View } from '../contracts';
import type { Segment } from '../model';

type CreateChartMapDeps = {
  sel: Sel;
  viewState: View;
  selected: SelectedSegments;
  refState: () => string;
  add: HtmlBuilder;
  h: TextBuilder;
  legend: ChartKit['legend'];
  chart: ChartKit['chart'];
  unit: UnitText;
  series: ChartKit['series'];
  spd: SpeedText;
  diffChannel: ChartKit['diffChannel'];
  label: LabelText;
  mapCard: MapCard;
  esc: EscapeHtml;
  km: KmText;
  num: NumberText;
  fmtT: TimeText;
  at: AtQuery;
  split: SplitLayout;
};

export function createChartMap(deps: CreateChartMapDeps) {
  const { sel, viewState } = deps;
  const { selected, refState, add, h, legend, chart, unit, series, spd, diffChannel, label, mapCard } = deps;
  const { esc, km, num, fmtT, at, split } = deps;

  // Derived channels are memoised on the segment, like the PR's screen kit does.
  const derived = (k, f) => (s) =>
    s['_' + k] !== undefined ? s['_' + k] : (s['_' + k] = f(s) || undefined);
  const CHARTS: [string, string, (segment: Segment) => number[] | null | undefined, number][] = [
    ['throttle', 'Throttle', (s) => s.c.throttle, 90],
    ['brake', 'Brake', (s) => s.c.brake, 90],
    ['steer', 'Steering', (s) => s.c.steer, 110],
    ['gear', 'Gear', (s) => s.c.gear, 90],
    ['rpm', 'RPM', (s) => s.c.rpm, 120],
    ['slipF', 'Front tire side slip', (s) => s.slipF, 110],
    ['slipR', 'Rear tire side slip', (s) => s.slipR, 110],
    [
      'spin',
      'Wheelspin (+) and lock-up (−)',
      derived('spin', (s) => {
        const a = s.c.wheel_slip_long_0;
        if (!a) return null;
        return a.map((v, i) => {
          let m = v;
          for (const k of [1, 2, 3]) {
            const u = s.c['wheel_slip_long_' + k]?.[i];
            if (u != null && Math.abs(u) > Math.abs(m)) m = u;
          }
          return m;
        });
      }),
      110,
    ],
    ['angle', 'Slide angle (degrees)', (s) => s.c.slip_deg, 110],
    [
      'glong',
      'Accelerating (+) and braking (−), g',
      derived('glong', (s) => s.c.accel_x && s.c.accel_x.map((v) => v / 9.81)),
      110,
    ],
    ['glat', 'Cornering force, g', derived('glat', (s) => s.c.accel_y && s.c.accel_y.map((v) => v / 9.81)), 110],
    ['boost', 'Turbo boost', (s) => s.c.boost, 90],
    ['nitrous', 'Nitrous left (bottles)', (s) => s.c.nitrous, 90],
    ['handbrake', 'Handbrake', (s) => s.c.handbrake, 70],
  ];

  const view = () => {
    const shown = selected(),
      st = refState();
    add(h('Charts & map', 'Drag across a chart to zoom, double-click to zoom out. Charts and map share one cursor.'));
    let ro: HTMLElement | undefined,
      remap: () => void;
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
        const on = CHARTS.filter((q) => shown.some(q[2]));
        const picked = sel.S.charts || [];
        const box = add(
          '<div class="chartpick"><span class="dim">Show:</span>' +
            on
              .map(
                (q) =>
                  '<button data-chart="' +
                  q[0] +
                  '" class="' +
                  (picked.includes(q[0]) ? 'on' : '') +
                  '" aria-pressed="' +
                  picked.includes(q[0]) +
                  '">' +
                  q[1] +
                  '</button>',
              )
              .join('') +
            '</div>',
        );
        box.id = 'extrabox';
        for (const [k, t, get, ht] of on) if (picked.includes(k)) chart(t, series(shown, get), ht);
      },
      () => {
        remap = mapCard(
          () => ({
            mode: viewState.mapMode,
            lap: shown.find((s) => s === sel.REF) || shown[0],
            other: shown.find((s) => s !== sel.REF),
            hits: shown,
            fixed: true,
          }),
          'Track map',
        );
      },
    );
    viewState.onCursor = () => {
      remap();
      if (viewState.cursor == null) return;
      (ro.firstChild as HTMLElement).innerHTML =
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
