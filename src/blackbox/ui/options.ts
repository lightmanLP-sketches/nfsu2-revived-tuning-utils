// Recorder options: the cog on the BLACKBOX window (what to show, its look,
// recording), with the shared sections under them (keys, themes, the settings file:
// src/blackbox/settings). Also the recorder's toast (window.SLPTuningUtils_NFSU2Say) and its keys.
import { hasSaveDialog } from '@nfsu2/common/io/BrowserDownload';
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import { shouldUseBareLayout, visibleButtonCount } from './panel-layout';
import { RECORDER_OPTIONS_COMPAT, recorderOptionsCompat } from './compat/RecorderOptionsCompat';
import { BLACKBOX_VERSION } from '../version';
import { bindMenuSearch } from '@nfsu2/common/ui/menu-search';

const STORAGE_KEY = 'nfsu2-blackbox-opts';
const PARTS: Array<[string, string]> = [
  ['csv', 'Save button'],
  ['view', 'View button'],
  ['live', 'Live button'],
  ['stats', 'Time and rows'],
  ['car', 'Car, gear, revs, speed'],
  ['autos', 'Auto start / stop ticks'],
];
export const PRESETS: Record<string, { bare: boolean; autoBare?: boolean; show: Record<string, boolean> }> = {
  // Buttons keeps the title on three buttons; with Live (four buttons) it drops
  // the title and slides the head beside the 2x2 grid, as in the PR layout.
  Buttons: { bare: false, autoBare: true, show: { csv: true, view: true, live: true } },
  Standard: { bare: false, show: { csv: true, view: true, live: true, stats: true } },
  Everything: { bare: false, show: { csv: true, view: true, live: true, stats: true, car: true, autos: true } },
};
const DEFAULTS = {
  bare: false, autoBare: false, show: PRESETS.Standard.show, alpha: 0.85, scale: 1, locked: false,
  shrink: false, borderless: false, v: RECORDER_OPTIONS_COMPAT.version, idleSeconds: 5, promptSeconds: 6, autoStart: 'off', saveFormat: 'zip', askName: false,
};

/** Runs the versioned options compat and writes the migrated shape back through this owner. */
function migrateStoredOptions(saved: unknown, writeBack: boolean): Record<string, unknown> | null {
  const migrated = recorderOptionsCompat.migrate(saved);
  if (!migrated) return null;
  if (writeBack && migrated.changed) {
    try { settingsStorage.setItem(STORAGE_KEY, JSON.stringify(migrated.options)); } catch (_) { /* session only */ }
  }
  return migrated.options;
}

/** Whether BLACKBOX asks for a file name first; only useful where the browser has no Save window of its own. */
export function recorderAsksName(): boolean {
  try {
    return (JSON.parse(settingsStorage.getItem(STORAGE_KEY) || '{}') || {}).askName === true;
  } catch (_) {
    return false;
  }
}

/** The recorder's chosen save format (default compressed ZIP). */
export function recorderSaveFormat(): 'csv' | 'zip' | 'jsonl' {
  const host = window.SLPTuningUtils_NFSU2Opts && window.SLPTuningUtils_NFSU2Opts.saveFormat;
  if (host === 'zip' || host === 'jsonl' || host === 'csv') return host;
  try {
    const raw = settingsStorage.getItem(STORAGE_KEY);
    if (!raw) return 'zip';
    const kept = migrateStoredOptions(JSON.parse(raw), true);
    return kept?.saveFormat === 'csv' ? 'csv' : kept?.saveFormat === 'jsonl' ? 'jsonl' : 'zip';
  } catch (_) {
    return 'zip';
  }
}

interface RecorderOptionsState extends Record<string, any> {
  bare: boolean;
  autoBare: boolean;
  show: Record<string, boolean>;
  alpha: number;
  scale: number;
  locked: boolean;
  shrink: boolean;
  v: number;
  idleSeconds: number;
  promptSeconds: number;
  autoStart: string;
  saveFormat: 'csv' | 'zip' | 'jsonl';
  askName?: boolean;
  sec?: Record<string, boolean>;
}

function keyName(code: unknown): string {
  return code ? String(code).replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ') : 'off';
}

