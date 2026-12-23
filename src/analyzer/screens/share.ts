// Export & backup tab: the report, image, CSV and backup buttons plus the share
// card. The buttons only carry data-act values; the work is done by the handlers
// in ui/listeners.ts. The settings and the lap lists travel in as the `sel` struct.
import type { EscapeHtml, HtmlBuilder, LabelText, Seg, SegmentPick, Sel, TextBuilder, TunePair } from '../contracts';
import type { Segment } from '../model';

type CreateShareDeps = {
  /** the settings and the lap lists */
  sel: Sel;
  add: HtmlBuilder;
  h: TextBuilder;
  h3: TextBuilder;
  esc: EscapeHtml;
  fastest: SegmentPick;
  groupPair: () => TunePair | null;
  label: LabelText;
  circuit: () => boolean;
  shareCard: (segment: Seg) => HTMLCanvasElement;
};

export function createShare(deps: CreateShareDeps) {
  const { sel } = deps;
  const { add, h, h3, esc, fastest, groupPair, label, circuit, shareCard } = deps;
  const view = () => {
    const s = (fastest(sel.VALID) || sel.SEGS[0]) as Segment;
    const box = (t, d, b) =>
      '<div class="card"><b>' + t + '</b><p class="sub">' + d + '</p><div class="row">' + b + '</div></div>';
    const btn = (a: string, t: string, primary?: boolean | number) => '<button data-act="' + a + '"' + (primary ? ' class="primary"' : '') + '>' + t + '</button>';
    add(h('Export & backup', 'Everything here is made in your browser from what is loaded now.'));
    add(
      '<div class="row"><label>Image and PDF style <select id="pdfstyle"><option value="ug"' +
        (sel.S.pdf !== 'light' ? ' selected' : '') +
        '>Theme colours (dark)</option><option value="light"' +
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
          'A video of the laps shown racing each other, or a web page with the full replay (cameras, race order, dashboard) that anyone can open.',
          '<label title="Camera for the video">Video camera <select id="vcam">' +
            [['same', 'As on screen'], ['track', 'Whole track'], ['follow', 'Follow'], ['chase', 'Chase'], ['battle', 'Battle']]
              .map(([v, t]) => '<option value="' + v + '"' + (sel.S.vcam === v ? ' selected' : '') + '>' + t + '</option>')
              .join('') +
            '</select></label><label>Quality <select id="vq">' +
            [['720', '720p'], ['1080', '1080p']]
              .map(([v, t]) => '<option value="' + v + '"' + (sel.S.vq === v ? ' selected' : '') + '>' + t + '</option>')
              .join('') +
            '</select></label><label>Frame rate <select id="vfps">' +
            [30, 60].map((v) => '<option value="' + v + '"' + (+sel.S.vfps === v ? ' selected' : '') + '>' + v + ' fps</option>').join('') +
            '</select></label><label title="Slow down and zoom in at each key moment in the video"><input type="checkbox" id="vslow"' +
            (sel.S.vslow ? ' checked' : '') +
            '> Slow motion at key moments</label><label>Video speed <select id="vspeed">' +
            [0.25, 0.5, 0.75, 1, 1.5, 2, 4, 8]
              .map((v) => '<option value="' + v + '"' + (v === sel.S.vspeed ? ' selected' : '') + '>' + v + '×</option>')
              .join('') +
            '</select></label>' +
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
          'For other loggers',
          "The recordings of the laps shown, in the site's own session export columns (one file each).",
          btn('csv-site', 'Site format CSV'),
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
    const R = sel.SEGS.find((x) => x.key === sel.S.cardKey) || s;
    const cbox = add(
      h3('Share card', 'A picture of one ' + (circuit() ? 'lap' : 'run') + ' to post anywhere. It uses the image style picked above.') +
        '<div class="card sharecard"><div class="row" style="margin-top:0"><label>' +
        (circuit() ? 'Lap' : 'Run') +
        ' <select id="cardlap">' +
        sel.SEGS.map((x) => '<option value="' + esc(x.key) + '"' + (x === R ? ' selected' : '') + '>' + esc(label(x)) + '</option>').join('') +
        '</select></label><button class="primary" data-act="png-card">Download share card (PNG)</button>' +
        (typeof navigator !== 'undefined' && navigator.clipboard && typeof ClipboardItem !== 'undefined'
          ? '<button data-act="copy-card">Copy picture</button>'
          : '') +
        '</div><img class="cardimg" alt="Share card for ' + esc(label(R)) + '"></div>',
    );
    const img = cbox.querySelector<HTMLImageElement>('img');
    setTimeout(() => {
      if (!img || !img.isConnected) return;
      shareCard(R).toBlob((b) => {
        if (!b || !img.isConnected) return;
        const u = URL.createObjectURL(b);
        img.onload = () => URL.revokeObjectURL(u);
        img.src = u;
      }, 'image/png');
    }, 0);
  };
  return { view };
}
