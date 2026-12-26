// Tune vs tune: groups of recordings compared by their best and average.
// The settings and the laps travel in as the `sel` struct, the cursor hook as `viewState`.
import type { EscapeHtml, FoldList, HtmlBuilder, LabelText, Sel, SpeedText, TableBuilder, TableModel, TextBuilder, TimeText, TuneGroup, TunePair, UnitText, View } from '../contracts';
import type { ThemePalette } from '../model';
import type { ChartKit, MapCard } from '../contracts';

type CreateTuneDeps = {
  /** the settings (the groups) and the lap list */
  sel: Sel;
  /** the cursor hook the map installs */
  viewState: View;
  add: HtmlBuilder;
  h: TextBuilder;
  h3: TextBuilder;
  esc: EscapeHtml;
  keep: () => void;
  emptyGroups: () => TuneGroup[];
  /** makes the groups by 'setup', 'file' or 'car'; false when there would be only one */
  autoFill: (by: string, quiet?: boolean) => boolean;
  fold: FoldList;
  label: LabelText;
  fmtT: TimeText;
  circuit: () => boolean;
  groupPair: () => TunePair | null;
  groupVerdict: (pair: TunePair) => string[];
  groupStatTable: TableBuilder;
  unit: UnitText;
  chart: ChartKit['chart'];
  series: ChartKit['series'];
  spd: SpeedText;
  getTheme: () => ThemePalette;
  diffChannel: ChartKit['diffChannel'];
  mapCard: MapCard;
  versusTable: TableBuilder;
  groupSectionTable: TableBuilder;
  groupSetupTable: TableBuilder;
  htmlTable: (table: TableModel) => string;
};

const FEW_GROUPS = 6;