function isTyping(element: EventTarget | null): boolean {
  if (!(element instanceof HTMLElement)) return false;
  if (element.isContentEditable || element.tagName === 'TEXTAREA') return true;
  return element.tagName === 'INPUT' && !/^(checkbox|radio|range|button)$/.test((element as HTMLInputElement).type);
}

export class RecorderOptionsMenu {
  private readonly panel: HTMLElement;
  private readonly head: HTMLElement;
  private readonly recordButton: HTMLButtonElement;
  private readonly menu: HTMLDivElement;
  private readonly opts: RecorderOptionsState;
  private readonly common: any;
  private toast: HTMLDivElement | null = null;
  private toastTimer = 0;

  constructor(panel: HTMLElement, head: HTMLElement, recordButton: HTMLButtonElement) {
    this.panel = panel;
    this.head = head;
    this.recordButton = recordButton;
    this.common = window.SLPTuningUtils_NFSU2Common;
    this.opts = this.loadOptions();
    this.menu = this.createMenu();
  }

  private loadOptions(): RecorderOptionsState {
    const options: RecorderOptionsState = Object.assign({}, DEFAULTS, { show: Object.assign({}, DEFAULTS.show) }) as RecorderOptionsState;
    try {
      const raw = settingsStorage.getItem(STORAGE_KEY);
      if (!raw) return options;
      const kept = JSON.parse(raw);
      if (!kept || typeof kept !== 'object' || Array.isArray(kept)) return options;
      // Before version 2 the record key was T; it is Y now (Shift+Y locks and unlocks).
      // (the record key, the themes and the runs moved to the shared settings)
      delete kept.hotkey;
      delete kept.theme;
      delete kept.analyzerTheme;
      const migrated = migrateStoredOptions(kept, true);
      if (migrated) Object.assign(options, migrated);
    } catch (_) { /* defaults */ }
    return options;
  }

  private save(): void {
    try { settingsStorage.setItem(STORAGE_KEY, JSON.stringify(this.opts)); } catch (_) { /* session only */ }
  }

  /** For what the recorder changes by itself, "once" turning off as the car pulls away. */
  private saveAtRest(): void {
    try { settingsStorage.setItemAtRest(STORAGE_KEY, JSON.stringify(this.opts)); } catch (_) { /* session only */ }
  }

  private livePresent(): boolean {
    return Boolean(window.SLPTuningUtils_NFSU2Live) || this.panel.hasAttribute('data-slp-live');
  }

  private createMenu(): HTMLDivElement {
    const menu = document.createElement('div');
    menu.id = 'nfsu2-blackbox-menu';
    menu.hidden = true;
    const select = (name: string, values: number[], unit: string): string =>
      `<select data-n="${name}">${values.map((value) => `<option value="${value}">${value} ${unit}</option>`).join('')}</select>`;
    menu.innerHTML = `
    <div class="bxm-top"><div class="bxm-title">Recorder options</div><input type="text" class="bxm-search" placeholder="Search settings" aria-label="Search settings" spellcheck="false"></div>
    <div class="bxm-presets">${Object.keys(PRESETS).map((name) => `<button type="button" data-p="${name}">${name}</button>`).join('')}</div>
    <div class="bxm-h">Show</div>
    <div class="bxm-grid">${PARTS.map(([id, label]) => `<label data-part="${id}"><input type="checkbox" data-s="${id}"> ${label}</label>`).join('')}
      <label><input type="checkbox" data-b="bare"> No title bar (one slim row)</label>
      <label><input type="checkbox" data-b="shrink"> Shrink while recording</label></div>
    <div class="bxm-h">Look</div>
    <label class="bxm-line">See-through <input type="range" data-r="alpha" min="0.25" max="1" step="0.05"></label>
    <label class="bxm-line"><input type="checkbox" data-b="borderless"> Borderless (no frame, buttons only)</label>
    <div class="bxm-row"><button type="button" data-a="lock" title="Clicks go through to the game. Shift + the record key unlocks">Lock (clicks go to the game)</button><button type="button" data-a="home">Reset position</button></div>
    <div class="bxm-h">Recording</div>
    <div class="bxm-line bxm-radio-line">Start on move <span class="bxm-radio" role="radiogroup" aria-label="Start when the car moves">
      <label><input type="radio" name="bxm-auto" data-auto value="off" tabindex="-1" checked> Off</label>
      <label><input type="radio" name="bxm-auto" data-auto value="once" tabindex="-1"> Once</label>
      <label><input type="radio" name="bxm-auto" data-auto value="always" tabindex="-1"> Always</label>
    </span></div>
    <div class="bxm-note">Once: starts the next time you move off, then turns itself off. Always: starts whenever the car moves off after standing still.</div>
    <label class="bxm-line"><input type="checkbox" data-c="bx-stop-cb"> Stop when off the throttle</label>
    <label class="bxm-line">Stop after <input type="number" class="bxm-spin" data-n="idleSeconds" min="1" max="60" step="1" value="5"> s</label>
    <label class="bxm-line">Save pop-up closes after <input type="number" class="bxm-spin" data-n="promptSeconds" min="1" max="60" step="1" value="6"> s</label>
    <label class="bxm-line">Save as <select data-f="saveFormat"><option value="csv">CSV</option><option value="zip">Compressed (ZIP + Parquet)</option><option value="jsonl">JSONL</option></select></label>
    ${hasSaveDialog() ? '' : '<label class="bxm-line" title="Turn on when your browser saves files without asking where"><input type="checkbox" data-b="askName"> Ask for a file name</label>'}
    <div class="bxm-note" data-keynote></div>`;
    return menu;
  }

