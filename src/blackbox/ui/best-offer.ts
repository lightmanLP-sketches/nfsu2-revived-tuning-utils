// A new best lap in a race: a small row on the recorder panel offers it as a CSV
// (Save CSV, View in the analyzer, Not a real lap, ✕). "Not a real lap" deletes that best
// from the delta times as well (a glitch, such as a lobby left mid-lap). It never pops up over the race and never
// times out: it waits until you get to it. The last three unsaved bests are kept:
// the newest in full, the two before it as one short line each. A lap goes once it is
// saved; the save key (U by default, the recorder's ⚙ → Keys) saves the newest one.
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
    row.innerHTML = '<div class="bxb-text"></div><div class="bx-row bxb-buttons"><button type="button" class="bxb-save" tabindex="-1" title="Save this lap as a CSV for the analyzer">Save CSV</button><button type="button" class="bxb-view" tabindex="-1" title="Open this lap in the analyzer">View</button><button type="button" class="bxb-x" tabindex="-1" title="No thanks (the best stays in your delta times)">✕</button><button type="button" class="bxb-bad" tabindex="-1" title="Not a real lap (a glitch, a lobby left mid-lap…): delete this best from your delta times; your next fastest lap is the best again">Not a real lap</button></div><div class="bxb-older"></div><div class="bxb-all"><button type="button" class="bxb-clear" tabindex="-1" title="Close this pop-up: the waiting best laps are not saved (nothing you already saved is touched)">Clear popup</button></div>';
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

  private find(id: number): any {
    return this.best.list().find((entry: any) => entry.id === id);
  }

  private autoSaveEnabled(): boolean {
    return Boolean(this.common && this.common.get('bestAuto') === true && this.common.get('bestCsv') !== false);
  }

  private autoSave(list: any[]): void {
    if (!this.autoSaveEnabled() || !window.SLPTuningUtils_NFSU2Rec) return;
    list.forEach((entry) => {
      if (!entry.csv || entry.saved || entry.autoTried) return;
      entry.autoTried = true;
      window.SLPTuningUtils_NFSU2Rec!.download(entry.csv, entry.name);
      this.best.saved(entry.id);
      window.SLPTuningUtils_NFSU2Say?.('BEST LAP SAVED BY ITSELF · ' + entry.name.toUpperCase());
    });
  }

  show(): void {
    const list = this.best.list();
    this.autoSave(list);
    const newest = list[0];
    this.row.hidden = !newest;
    this.panel.classList.toggle('bx-has-best', Boolean(newest));
    if (newest) {
      const key = keyName(this.saveKey());
      const where = `${newest.race ? clean(newest.race) : 'this race'}${newest.car ? ' · ' + clean(newest.car) : ''}`;
      const ask = newest.saved
        ? `saved ✓ ${clean(newest.name)}`
        : newest.csv
          ? `save it for the analyzer?${key ? ` (${clean(key)})` : ''}`
          : 'its CSV was not caught (BLACKBOX started mid-lap)';
      this.text.innerHTML = `<b>★ New ${newest.standing ? 'standing-start best' : 'best'} ${lapClock(newest.time)}</b>${newest.gain < 0 ? ` <i>−${Math.abs(newest.gain).toFixed(2)}</i>` : ''}<span>${where} · ${ask}</span>`;
      this.saveButton.title = newest.saved ? 'Already saved to your downloads' : 'Save this lap as a CSV for the analyzer' + (key ? ` (${key})` : '');
      this.saveButton.textContent = newest.saved ? 'Saved ✓' : 'Save CSV';
      this.saveButton.disabled = !newest.csv || newest.saved;
      this.viewButton.disabled = !newest.csv;
      this.older.innerHTML = list.slice(1).map((entry) => `<div class="bxb-old" data-id="${entry.id}"><span title="An earlier best, not dismissed yet${entry.car ? ' · ' + clean(entry.car) : ''}">★ ${lapClock(entry.time)} <em>${entry.race ? clean(entry.race) : 'race'}${entry.car ? ' · ' + clean(entry.car) : ''}</em></span><button type="button" tabindex="-1" data-b="save" title="${entry.saved ? 'Already saved' : 'Save this lap as a CSV'}"${entry.csv && !entry.saved ? '' : ' disabled'}>${entry.saved ? '✓' : 'CSV'}</button><button type="button" tabindex="-1" data-b="view" title="Open this lap in the analyzer"${entry.csv ? '' : ' disabled'}>View</button><button type="button" tabindex="-1" data-b="bad" title="Not a real lap: delete this best from your delta times">⚠</button><button type="button" tabindex="-1" data-b="x" title="No thanks (the best stays in your delta times)">✕</button></div>`).join('');
      this.all.hidden = list.length < 2;
    }
    this.panel.dispatchEvent(new CustomEvent('bx-refit'));
    window.SLPTuningUtils_NFSU2Rec?.refresh();
  }

  private saveOne(entry: any): boolean {
    if (!entry || !entry.csv || entry.saved || !window.SLPTuningUtils_NFSU2Rec) return false;
    window.SLPTuningUtils_NFSU2Rec.download(entry.csv, entry.name);
    this.best.remove(entry.id);
    window.SLPTuningUtils_NFSU2Say?.('BEST LAP SAVED · ' + entry.name.toUpperCase());
    return true;
  }

  private notReal(entry: any): void {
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
    this.saveButton.addEventListener('click', () => this.saveOne(this.best.pending()));
    row.querySelector('.bxb-view')!.addEventListener('click', () => {
      const pending = this.best.pending();
      if (pending && window.SLPTuningUtils_NFSU2Rec) window.SLPTuningUtils_NFSU2Rec.view(pending.csv, pending.name);
    });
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
      const next = this.best.list().find((entry: any) => entry.csv && !entry.saved);
      if (next) this.saveOne(next);
    });
    this.common?.on?.(() => this.show());
    this.older.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-b]');
      if (!button) return;
      const entry = this.find(Number(button.closest<HTMLElement>('.bxb-old')!.dataset.id));
      if (!entry) return;
      if (button.dataset.b === 'save') this.saveOne(entry);
      else if (button.dataset.b === 'view') {
        if (window.SLPTuningUtils_NFSU2Rec && entry.csv) window.SLPTuningUtils_NFSU2Rec.view(entry.csv, entry.name);
      } else if (button.dataset.b === 'bad') this.notReal(entry);
      else this.best.remove(entry.id);
    });
  }
}

export function installBestOffer(): void {
  try { new BestLapOffer().show(); } catch (_) { /* already mounted or unavailable */ }
}
