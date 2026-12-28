// Which theme each tool wears, and the page styles a custom theme (or one being
// edited by hand) applies to the recorder and live overlay. Also exposes the
// page-level analyzer theme bridge.
import type { SettingsContext, ThemeFile } from './contracts';
import { SETS, cleanTheme, newThemeId } from './themes';
import { say, pickJson } from './util';

// The extension's analyzer frame accepts messages only from its own origin.
function frameOrigin(): string {
  if (__TARGET__ !== 'extension') return '*';
  try { return new URL(chrome.runtime.getURL('')).origin; } catch (_) { return '*'; }
}

export class ThemeLook {
  private sheet: CSSStyleSheet | null = null;
  private readonly ctx: SettingsContext;

  constructor(ctx: SettingsContext) {
    this.ctx = ctx;
    ctx.customCss = () => this.customCss();
  }

  get store() { return this.ctx.store; }

  customOf(value: unknown): ThemeFile | null {
    return typeof value === 'string' && value.startsWith('c:')
      ? this.store.customThemes[value.slice(2)] || null
      : null;
  }

  private menuOpen(): boolean {
    const menu = document.getElementById('nfsu2-blackbox-menu');
    return Boolean(menu && menu.isConnected && !(menu as HTMLElement).hidden);
  }

  showing(): boolean {
    return Boolean(this.ctx.draft && this.ctx.draft.dirty && this.menuOpen());
  }

  private draftTheme(): ThemeFile | null {
    const draft = this.ctx.draft;
    return draft ? { kind: 'nfsu2-blackbox-theme', version: 1, name: draft.name, base: draft.base, colors: draft.colors } : null;
  }

  private recorderTheme(): ThemeFile | null {
    return this.showing() ? this.draftTheme() : this.customOf(this.store.themeRec);
  }

  liveTheme(): ThemeFile | null {
    return this.showing() ? this.draftTheme() : this.customOf(this.store.themeLive);
  }

  /** The built-in look a tool's theme derives its shapes from. */
  baseOf(value: unknown): string {
    const custom = this.customOf(value);
    return custom ? custom.base : (value === 'c:' ? 'ug' : String(value));
  }

  private static rgb(hex: string): number[] {
    let value = hex.replace('#', '');
    if (value.length === 3) value = value.split('').map((part) => part + part).join('');
    return [0, 2, 4].map((index) => parseInt(value.substr(index, 2), 16));
  }

  private static rgba(hex: string, alpha: number): string {
    return `rgba(${ThemeLook.rgb(hex).join(',')},${alpha})`;
  }

  /** Drawing colours for the live overlay. */
  liveLook(theme: ThemeFile): Record<string, string> {
    const colors = theme.colors;
    return {
      fg: colors.text,
      soft: colors.dim,
      cool: colors.accent2,
      go: colors.good,
      stop: colors.bad,
      needle: colors.needle,
      track: ThemeLook.rgba(colors.text, 0.14),
      ring: ThemeLook.rgba(colors.accent2, 0.55),
      face: ThemeLook.rgba(colors.background, 0.6),
    };
  }

  /** Page styles for the recorder and overlay when they wear a custom theme. */
  customCss(): void {
    const chunks: string[] = [];
    const recorder = this.recorderTheme();
    if (recorder) {
      const colors = recorder.colors;
      const prefix = '#nfsu2-blackbox';
      chunks.push(`${prefix}, ${prefix}-menu, ${prefix}-prompt, ${prefix}-toast, ${prefix}-dprompt { background: ${ThemeLook.rgba(colors.background, 0.92)} !important; border-color: ${colors.line} !important; color: ${colors.text} !important; --bxsb: ${colors.accent}; }
${prefix} .bx-head, ${prefix}-menu .bxm-title, ${prefix}-prompt .bxp-title { color: ${colors.accent} !important; }
${prefix} .bx-dot { background: ${colors.accent2} !important; }
${prefix}.bx-live .bx-dot, ${prefix}.bx-running .bx-dot { background: ${colors.bad} !important; }
${prefix}.bx-live .bx-head, ${prefix}.bx-running .bx-head { color: ${colors.bad} !important; }
${prefix} button, ${prefix}-menu button, ${prefix}-prompt button, ${prefix}-dprompt button, ${prefix} select, ${prefix}-menu select, ${prefix}-menu input[type=number], ${prefix} .bx-stop-sec, ${prefix}-prompt input { background: ${colors.panel} !important; border-color: ${colors.line} !important; color: ${colors.text} !important; }
${prefix} button:hover:not(:disabled), ${prefix}-menu button:hover, ${prefix}-prompt button:hover { background: ${colors.accent} !important; border-color: ${colors.accent} !important; color: ${colors.background} !important; }
${prefix} .bx-rec, ${prefix}-prompt .bxp-save { border-color: ${colors.accent} !important; }
${prefix} .bx-stats, ${prefix} .bx-car, ${prefix} .bx-auto, ${prefix}-menu .bxm-note, ${prefix}-prompt .bxp-text { color: ${colors.dim} !important; }
${prefix}-menu .bxm-h, ${prefix}-menu .bxm-sub, ${prefix}-menu .bxm-divider { color: ${colors.accent2} !important; border-color: ${colors.line} !important; }
${prefix}-menu input, ${prefix} input { accent-color: ${colors.accent} !important; }
${prefix}-prompt .bxp-time { background: ${colors.accent} !important; }`);
    }
    const live = this.liveTheme();
    if (live) {
      const colors = live.colors;
      const prefix = '#nfsu2-blackbox-live';
      chunks.push(`${prefix}, ${prefix}-free .bxl-piece { background: rgba(${ThemeLook.rgb(colors.background).join(',')}, var(--bxl-backing, 0.6)) !important; border-color: ${colors.line} !important; color: ${colors.text} !important; --bxsb: ${colors.accent}; }
${prefix} .bxl-bar span { color: ${colors.accent} !important; }
${prefix} .bxl-menu { background: ${ThemeLook.rgba(colors.background, 0.97)} !important; border-color: ${colors.line} !important; color: ${colors.text} !important; }
${prefix} button, ${prefix} select, ${prefix} .bxl-menu input[type=number] { background: ${colors.panel} !important; border-color: ${colors.line} !important; color: ${colors.text} !important; }
${prefix} button:hover { background: ${colors.accent} !important; border-color: ${colors.accent} !important; color: ${colors.background} !important; }
${prefix} .bxl-sec > summary, ${prefix} .bxl-sub, ${prefix} .bxl-divider { color: ${colors.accent2} !important; border-color: ${colors.line} !important; }
${prefix} .bxl-note { color: ${colors.dim} !important; }
${prefix} input { accent-color: ${colors.accent} !important; }`);
    }
    this.themeSheet(chunks.join('\n'));
  }

