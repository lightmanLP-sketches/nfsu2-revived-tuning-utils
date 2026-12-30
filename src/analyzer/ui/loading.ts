// Taking files in: sorting them by their stamp, unpacking backups, parsing each
// take into a run and then working out laps and routes for the whole library.
// State that only this flow owns (the group awaited by the next load) lives here;
// everything it touches in the app comes in through the deps below, and the runs,
// laps and current route it feeds arrive as the `sel` struct.
import type { Sel } from '../contracts';
import { CooperativeWork } from '@nfsu2/common/async/CooperativeWork';
import type { JobOptions } from './busy';
import type { Run, StoredRun, TrimRange } from '../model';
import { SaveError, isSaveFile } from '../game-save';
import type { TelemetryTake } from '@nfsu2/common/telemetry/compat/format/schema/TelemetrySchema';
import type { SaveShelf } from '../features/save-shelf';
import type { RaceSheetLibrary } from '../features/race-sheet-library';
import { isInfoColumn } from '../feed-columns';
import { isRaceSheet, numberText, readRaceSheets, readZipIfCompressed, telemetryRecorderCsvAdapter } from '@nfsu2/common/telemetry/compat/index';

export interface LoadFile {
  name: string;
  text?: () => Promise<string>;
  /** live canonical take, already converted from the recorder without CSV */
  take?: () => Promise<TelemetryTake>;
  arrayBuffer?: () => Promise<ArrayBuffer>;
  slice?: (start?: number, end?: number) => Blob;
}

type CreateLoadingDeps = {
  torn: () => boolean;
  /** the loaded runs, the derived laps, the settings and the current route/car */
  sel: Sel;
  /** read one take into a run, in slices, pausing between them */
  makeRun: (rec: StoredRun, pause: () => Promise<void>, take?: TelemetryTake) => Promise<Run>;
  /** hand the thread back between slices */
  breathe: () => Promise<void>;
  saveRun: (run: Run) => Promise<unknown> | unknown;
  job: (text: string, options?: JobOptions) => void;
  painted: () => Promise<void>;
  unzipText: (file: File) => Promise<string>;
  fromBackup: (txt: string) => StoredRun[];
  refresh: (reset?: boolean) => void;
  render: () => void;
  /** works out, in slices, what the drawing after a load needs */
  prepareScreen: () => Promise<void>;
  msg: (t: string) => void;
  keep: () => void;
  sheets: RaceSheetLibrary;
  shelf: SaveShelf;
  /** show Tuning after a game save came in */
  openTuning: () => void;
  /** show Race results after new sheets came in */
  openResults: () => void;
  /** the runs of the batch just taken in, for the default route choice */
  preferRouteOfRuns: (ids: readonly string[]) => void;
};

/**
 * A take out of a compressed file as its saved text will give it back: car facts are rounded there,
 * and tunes are told apart by them, so before and after a reload they have to be the same numbers.
 */
function asSaved(take: TelemetryTake): TelemetryTake {
  const columns = Object.entries(take.columns).map(([name, column]): [string, TelemetryTake['columns'][string]] =>
    [name, isInfoColumn(name) ? Array.from(column, (cell) => (typeof cell === 'number' ? Number(numberText(cell)) : cell)) : column]);
  return { ...take, n: take.n, columns: Object.fromEntries(columns) };
}

/** Imports recordings/backups and turns them into runs in the session library. */
const HINT_AFTER_MS = 1800;

export class RecordingLoader {
  private pendingGroup: string | null = null;
  /** the files taken in before these: one load at a time, as the page stays usable meanwhile */
  private before: Promise<void> = Promise.resolve();

  constructor(private readonly deps: CreateLoadingDeps) {}

  setPendingGroup(group: string | null): void {
    this.pendingGroup = group;
  }

