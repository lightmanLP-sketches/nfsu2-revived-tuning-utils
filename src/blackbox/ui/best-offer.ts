// A new best lap in a race: a small row on the recorder panel offers it as a
// saved file (Save, View in the analyzer, Not a real lap, ✕), in the telemetry
// format or the format chosen for lap times. "Not a real lap" deletes that best
// from the delta times as well (a glitch, such as a lobby left mid-lap). It never pops up over the race and never
// times out: it waits until you get to it. The last three unsaved bests are kept:
// the newest in full, the two before it as one short line each. A lap goes once it is
// saved; the save key (U by default, the recorder's ⚙ → Keys) saves the newest one.
import { CooperativeWork, blackboxV4JsonlAdapter, writeZipAsync } from '@nfsu2/common/telemetry/compat/index';
import { profiler } from '@nfsu2/common/diag/Profiler';
import type { BestLapOffer as BestLapEntry } from '../recorder/BestLapRecorder';
import { buildRecorderCsvAsync } from '../recorder/RecorderCsv';
import { buildRecorderTelemetryTakeAsync } from '../recorder/RecorderTelemetry';
import { RECORDER_FORMAT } from '../recorder/RecorderFields';
import { recorderSaveFormat } from './options';

type LapFormat = 'csv' | 'zip' | 'jsonl';

interface OfferState extends BestLapEntry {
  saving?: boolean;
  viewing?: boolean;
}

function lapClock(seconds: number): string {
  const centiseconds = Math.round(seconds * 100);
  return `${Math.floor(centiseconds / 6000)}:${((centiseconds % 6000) / 100).toFixed(2).padStart(5, '0')}`;
}

