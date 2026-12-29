// Extension View: analyzer.html in an iframe, moved with the take over the
// postMessage protocol. Only this target can do that (the userscript page CSP
// forbids frames, and a widget has no iframes at all).
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import { takeTitle } from '@nfsu2/common/io/takeTitle';
import type { TelemetryTake } from '@nfsu2/common/telemetry/compat/format/schema/TelemetrySchema';
import { pageTranslator } from '@nfsu2/common/i18n/PageTranslator';
import type { AnalyzerTakePrepare } from '../../ui/control';
const ANALYZER_URL = 'analyzer.html';
const VIEW_GEOMETRY_KEY = 'nfsu2-blackbox-view';
const ANALYZER_MESSAGE = {
  TAKE: 'nfsu2-blackbox-csv',
  READY: 'nfsu2-blackbox-ready',
  CLOSE: 'nfsu2-blackbox-close',
  LOADING: 'nfsu2-blackbox-loading',
  LOADED: 'nfsu2-blackbox-loaded',
};

export interface ViewerTake {
  csv?: string;
  prepare?: AnalyzerTakePrepare | null;
  name: string;
}

interface ViewerGeometry {
  x?: number;
  y?: number;
  w?: number;
  h?: number;
}

interface ViewerSession {
  element: HTMLElement;
  frame: HTMLIFrameElement;
  ready: boolean;
  note: HTMLElement;
  fileLabel: HTMLElement;
  resizeObserver: ResizeObserver | null;
}

export interface ExtensionViewer {
  open(take?: ViewerTake): void;
  close(): void;
}

export class ExtensionAnalyzerViewer implements ExtensionViewer {
  private session: ViewerSession | null = null;
  private handed: ViewerTake | null = null;
  private posting = 0;
  private savedGeometry: ViewerGeometry | null = null;
  private readonly frameOrigin: string = (() => {
    try { return new URL(chrome.runtime.getURL('')).origin; } catch (_) { return '*'; }
  })();

  constructor(
    private readonly panel: HTMLElement,
    private readonly getRecorderTake: () => ViewerTake,
  ) {
    window.addEventListener('resize', () => {
      if (!this.session) return;
      const bounds = this.session.element.getBoundingClientRect();
      this.position(bounds.left, bounds.top);
    });
    window.addEventListener('message', (event) => this.onMessage(event));
    // Escape closes the preview even when the iframe is not the focused frame.
    document.addEventListener('keydown', (event) => {
      if (this.session && event.key === 'Escape') this.close();
    });
    // The game moves its fullscreen element in and out of the top layer; the
    // preview has to sit in the same place as the panel to stay visible.
    document.addEventListener('fullscreenchange', () => {
      if (!this.session) return;
      setTimeout(() => {
        const session = this.session;
        if (!session) return;
        const host = this.panel.parentElement || document.body;
        if (session.element.parentElement !== host) host.appendChild(session.element);
        this.syncTopLayer();
      }, 0);
    });
    // Reload BLACKBOX: an open analyzer is closed and opened again on the same take.
    window.addEventListener('nfsu2-blackbox-reload', () => {
      if (!this.session) return;
      const keep = this.handed;
      this.close();
      this.open(keep || undefined);
    });
  }

  private getTake(): ViewerTake {
    return this.handed || this.getRecorderTake();
  }

  private loadSavedGeometry(): ViewerGeometry {
    if (!this.savedGeometry) {
      try { this.savedGeometry = JSON.parse(settingsStorage.getItem(VIEW_GEOMETRY_KEY) || '{}') || {}; }
      catch (_) { this.savedGeometry = {}; }
    }
    return this.savedGeometry!;
  }

  private persistGeometry(patch: Partial<ViewerGeometry>): void {
    Object.assign(this.loadSavedGeometry(), patch);
    try { settingsStorage.setItem(VIEW_GEOMETRY_KEY, JSON.stringify(this.savedGeometry)); } catch (_) { /* session only */ }
  }