  load(files: LoadFile[]): Promise<void> {
    const group = this.pendingGroup;
    this.pendingGroup = null;
    const loaded = this.before.then(() => this.loadNow(files, group));
    this.before = loaded.catch(() => undefined);
    return loaded;
  }

  private async loadNow(files: LoadFile[], group: string | null): Promise<void> {
    const { sel, torn, makeRun, breathe, saveRun, job, painted, unzipText, fromBackup, refresh, render, msg, keep } =
      this.deps;
    const errors: string[] = [];
    const added: Run[] = [];
    const touched: Run[] = [];
    let isStopped = false;
    const when = (f: LoadFile): string => f.name.match(/\d{4}-\d\d-\d\d_[\d-]+/)?.[0] || '0 ' + f.name;
    const ordered = [...files].sort((a, b) => when(a).localeCompare(when(b)));
    // torn is set by teardown when the host removes this analyzer. Any await
    // below can straddle that, so each one checks before doing more work: a
    // closed View must not keep parsing a take or drawing a screen behind the game.
    const take = async (rec: StoredRun, live?: TelemetryTake, isSaved = !live): Promise<boolean> => {
      if (torn()) return false;
      const dup = rec.text ? sel.ALL.find((r) => r.text === rec.text) : null;
      if (dup) {
        touched.push(dup);
        return false;
      }
      const r = await makeRun(rec, breathe, live);
      if (torn()) return false;
      // the text is all that is needed from here on; the take would keep its memory
      if (isSaved) r.sourceTake = undefined;
      while (sel.ALL.some((q) => q.id === r.id)) r.id += 'b';
      sel.ALL.push(r);
      added.push(r);
      touched.push(r);
      // A live View take stays in memory only: it has no CSV text to restore.
      if (isSaved) await saveRun(r);
      return true;
    };
    const labelOf = (fileName: string): string => {
      const st = fileName.match(/(\d{4})-(\d\d)-(\d\d)_(\d\d)-(\d\d)/);
      const plain = fileName.replace(/\.(csv|jsonl|zip)$/i, '').replace(/^[0-9a-f]{8}-/, '');
      return st ? st[3] + '/' + st[2] + ' ' + st[4] + ':' + st[5] : plain;
    };
    let n = 0;
    let sheetFiles = 0;
    let sheetsNew = 0;
    const saves: string[] = [];
    for (const f of ordered) {
      if (torn()) return;
      if (isStopped) break;
      job('Loading ' + ++n + ' of ' + files.length + '…', { stop: files.length > 1 ? () => (isStopped = true) : undefined });
      await painted();
      if (torn()) return;
      try {
        if (f.take) {
          const live = await f.take();
          if (torn()) return;
          await take({
            id: Date.now() + '-' + String(n).padStart(3, '0'),
            name: labelOf(f.name),
            text: '',
          }, live);
          continue;
        }
        const save = await this.takeSave(f);
        if (torn()) return;
        if (save) {
          saves.push(...save);
          continue;
        }
        let txt = '';
        let compressedTake: TelemetryTake | undefined;
        if (/\.zip$/i.test(f.name)) {
          const bytes = f.arrayBuffer ? await f.arrayBuffer() : await (f as File).arrayBuffer();
          const takeFromZip = await readZipIfCompressed(bytes);
          if (takeFromZip) {
            txt = await telemetryRecorderCsvAdapter.writeAsync(takeFromZip, 'csv', new CooperativeWork());
            compressedTake = asSaved(takeFromZip);
          } else {
            txt = await unzipText(f as File);
          }
        } else {
          txt = f.text ? await f.text() : '';
        }
        if (torn()) return;
        if (!compressedTake && isRaceSheet(txt)) {
          sheetsNew += this.takeSheet(f.name, txt);
          sheetFiles++;
          continue;
        }
        if (!compressedTake && /\.(json|zip)$/i.test(f.name)) {
          for (const rec of fromBackup(txt)) {
            if (torn()) return;
            await take(rec);
          }
          continue;
        }
        if (
          !(await take({
            id: Date.now() + '-' + String(n).padStart(3, '0'),
            name: labelOf(f.name),
            text: txt,
          }, compressedTake, true)) &&
          !group
        )
          errors.push(f.name + ' is already loaded');
      } catch (error) {
        const e = error as { message?: string };
        errors.push(e.message || String(error));
      }
    }
    if (torn()) return;
    sel.ALL.sort((a, b) => (a.id < b.id ? -1 : 1));
    if (touched.length) {
      if (!group) {
        this.deps.preferRouteOfRuns(touched.map((run) => run.id));
        sel.routeId = null;
        sel.carSel = 'all';
      } else sel.carSel = 'all';
      refresh(true);
      if (group) {
        const ids = new Set(touched.map((r) => r.id));
        if (!sel.SEGS.some((s) => ids.has(s.run.id))) {
          sel.routeId = null;
          refresh(true);
        }
        const G = sel.S.groups.find((x) => x.id === group),
          keys = sel.SEGS
            .filter((s) => ids.has(s.run.id) && s.complete)
            .map((s) => s.key);
        if (G) {
          G.keys = [...new Set([...G.keys, ...keys])];
          keep();
          if (!keys.length) errors.push('Those files have no complete lap or run on this route');
        }
      }
      const short = touched.filter((r) => r.d[r.n - 1] < 200);
      if (short.length) errors.push(short.map((r) => r.name).join(', ') + ': under 200 m, too short to analyze');
    }
    if (n < files.length) errors.push('Stopped after ' + n + ' of ' + files.length + ' files');
    job('Working out laps and routes…', { block: true });
    await painted();
    if (!torn()) await this.deps.prepareScreen();
    if (torn()) {
      job('');
      return;
    }
    if (sheetsNew && sel.SEGS.length) this.deps.openResults();
    if (saves.length) this.deps.openTuning();
    try {
      render();
    } finally {
      job('');
    }
    const news = [
      ...errors,
      added.length ? 'Added ' + added.length + ' recording' + (added.length > 1 ? 's' : '') : '',
      sheetsNew ? 'Added ' + sheetsNew + ' race sheet' + (sheetsNew > 1 ? 's' : '') + ' (see Race results)' : '',
      saves.length ? 'Loaded the save ' + saves.join(', ') + ' (see Tuning)' : '',
      sheetFiles && !sheetsNew ? 'That race sheet is already here' : '',
    ].filter(Boolean);
    if (news.length) msg(news.join('. ') + '.');
    this.tellOfTracks();
  }

