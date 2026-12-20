// Renders the analyzer inside the widget's own document. The userscript build
// has to fake a document because it renders into the game page; a widget is
// already an isolated iframe with an empty document, so the analyzer simply owns
// it. Mounted once and kept (hidden) when the player goes back to the recorder,
// so its playback state survives the switch.
import { createAnalyzer } from '../../../analyzer/app/index';
import { ANALYZER_CSS, ANALYZER_MARKUP, ANALYZER_APP } from 'virtual:analyzer-assets';

const PANEL_ID = 'nfsu2-blackbox';
const HOST_CLASS = 'bx-analyzing';

interface AnalyzerView {
  root: HTMLElement;
  style: HTMLStyleElement;
  back: HTMLButtonElement;
  load: (files: any[]) => Promise<void>;
}

export class WidgetAnalyzerHost {
  private view: AnalyzerView | null = null;

  private bridge(): { theme?: string; custom?: any; post: (message: any) => void } {
    const themes = window.SLPTuningUtils_NFSU2Theme;
    const wanted = themes && themes.message ? themes.message() : null;
    return {
      theme: wanted ? String(wanted.theme).replace(/^map$/, 'menu') : undefined,
      custom: wanted ? wanted.custom : null,
      post: (message: any) => {
        if (!message) return;
        const themes = window.SLPTuningUtils_NFSU2Theme;
        if (message.type === 'nfsu2-blackbox-close') this.close();
        else if (message.type === 'nfsu2-blackbox-theme' && themes) themes.fromAnalyzer(String(message.theme), Boolean(message.all));
        else if (message.type === 'nfsu2-blackbox-reload') window.dispatchEvent(new CustomEvent('nfsu2-blackbox-reload'));
        else if (message.type === 'nfsu2-blackbox-theme-add' && themes && themes.addCustom) themes.addCustom(message.theme);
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
    const load = createAnalyzer({ host: this.bridge() });
    this.view = { root, style, back, load };
    return this.view;
  }

  close(): void {
    if (!this.view) return;
    const load = this.view.load as typeof this.view.load & { pause?: () => void };
    if (typeof load.pause === 'function') load.pause();
    this.view.root.style.display = 'none';
    this.view.back.hidden = true;
    document.body.classList.remove(HOST_CLASS);
    const panel = document.getElementById(PANEL_ID);
    if (panel) panel.hidden = false;
  }

  open(csv: string, name: string): void {
    const current = this.view || this.mount();
    current.root.style.display = '';
    current.back.hidden = false;
    document.body.classList.add(HOST_CLASS);
    const panel = document.getElementById(PANEL_ID);
    if (panel) panel.hidden = true;

    if (!csv) return; // opened without a take: empty, to load recordings into
    const take = { name: name || 'blackbox.csv', text: async () => csv };
    Promise.resolve(current.load([take])).catch((error) => {
      console.error('[nfsu2-blackbox] analyzer:', error);
    });
    // The take arrives with the dock sized for the recorder; tell the analyzer.
    window.dispatchEvent(new Event('resize'));
  }
}

export function createAnalyzerHost(): (csv: string, name: string) => void {
  const host = new WidgetAnalyzerHost();
  return (csv, name) => host.open(csv, name);
}
