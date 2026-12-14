// Setups & notes tab: a card per recording for its name, setup values and notes,
// plus the setup history table. The values it writes are picked up by the
// change handler in app.ts through data-name / data-setup / data-notes.
export function createSetups(deps) {
  const { getSEGS, add, h, h3, esc, fastest, fmtT, SETUP, htmlTable, setupHistory } = deps;
  const view = () => {
    const runs = [...new Set<any>(getSEGS().map((s) => s.run))];
    add(
      h(
        'Setups & notes',
        'Type in what you changed for each recording. It is saved automatically and used by the history below and by Tune vs tune.',
      ),
    );
    for (const r of runs) {
      const laps = getSEGS().filter((q) => q.run === r),
        best = fastest(laps.filter((q) => q.complete && !q.excluded));
      add(
        '<div class="card" style="margin-top:10px"><div class="row" style="margin-top:0"><input data-name="' +
          r.id +
          '" value="' +
          esc(r.name) +
          '" aria-label="Recording name" style="font-weight:600"><span class="dim">' +
          esc(r.car) +
          ' · ' +
          (best ? 'best ' + fmtT(best.time) : 'nothing complete') +
          '</span><span style="margin-left:auto"></span><button data-copy="' +
          r.id +
          '" title="Copy this setup to all recordings that have none">Copy to empty</button><button data-del="' +
          r.id +
          '">Delete</button></div>' +
          '<div class="setup">' +
          SETUP.map(
            (k) =>
              '<label>' +
              k +
              '<input data-setup="' +
              r.id +
              '" data-k="' +
              k +
              '" value="' +
              esc(r.setup[k] || '') +
              '" inputmode="decimal"></label>',
          ).join('') +
          '</div><input data-notes="' +
          r.id +
          '" value="' +
          esc(r.notes) +
          '" placeholder="Notes: what you changed, how it felt" aria-label="Notes" style="width:100%"></div>',
      );
    }
    add(h3('Setup history', 'Every setup tried, fastest typical time first.') + htmlTable(setupHistory()));
  };
  return { view };
}
