// Export & share tab: texts to paste, reports, pictures, video, data files and the
// share card. The buttons only carry data-act values; the work is done by the handlers
// in ui/actions.ts. The settings and the lap lists travel in as the `sel` struct.
import type { EscapeHtml, HtmlBuilder, LabelText, Seg, SegmentPick, Sel, SelectedSegments, TextBuilder, TunePair } from '../contracts';
import type { Corner, Segment } from '../model';
import type { DynoCards } from '../features/dyno-cards';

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
  dynoCards: DynoCards;
  allCorners: () => Corner[];
  selected: SelectedSegments;
};

const count = (n: number, word: string): string => n + ' ' + word + (n === 1 ? '' : 's');
const button = (action: string, text: string, isPrimary = false): string =>
  '<button data-act="' + action + '"' + (isPrimary ? ' class="primary"' : '') + '>' + text + '</button>';
const box = (title: string, about: string, buttons: string): string =>
  '<div class="card"><b>' + title + '</b><p class="sub">' + about + '</p><div class="row">' + buttons + '</div></div>';
const options = (list: [string | number, string][], chosen: string | number): string =>
  list.map(([value, text]) => '<option value="' + value + '"' + (value === chosen ? ' selected' : '') + '>' + text + '</option>').join('');

export function createShare(deps: CreateShareDeps) {
  const { sel } = deps;
  const { add, h, h3, esc, fastest, groupPair, label, circuit, shareCard, dynoCards, allCorners, selected } = deps;

  const videoOptions = (): string =>
    '<label title="Camera for the video">Video camera <select id="vcam">' +
    options([['same', 'As on screen'], ['track', 'Whole track'], ['follow', 'Follow'], ['chase', 'Chase'], ['battle', 'Battle']], sel.S.vcam) +
    '</select></label><label>Quality <select id="vq">' + options([['720', '720p'], ['1080', '1080p']], sel.S.vq) +
    '</select></label><label>Frame rate <select id="vfps">' + options([[30, '30 fps'], [60, '60 fps']], Number(sel.S.vfps)) +
    '</select></label><label title="Slow down and zoom in at each key moment in the video"><input type="checkbox" id="vslow"' +
    (sel.S.vslow ? ' checked' : '') + '> Slow motion at key moments</label><label>Video speed <select id="vspeed">' +
    options([0.25, 0.5, 0.75, 1, 1.5, 2, 4, 8].map((speed): [number, string] => [speed, speed + '×']), sel.S.vspeed) + '</select></label>';

  const cardSection = (lap: Segment, word: string): void => {
    const canCopy = typeof navigator !== 'undefined' && navigator.clipboard && typeof ClipboardItem !== 'undefined';
    const section = add(
      h3('Share card', 'A picture of one ' + word + ' to post anywhere. It uses the image style picked above.') +
        '<div class="card sharecard"><div class="row" style="margin-top:0"><label>' + (circuit() ? 'Lap' : 'Run') + ' <select id="cardlap">' +
        sel.SEGS.map((s) => '<option value="' + esc(s.key) + '"' + (s === lap ? ' selected' : '') + '>' + esc(label(s)) + '</option>').join('') +
        '</select></label>' + button('png-card', 'Download share card (PNG)', true) + (canCopy ? button('copy-card', 'Copy picture') : '') +
        '</div><img class="cardimg" alt="Share card for ' + esc(label(lap)) + '"></div>',
    );
    const image = section.querySelector<HTMLImageElement>('img');
    setTimeout(() => {
      if (!image?.isConnected) return;
      shareCard(lap).toBlob((picture) => {
        if (!picture || !image.isConnected) return;
        const url = URL.createObjectURL(picture);
        image.onload = () => URL.revokeObjectURL(url);
        image.src = url;
      }, 'image/png');
    }, 0);
  };

  const view = () => {
    const word = circuit() ? 'lap' : 'run';
    const shown = count(selected().length, word) + ' shown';
    const best = (fastest(sel.VALID) || sel.SEGS[0]) as Segment;
    const cardLap = sel.SEGS.find((s) => s.key === sel.S.cardKey) || best;
    const dyno = dynoCards.offered(cardLap?.run);
    add(h('Export & share', 'Everything here is made in your browser from what is loaded now: nothing is uploaded.'));
    add(
      '<div class="row"><label>Image and PDF style <select id="pdfstyle">' +
        options([['ug', "The analyzer's theme"], ['light', 'Light (for printing)']], sel.S.pdf === 'light' ? 'light' : 'ug') + '</select></label></div>',
    );
    add(
      h3('Quick share', 'The fastest ways to show a session: a few lines of text, or a picture of one ' + word + ' (further down).') +
        '<div class="grid">' +
        box('Text to paste', 'A few plain lines for a chat or a forum: the best ' + word + ', typical and best possible, top speed, the race result and where the time is.',
          button('copy-summary', 'Copy session summary', true) + button('copy-board', 'Copy leaderboard')) +
        box('Interactive report (.html)', 'This whole app with your recordings inside. Whoever opens it gets every tab, chart, zoom and the replay, with nothing to install.',
          button('report', 'Download interactive report', true)) + '</div>',
    );
    add(
      h3('Reports', 'PDFs with selectable text, a clickable contents page and bookmarks; corner rows jump to their close-up. In Firefox or Adobe Reader the layers panel can hide single laps in the charts.') +
        '<div class="grid">' +
        box('Summary report', 'The big details: results, leaderboard, lap and section times, the track and snapshots of the run.',
          button('pdf-summary', 'PDF with links', true) + button('pngr-summary', 'PNG picture')) +
        box('Full analysis report', 'Every table, chart and map: the ' + shown + ' in the charts, and every loaded recording (' + sel.ALL.length + ').',
          button('pdf-full', 'PDF with links', true) + button('pngr-full', 'PNG pictures')) +
        box('Corner by corner', 'Each of the ' + count(allCorners().length, 'corner') + ' on its own: close-up map, speed through it and the numbers, for the ' + shown + '.',
          button('pdf-corners', 'PDF', true) + button('pngr-corners', 'PNG pictures') + button('csv-corners', 'CSV')) + '</div>',
    );
    add(
      h3('Pictures and video') + '<div class="grid">' +
        box('Images', 'PNG pictures to post.' + (dyno ? ' The Dyno card (experimental) is the one of ' + esc(dyno.car) + ', ' + esc(dyno.name) + '; every card on Tuning has its own buttons too.' : ''),
          button('png-board', 'Leaderboard') + button('png-sections', 'Section by section') + button('png-laps', 'Lap times') + button('png-card', 'Share card') +
            (groupPair() ? button('png-groups', 'Tune vs tune') : '') + (dyno ? button('png-dyno', 'Dyno card') + button('copy-dyno', 'Dyno card as text') : '')) +
        box('Ghost replay', 'A video of the ' + shown + ' racing each other, or a web page with the full replay (cameras, race order, dashboard) that anyone can open. A PDF cannot move: this can.',
          videoOptions() + button('video', 'Make video') + button('replay-html', 'Download replay page')) + '</div>',
    );
    add('<div id="videoout"></div>');
    if (cardLap) cardSection(cardLap, word);
    add(
      h3('Data files and backup') + '<div class="grid">' +
        box('Spreadsheets', 'CSV files for Sheets or Excel.',
          button('csv-board', 'Leaderboard') + button('csv-sections', 'Sections') + button('csv-laps', 'Lap times')) +
        box('For other loggers', "The recordings of the " + shown + ", in the site's built-in Telemetry recorder export columns (one file each).", button('csv-telemetry-recorder', 'Built-in site Telemetry recorder CSV')) +
        box('Backup and restore', 'One file with every recording (' + sel.ALL.length + '), with names, setups, notes and groups. Restore it here or in the offline copy.',
          button('backup', 'Save backup', true) + button('restore', 'Restore backup')) + '</div>',
    );
  };
  return { view };
}
