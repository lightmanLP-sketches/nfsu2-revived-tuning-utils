// Renders the analyzer inside the widget's own document. The widget panel is a
// small overlay; the analyzer opens in the host-framed modal and uses the same
// iframe without reloading. Mounted once and kept (hidden) while the panel is
// back, so playback state survives the switch.
import { createAnalyzer } from '@nfsu2/analyzer/app/index';
import type { LoadFile } from '@nfsu2/analyzer/ui/loading';
import { ANALYZER_CSS, ANALYZER_MARKUP, ANALYZER_APP } from 'virtual:analyzer-assets';
import { widgetApi, type WidgetApi, type WidgetModalState } from '@nfsu2/common/widget-api';
import { afterPaint } from '@nfsu2/common/async/afterPaint';
import { profiler } from '@nfsu2/common/diag/Profiler';
import type { AnalyzerTakePrepare } from '../../ui/control';

const PANEL_ID = 'nfsu2-blackbox';
const HOST_CLASS = 'bx-analyzing';

type AnalyzerLoad = ((files: LoadFile[]) => Promise<void>) & { pause?: () => void };

interface AnalyzerView {
  root: HTMLElement;
  style: HTMLStyleElement;
  back: HTMLButtonElement;
  load: AnalyzerLoad;
}

interface ThemeMessage {
  theme?: string;
  custom?: unknown;
}

interface ThemeBridge {
  message?(): ThemeMessage | null;
  fromAnalyzer?(theme: string, all: boolean): void;
  addCustom?(theme: unknown): void;
}

interface AnalyzerHostBridge {
  theme?: string;
  custom?: unknown;
  post: (message: Record<string, unknown>) => void;
}

export class WidgetAnalyzerHost {
  private view: AnalyzerView | null = null;
  private visible = false;
  private showToken = 0;
  private readonly api: WidgetApi | undefined;

  constructor() {
    this.api = widgetApi();
    if (this.api && typeof this.api.on === 'function') {
      this.api.on('modal', (payload: unknown) => {
        const state = payload && typeof payload === 'object' ? payload as WidgetModalState : {};
        if (!state.open) {
          this.hide();
          return;
        }
        // The host resized the same iframe into/out of the sheet; let the analyzer
        // recalculate its layout and charts.
        window.dispatchEvent(new Event('resize'));
      });
    }
  }

  private themeBridge(): ThemeBridge | undefined {
    return window.SLPTuningUtils_NFSU2Theme as ThemeBridge | undefined;
  }

  private bridge(): AnalyzerHostBridge {
    const themes = this.themeBridge();
    const wanted = themes && themes.message ? themes.message() : null;
    return {
      theme: wanted && wanted.theme ? String(wanted.theme).replace(/^map$/, 'menu') : undefined,
      custom: wanted ? wanted.custom : null,
      post: (message: Record<string, unknown>) => {
        if (!message) return;
        const currentThemes = this.themeBridge();
        if (message.type === 'nfsu2-blackbox-close') this.close();
        else if (message.type === 'nfsu2-blackbox-theme' && currentThemes?.fromAnalyzer) {
          currentThemes.fromAnalyzer(String(message.theme), Boolean(message.all));
        } else if (message.type === 'nfsu2-blackbox-reload') {
          window.dispatchEvent(new CustomEvent('nfsu2-blackbox-reload'));
        } else if (message.type === 'nfsu2-blackbox-theme-add' && currentThemes?.addCustom) {
          currentThemes.addCustom(message.theme);
        }
      },
    };
  }