  private persistCurrentGeometry(): void {
    const session = this.session;
    if (!session) return;
    const bounds = session.element.getBoundingClientRect();
    this.persistGeometry({ x: bounds.left, y: bounds.top, w: bounds.width, h: bounds.height });
  }

  private setImportantStyle(element: HTMLElement, property: string, value: string): void {
    element.style.setProperty(property, value, 'important');
  }

  // The preview is a window over the game: it can be moved and resized, and keeps
  // its place and size like the panel does.
  private position(left: number, top: number, width?: number, height?: number): void {
    const session = this.session;
    if (!session) return;
    const element = session.element;
    if (typeof width === 'number' && width > 0) this.setImportantStyle(element, 'width', Math.min(width, window.innerWidth - 24) + 'px');
    if (typeof height === 'number' && height > 0) this.setImportantStyle(element, 'height', Math.min(height, window.innerHeight - 24) + 'px');
    const maxLeft = Math.max(0, window.innerWidth - element.offsetWidth);
    const maxTop = Math.max(0, window.innerHeight - element.offsetHeight);
    this.setImportantStyle(element, 'left', Math.min(Math.max(0, left), maxLeft) + 'px');
    this.setImportantStyle(element, 'top', Math.min(Math.max(0, top), maxTop) + 'px');
    this.setImportantStyle(element, 'right', 'auto');
    this.setImportantStyle(element, 'bottom', 'auto');
  }

  private defaultGeometry(): Required<ViewerGeometry> {
    const width = Math.min(1100, Math.round(window.innerWidth * 0.8));
    const height = Math.min(780, Math.round(window.innerHeight * 0.82));
    return {
      w: width,
      h: height,
      x: Math.round((window.innerWidth - width) / 2),
      y: Math.round((window.innerHeight - height) / 2),
    };
  }

  private analyzerPageUrl(): string {
    try {
      // The theme rides in a message once the frame is ready (base and custom).
      return chrome.runtime.getURL(ANALYZER_URL) + '?embed=1';
    } catch (_) { return ''; }
  }

  // The analyzer frame is the extension's own page: messages go to its origin only
  // (a page that swapped the frame for its own could otherwise read the take), and
  // only its answers are listened to.
  private async postTakeToAnalyzer(): Promise<void> {
    const session = this.session;
    const take = this.getTake();
    if (!session || !session.ready || (!take.prepare && !take.csv)) return;
    const token = ++this.posting;
    session.note.textContent = 'loading\u2026';
    try {
      const live: TelemetryTake | null = take.prepare ? await take.prepare() : null;
      if (this.session !== session || !session.ready || token !== this.posting) return;
      const payload = live
        ? {
            type: ANALYZER_MESSAGE.TAKE,
            take: { columns: live.columns, n: live.n, sourceName: live.sourceName, infoRows: live.infoRows },
            name: take.name,
          }
        : { type: ANALYZER_MESSAGE.TAKE, csv: take.csv, name: take.name };
      session.frame.contentWindow!.postMessage(payload, this.frameOrigin);
    } catch (error) {
      if (this.session === session) {
        session.note.textContent = 'could not open the take';
        console.error('[nfsu2-blackbox] analyzer:', error);
      }
    }
  }

  close(): void {
    const session = this.session;
    if (!session) return;
    this.persistCurrentGeometry();
    if (session.resizeObserver) {
      session.resizeObserver.disconnect();
      session.resizeObserver = null;
    }
    if (session.element.hasAttribute('popover')) {
      try { session.element.hidePopover(); } catch (_) { /* already closed */ }
    }
    session.element.remove();
    pageTranslator.forget(session.element);
    this.session = null;
  }

  // When the game fullscreens an element that cannot hold children, the panel
  // goes into the top layer with the Popover API; the preview follows it.
  private syncTopLayer(): void {
    const session = this.session;
    if (!session) return;
    if (this.panel.hasAttribute('popover')) {
      if (!session.element.hasAttribute('popover')) session.element.setAttribute('popover', 'manual');
      try { session.element.showPopover(); } catch (_) { /* already open or unavailable */ }
    } else if (session.element.hasAttribute('popover')) {
      try { session.element.hidePopover(); } catch (_) { /* already closed */ }
      session.element.removeAttribute('popover');
    }
  }