export function createTune(deps: CreateTuneDeps) {
  const { sel, viewState } = deps;
  const { add, h, h3, esc, keep, emptyGroups, autoFill, fold, label, fmtT, circuit, groupPair, groupVerdict, groupStatTable, unit, chart, series, spd, getTheme, diffChannel, mapCard, versusTable, groupSectionTable, groupSetupTable, htmlTable } = deps;
  const view = () => {
    add(
      h(
        'Tune vs tune',
        'Two groups of laps, each boiled down to its BEST (fastest) and AVERAGE, then compared. Let the app make the groups, or build your own.',
      ),
    );
    if (!sel.S.groups.some((group) => group.keys.length)) {
      // nothing grouped yet: by tune when there are two, else by recording
      sel.S.groups = emptyGroups();
      if (sel.VALID.length > 1 && !autoFill('setup', true)) autoFill('file', true);
      keep();
    } else if (sel.S.groupsAuto && sel.S.groupsAuto !== 'manual') autoFill(sel.S.groupsAuto === true ? 'setup' : sel.S.groupsAuto, true);
    const pair = groupPair(),
      all = new Set(sel.SEGS.map((s) => s.key));
    const mode = sel.S.groupsAuto === true ? 'setup' : sel.S.groupsAuto || 'manual';
    const MODES: [string, string, string][] = [
      ['setup', 'By tune', 'One group per tune, told apart by car data and typed setup values.'],
      ['file', 'By recording', 'One group per recording file.'],
      ['car', 'By car', 'One group per car.'],
      ['manual', 'Manual', 'Build the groups yourself: tick laps or add CSV files.'],
    ];
    if (mode === 'setup')
      add(
        '<details class="card"><summary>How are tunes told apart?</summary><p>Tunes are told apart by the car data the recorder saves with a recording: power, torque curve, weight, drive, gear ratios, final drive, nitrous and turbo, and from BLACKBOX 5 the Dyno sliders (suspension, steering, brake bias, grip, downforce, ECU, turbo) and the parts fitted. A change in any of them is a new tune. The Dyno slot is shown as a label only. Older recordings lack the sliders and may have no car data at all: then two tunes with the same engine and gearing look the same unless you type their values on Tuning (springs, shocks, sway bars, ride height).</p></details>',
      );
    add(
      '<div class="row"><span class="seg"><span class="dim">Groups</span>' +
        MODES.map(([k, t, tip]) => '<button data-auto="' + k + '" title="' + esc(tip) + '"' + (mode === k ? ' class="on"' : '') + '>' + t + '</button>').join('') +
        '</span><span class="dim">' + esc(mode === 'setup' ? 'One group per tune the recorder told apart.' : MODES.find((m) => m[0] === mode)[2]) + '</span></div>',
    );
    if (mode !== 'manual') {
      const byHand = '<button data-auto="manual" title="Keep these groups and change them by hand">Edit groups by hand</button>';
      const names = sel.S.groups.map((g) => '<span class="grpitem">' + esc(g.name) + ' <span class="dim">(' + g.keys.filter((k) => all.has(k)).length + ')</span></span>');
      add(
        names.length > FEW_GROUPS
          ? fold('groups-' + mode, names.length + ' groups', names, { cls: 'grplist', find: 'Find a group' }) + '<div class="row">' + byHand + '</div>'
          : '<div class="row">' + names.join(' <span class="dim">·</span> ') + byHand + '</div>',
      );
    } else {
      add('<div class="row"><button data-act="gadd">+ New group</button></div>');
      add(
        '<div class="grid">' +
          sel.S.groups
            .map((g) => {
              const n = g.keys.filter((k) => all.has(k)).length,
                other = g.keys.length - n;
              return (
                '<div class="card"><div class="row" style="margin-top:0"><input data-gname="' +
                g.id +
                '" value="' +
                esc(g.name) +
                '" aria-label="Group name" style="flex:1;min-width:0"><button data-gdel="' +
                g.id +
                '" title="Remove group">×</button></div>' +
                '<div class="row"><button class="primary" data-gfiles="' +
                g.id +
                '">Add CSV files to this group</button><button data-gclear="' +
                g.id +
                '">Empty</button></div>' +
                '<div style="max-height:200px;overflow:auto">' +
                sel.SEGS.map(
                  (s) =>
                    '<label style="display:block"><input type="checkbox" data-gkey="' +
                    g.id +
                    '" value="' +
                    esc(s.key) +
                    '"' +
                    (g.keys.includes(s.key) ? ' checked' : '') +
                    '> ' +
                    esc(label(s)) +
                    ' <span class="dim">' +
                    (s.complete ? fmtT(s.time) : 'incomplete') +
                    ' · ' +
                    esc(s.car) +
                    '</span></label>',
                ).join('') +
                '</div>' +
                '<span class="dim">' +
                n +
                ' selected' +
                (other ? ' (' + other + ' more on other routes or filtered out)' : '') +
                '</span></div>'
              );
            })
            .join('') +
          '</div>',
      );
    }
    if (!pair) {
      add(
        '<p class="card" style="margin-top:12px">Put at least one complete ' +
          (circuit() ? 'lap' : 'run') +
          ' of this route in two groups to see the comparison. Three or more in each gives a fair average.</p>',
      );
      return;
    }
    const [A, B] = pair;
    add('<div class="row"><button data-act="png-groups">Save verdict table as image</button></div>');
    add(
      '<div class="card"><b>Verdict</b><ul>' +
        groupVerdict(pair)
          .map((t) => '<li>' + esc(t) + '</li>')
          .join('') +
        '</ul></div>',
    );
    add(h3('Best and average, side by side') + htmlTable(groupStatTable(pair)));
    add(
      '<div class="row"><span><span class="sw" style="background:' +
        A.color +
        '"></span>' +
        esc(A.g.name) +
        '</span><span><span class="sw" style="background:' +
        B.color +
        '"></span>' +
        esc(B.g.name) +
        '</span><span class="seg" style="margin-left:auto"><span class="dim">Lines</span>' +
        [['best', 'Best'], ['avg', 'Average'], ['both', 'Both']]
          .map(([v, t]) => '<button data-gshow="' + v + '"' + (sel.S.gshow === v ? ' class="on"' : '') + '>' + t + '</button>')
          .join('') +
        '</span><span class="dim">' +
        (sel.S.gshow === 'both' ? 'solid: best, dashed: average' : sel.S.gshow === 'best' ? "each group's best" : "each group's average") +
        '</span></div>',
    );
    const l = sel.S.gshow === 'best' ? [A.best, B.best] : sel.S.gshow === 'both' ? [A.best, B.best, A.avg, B.avg] : [A.avg, B.avg];
    chart(
      'Speed (' + unit() + ')',
      series(l, (s) => s.kmh).map((q) => ({ ...q, f: (x) => spd(q.f(x)) })),
      260,
    );
    if (sel.S.gshow !== 'best')
      chart(
        'Time gap of the averages (s): above 0 means ' + B.g.name + ' is behind',
        [{ color: getTheme().fg, f: diffChannel(A.avg, B.avg) }],
        130,
        true,
      );
    if (sel.S.gshow !== 'avg')
      chart(
        'Time gap of the bests (s): above 0 means ' + B.g.name + ' is behind',
        [{ color: getTheme().fg, f: diffChannel(A.best, B.best) }],
        130,
        true,
      );
    const charts: [string, (segment: import('../model').Segment) => import('../model').Channel | null | undefined, number][] = [
      ['Throttle', (s) => s.c.throttle, 100],
      ['Brake', (s) => s.c.brake, 100],
      ['Steering', (s) => s.c.steer, 110],
      ['RPM', (s) => s.c.rpm, 120],
      ['Gear', (s) => s.c.gear, 90],
      ['Front tire side slip', (s) => s.slipF, 110],
      ['Rear tire side slip', (s) => s.slipR, 110],
    ];
    for (const [title, get, ht] of charts) chart(title, series(l, get), ht);
    viewState.onCursor = mapCard(() => ({ mode: 'diff', lap: A.best, other: B.best, fixed: true }), 'Which group is faster where (bests)');
    add(h3('Sections') + htmlTable(groupSectionTable(pair)));
    add(h3('Corners, average against average') + htmlTable(versusTable(A.avg, B.avg)));
    add(h3('Setup differences', 'Car data from the recorder plus the values you typed on Tuning.') + htmlTable(groupSetupTable(pair)));
  };
  return { view };
}
