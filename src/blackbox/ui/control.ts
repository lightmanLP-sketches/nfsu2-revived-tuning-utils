// Panel behaviour: buttons, the status line, automatic recording start and stop,
// the stop prompt and file naming. Recording is owned by recorder/Recorder.ts;
// the host decides where a take is delivered and how the analyzer opens.
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import { pageMount } from '@nfsu2/common/ui/page-mount';
import { BlackboxPanel } from './panel';
import { buttonColumns } from './panel-layout';
import { autoMode as configuredAutoMode, createRecorder, type AutoStart, type Recorder } from '../recorder/Recorder';
import { recorderAsksName, recorderSaveFormat } from './options';
import { RECORDER_FORMAT } from '../recorder/RecorderFields';
import { blackboxV4JsonlAdapter, CooperativeWork, writeZipAsync } from '@nfsu2/common/telemetry/compat/index';
import { shouldShowGameplayOverlay } from '@nfsu2/common/gameplay-visibility';
import { profiler } from '@nfsu2/common/diag/Profiler';
import type { SaveTakeOptions } from '@nfsu2/common/io/BrowserDownload';
import type { TelemetryTake } from '@nfsu2/common/telemetry/compat/format/schema/TelemetrySchema';
import type { RecorderTake } from '../recorder/RecorderTake';
import { buildRecorderTelemetryTakeAsync, buildRecorderTelemetryViewAsync } from '../recorder/RecorderTelemetry';
import { buildRecorderCsvAsync } from '../recorder/RecorderCsv';

export type AnalyzerTakePrepare = () => Promise<TelemetryTake>;

export interface BlackboxActions {
  downloadCsv(text: string, fileName: string): void;
  downloadZip?(bytes: Uint8Array, fileName: string): void;
  downloadJsonl?(text: string, fileName: string): void;
  saveTakeFile?(options: SaveTakeOptions): Promise<void> | void;
  askFileName(suggested: string): string | null;
  openAnalyzer(prepare: AnalyzerTakePrepare | null, fileName: string): void;
}

export interface BlackboxUi {
  panel: HTMLElement;
  elements: BlackboxPanel['elements'];
  recorder: Recorder;
  updatePanel(): void;
  mount(): void;
}

interface StopPromptOptions {
  title: string;
  text: string;
  name?: string;
  buttons: Array<[label: string, action: ((name: string) => void) | null, primary?: boolean]>;
  seconds?: number;
}

const STOP_THROTTLE_KEY = 'nfsu2-blackbox-autostop';

export class BlackboxUiController implements BlackboxUi {
  readonly panel: HTMLElement;
  readonly elements: BlackboxPanel['elements'];
  readonly recorder: Recorder;

  private readonly state: Recorder['state'];
  private promptElement: HTMLElement | null = null;
  private promptTimer = 0;
  private columnSignature = '';

  constructor(
    private readonly actions: BlackboxActions,
    private readonly autoStart: AutoStart,
  ) {
    const { panel, elements } = new BlackboxPanel();
    this.panel = panel;
    this.elements = elements;
    this.recorder = createRecorder(autoStart, {
      idleStopSeconds: () => (elements.stopCheckbox.checked ? this.activeIdleSeconds() : 0),
      onIdleStop: () => { this.updatePanel(); this.showStopPrompt(); },
      onAutoChange: (mode) => this.setAutoMode(mode),
    });
    this.state = this.recorder.state;
    this.bindPanelControls();
    this.bindRecorderActions();
  }

  private setting(name: string, fallback: any): any {
    const value = window.SLPTuningUtils_NFSU2Opts && window.SLPTuningUtils_NFSU2Opts[name];
    return value !== undefined ? value : fallback;
  }

  private activeIdleSeconds(): number {
    const parsed = Math.round(Number(this.elements.stopSeconds.value));
    return Number.isFinite(parsed) && parsed > 0 ? Math.min(60, Math.max(1, parsed)) : 5;
  }

  private activeAutoMode(): AutoStart['mode'] {
    return (window.SLPTuningUtils_NFSU2Opts && window.SLPTuningUtils_NFSU2Opts.autoStart)
      || configuredAutoMode(this.autoStart);
  }

  private setAutoMode(value: string): void {
    this.autoStart.mode = value as AutoStart['mode'];
    const opts = window.SLPTuningUtils_NFSU2Opts;
    if (opts) opts.autoStart = value;
    this.panel.dispatchEvent(new CustomEvent('bx-autostart', { detail: value }));
    this.elements.autoRadios.forEach((radio) => { radio.checked = radio.value === value; });
  }

