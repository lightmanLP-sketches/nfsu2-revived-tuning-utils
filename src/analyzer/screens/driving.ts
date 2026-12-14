// The Driving tab: what the technique numbers say, every lap in one table, the
// shift points and the nitrous bursts. The lap list travels in as the `sel` struct.
import type { Sel } from '../contracts';

type CreateDrivingDeps = {
  /** the lap list */
  sel: Sel;
  add: any;
  h: any;
  h3: any;
  esc: (v: any) => string;
  htmlTable: any;
  techTable: any;
  shiftTable: any;
  nosTable: any;
  selected: () => any[];
  tips: () => any;
  circuit: () => boolean;
};

export function createDriving(deps: CreateDrivingDeps) {
  const { sel } = deps;
  const { add, h, h3, esc, htmlTable, techTable, shiftTable, nosTable } = deps;
  const { selected, tips, circuit } = deps;

  const view = () => {
    const shown = selected(),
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
    add(h3('All of them') + htmlTable(techTable(sel.SEGS)));
    add(h3('Shift points', 'Typical engine speed when you shifted up.') + htmlTable(shiftTable(shown)));
    const nos = nosTable(shown, true);
    if (nos.rows.length)
      add(
        h3('Nitrous use', 'Every burst on the laps shown. The Charts & map tab draws them on the track.') +
          htmlTable(nos),
      );
  };
  return { view };
}
