// Race results: the signed result sheets of online races, each paired with the
// recording of the same race when there is one, and the race story of every
// recording made in an online race.
import { dateLanguage } from '@nfsu2/common/i18n/Translator';
import type { CanvasFit, CanvasText, EscapeHtml, HtmlBuilder, Sel, TextBuilder } from '../contracts';
import type { Run, ThemePalette } from '../model';
import type { RaceSheetLibrary } from '../features/race-sheet-library';
import type { RaceSheet, RaceSheetRow } from '@nfsu2/common/telemetry/compat/index';
import type { SheetPair } from '../features/race-sheets';
import { ordinal, ownRow, sheetFinishedAt, sheetTime, winnerOf } from '../features/race-sheets';
import type { RaceStory } from '../features/race-story';
import { raceStoryOf } from '../features/race-story';

const STORIES_SHOWN = 6;
const AHEAD_COLOUR = '#ff9f1a';
const BEHIND_COLOUR = '#4f8cff';
const GAINED_COLOUR = '#4cc38a';
const LOST_COLOUR = '#e5604d';
const SHEET_SOURCE_NOTE =
  '<p class="dim small note">Race sheets come from nfsu2.xyz after an online race: F9 → Friends &amp; crews → Copy link or CSV. They hold the finishing order and total times only (no lap-by-lap data and no positions on the track), so where you gained or lost time comes from your own recordings.</p>';
const MATCH_NOTES: Record<SheetPair['matchedBy'], string> = {
  name: 'Your row is the one with your name, as the game had it in the race.',
  time: "Your row is the one whose total time is your recording's race time.",
  place: 'Your row is the one with your place and car.',
};

type ResultsDeps = {
  sel: Sel;
  sheets: RaceSheetLibrary;
  add: HtmlBuilder;
  h: TextBuilder;
  h3: TextBuilder;
  esc: EscapeHtml;
  card: (title?: string, key?: string) => HTMLCanvasElement;
  fit: CanvasFit;
  text: CanvasText;
  getTheme: () => ThemePalette;
};

const seconds = (ms: number): string => (Math.abs(ms) / 1000).toFixed(3) + ' s';
const hasFinished = (row: RaceSheetRow): boolean => row.status === 'finished' && row.totalMs > 0;

export class ResultsScreen {
  constructor(private readonly deps: ResultsDeps) {}

  view = (): void => {
    const { add, h, h3, sheets } = this.deps;
    add(
      h(
        'Race results',
        'The signed result sheets of your online races (nfsu2.xyz: F9 → Friends & crews → CSV or Copy link), and the race story of every recording made in an online race. Drop a sheet in with your recordings: when one of them is that race, it is paired, your row is marked and the race story of your recording is shown under it.',
      ),
    );
    const races = sheets.raceRuns();
    if (!sheets.hasResults()) {
      add('<div class="card dim">No race sheets yet. Drop a race sheet CSV or JSON in, like a recording.</div>');
      return;
    }
    const paired = new Set<Run>();
    for (const sheet of sheets.sheets) {
      add(this.sheetCard(sheet));
      const pair = sheets.pairOf(sheet);
      if (!pair) continue;
      paired.add(pair.run);
      this.addStory(pair.run, 'Race story: ' + this.titleOf(sheet, pair));
    }
    const rest = races.filter((run) => !paired.has(run));
    if (rest.length) {
      add(
        sheets.sheets.length
          ? h3(
              'Races without a result sheet',
              "Recordings made in an online race that no dropped sheet belongs to. Drop the race's sheet in to see the finishing order and times next to it.",
            )
          : '<div class="card dim">No race sheets yet: here is the race story of each race you recorded. Drop a race sheet CSV or JSON in, like a recording, to add the finishing order and times.</div>',
      );
      rest.slice(0, STORIES_SHOWN).forEach((run) => this.addStory(run, 'Race story: ' + run.car));
      const hidden = rest.length - STORIES_SHOWN;
      if (hidden > 0) add('<p class="dim small">' + hidden + (hidden > 1 ? ' older races are' : ' older race is') + ' not shown.</p>');
    }
    add(SHEET_SOURCE_NOTE);
  };

  /** Every sheet as cards, for the start page when no recording is loaded. */
  sheetsHtml(): string {
    return this.deps.sheets.sheets.map((sheet) => this.sheetCard(sheet)).join('') + SHEET_SOURCE_NOTE;
  }

  /** One line per race sheet of this route's recordings, for the Overview. */
  addOverviewLines(runs: Run[]): void {
    const { add, esc, sheets } = this.deps;
    for (const run of runs) {
      const found = sheets.sheetOf(run);
      if (!found) continue;
      const mine = found.sheet.results[found.pair.row];
      const winner = winnerOf(found.sheet);
      const result = !hasFinished(mine)
        ? mine.status.toUpperCase()
        : ordinal(mine.place) + ' of ' + found.sheet.results.length +
          (winner && winner !== mine ? ', ' + seconds(mine.totalMs - winner.totalMs) + ' behind ' + esc(winner.name) : ', winner');
      add(
        '<div class="card row sheetline"><span><b>Race sheet</b> · ' + esc(run.name) + ': ' + result +
          '</span><button data-gotab="results">Race results</button></div>',
      );
    }
  }