  /** Said once: recordings of several tracks are kept apart, and where to switch. */
  private tellOfTracks(): void {
    const { sel, keep, msg } = this.deps;
    if (sel.ROUTES.length < 2 || sel.S.tracksHint) return;
    sel.S.tracksHint = 1;
    keep();
    setTimeout(() => msg(sel.ROUTES.length + ' tracks loaded: each one is kept on its own. Switch between them with Route in the top bar.'), HINT_AFTER_MS);
  }

  /** Takes a game save in and answers its profiles; null for any other file. */
  private async takeSave(file: LoadFile): Promise<string[] | null> {
    // a save is a zip, or the game's own file without an ending
    if (!file.arrayBuffer || !(/\.zip$/i.test(file.name) || !/\.\w+$/.test(file.name))) return null;
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!isSaveFile(bytes)) return null;
    try {
      return this.deps.shelf.add(bytes);
    } catch (error) {
      throw error instanceof SaveError ? new Error(file.name + ': ' + error.message.replace(/\.$/, '')) : error;
    }
  }

  /** Reads one race sheet file; answers how many sheets were new. */
  private takeSheet(name: string, text: string): number {
    let sheets;
    try {
      sheets = readRaceSheets(text);
    } catch {
      throw new Error(name + ' looks like a race sheet but could not be read');
    }
    return this.deps.sheets.add(sheets);
  }
}