  /** Swaps the one custom-theme stylesheet in place as the theme changes. */
  themeSheet(css: string): void {
    if (typeof CSSStyleSheet === 'function' && 'adoptedStyleSheets' in document) {
      try {
        if (!this.sheet) this.sheet = new CSSStyleSheet();
        this.sheet.replaceSync(css);
        const adopted = document.adoptedStyleSheets;
        const has = adopted.includes(this.sheet);
        if (css && !has) document.adoptedStyleSheets = [...adopted, this.sheet];
        if (!css && has) document.adoptedStyleSheets = adopted.filter((sheet) => sheet !== this.sheet);
        return;
      } catch (_) { /* Fall through to a style element. */ }
    }
    let element = document.getElementById('nfsu2-blackbox-custom-theme');
    if (!css) { element?.remove(); return; }
    if (!element) {
      element = document.createElement('style');
      element.id = 'nfsu2-blackbox-custom-theme';
      (document.head || document.documentElement).appendChild(element);
    }
    element.textContent = css;
  }

  importTheme(): void {
    pickJson(async (file) => {
      try {
        const theme = cleanTheme(JSON.parse(await file.text()));
        const id = newThemeId(theme.name);
        this.store.customThemes = Object.assign({}, this.store.customThemes, { [id]: theme });
        this.ctx.changed();
        say(`THEME "${theme.name.toUpperCase()}" ADDED · PICK IT UNDER THEMES`);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        say('THAT THEME DID NOT WORK: ' + message.toUpperCase());
      }
    });
  }

  private notifyAnalyzer(message: unknown): void {
    const frame = document.querySelector('#nfsu2-blackbox-view .bxv-frame') as HTMLIFrameElement | null;
    if (frame && frame.contentWindow) frame.contentWindow.postMessage(message, frameOrigin());
    else window.dispatchEvent(new CustomEvent('nfsu2-blackbox-set-theme', { detail: message }));
  }

  setTheme(part: 'rec' | 'live' | 'analyzer', value: string, fromAnalyzer = false): void {
    if (part === 'rec') this.store.themeRec = value;
    else if (part === 'live') this.store.themeLive = value;
    else {
      this.store.themeAnalyzer = value;
      if (!fromAnalyzer) this.notifyAnalyzer(this.analyzerThemeMessage());
    }
  }

  setAll(name: string, fromAnalyzer = false): void {
    const values = SETS[name] || SETS.xyx;
    this.setTheme('rec', values[0]);
    this.setTheme('live', values[1]);
    this.setTheme('analyzer', values[2], fromAnalyzer);
  }

  analyzerThemeMessage(): Record<string, unknown> {
    const custom = this.customOf(this.store.themeAnalyzer);
    return custom
      ? { type: 'nfsu2-blackbox-set-theme', theme: 'custom', custom }
      : { type: 'nfsu2-blackbox-set-theme', theme: this.store.themeAnalyzer };
  }

  base(part: 'rec' | 'live' | 'analyzer'): string {
    if (this.showing() && part !== 'analyzer' && this.ctx.draft) return this.ctx.draft.base;
    const key = part === 'rec' ? 'themeRec' : part === 'live' ? 'themeLive' : 'themeAnalyzer';
    return this.baseOf(this.store[key]);
  }

  installApi(): void {
    const api = {
      fromAnalyzer: (name: string, all: boolean) => {
        const set = all && SETS[name === 'menu' ? 'ug2' : name] ? (name === 'menu' ? 'ug2' : name) : '';
        if (all && set) this.setAll(set, true);
        else if (all) {
          this.setTheme('rec', 'ug');
          this.setTheme('live', 'ug');
          this.setTheme('analyzer', name, true);
        } else if (name !== 'custom') this.setTheme('analyzer', name, true);
        this.ctx.changed();
      },
      refresh: () => this.ctx.changed(),
      message: () => this.analyzerThemeMessage(),
      addCustom: (theme: unknown) => {
        let clean: ThemeFile;
        try { clean = cleanTheme(theme); } catch (_) { return; }
        const same = Object.entries(this.store.customThemes)
          .find(([, existing]) => existing.name.toLowerCase() === clean.name.toLowerCase());
        const id = same ? same[0] : newThemeId(clean.name);
        this.store.customThemes = Object.assign({}, this.store.customThemes, { [id]: clean });
        this.store.themeAnalyzer = 'c:' + id;
        this.ctx.changed();
      },
    };
    window.SLPTuningUtils_NFSU2Theme = api;
  }
}