  private bindPanelControls(): void {
    const { elements, state } = this;
    elements.autoRadios.forEach((radio) => {
      radio.addEventListener('mousedown', (event) => event.stopPropagation());
      radio.addEventListener('change', () => {
        if (!radio.checked) return;
        this.setAutoMode(radio.value);
        radio.blur();
        this.updatePanel();
      });
    });

    const hostOptions = window.SLPTuningUtils_NFSU2Opts;
    if (hostOptions && hostOptions.stopThrottle !== undefined) elements.stopCheckbox.checked = Boolean(hostOptions.stopThrottle);
    else {
      try { elements.stopCheckbox.checked = settingsStorage.getItem(STOP_THROTTLE_KEY) === '1'; } catch (_) { /* default off */ }
    }
    if (hostOptions && Number.isFinite(Number(hostOptions.stopSeconds))) {
      elements.stopSeconds.value = String(Math.min(60, Math.max(1, Math.round(Number(hostOptions.stopSeconds)))));
    }
    elements.stopCheckbox.addEventListener('change', () => {
      state.idle = 0;
      const opts = window.SLPTuningUtils_NFSU2Opts;
      if (opts) opts.stopThrottle = elements.stopCheckbox.checked;
      try { settingsStorage.setItem(STOP_THROTTLE_KEY, elements.stopCheckbox.checked ? '1' : '0'); } catch (_) { /* session only */ }
    });
    const onStopSeconds = (normalize: boolean): void => {
      const raw = Number(elements.stopSeconds.value);
      const valid = Number.isFinite(raw) && raw > 0;
      if (!valid && !normalize) return;
      const seconds = valid ? Math.min(60, Math.max(1, Math.round(raw))) : 5;
      if (normalize) elements.stopSeconds.value = String(seconds);
      const opts = window.SLPTuningUtils_NFSU2Opts;
      if (opts) opts.stopSeconds = seconds;
      this.panel.dispatchEvent(new CustomEvent('bx-idleseconds', { detail: seconds }));
    };
    elements.stopSeconds.addEventListener('mousedown', (event) => event.stopPropagation());
    elements.stopSeconds.addEventListener('input', () => onStopSeconds(false));
    elements.stopSeconds.addEventListener('change', () => onStopSeconds(true));

    elements.recordButton.addEventListener('click', () => {
      if (state.recording) this.recorder.stop();
      else {
        this.autoStart.mode = this.activeAutoMode();
        this.recorder.start();
      }
      this.updatePanel();
    });
    elements.downloadButton.addEventListener('click', () => this.saveTake());
    elements.viewButton.addEventListener('click', () => {
      if (this.recorder.hasTake()) this.openTake(this.recorder.takeSnapshot(), this.recorder.outputFileName());
      else this.actions.openAnalyzer(null, '');
    });
    this.panel.addEventListener('bx-refit', () => { this.columnSignature = ''; });
  }

  private deliverFile(format: 'csv' | 'zip' | 'jsonl', payload: string | Uint8Array, fileName: string): void {
    if (format === 'zip' && this.actions.downloadZip && payload instanceof Uint8Array) {
      this.actions.downloadZip(payload, fileName);
      return;
    }
    if (format === 'jsonl' && this.actions.downloadJsonl && typeof payload === 'string') {
      this.actions.downloadJsonl(payload, fileName);
      return;
    }
    this.actions.downloadCsv(typeof payload === 'string' ? payload : '', fileName.replace(/\.(zip|jsonl)$/i, '.csv'));
  }

  private openTake(take: RecorderTake | null, fileName: string): void {
    if (!take) {
      this.actions.openAnalyzer(null, '');
      return;
    }
    const prepare = (): ReturnType<typeof buildRecorderTelemetryViewAsync> =>
      buildRecorderTelemetryViewAsync(take, fileName || 'take.csv');
    this.actions.openAnalyzer(
      () => (__PROFILE__ ? profiler.timeAsync('view.prepare', prepare) : prepare()),
      fileName,
    );
  }

