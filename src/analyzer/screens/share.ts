// Export & backup tab: the report, image, CSV and backup buttons plus the share
// card. The buttons only carry data-act values; the work is done by the handlers
// in ui/listeners.ts. The settings and the lap lists travel in as the `sel` struct.
import type { Sel } from '../contracts';

type CreateShareDeps = {
  /** the settings and the lap lists */
  sel: Sel;
  add: any;
  h: any;
  h3: any;
  esc: (v: any) => string;
  fastest: any;
  groupPair: any;
  label: any;
  shareCard: (s: any) => any;
};

export function createShare(deps: CreateShareDeps) {
  const { sel } = deps;
  const { add, h, h3, esc, fastest, groupPair, label, shareCard } = deps;
  const view = () => {
    const s = fastest(sel.VALID) || sel.SEGS[0];
    const box = (t, d, b) =>
      '<div class="card"><b>' + t + '</b><p class="sub">' + d + '</p><div class="row">' + b + '</div></div>';
    const btn = (a, t, p?: any) => '<button data-act="' + a + '"' + (p ? ' class="primary"' : '') + '>' + t + '</button>';
    add(h('Export & backup', 'Everything here is made in your browser from what is loaded now.'));
    add(
      '<div class="row"><label>Image and PDF style <select id="pdfstyle"><option value="dark"' +
        (sel.S.pdf !== 'light' ? ' selected' : '') +
        '>Dark</option><option value="light"' +
        (sel.S.pdf === 'light' ? ' selected' : '') +
        '>Light (for printing)</option></select></label></div>',
    );
    add(
      '<div class="grid">' +
        box(
          'Summary report',
          'The big details: results, leaderboard, lap and section times, the track and snapshots of the run.',
          btn('pdf-summary', 'PDF with links', 1) + btn('pngr-summary', 'PNG picture'),
        ) +
        box(
          'Full analysis report',
          'Every table, chart and map, for the laps shown in charts and all loaded recordings.',
          btn('pdf-full', 'PDF with links', 1) + btn('pngr-full', 'PNG pictures'),
        ) +
        box(
          'Interactive report (.html)',
          'This whole app with your recordings inside. Whoever opens it gets every tab, chart, zoom and the replay, with nothing to install.',
          btn('report', 'Download interactive report', 1),
        ) +
        box(
          'Images',
          'PNG pictures to post.',
          btn('png-board', 'Leaderboard') +
            btn('png-sections', 'Section by section') +
            btn('png-laps', 'Lap times') +
            btn('png-card', 'Share card') +
            (groupPair() ? btn('png-groups', 'Tune vs tune') : ''),
        ) +
        box(
          'Ghost replay',
          'A video of the selected laps racing each other, or a small web page anyone can open and scrub through.',
          '<label>Video speed <select id="vspeed2"><option value="1">1× (real time)</option><option value="2" selected>2×</option><option value="4">4×</option></select></label>' +
            btn('video', 'Make video') +
            btn('replay-html', 'Download replay page'),
        ) +
        box(
          'Corner by corner',
          'Every corner on its own: close-up map, speed through it and the numbers, for the laps shown.',
          btn('pdf-corners', 'PDF', 1) + btn('pngr-corners', 'PNG pictures') + btn('csv-corners', 'CSV'),
        ) +
        box(
          'Spreadsheets',
          'CSV files for Sheets or Excel.',
          btn('csv-board', 'Leaderboard') + btn('csv-sections', 'Sections') + btn('csv-laps', 'Lap times'),
        ) +
        box(
          'Other loggers',
          "The runs shown in the charts, written in the site's snake_case CSV, the columns the lap recorder file is a subset of.",
          btn('csv-compat', 'CSV'),
        ) +
        box(
          'Backup and restore',
          'One file with every recording, name, setup, note and group. Restore it here or in the offline copy.',
          btn('backup', 'Save backup') + btn('restore', 'Restore backup'),
        ) +
        '</div>',
    );
    add('<div id="videoout"></div>');
    add(
      '<p class="dim">The PDFs have selectable text, a clickable contents page and bookmarks; corner rows jump to their close-up. In Firefox or Adobe Reader the layers panel can hide single laps in the charts. A PDF cannot animate: use the interactive report or the replay for that.</p>',
    );
    add(h3('Share card') + '<img class="cardimg" alt="Share card for ' + esc(label(s)) + '">').querySelector(
      'img',
    ).src = shareCard(s).toDataURL('image/png');
  };
  return { view };
}
