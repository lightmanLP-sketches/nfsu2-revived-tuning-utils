// Tune vs tune: groups of recordings compared by their best and average.
// The only screen that writes S.groups (seeding the two default groups) and so calls keep().
// The settings and the laps travel in as the `sel` struct, the cursor hook as `viewState`.
import type { Sel, View } from '../contracts';

type CreateTuneDeps = {
  /** the settings (the groups) and the lap list */
  sel: Sel;
  /** the cursor hook the map installs */
  viewState: View;
  add: any;
  h: any;
  h3: any;
  esc: (v: any) => string;
  keep: () => void;
  label: any;
  fmtT: any;
  circuit: () => boolean;
  groupPair: any;
  groupVerdict: any;
  groupStatTable: any;
  unit: any;
  chart: any;
  series: any;
  spd: any;
  getTheme: () => any;
  diffChannel: any;
  mapCard: any;
  versusTable: any;
  groupSectionTable: any;
  groupSetupTable: any;
  htmlTable: any;
};

export function createTune(deps: CreateTuneDeps) {
  const { sel, viewState } = deps;
  const { add, h, h3, esc, keep, label, fmtT, circuit, groupPair, groupVerdict, groupStatTable, unit, chart, series, spd, getTheme, diffChannel, mapCard, versusTable, groupSectionTable, groupSetupTable, htmlTable } = deps;
  const view = () => {
    add(
      h(
        'Tune vs tune',
        'Put several recordings of one tune or car in group A and several of another in group B. Each group is boiled down to its BEST (fastest) and AVERAGE, then compared.',
      ),
    );
    if (!sel.S.groups.length) {
      sel.S.groups = [
        { id: 'g1', name: 'Tune A', keys: [] },
        { id: 'g2', name: 'Tune B', keys: [] },
      ];
      keep();
    }
    add(
      '<div class="row"><button data-act="gadd">+ New group</button><span class="dim">Or fill groups automatically:</span><button data-auto="car">One per car</button><button data-auto="setup">One per setup</button><button data-auto="file">One per recording</button></div>',
    );
    const pair = groupPair(),
      all = new Set(sel.SEGS.map((s) => s.key));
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
        '</span><span class="dim">solid: best, dashed: average</span></div>',
    );
    const l = [A.best, B.best, A.avg, B.avg];
    chart(
      'Speed (' + unit() + ')',
      series(l, (s) => s.kmh).map((q) => ({ ...q, f: (x) => spd(q.f(x)) })),
      260,
    );
    chart(
      'Time gap of the averages (s): above 0 means ' + B.g.name + ' is behind',
      [{ color: getTheme().fg, f: diffChannel(A.avg, B.avg) }],
      130,
      true,
    );
    chart('Time gap of the bests (s)', [{ color: getTheme().fg, f: diffChannel(A.best, B.best) }], 130, true);
    for (const [t, get, ht] of [
      ['Throttle', (s) => s.c.throttle, 100],
      ['Brake', (s) => s.c.brake, 100],
      ['Steering', (s) => s.c.steer, 110],
      ['RPM', (s) => s.c.rpm, 120],
      ['Gear', (s) => s.c.gear, 90],
      ['Front tyre side slip', (s) => s.slipF, 110],
      ['Rear tyre side slip', (s) => s.slipR, 110],
    ])
      chart(t, series(l, get), ht);
    viewState.onCursor = mapCard(() => ({ mode: 'diff', lap: A.best, other: B.best }), 'Which group is faster where (bests)');
    add(h3('Sections') + htmlTable(groupSectionTable(pair)));
    add(h3('Corners, average against average') + htmlTable(versusTable(A.avg, B.avg)));
    add(h3('Setup differences', 'Entered on the Setups & notes tab.') + htmlTable(groupSetupTable(pair)));
  };
  return { view };
}