  open(takeParameter?: ViewerTake): void {
    const hasTake = (take: ViewerTake | null | undefined): take is ViewerTake =>
      Boolean(take && (take.prepare || take.csv));
    this.handed = hasTake(takeParameter) ? takeParameter : null;
    // without a take the analyzer opens empty, to drop recordings into
    const take = takeParameter !== undefined && !hasTake(takeParameter) ? { prepare: null, name: '' } : this.getTake();

    // Already open: show the take it holds now and reload it.
    if (this.session) {
      if (take.prepare || take.csv) {
        this.session.fileLabel.textContent = takeTitle(take.name);
        void this.postTakeToAnalyzer();
      }
      return;
    }

    const url = this.analyzerPageUrl();
    if (!url) return;

    const element = document.createElement('div');
    element.id = 'nfsu2-blackbox-view';
    element.innerHTML = `
      <div class="bxv-bar">
        <span class="bxv-title">ANALYZER</span>
        <span class="bxv-file"></span>
        <span class="bxv-note"></span>
        <button type="button" class="bxv-close" tabindex="-1">Close</button>
      </div>
      <iframe class="bxv-frame" title="Blackbox analyzer"></iframe>
      <div class="bxv-grip" title="Resize"></div>
    `;

    const frame = element.querySelector<HTMLIFrameElement>('.bxv-frame')!;
    const note = element.querySelector<HTMLElement>('.bxv-note')!;
    const fileLabel = element.querySelector<HTMLElement>('.bxv-file')!;
    const closeButton = element.querySelector<HTMLElement>('.bxv-close')!;
    const bar = element.querySelector<HTMLElement>('.bxv-bar')!;
    const grip = element.querySelector<HTMLElement>('.bxv-grip')!;

    this.session = { element, frame, ready: false, note, fileLabel, resizeObserver: null };
    frame.src = url;
    fileLabel.textContent = take.prepare || take.csv ? takeTitle(take.name) : '';
    closeButton.addEventListener('click', () => this.close());
    this.bindDrag(bar, element);
    this.bindResize(grip, element);

    (this.panel.parentElement || document.body).appendChild(element);
    pageTranslator.watch(element);
    const geometry = this.loadSavedGeometry();
    const fallback = this.defaultGeometry();
    this.position(
      typeof geometry.x === 'number' ? geometry.x : fallback.x,
      typeof geometry.y === 'number' ? geometry.y : fallback.y,
      geometry.w || fallback.w,
      geometry.h || fallback.h,
    );
    this.syncTopLayer();

    if (typeof ResizeObserver === 'function') {
      let frameRequest = 0;
      const observer = new ResizeObserver(() => {
        if (frameRequest) return;
        frameRequest = requestAnimationFrame(() => {
          frameRequest = 0;
          this.persistCurrentGeometry();
        });
      });
      observer.observe(element);
      this.session.resizeObserver = observer;
    }

    // A page that blocks extension frames leaves the window empty: say so.
    setTimeout(() => {
      const current = this.session;
      if (!current || current.ready) return;
      current.note.textContent = 'the analyzer page did not load';
    }, 8000);
  }