  private titleOf(sheet: RaceSheet, pair: SheetPair | null): string {
    let name: unknown;
    const raceName = pair?.run.c.race_name;
    if (raceName) for (let i = 0; i < raceName.length; i++) {
      if (raceName[i] !== null && raceName[i] !== '') { name = raceName[i]; break; }
    }
    return (
      String(name || 'Track ' + (sheet.track || '?')) +
      (sheet.mode ? ' · ' + sheet.mode : '') +
      (sheet.laps ? ' · ' + sheet.laps + ' lap' + (sheet.laps > 1 ? 's' : '') : '')
    );
  }

  private sheetCard(sheet: RaceSheet): string {
    const { esc, sel, sheets } = this.deps;
    const pair = sheets.pairOf(sheet);
    const mine = ownRow(sheet, pair, sel.S.driverName);
    const finishedAt = sheetFinishedAt(sheet);
    const when = finishedAt === null
      ? ''
      : new Date(finishedAt).toLocaleString(dateLanguage(), { dateStyle: 'medium', timeStyle: 'short' });
    const signature = sheet.sig
      ? '<span class="pill" title="Sealed and signed by nfsu2.xyz (' + esc(sheet.sig.alg) + ', key ' + esc(sheet.sig.keyId) +
        "). The signature can be checked online against the site's key; it is not checked here.\">✓ Signed sheet</span>"
      : '';
    return (
      '<div class="card sheet"><div class="row sheethead"><div><b>' + esc(this.titleOf(sheet, pair)) + '</b> <span class="dim">' +
      esc([when, sheet.source].filter(Boolean).join(' · ')) + '</span></div><div class="row">' + signature +
      (pair
        ? '<button data-sheetopen="' + esc(pair.run.id) + '" title="This race in your own recording: laps, sections, corners">Open my recording</button>'
        : '') +
      '<button data-sheetdel="' + esc(sheet.sheetId) + '" title="Remove this sheet from the analyzer">Remove</button></div></div>' +
      this.summaryOf(sheet, pair, mine) + this.tableOf(sheet, mine) + '</div>'
    );
  }

  private summaryOf(sheet: RaceSheet, pair: SheetPair | null, mine: number): string {
    if (mine < 0)
      return '<p class="dim">' + (this.deps.sel.S.driverName
        ? 'No row with your name, and no recording of this race.'
        : 'Load your recording of this race, or put your name in Settings, to see where you stand.') + '</p>';
    const row = sheet.results[mine];
    const winner = winnerOf(sheet);
    const result = !hasFinished(row)
      ? 'You did not finish (' + row.status.toUpperCase() + ').'
      : 'You finished <b>' + ordinal(row.place) + ' of ' + sheet.results.length + '</b>' +
        (winner && row !== winner ? ', ' + seconds(row.totalMs - winner.totalMs) + ' behind the winner.' : ', and won.');
    const how = pair ? MATCH_NOTES[pair.matchedBy] : 'Your row is the one with your name (Settings).';
    return '<p>' + result + ' <span class="dim">' + how + '</span></p>';
  }

  private tableOf(sheet: RaceSheet, mine: number): string {
    const { esc } = this.deps;
    const winner = winnerOf(sheet);
    const me = mine >= 0 && hasFinished(sheet.results[mine]) ? sheet.results[mine] : null;
    const columns: [string, (row: RaceSheetRow, isMe: boolean) => string][] = [
      ['Place', (row) => (hasFinished(row) ? String(row.place) : row.status.toUpperCase())],
      ['Driver', (row, isMe) => esc(row.name) + (isMe ? ' <b class="acc">◀ you</b>' : '')],
      ['Car', (row) => esc(row.car)],
      ['Total', (row) => sheetTime(hasFinished(row) ? row.totalMs : 0)],
      ['Gap', (row) => (!hasFinished(row) ? '' : winner && row !== winner ? '+' + seconds(row.totalMs - winner.totalMs) : '–')],
    ];
    if (me)
      columns.push(['Vs you', (row, isMe) =>
        isMe || !hasFinished(row) ? '' : seconds(row.totalMs - me.totalMs) + (row.totalMs < me.totalMs ? ' ahead' : ' behind')]);
    if (sheet.results.some((row) => row.bestLapMs > 0)) columns.push(['Best lap', (row) => sheetTime(row.bestLapMs)]);
    if (sheet.results.some((row) => row.points)) columns.push(['Points', (row) => String(row.points || '')]);
    const body = sheet.results
      .map((row, i) =>
        '<tr' + (i === mine ? ' class="me"' : '') + '>' +
        columns.map(([, cell]) => '<td>' + cell(row, i === mine) + '</td>').join('') + '</tr>')
      .join('');
    return '<div class="tw"><table class="sheettable"><tr>' + columns.map(([name]) => '<th>' + name + '</th>').join('') + '</tr>' + body + '</table></div>';
  }