  install(): void {
    const options = this.opts;
    const common = this.common;
    const panel = this.panel;
    Object.defineProperty(options, 'hotkey', {
      get: () => (common ? common.get('hotkey') : 'KeyY'),
      enumerable: false,
    });

    const createButton = (label: string, className: string): HTMLButtonElement => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = className;
      button.textContent = label;
      button.tabIndex = -1;
      button.addEventListener('focus', () => button.blur());
      return button;
    };
    const cog = createButton('⚙', 'bx-cog');
    cog.title = 'Recorder options';
    const unlock = createButton('unlock', 'bx-unlock');
    unlock.title = 'Let the recorder take clicks again (or press Shift + the record key)';
    this.head.insertBefore(cog, this.head.querySelector('.bx-min-btn'));
    this.head.insertBefore(unlock, cog);

    this.buildFoldableSections();
    if (common) {
      common.mount(
        this.menu,
        { keys: true, sec: 'bxm-sec', sum: 'bxm-h', line: 'bxm-line', note: 'bxm-note', row: 'bxm-row', sub: 'bxm-sub', divider: 'bxm-divider', credit: 'bxm-credit' },
        () => this.place(),
      );
    }
    const search = this.menu.querySelector<HTMLInputElement>('.bxm-search');
    if (search) bindMenuSearch(this.menu, search, 'details.bxm-sec', () => this.place());
    this.menu.querySelectorAll<HTMLElement>('button,input,summary').forEach((element) => {
      if (!element.matches('input[type=text]')) element.tabIndex = -1;
    });
    this.bindMenuEvents(cog, unlock);
    this.bindResizeGrip();
    this.bindHotkeys();
    this.bindWindowEvents(cog);
    this.apply();
    this.syncPanelAuto(this.opts.autoStart || 'off');
    panel.dispatchEvent(new CustomEvent('bx-refit'));
    this.announce();
  }

  private buildFoldableSections(): void {
    const children = [...this.menu.children] as HTMLElement[];
    let section: HTMLDetailsElement | null = null;
    children.forEach((element) => {
      if (!element.classList.contains('bxm-h')) {
        if (section) section.appendChild(element);
        return;
      }
      const name = element.textContent!.trim();
      section = document.createElement('details');
      section.className = 'bxm-sec';
      section.dataset.sec = name;
      const summary = document.createElement('summary');
      summary.className = 'bxm-h';
      summary.textContent = name;
      section.appendChild(summary);
      element.replaceWith(section);
      section.open = (this.opts.sec || { Show: true, Theme: true })[name] === true;
      section.addEventListener('toggle', () => {
        this.opts.sec = Object.assign({}, this.opts.sec || { Show: true, Theme: true }, { [name]: section!.open });
        this.save();
        this.place();
      });
    });
  }

  private bindMenuEvents(cog: HTMLButtonElement, unlock: HTMLButtonElement): void {
    const menu = this.menu;
    menu.addEventListener('mousedown', (event) => {
      if (!(event.target as Element).closest('select,input[type=range],input[type=radio],input[type=text],input[type=number]')) event.preventDefault();
    });
    menu.addEventListener('focusin', (event) => {
      const target = event.target;
      if (target instanceof HTMLElement && !target.matches('input[type=text],input[type=number],select')) target.blur();
    });

    cog.addEventListener('mousedown', (event) => event.preventDefault());
    window.addEventListener('nfsu2-blackbox-menu', (event) => {
      if ((event as CustomEvent).detail !== 'rec' && !menu.hidden) this.setOpen(false);
    });
    cog.addEventListener('click', () => this.setOpen(menu.hidden));

    window.addEventListener('nfsu2-blackbox-reload', () => {
      this.setOpen(false);
      this.apply();
      this.changed();
      this.panel.dispatchEvent(new CustomEvent('bx-refit'));
      setTimeout(() => this.say('BLACKBOX RELOADED'), 50);
    });
    unlock.addEventListener('mousedown', (event) => event.preventDefault());
    unlock.addEventListener('click', () => { this.opts.locked = false; this.changed(); });

    menu.addEventListener('click', async (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('button');
      if (!button) return;
      if (button.closest('.bxc')) return; // shared sections handle their own buttons
      if (button.dataset.p) {
        this.opts.bare = PRESETS[button.dataset.p].bare;
        this.opts.autoBare = Boolean(PRESETS[button.dataset.p].autoBare);
        this.opts.show = Object.assign({}, PRESETS[button.dataset.p].show);
      } else if (button.dataset.a === 'lock') {
        this.opts.locked = true;
        this.changed();
        this.setOpen(false);
        this.say('LOCKED · SHIFT+' + keyName(this.opts.hotkey || 'KeyL').toUpperCase() + ' UNLOCKS');
        return;
      } else if (button.dataset.a === 'home') {
        this.panel.dispatchEvent(new CustomEvent('bx-home'));
      }
      this.changed();
    });
    menu.addEventListener('input', (event) => {
      const element = event.target as HTMLInputElement;
      if (element.classList.contains('bxm-search')) return;
      if (element.closest('.bxc')) return;
      if (element.dataset.s) this.opts.show = Object.assign({}, this.opts.show, { [element.dataset.s]: element.checked });
      else if (element.dataset.b) {
        this.opts[element.dataset.b] = element.checked;
        if (element.dataset.b === 'bare') this.opts.autoBare = false;
      }
      else if (element.dataset.r) this.opts[element.dataset.r] = Number(element.value);
      else if (element.dataset.f) this.opts[element.dataset.f] = element.value;
      else if (element.dataset.n) {
        const name = element.dataset.n;
        if (name === 'idleSeconds' || name === 'promptSeconds') {
          const seconds = Math.round(Number(element.value));
          if (!Number.isFinite(seconds) || seconds < 1) return;
          this.opts[name] = Math.min(60, Math.max(1, seconds));
        } else this.opts[name] = Number(element.value);
      }
      else if ('auto' in element.dataset) {
        this.opts.autoStart = element.value;
        this.syncPanelAuto(element.value);
      }
      else if (element.dataset.c) {
        const box = this.panel.querySelector<HTMLInputElement>('.' + element.dataset.c);
        if (box) {
          box.checked = element.checked;
          box.dispatchEvent(new Event('change'));
        }
      }
      this.changed();
    });
    menu.addEventListener('change', (event) => {
      const target = event.target as HTMLElement;
      if (target.tagName === 'SELECT' || target.matches('input[type=number]')) target.blur();
    });

    document.addEventListener('pointerdown', (event) => {
      if (!menu.hidden && !menu.contains(event.target as Node) && event.target !== cog) this.setOpen(false);
    }, true);
  }

  private bindResizeGrip(): void {
    const grip = this.panel.querySelector<HTMLElement>('.bx-grip');
    if (!grip) return;
    let origin: { pointerX: number; pointerY: number; scale: number } | null = null;
    const resize = (event: PointerEvent): void => {
      if (!origin) return;
      const delta = (event.clientX - origin.pointerX + event.clientY - origin.pointerY) / 2;
      const scale = Math.min(1.5, Math.max(0.75, origin.scale + delta / 300));
      this.opts.scale = Math.round(scale * 100) / 100;
      this.apply();
    };
    grip.addEventListener('pointerdown', (event) => {
      const pointer = event as PointerEvent;
      if (pointer.button !== 0) return;
      origin = { pointerX: pointer.clientX, pointerY: pointer.clientY, scale: this.opts.scale || 1 };
      grip.setPointerCapture(pointer.pointerId);
      pointer.preventDefault();
      pointer.stopPropagation();
    });
    grip.addEventListener('pointermove', (event) => resize(event as PointerEvent));
    const finish = (): void => {
      if (!origin) return;
      origin = null;
      this.save();
    };
    grip.addEventListener('pointerup', finish);
    grip.addEventListener('pointercancel', finish);
  }

  private bindHotkeys(): void {
    window.addEventListener('keydown', (event) => {
      const focused = document.activeElement as HTMLElement | null;
      if (focused && focused.tagName === 'SELECT' && this.menu.contains(focused)) {
        event.preventDefault();
        focused.blur();
      } else if (focused && focused.matches?.('input[type=text]') && this.menu.contains(focused) && event.key === 'Enter') {
        event.preventDefault();
        focused.blur();
      }
      if (event.key === 'Escape' && !this.menu.hidden) this.setOpen(false);

      const lockKey = this.opts.hotkey || 'KeyL';
      if (event.shiftKey && event.code === lockKey && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey && !isTyping(event.composedPath()[0])) {
        event.stopImmediatePropagation();
      } else {
        if (!this.opts.hotkey || event.code !== this.opts.hotkey || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
        if (isTyping(event.composedPath()[0])) return;
      }

      if (event.shiftKey) {
        const live = window.SLPTuningUtils_NFSU2Live;
        const liveLocked = live ? Boolean(live.locked()) : this.panel.getAttribute('data-slp-live-locked') === '1';
        const anyLocked = this.opts.locked || liveLocked;
        this.opts.locked = !anyLocked;
        if (live) live.locked(!anyLocked);
        else if (this.panel.hasAttribute('data-slp-live')) {
          document.dispatchEvent(new CustomEvent('SLPTuningUtils_NFSU2LiveLock', { detail: JSON.stringify({ locked: !anyLocked }) }));
        }
        if (!this.menu.hidden) this.setOpen(false);
        this.changed();
        this.say(anyLocked ? 'UNLOCKED' : 'LOCKED · SHIFT+' + keyName(lockKey).toUpperCase() + ' UNLOCKS');
        return;
      }
      this.recordButton.click();
      this.say(this.panel.classList.contains('bx-live') ? '● RECORDING' : 'RECORDING STOPPED');
    }, true);
  }

  private bindWindowEvents(cog: HTMLButtonElement): void {
    document.addEventListener('fullscreenchange', () => {
      if (!this.menu.hidden) this.setOpen(false);
      const fullscreen = document.fullscreenElement as HTMLElement | null;
      // Fullscreen canvases/videos reject clicks; keys still work.
      if (fullscreen && /^(CANVAS|VIDEO|IMG|IFRAME|EMBED|OBJECT)$/.test(fullscreen.tagName)) {
        setTimeout(() => this.say(`FULL SCREEN: USE KEYS · ${this.opts.hotkey ? keyName(this.opts.hotkey).toUpperCase() + ' RECORDS · ' : ''}SHIFT+${keyName(this.opts.hotkey || 'KeyL').toUpperCase()} LOCKS`), 600);
      }
    });

    window.SLPTuningUtils_NFSU2Say = (text: string) => this.say(text);
    document.addEventListener('SLPTuningUtils_NFSU2LiveReady', () => {
      this.apply();
      this.panel.dispatchEvent(new CustomEvent('bx-refit'));
      this.place();
    });
    this.panel.addEventListener('bx-autostart', (event) => {
      const detail = (event as CustomEvent).detail;
      if (this.opts.autoStart === detail) return;
      this.opts.autoStart = detail;
      this.saveAtRest();
      this.show();
    });
    this.panel.addEventListener('bx-idleseconds', (event) => {
      const raw = Math.round(Number((event as CustomEvent).detail));
      const seconds = Number.isFinite(raw) && raw > 0 ? Math.min(60, Math.max(1, raw)) : 5;
      if (this.opts.idleSeconds === seconds) return;
      this.opts.idleSeconds = seconds;
      this.changed();
    });
    if (this.common) {
      this.common.on(() => {
        this.apply();
        this.panel.dispatchEvent(new CustomEvent('bx-refit'));
        this.place();
      });
    }

    // Another tab/window saved settings (the lock above all): adopt them instead of
    // writing older values back over them.
    settingsStorage.onChange((key, value) => {
      if (key !== STORAGE_KEY || !value) return;
      try {
        const kept = JSON.parse(value);
        if (!kept || typeof kept !== 'object' || Array.isArray(kept)) return;
        delete kept.hotkey;
        delete kept.theme;
        delete kept.analyzerTheme;
        const migrated = migrateStoredOptions(kept, false);
        if (!migrated) return;
        Object.assign(this.opts, migrated);
        this.apply();
        this.panel.dispatchEvent(new CustomEvent('bx-refit'));
        this.place();
      } catch (_) { /* not ours */ }
    });
  }

  private announce(): void {
    const once = (text: string): void => {
      setTimeout(() => {
        this.say(text);
        clearTimeout(this.toastTimer);
        this.toastTimer = window.setTimeout(() => this.toast?.remove(), 7000);
      }, 1500);
    };
    try {
      const seen = settingsStorage.getItem('nfsu2-blackbox-hello');
      if (!seen) {
        settingsStorage.setItem('nfsu2-blackbox-hello', BLACKBOX_VERSION);
        once(`PRESS ${this.opts.hotkey ? keyName(this.opts.hotkey).toUpperCase() : 'RECORD'} TO RECORD · ⚙ FOR OPTIONS · LIVE FOR TELEMETRY`);
      } else if (seen !== BLACKBOX_VERSION) {
        settingsStorage.setItem('nfsu2-blackbox-hello', BLACKBOX_VERSION);
        once(`BLACKBOX ${BLACKBOX_VERSION} · DELTA TIMES IN FREE ROAM, IN ALL FOUR CITIES · A FASTER ANALYZER`);
      }
    } catch (_) { /* storage blocked */ }
  }

  private place(): void {
    if (this.menu.hidden) return;
    const bounds = this.panel.getBoundingClientRect();
    this.menu.style.setProperty('max-height', (window.innerHeight - 16) + 'px', 'important');
    const width = this.menu.offsetWidth;
    const height = this.menu.offsetHeight;
    const left = bounds.left - width - 6 >= 8 ? bounds.left - width - 6 : Math.min(bounds.right + 6, window.innerWidth - width - 8);
    this.menu.style.setProperty('left', Math.max(8, left) + 'px', 'important');
    this.menu.style.setProperty('top', Math.max(8, Math.min(bounds.top, window.innerHeight - height - 8)) + 'px', 'important');
  }

  private syncPanelAuto(value: string): void {
    const radios = Array.from(this.panel.querySelectorAll<HTMLInputElement>('.bx-auto-radio'));
    const target = radios.find((radio) => radio.value === value);
    if (!target || target.checked) return;
    target.checked = true;
    target.dispatchEvent(new Event('change'));
  }

  private apply(): void {
    const opts = this.opts;
    const common = this.common;
    document.documentElement.setAttribute('data-bx-rec', common ? common.base('rec') : 'ug');
    const noLive = Boolean(window.SLPTuningUtils_NFSU2_NO_LIVE) || !this.livePresent();
    this.menu.querySelectorAll<HTMLElement>('[data-part]').forEach((element) => {
      element.style.display = noLive && element.dataset.part === 'live' ? 'none' : '';
    });
    PARTS.forEach(([id]) => {
      if (id === 'live') {
        this.panel.classList.toggle('bx-no-live', noLive);
        this.panel.classList.toggle('bx-hide-live', !opts.show[id]);
      } else this.panel.classList.toggle('bx-no-' + id, !opts.show[id]);
    });
    const bare = shouldUseBareLayout(opts, visibleButtonCount(opts.show, noLive));
    this.panel.classList.toggle('bx-bare', bare);
    this.panel.classList.toggle('bx-shrink', Boolean(opts.shrink));
    this.panel.classList.toggle('bx-locked', Boolean(opts.locked));
    this.panel.classList.toggle('bx-borderless', Boolean(opts.borderless));
    this.panel.style.setProperty('--bx-alpha', String(opts.alpha));
    this.panel.style.setProperty('transform', opts.scale === 1 ? 'none' : `scale(${opts.scale})`, 'important');
    this.panel.style.setProperty('transform-origin', this.panel.style.left ? 'top left' : 'top right', 'important');

    this.menu.querySelectorAll<HTMLInputElement>('[data-s]').forEach((element) => { element.checked = Boolean(opts.show[element.dataset.s!]); });
    this.menu.querySelectorAll<HTMLInputElement>('[data-b]').forEach((element) => {
      const key = element.dataset.b!;
      element.checked = key === 'bare' ? bare : Boolean(opts[key]);
    });
    this.menu.querySelectorAll<HTMLInputElement>('[data-r]').forEach((element) => { element.value = String(opts[element.dataset.r!]); });
    this.menu.querySelectorAll<HTMLSelectElement>('[data-f]').forEach((element) => { element.value = String(opts[element.dataset.f!] || 'zip'); });
    this.menu.querySelectorAll<HTMLInputElement>('[data-n]').forEach((element) => { element.value = String(opts[element.dataset.n!]); });
    this.menu.querySelectorAll<HTMLInputElement>('[data-auto]').forEach((element) => {
      element.checked = element.value === (opts.autoStart || 'off');
    });
    this.menu.querySelectorAll<HTMLInputElement>('[data-c]').forEach((element) => {
      const box = this.panel.querySelector<HTMLInputElement>('.' + element.dataset.c!);
      if (box) element.checked = box.checked;
    });
    this.menu.querySelector<HTMLElement>('[data-keynote]')!.textContent = `Record / stop key: ${keyName(opts.hotkey)} · change it under Keys.`;
    this.recordButton.title = opts.hotkey ? `Record / stop (${keyName(opts.hotkey)})` : 'Record / stop';
    const stopSeconds = this.panel.querySelector<HTMLInputElement>('.bx-stop-sec');
    if (stopSeconds) {
      const seconds = Math.round(Number(opts.idleSeconds));
      stopSeconds.value = String(Number.isFinite(seconds) && seconds > 0 ? Math.min(60, Math.max(1, seconds)) : 5);
    }
  }

  private changed(): void {
    this.save();
    this.show();
  }

  private show(): void {
    this.apply();
    this.panel.dispatchEvent(new CustomEvent('bx-refit'));
    this.place();
  }

  private setOpen(open: boolean): void {
    const menu = this.menu;
    menu.hidden = !open;
    if (!open) {
      if (menu.hasAttribute('popover')) {
        try { menu.hidePopover(); } catch (_) { /* closed */ }
        menu.removeAttribute('popover');
      }
      menu.remove();
      if (this.common && this.common.restyle) this.common.restyle();
      return;
    }
    (this.panel.parentElement || document.body).appendChild(menu);
    // only one menu at a time: the live telemetry's closes
    window.dispatchEvent(new CustomEvent('nfsu2-blackbox-menu', { detail: 'rec' }));
    if (this.panel.hasAttribute('popover')) {
      menu.setAttribute('popover', 'manual');
      try { menu.showPopover(); } catch (_) { menu.removeAttribute('popover'); }
    }
    this.apply();
    if (this.common) {
      this.common.refresh();
      if (this.common.restyle) this.common.restyle();
    }
    this.place();
  }

  private say(text: string): void {
    if (!this.toast) {
      this.toast = document.createElement('div');
      this.toast.id = 'nfsu2-blackbox-toast';
    }
    this.toast.textContent = text;
    const host = this.panel.parentElement || document.body;
    host.appendChild(this.toast);
    if (this.panel.hasAttribute('popover')) {
      this.toast.setAttribute('popover', 'manual');
      try { this.toast.showPopover(); } catch (_) { this.toast.removeAttribute('popover'); }
    } else this.toast.removeAttribute('popover');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toast?.remove(), Math.max(1400, Math.min(4500, text.length * 45)));
  }
}

export function installOptions(): void {
  const panel = document.getElementById('nfsu2-blackbox') as HTMLElement | null;
  const head = panel && panel.querySelector<HTMLElement>('.bx-head');
  const recordButton = panel && panel.querySelector<HTMLButtonElement>('.bx-rec');
  if (!panel || !head || !recordButton || head.querySelector('.bx-cog')) return;
  new RecorderOptionsMenu(panel, head, recordButton).install();
}