function clean(text: unknown): string {
  return String(text || '').replace(/[<>&"]/g, '');
}

function keyName(code: string): string {
  return code ? code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ') : '';
}

function isTyping(element: any): boolean {
  return Boolean(element) && (
    element.isContentEditable
    || element.tagName === 'TEXTAREA'
    || (element.tagName === 'INPUT' && !/^(checkbox|radio|range|button)$/.test(element.type))
  );
}

function extensionOf(format: LapFormat): string {
  return format;
}

export class BestLapOffer {
  private readonly panel: HTMLElement;
  private readonly best: any;
  private readonly common: any;
  private readonly row: HTMLElement;
  private readonly text: HTMLElement;
  private readonly saveButton: HTMLButtonElement;
  private readonly viewButton: HTMLButtonElement;
  private readonly older: HTMLElement;
  private readonly all: HTMLElement;

  constructor() {
    const panel = document.getElementById('nfsu2-blackbox') as HTMLElement | null;
    const best = window.SLPTuningUtils_NFSU2BestLap;
    if (!panel || !best || panel.querySelector('.bx-bestrow')) throw new Error('best-lap offer already mounted');
    this.panel = panel;
    this.best = best;
    this.common = window.SLPTuningUtils_NFSU2Common;

    const row = document.createElement('div');
    row.className = 'bx-bestrow';
    row.hidden = true;
    row.innerHTML = '<div class="bxb-text"></div><div class="bx-row bxb-buttons"><button type="button" class="bxb-save" tabindex="-1" title="Save this lap for the analyzer">Save</button><button type="button" class="bxb-view" tabindex="-1" title="Open this lap in the analyzer">View</button><button type="button" class="bxb-x" tabindex="-1" title="No thanks (the best stays in your delta times)">✕</button><button type="button" class="bxb-bad" tabindex="-1" title="Not a real lap (a glitch, a lobby left mid-lap…): delete this best from your delta times; your next fastest lap is the best again">Not a real lap</button></div><div class="bxb-older"></div><div class="bxb-all"><button type="button" class="bxb-clear" tabindex="-1" title="Close this pop-up: the waiting best laps are not saved (nothing you already saved is touched)">Clear popup</button></div>';
    const rows = panel.querySelectorAll('.bx-row');
    (rows.length ? rows[rows.length - 1] : panel.lastElementChild)!.after(row);
    row.addEventListener('mousedown', (event) => event.preventDefault());
    this.row = row;
    this.text = row.querySelector<HTMLElement>('.bxb-text')!;
    this.saveButton = row.querySelector<HTMLButtonElement>('.bxb-save')!;
    this.viewButton = row.querySelector<HTMLButtonElement>('.bxb-view')!;
    this.older = row.querySelector<HTMLElement>('.bxb-older')!;
    this.all = row.querySelector<HTMLElement>('.bxb-all')!;
    this.bindEvents();
  }

  private saveKey(): string {
    return this.common ? this.common.get('saveKey') : 'KeyU';
  }

  private find(id: number): OfferState | undefined {
    return this.best.list().find((entry: BestLapEntry) => entry.id === id);
  }

  private lapFormat(): LapFormat {
    const chosen = this.common ? this.common.get('bestFormat') : '';
    if (chosen === 'csv' || chosen === 'zip' || chosen === 'jsonl') return chosen;
    return recorderSaveFormat();
  }

  private fileExt(format: LapFormat): string {
    return extensionOf(format);
  }

  private fileName(entry: BestLapEntry, format: LapFormat): string {
    return entry.name + '.' + this.fileExt(format);
  }

  private autoSaveEnabled(): boolean {
    return Boolean(this.common && this.common.get('bestAuto') === true && this.common.get('bestCsv') !== false);
  }

  private autoSave(list: BestLapEntry[]): void {
    if (!this.autoSaveEnabled() || !window.SLPTuningUtils_NFSU2Rec) return;
    list.forEach((entry) => {
      if (!entry.take || entry.saved || entry.autoTried) return;
      entry.autoTried = true;
      void this.saveEntry(entry as OfferState, true);
    });
  }

  show(): void {
    const list = this.best.list() as OfferState[];
    this.autoSave(list);
    const newest = list[0];
    this.row.hidden = !newest;
    this.panel.classList.toggle('bx-has-best', Boolean(newest));
    if (newest) {
      const key = keyName(this.saveKey());
      const format = this.lapFormat();
      const where = `${newest.race ? clean(newest.race) : 'this race'}${newest.car ? ' · ' + clean(newest.car) : ''}`;
      const ask = newest.saved
        ? `saved ✓ ${clean(this.fileName(newest, format))}`
        : newest.take
          ? `save it for the analyzer?${key ? ` (${clean(key)})` : ''}`
          : 'its lap data was not caught (BLACKBOX started mid-lap)';
      this.text.innerHTML = `<b>★ New ${newest.standing ? 'standing-start best' : 'best'} ${lapClock(newest.time)}</b>${newest.gain < 0 ? ` <i>−${Math.abs(newest.gain).toFixed(2)}</i>` : ''}<span>${where} · ${ask}</span>`;
      this.saveButton.title = newest.saved ? 'Already saved to your downloads' : 'Save this lap for the analyzer' + (key ? ` (${key})` : '');
      this.saveButton.textContent = newest.saved ? 'Saved ✓' : newest.saving ? 'Saving…' : 'Save';
      this.saveButton.disabled = !newest.take || newest.saved || Boolean(newest.saving);
      this.viewButton.disabled = !newest.take;
      this.older.innerHTML = list.slice(1).map((entry) => `<div class="bxb-old" data-id="${entry.id}"><span title="An earlier best, not dismissed yet${entry.car ? ' · ' + clean(entry.car) : ''}">★ ${lapClock(entry.time)} <em>${entry.race ? clean(entry.race) : 'race'}${entry.car ? ' · ' + clean(entry.car) : ''}</em></span><button type="button" tabindex="-1" data-b="save" title="${entry.saved ? 'Already saved' : 'Save this lap for the analyzer'}"${entry.take && !entry.saved && !entry.saving ? '' : ' disabled'}>${entry.saved ? '✓' : 'Save'}</button><button type="button" tabindex="-1" data-b="view" title="Open this lap in the analyzer"${entry.take ? '' : ' disabled'}>View</button><button type="button" tabindex="-1" data-b="bad" title="Not a real lap: delete this best from your delta times">⚠</button><button type="button" tabindex="-1" data-b="x" title="No thanks (the best stays in your delta times)">✕</button></div>`).join('');
      this.all.hidden = list.length < 2;
    }
    this.panel.dispatchEvent(new CustomEvent('bx-refit'));
    window.SLPTuningUtils_NFSU2Rec?.refresh();
  }

  private async buildPayload(entry: OfferState, format: LapFormat): Promise<string | Uint8Array> {
    if (!entry.take) throw new Error('the lap was not recorded');
    const work = new CooperativeWork();
    if (format === 'csv') {
      const build = (): Promise<string> => buildRecorderCsvAsync(entry.take!, work);
      return __PROFILE__ ? profiler.timeAsync('save.csv', build) : build();
    }
    const buildTake = (): ReturnType<typeof buildRecorderTelemetryTakeAsync> => buildRecorderTelemetryTakeAsync(entry.take!, 'lap.csv', work);
    const take = await (__PROFILE__ ? profiler.timeAsync('save.prepare', buildTake) : buildTake());
    if (format === 'jsonl') {
      const build = (): Promise<string> => blackboxV4JsonlAdapter.writeAsync(take, 'jsonl', work);
      return __PROFILE__ ? profiler.timeAsync('save.jsonl', build) : build();
    }
    const build = (): Promise<Uint8Array> => writeZipAsync(take, RECORDER_FORMAT.version, work);
    return __PROFILE__ ? profiler.timeAsync('save.zip', build) : build();
  }

  private async saveEntry(entry: OfferState, auto: boolean): Promise<boolean> {
    if (!entry || !entry.take || entry.saved || entry.saving || !window.SLPTuningUtils_NFSU2Rec) return false;
    entry.saving = true;
    const startedAt = performance.now();
    try {
      const format = this.lapFormat();
      const payload = await this.buildPayload(entry, format);
      const deliver = (): void => window.SLPTuningUtils_NFSU2Rec!.deliver(format, payload, this.fileName(entry, format));
      if (__PROFILE__) profiler.time('save.deliver', deliver);
      else deliver();
      this.best.saved(entry.id);
      if (auto) {
        window.SLPTuningUtils_NFSU2Say?.('BEST LAP SAVED BY ITSELF · ' + this.fileName(entry, format).toUpperCase());
        this.show();
      } else {
        this.best.remove(entry.id);
        window.SLPTuningUtils_NFSU2Say?.('BEST LAP SAVED · ' + this.fileName(entry, format).toUpperCase());
      }
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      window.SLPTuningUtils_NFSU2Say?.('BEST LAP SAVE FAILED: ' + message.toUpperCase());
      return false;
    } finally {
      if (__PROFILE__) profiler.record('save.total', performance.now() - startedAt);
      entry.saving = false;
    }
  }

  private async viewEntry(entry: OfferState): Promise<void> {
    if (!entry || !entry.take || entry.viewing || !window.SLPTuningUtils_NFSU2Rec) return;
    entry.viewing = true;
    try {
      const csv = await buildRecorderCsvAsync(entry.take, new CooperativeWork());
      window.SLPTuningUtils_NFSU2Rec.view(csv, entry.name + '.csv');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      window.SLPTuningUtils_NFSU2Say?.('COULD NOT OPEN THE LAP: ' + message.toUpperCase());
    } finally {
      entry.viewing = false;
    }
  }

  private notReal(entry: BestLapEntry | undefined): void {
    if (!entry) return;
    if (!window.confirm(`Delete the best ${lapClock(entry.time)}${entry.race ? ' (' + entry.race + (entry.car ? ', ' + entry.car : '') + ')' : ''} from your delta times? Your next fastest lap there becomes the best again.`)) return;
    this.best.glitch(entry.id);
    window.SLPTuningUtils_NFSU2Say?.('BEST DELETED FROM THE DELTA TIMES');
    window.SLPTuningUtils_NFSU2Common?.refresh();
  }

  private bindEvents(): void {
    const row = this.row;
    this.best.on(() => this.show());
    window.addEventListener('nfsu2-blackbox-reload', () => this.show());
    this.saveButton.addEventListener('click', () => { void this.saveEntry(this.best.pending(), false); });
    row.querySelector('.bxb-view')!.addEventListener('click', () => { void this.viewEntry(this.best.pending()); });
    row.querySelector('.bxb-x')!.addEventListener('click', () => {
      const pending = this.best.pending();
      if (pending) this.best.remove(pending.id);
    });
    row.querySelector('.bxb-bad')!.addEventListener('click', () => this.notReal(this.best.pending()));
    row.querySelector('.bxb-clear')!.addEventListener('click', () => this.best.clear());

    window.addEventListener('keydown', (event) => {
      const key = this.saveKey();
      if (!key || event.code !== key || event.repeat || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
      if (isTyping(event.composedPath()[0])) return;
      const next = (this.best.list() as OfferState[]).find((entry) => entry.take && !entry.saved && !entry.saving);
      if (next) void this.saveEntry(next, false);
    });
    this.common?.on?.(() => this.show());
    this.older.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-b]');
      if (!button) return;
      const entry = this.find(Number(button.closest<HTMLElement>('.bxb-old')!.dataset.id));
      if (!entry) return;
      if (button.dataset.b === 'save') void this.saveEntry(entry, false);
      else if (button.dataset.b === 'view') void this.viewEntry(entry);
      else if (button.dataset.b === 'bad') this.notReal(entry);
      else this.best.remove(entry.id);
    });
  }
}

export function installBestOffer(): void {
  try { new BestLapOffer().show(); } catch (_) { /* already mounted or unavailable */ }
}