  private addStory(run: Run, title: string): void {
    const story = raceStoryOf(run);
    if (!story) return;
    const { add, h3, esc, card } = this.deps;
    const gained = story.changes.filter((change) => change.to < change.from).length;
    const lost = story.changes.length - gained;
    add(
      h3(
        title,
        'Your place and the gaps to the cars around you, as the game reported them through the race. ▲ a place gained, ▼ a place lost; the dotted lines are the laps.',
      ) +
        '<p class="dim">' + esc(run.name) + (story.finish ? ' · finished ' + ordinal(story.finish) : '') +
        ' · ' + gained + (gained === 1 ? ' place' : ' places') + ' gained, ' + lost + ' lost</p>',
    );
    this.drawStory(card('Place, and the gap to the car ahead (orange) and behind (blue), in seconds'), story);
  }

  private drawStory(canvas: HTMLCanvasElement, story: RaceStory): void {
    const { fit, text, getTheme } = this.deps;
    const theme = getTheme();
    const height = 250;
    const [g, width] = fit(canvas, height);
    const left = 46;
    const right = width - 8;
    const places = { top: 8, height: 70 };
    const gaps = { top: 100, height: height - 124 };
    const { points } = story;
    const start = points[0].time;
    const span = points[points.length - 1].time - start || 1;
    const x = (time: number): number => left + ((right - left) * (time - start)) / span;
    const placeY = (place: number): number => places.top + 4 + ((places.height - 8) * (place - 1)) / Math.max(1, story.lastPlace - 1);
    const line = (x0: number, y0: number, x1: number, y1: number): void => {
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
    };

    g.strokeStyle = theme.line;
    g.lineWidth = 1;
    const labelEvery = story.lastPlace > 8 ? 2 : 1;
    for (let place = 1; place <= story.lastPlace; place += labelEvery) {
      line(left, placeY(place), right, placeY(place));
      text(g, 'P' + place, left - 6, placeY(place) + 4, 11, theme.dim, 400, 'right');
    }
    g.strokeStyle = theme.accent;
    g.lineWidth = 2.5;
    g.beginPath();
    let previous: number | null = null;
    for (const { time, place } of points) {
      if (place === null) continue;
      if (previous === null) g.moveTo(x(time), placeY(place));
      else {
        g.lineTo(x(time), placeY(previous));
        g.lineTo(x(time), placeY(place));
      }
      previous = place;
    }
    g.stroke();
    for (const { time, from, to } of story.changes) {
      const gained = to < from;
      text(g, gained ? '▲' : '▼', x(time), placeY(to) + (gained ? -7 : 15), 12, gained ? GAINED_COLOUR : LOST_COLOUR, 700, 'center');
    }

    const largest = Math.max(1, ...points.map((point) => Math.max(point.gapAhead ?? 0, point.gapBehind ?? 0)));
    const gapY = (gap: number): number => gaps.top + gaps.height * (1 - gap / largest);
    g.strokeStyle = theme.line;
    g.lineWidth = 1;
    for (const share of [0, 0.5, 1]) {
      const gap = largest * share;
      line(left, gapY(gap), right, gapY(gap));
      text(g, gap.toFixed(gap < 10 ? 1 : 0) + ' s', left - 6, gapY(gap) + 4, 11, theme.dim, 400, 'right');
    }
    g.lineWidth = 1.8;
    for (const [side, colour] of [['gapAhead', AHEAD_COLOUR], ['gapBehind', BEHIND_COLOUR]] as const) {
      g.strokeStyle = colour;
      g.beginPath();
      let isDrawing = false;
      for (const point of points) {
        const gap = point[side];
        if (gap === null || gap < 0) {
          isDrawing = false;
          continue;
        }
        if (isDrawing) g.lineTo(x(point.time), gapY(gap));
        else g.moveTo(x(point.time), gapY(gap));
        isDrawing = true;
      }
      g.stroke();
    }

    g.setLineDash([3, 4]);
    g.strokeStyle = theme.dim;
    g.lineWidth = 1;
    for (const { time, lap } of story.laps) {
      line(x(time), places.top, x(time), gaps.top + gaps.height);
      text(g, 'lap ' + lap, x(time) + 3, gaps.top - 6, 10, theme.dim);
    }
    g.setLineDash([]);
    for (let tick = 0; tick <= 4; tick++) {
      const elapsed = (span * tick) / 4;
      const clock = Math.floor(elapsed / 60) + ':' + String(Math.floor(elapsed % 60)).padStart(2, '0');
      text(g, clock, x(start + elapsed), height - 6, 11, theme.dim, 400, tick === 0 ? 'left' : tick === 4 ? 'right' : 'center');
    }
  }
}