  // Drag by the bar, resize by the corner grip: no native resize box, which the
  // iframe would cover.
  private bindDrag(bar: HTMLElement, element: HTMLElement): void {
    let dragOrigin: { offsetX: number; offsetY: number } | null = null;
    bar.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || (event.target as HTMLElement).closest('button')) return;
      const bounds = element.getBoundingClientRect();
      dragOrigin = { offsetX: event.clientX - bounds.left, offsetY: event.clientY - bounds.top };
      bar.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    bar.addEventListener('pointermove', (event) => {
      if (!dragOrigin) return;
      this.position(event.clientX - dragOrigin.offsetX, event.clientY - dragOrigin.offsetY);
    });
    const finishDrag = (): void => {
      if (!dragOrigin) return;
      dragOrigin = null;
      this.persistCurrentGeometry();
    };
    bar.addEventListener('pointerup', finishDrag);
    bar.addEventListener('pointercancel', finishDrag);
  }

  private bindResize(grip: HTMLElement, element: HTMLElement): void {
    let resizeOrigin: { pointerX: number; pointerY: number; width: number; height: number; left: number; top: number } | null = null;
    grip.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      const bounds = element.getBoundingClientRect();
      resizeOrigin = {
        pointerX: event.clientX,
        pointerY: event.clientY,
        width: bounds.width,
        height: bounds.height,
        left: bounds.left,
        top: bounds.top,
      };
      grip.setPointerCapture(event.pointerId);
      event.preventDefault();
      event.stopPropagation();
    });
    grip.addEventListener('pointermove', (event) => {
      if (!resizeOrigin) return;
      const width = Math.max(360, Math.min(window.innerWidth - 24, resizeOrigin.width + event.clientX - resizeOrigin.pointerX));
      const height = Math.max(220, Math.min(window.innerHeight - 24, resizeOrigin.height + event.clientY - resizeOrigin.pointerY));
      this.position(resizeOrigin.left, resizeOrigin.top, width, height);
    });
    const finishResize = (): void => {
      if (!resizeOrigin) return;
      resizeOrigin = null;
      this.persistCurrentGeometry();
    };
    grip.addEventListener('pointerup', finishResize);
    grip.addEventListener('pointercancel', finishResize);
  }

  private onMessage(event: MessageEvent): void {
    const session = this.session;
    if (!session || event.source !== session.frame.contentWindow) return;
    const frameOrigin = this.frameOrigin;
    if (frameOrigin !== '*' && event.origin !== frameOrigin) return;
    const data = event.data;
    if (!data || typeof data !== 'object') return;

    // a theme made or imported in the analyzer joins the recorder's list
    if (data.type === 'nfsu2-blackbox-theme-add') {
      const themes = window.SLPTuningUtils_NFSU2Theme;
      if (themes && themes.addCustom) themes.addCustom(data.theme);
      return;
    }
    // the analyzer's "Reload" button: BLACKBOX reloads, the analyzer with it
    if (data.type === 'nfsu2-blackbox-reload') {
      window.dispatchEvent(new CustomEvent('nfsu2-blackbox-reload'));
      return;
    }
    if (data.type === 'nfsu2-blackbox-language') window.SLPTuningUtils_NFSU2Theme?.setLanguage(String(data.language));
    else if (data.type === 'nfsu2-blackbox-theme') {
      const theme = window.SLPTuningUtils_NFSU2Theme;
      if (theme) theme.fromAnalyzer(String(data.theme), Boolean(data.all));
    } else if (data.type === ANALYZER_MESSAGE.READY) {
      session.ready = true;
      // A custom theme's colours cannot ride in the address: they are sent once it is ready.
      const theme = window.SLPTuningUtils_NFSU2Theme;
      const message = theme && theme.message ? theme.message() : null;
      if (message && session.frame.contentWindow) session.frame.contentWindow.postMessage(message, this.frameOrigin);
      void this.postTakeToAnalyzer();
    } else if (data.type === ANALYZER_MESSAGE.CLOSE) {
      this.close();
    } else if (data.type === ANALYZER_MESSAGE.LOADING) {
      session.note.textContent = 'loading\u2026';
    } else if (data.type === ANALYZER_MESSAGE.LOADED) {
      session.note.textContent = 'loaded ' + takeTitle(String(data.name || ''));
    }
  }
}

export function createExtensionViewer(panel: HTMLElement, getRecorderTake: () => ViewerTake): ExtensionViewer {
  return new ExtensionAnalyzerViewer(panel, getRecorderTake);
}