  private mount(): AnalyzerView {
    const style = document.createElement('style');
    style.id = 'nfsu2-blackbox-css';
    style.textContent = ANALYZER_CSS;
    document.head.appendChild(style);

    const root = document.createElement('div');
    root.id = 'nfsu2-blackbox-analyzer';
    // display:contents keeps the analyzer's markup as flat children of <body>,
    // which is what its stylesheet was written for.
    root.style.display = 'contents';
    root.innerHTML = ANALYZER_MARKUP;

    // The analyzer reads #css and #app back as text when it exports a report.
    // They are inert carriers: a script element with an unknown type never runs.
    for (const [id, text] of [['css', ANALYZER_CSS], ['app', ANALYZER_APP]] as const) {
      const carrier = document.createElement('script');
      carrier.type = 'text/plain';
      carrier.id = id;
      carrier.textContent = text;
      root.appendChild(carrier);
    }
    document.body.appendChild(root);

    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'bx-back';
    back.textContent = '\u2190 recorder';
    back.addEventListener('click', () => this.close());
    document.body.appendChild(back);

    document.body.classList.add(HOST_CLASS);
    // The analyzer's start block reads the page it was given, so the markup has
    // to be in place before the source runs. Its initial theme and changes go
    // through the same bridge as the userscript target.
    const load = createAnalyzer({ host: this.bridge() }) as unknown as AnalyzerLoad;
    this.view = { root, style, back, load };
    return this.view;
  }

  private revealHost(): void {
    const panel = document.getElementById(PANEL_ID);
    document.body.classList.add(HOST_CLASS);
    if (panel) panel.hidden = true;
    document.documentElement.style.overflow = 'auto';
    this.api?.refreshInteractive?.();
  }

  private restoreHost(): void {
    const panel = document.getElementById(PANEL_ID);
    document.body.classList.remove(HOST_CLASS);
    document.documentElement.style.overflow = 'hidden';
    if (panel) panel.hidden = false;
    this.api?.refreshInteractive?.();
  }

  private setVisible(visible: boolean): void {
    this.visible = visible;
    this.showToken++;
    if (visible) {
      this.revealHost();
      return;
    }
    if (this.view) {
      if (typeof this.view.load.pause === 'function') this.view.load.pause();
      this.view.root.style.display = 'none';
      this.view.back.hidden = true;
    }
    this.restoreHost();
  }

  private hide(): void {
    this.setVisible(false);
  }

  close(): void {
    if (this.api && typeof this.api.closeModal === 'function') {
      if (this.api.closeModal()) return;
    }
    this.hide();
  }

  private async mountAndLoad(token: number, prepare: AnalyzerTakePrepare | null, name: string): Promise<void> {
    await afterPaint();
    if (!this.visible || token !== this.showToken) return;
    if (!this.view) {
      const mount = (): AnalyzerView => this.mount();
      this.view = __PROFILE__ ? profiler.time('view.mount', mount) : mount();
    }
    const current = this.view;
    if (!current || !this.visible || token !== this.showToken) return;
    current.root.style.display = '';
    current.back.hidden = false;
    if (!prepare) {
      window.dispatchEvent(new Event('resize'));
      return;
    }
    const take: LoadFile = { name: name || 'blackbox.csv', take: prepare };
    Promise.resolve(current.load([take])).catch((error) => {
      console.error('[nfsu2-blackbox] analyzer:', error);
    });
    // The take arrives with the overlay panel sized for the recorder; tell the analyzer.
    window.dispatchEvent(new Event('resize'));
  }

  show(prepare: AnalyzerTakePrepare | null, name: string): void {
    this.visible = true;
    const token = ++this.showToken;
    this.revealHost();
    void this.mountAndLoad(token, prepare, name);
  }

  open(prepare: AnalyzerTakePrepare | null, name: string): void {
    const runOpen = (): void => {
      if (this.api && typeof this.api.openModal === 'function') {
        if (!this.api.openModal({ title: 'Analyzer' })) return;
      }
      this.show(prepare, name);
    };
    if (__PROFILE__) profiler.time('view.open', runOpen);
    else runOpen();
  }
}

export function createWidgetAnalyzerHost(): WidgetAnalyzerHost {
  return new WidgetAnalyzerHost();
}