  private bindRecorderActions(): void {
    this.recorder.onChange.push(() => this.updatePanel());
    setInterval(() => {
      if (document.hidden) return;
      const mode = this.activeAutoMode();
      if (this.autoStart.mode !== mode) this.autoStart.mode = mode;
    }, 500);

    window.SLPTuningUtils_NFSU2Rec = {
      panel: this.panel,
      recording: () => this.state.recording,
      start: () => { this.recorder.start(); this.updatePanel(); },
      stop: () => { this.recorder.stop(); this.updatePanel(); },
      hasTake: () => this.recorder.hasTake(),
      saveAs: (name?: string) => this.saveTakeAs(name),
      prompt: (options?: StopPromptOptions) => this.showStopPrompt(options),
      download: (csv: string, name: string) => this.actions.downloadCsv(csv, name),
      deliver: (format: 'csv' | 'zip' | 'jsonl', payload: string | Uint8Array, name: string) => this.deliverFile(format, payload, name),
      view: (take: RecorderTake | null, name: string) => this.openTake(take, name),
      refresh: () => this.updatePanel(),
    };
  }

  private closeStopPrompt(): void {
    clearInterval(this.promptTimer);
    this.promptElement?.remove();
    this.promptElement = null;
  }

  private showStopPrompt(options?: StopPromptOptions): void {
    const prompt: StopPromptOptions = options || {
      title: 'Recording stopped',
      text: `No throttle for ${this.activeIdleSeconds()} s. Save the take?`,
      buttons: [['Save', () => this.saveTake(), true], ['Not now', null]],
    };
    this.closeStopPrompt();
    const element = document.createElement('div');
    element.id = 'nfsu2-blackbox-prompt';
    element.innerHTML = `
      <div class="bxp-title">${escapeMarkup(prompt.title)}</div>
      <div class="bxp-text">${escapeMarkup(prompt.text)}</div>
      ${prompt.name !== undefined ? `<input class="bxp-name" type="text" maxlength="60" spellcheck="false" value="${escapeMarkup(prompt.name)}">` : ''}
      <div class="bxp-row">${prompt.buttons.map(([label, , primary], index) => `<button type="button" class="${primary ? 'bxp-save' : 'bxp-no'}" data-index="${index}" tabindex="-1">${escapeMarkup(label)}</button>`).join('')}</div>
      <i class="bxp-time"></i>`;
    this.promptElement = element;

    const nameField = element.querySelector<HTMLInputElement>('.bxp-name');
    element.addEventListener('mousedown', (event) => { if (event.target !== nameField) event.preventDefault(); });
    const runAction = (index: number): void => {
      const action = prompt.buttons[index][1];
      const name = nameField ? nameField.value.trim() : '';
      this.closeStopPrompt();
      if (action) action(name);
    };
    element.querySelectorAll<HTMLButtonElement>('[data-index]').forEach((button) =>
      button.addEventListener('click', () => runAction(Number(button.dataset.index))));
    nameField?.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Enter') {
        event.preventDefault();
        runAction(Math.max(0, prompt.buttons.findIndex((button) => button[2])));
      } else if (event.key === 'Escape') {
        event.preventDefault();
        runAction(prompt.buttons.length - 1);
      }
    });

    const host = this.panel.parentElement || document.body;
    host.appendChild(element);
    const panelBounds = this.panel.getBoundingClientRect();
    const below = panelBounds.bottom + 8 + element.offsetHeight < window.innerHeight;
    const left = Math.max(8, Math.min(panelBounds.right - element.offsetWidth, window.innerWidth - element.offsetWidth - 8));
    element.style.setProperty('left', left + 'px', 'important');
    element.style.setProperty('top', (below ? panelBounds.bottom + 8 : Math.max(8, panelBounds.top - element.offsetHeight - 8)) + 'px', 'important');
    if (this.panel.hasAttribute('popover')) {
      element.setAttribute('popover', 'manual');
      try { (element as HTMLElement).showPopover(); } catch (_) { element.removeAttribute('popover'); }
    }

    // One clock drives both the closing bar and the dismissal, so they agree.
    // Pointer movement or typing in the name field pauses it.
    const totalMs = (prompt.seconds || this.setting('promptSeconds', 6)) * 1000;
    const bar = element.querySelector<HTMLElement>('.bxp-time')!;
    let remainingMs = totalMs;
    let lastTick = performance.now();
    let lastPointerMove = -1e9;
    const bornAt = lastTick;
    element.addEventListener('pointermove', () => { lastPointerMove = performance.now(); });
    element.addEventListener('pointerleave', () => { lastPointerMove = -1e9; });
    this.promptTimer = setInterval(() => {
      const now = performance.now();
      const typing = nameField && (
        element.contains(document.activeElement)
        || (element.getRootNode() as Document | ShadowRoot).activeElement === nameField
      );
      if (!typing && (now - lastPointerMove > 1500 || now - bornAt > totalMs + 20000)) remainingMs -= now - lastTick;
      lastTick = now;
      bar.style.setProperty('transform', `scaleX(${Math.max(0, remainingMs / totalMs)})`, 'important');
      if (remainingMs <= 0) runAction(prompt.buttons.length - 1);
    }, 50);
  }

  private async saveTakeWith(baseName: string): Promise<void> {
    const startedAt = performance.now();
    const format = recorderSaveFormat();
    const work = new CooperativeWork();
    let csvText: string | null = null;
    const loadCsv = async (): Promise<string> => {
      if (csvText !== null) return csvText;
      const take = this.recorder.takeSnapshot();
      if (!take) return '';
      const build = (): Promise<string> => buildRecorderCsvAsync(take, work);
      csvText = await (__PROFILE__ ? profiler.timeAsync('save.csv', build) : build());
      return csvText;
    };
    const csv = (): Promise<string> => loadCsv();
    let loadedTake: ReturnType<typeof this.recorder.telemetryTakeAsync> | null = null;
    const loadTake = (): ReturnType<typeof this.recorder.telemetryTakeAsync> => {
      if (loadedTake) return loadedTake;
      const load = (): ReturnType<typeof this.recorder.telemetryTakeAsync> => this.recorder.telemetryTakeAsync('take.csv', work);
      loadedTake = __PROFILE__ ? profiler.timeAsync('save.prepare', load) : load();
      return loadedTake;
    };
    const zip = async (): Promise<Uint8Array> => {
      const take = await loadTake();
      const build = (): Promise<Uint8Array> => writeZipAsync(take, RECORDER_FORMAT.version, work);
      return __PROFILE__ ? profiler.timeAsync('save.zip', build) : build();
    };
    const jsonl = async (): Promise<string> => {
      const take = await loadTake();
      const build = (): Promise<string> => blackboxV4JsonlAdapter.writeAsync(take, 'jsonl', work);
      return __PROFILE__ ? profiler.timeAsync('save.jsonl', build) : build();
    };
    try {
      if (this.actions.saveTakeFile) {
        const deliver = (): Promise<void> => Promise.resolve(this.actions.saveTakeFile!({ baseName, format, csv, jsonl, zip }));
        await (__PROFILE__ ? profiler.timeAsync('save.deliver', deliver) : deliver());
        return;
      }
      if (format === 'zip') {
        if (this.actions.downloadZip) this.actions.downloadZip(await zip(), baseName + '.zip');
        else this.actions.downloadCsv(await csv(), baseName + '.csv');
      } else if (format === 'jsonl') {
        if (this.actions.downloadJsonl) this.actions.downloadJsonl(await jsonl(), baseName + '.jsonl');
        else this.actions.downloadCsv(await csv(), baseName + '.csv');
      } else {
        this.actions.downloadCsv(await csv(), baseName + '.csv');
      }
    } finally {
      if (__PROFILE__) profiler.record('save.total', performance.now() - startedAt);
    }
  }

  private saveTake(): void {
    if (!this.recorder.hasTake()) return;
    const suggested = this.recorder.outputFileName().replace(/\.(csv|zip|jsonl)$/i, '');
    const entered = recorderAsksName() ? this.actions.askFileName(suggested) : suggested;
    if (entered === null) return;
    const safeName = entered.trim()
      .replace(/\.(csv|zip|jsonl)$/i, '')
      .replace(/[\\/:*?\"<>|\x00-\x1f]/g, '-')
      .replace(/[. ]+$/g, '')
      .trim();
    if (!safeName) {
      window.alert('Please enter a valid file name.');
      return;
    }
    this.saveTakeInBackground(safeName);
  }

  private saveTakeInBackground(baseName: string): void {
    void this.saveTakeWith(baseName).catch((error) => {
      const message = error instanceof Error ? error.message : String(error);
      window.SLPTuningUtils_NFSU2Say?.('SAVE FAILED: ' + message.toUpperCase());
    });
  }

  private saveTakeAs(name?: string): boolean {
    if (!this.recorder.hasTake()) return false;
    const safe = String(name || '').replace(/[\\/:*?\"<>|\x00-\x1f]/g, '-').replace(/[. ]+$/g, '').trim();
    const stamp = this.state.fileName.replace(/\.(csv|zip|jsonl)$/i, '').match(/\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d$/);
    const base = safe ? safe + (stamp ? ' ' + stamp[0] : '') : this.state.fileName.replace(/\.(csv|zip|jsonl)$/i, '');
    this.saveTakeInBackground(base);
    return true;
  }

  private put(element: any, key: string, value: any): void {
    if (element[key] !== value) element[key] = value;
  }

  updatePanel(): void {
    const { elements, state } = this;
    this.panel.classList.toggle('bx-idle', !shouldShowGameplayOverlay(state.latestMessage));
    this.put(elements.recordButton, 'textContent', state.recording ? 'Stop' : 'Record');
    const hasTake = this.recorder.hasTake();
    this.put(elements.downloadButton, 'disabled', !hasTake);
    this.put(elements.viewButton, 'disabled', false);

    const holdsPreviousTake = state.recording && hasTake;
    this.put(elements.downloadLabel, 'textContent', holdsPreviousTake ? 'Save (last)' : 'Save');
    this.put(elements.downloadButton, 'title', holdsPreviousTake
      ? 'The previous take, recorded before this one - Stop to finish this run'
      : hasTake ? 'Download the take' : 'Record a take first');
    this.put(elements.viewButton, 'title', holdsPreviousTake
      ? 'View the previous take'
      : hasTake ? 'Open the take in the analyzer' : 'Open the analyzer (drop your CSV files into it)');

    this.panel.classList.toggle('bx-prev', holdsPreviousTake);
    this.updateRowColumns();
    this.panel.classList.toggle('bx-live', state.recording);

    const rowCount = state.recording ? state.rows.length : state.lastRowCount;
    const durationMs = state.recording ? performance.now() - state.startedAt : state.lastDurationMs;
    const durationSeconds = durationMs / 1000;
    const rate = durationSeconds > 0.5 ? Math.round(rowCount / durationSeconds) : 0;
    let stats = state.feedReady
      ? rowCount.toLocaleString()
        + ' rows · '
        + durationSeconds.toFixed(1)
        + ' s'
        + (rate ? ' · ' + rate + ' Hz' : '')
        + (!state.recording && hasTake ? ' · ready' : '')
      : 'no feed';
    const autoMode = this.activeAutoMode();
    if (autoMode !== 'off' && !state.recording) {
      stats += '\n' + (autoMode === 'once' ? 'starts once the car moves' : 'starts every time the car moves');
    }
    this.put(elements.stats, 'textContent', stats);
    elements.stats.classList.toggle('bx-nofeed', !state.feedReady);
    elements.autoRadios.forEach((radio) => { radio.checked = radio.value === autoMode; });

    const message = state.latestMessage;
    const mph = message && message.units === 'mph';
    const gear = message && (message.gear > 0 ? 'gear ' + message.gear : message.gear === 0 ? 'N' : message.gear < 0 ? 'R' : '');
    this.put(elements.car, 'textContent', message && message.car
      ? [
        message.carModel,
        gear,
        Math.round(message.rpm || 0) + ' rpm',
        Math.round((message.speed || 0) * (mph ? 2.236936 : 3.6)) + (mph ? ' mph' : ' km/h'),
      ].filter(Boolean).join(' · ')
      : '');
  }

  private updateRowColumns(): void {
    const rows = this.panel.querySelectorAll<HTMLElement>('.bx-row');
    const signature = this.panel.className + '|' + [...rows].map((row) =>
      [...row.children].map((child) => {
        const element = child as HTMLElement;
        return (element.hidden ? '-' : '+') + element.className + element.style.display;
      }).join(',')).join('/');
    if (signature === this.columnSignature) return;
    this.columnSignature = signature;
    rows.forEach((row) => {
      const visible = [...row.children].filter((child) => {
        const element = child as HTMLElement;
        return element.offsetParent !== null || getComputedStyle(element).display !== 'none';
      }).length;
      const columns = buttonColumns(visible);
      if (row.style.getPropertyValue('--bx-cols') !== String(columns)) row.style.setProperty('--bx-cols', String(columns));
    });
  }

  mount(): void {
    pageMount.container().appendChild(this.panel);
    setInterval(() => { if (!document.hidden) this.updatePanel(); }, 500);
    this.updatePanel();
  }
}

function escapeMarkup(text: unknown): string {
  return String(text).replace(/[<>&"]/g, (character) => ({
    '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;',
  }[character] as string));
}

export function createBlackboxUi(actions: BlackboxActions, autoStart: AutoStart): BlackboxUi {
  return new BlackboxUiController(actions, autoStart);
}
