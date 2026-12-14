// The Laps & sections tab: the lap table, the recordings behind it, the include
// chips, the section-by-section table and the map that shows where the sections are.
// The laps and the settings travel in as the `sel` struct.
import type { Sel } from '../contracts';

type CreateLapsDeps = {
  /** the laps and the settings (the section length) */
  sel: Sel;
  add: any;
  h: any;
  h3: any;
  esc: (v: any) => string;
  htmlTable: any;
  lapTimeTable: any;
  sectionTable: any;
  mapCard: any;
  label: any;
  fmtT: any;
  circuit: () => boolean;
};

export function createLaps(deps: CreateLapsDeps) {
  const { sel } = deps;
  const { add, h, h3, esc, htmlTable, lapTimeTable, sectionTable, mapCard } = deps;
  const { label, fmtT, circuit } = deps;

  const view = () => {
    add(
      h(
        circuit() ? 'Laps & sections' : 'Runs & sections',
        circuit()
          ? 'Laps are timed each time the car passes the point where the first recording started. Lap 1 includes the standing start. Untick a lap to leave it out of bests and averages.'
          : 'Untick a run to leave it out of bests and averages.',
      ),
    );
    add(htmlTable(lapTimeTable()));
    add(
      h3('Recordings', 'Rename or delete the files behind these times.') +
        '<div class="row">' +
        [...new Set(sel.SEGS.map((q) => q.run))]
          .map(
            (r: any) =>
              '<span class="card" style="padding:6px 8px;display:flex;gap:6px"><input data-name="' +
              r.id +
              '" value="' +
              esc(r.name) +
              '" size="14" aria-label="Recording name"><button data-del="' +
              r.id +
              '">Delete</button></span>',
          )
          .join('') +
        '</div>',
    );
    add(
      h3('Include or leave out') +
        '<div class="row">' +
        sel.SEGS.map(
          (s) =>
            '<label class="chip"><input type="checkbox" data-incl="' +
            esc(s.key) +
            '"' +
            (s.excluded ? '' : ' checked') +
            '><span class="sw" style="background:' +
            s.color +
            ';margin:0"></span>' +
            esc(label(s)) +
            ' ' +
            (s.complete ? fmtT(s.time) : '(incomplete)') +
            '</label>',
        ).join('') +
        '</div>',
    );
    add(
      h3(
        'Section by section',
        'Each section is ' + sel.S.section + ' m. Blue is the fastest there; redder means more time lost.',
      ) +
        '<div class="row"><button data-act="png-sections">Save as image</button><button data-act="csv-sections">Save as CSV</button></div>' +
        htmlTable(sectionTable()),
    );
    mapCard(() => ({ mode: 'sect' }), 'Where each section is');
  };
  return { view };
}
