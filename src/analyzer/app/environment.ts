import type { LoadMessages } from '@nfsu2/common/i18n/Translator';
import type { Scope } from '../contracts';
import type { SettingsStorage } from '@nfsu2/common/storage/SettingsStorage';

interface HostWindow extends Window {
  SLPTuningUtils_NFSU2_NO_STORE?: boolean;
}

export interface AnalyzerHost {
  /** the language setting of the tools it is part of */
  language?: string;
  theme?: string;
  custom?: unknown;
  post?: (message: any) => void;
}

export type AnalyzerScope = Partial<Omit<Scope, 'scroll' | 'addEventListener'>> & {
  document?: Document;
  scroll?: Scope['scroll'];
  addEventListener?: Scope['addEventListener'];
  host?: AnalyzerHost;
  /** where the settings are kept; the page's own storage unless the host gives another */
  settings?: SettingsStore;
  /** the host's shared store for the analyzer recordings, when there is one */
  sharedStorage?: SettingsStorage;
  /** where the languages are, for an analyzer with a page of its own */
  loadMessages?: LoadMessages;
};

export type SettingsStore = Pick<Storage, 'getItem' | 'setItem'>;

/** Owns the host document bridge, embed messaging and settings persistence. */
/** Every part of the page, for the copy of it inside a saved report: one that is missing stops the report. */
export const PAGE_PARTS = [
  'header', '#toast', '#veil', '#job', '#tourframe', '#tour', '#topbtn', '#loading', '#drop', '#sheetsonly', '#dragover', '#clearer', '#cropper', '#help', '#layout',
];

export class AnalyzerEnvironment {
  readonly document: Document;
  readonly scroll: Scope['scroll'];
  readonly addEventListener: Scope['addEventListener'];
  readonly report: boolean;
  readonly embed: boolean;
  readonly messages = {
    TAKE: 'nfsu2-blackbox-csv',
    READY: 'nfsu2-blackbox-ready',
    CLOSE: 'nfsu2-blackbox-close',
    LOADING: 'nfsu2-blackbox-loading',
    LOADED: 'nfsu2-blackbox-loaded',
  } as const;
  readonly shell: string;
  private parentOrigin = '*';
  private readonly givenSettings: SettingsStore | undefined;

  constructor(scope: AnalyzerScope) {
    this.document = scope.document || globalThis.document;
    this.givenSettings = scope.settings;
    this.scroll = scope.scroll || {
      get y() {
        return globalThis.scrollY;
      },
      to: (first: number | { top: number; behavior?: ScrollBehavior }, second?: number) =>
        typeof first === 'number' ? globalThis.scrollTo(first, second) : globalThis.scrollTo(first),
    };
    this.addEventListener =
      scope.addEventListener ||
      ((type, listener, options) => globalThis.addEventListener(type, listener as EventListener, options));
    this.report = !!this.document.getElementById('embedded');
    this.embed = new URLSearchParams(location.search).get('embed') === '1';
    this.shell = PAGE_PARTS
      .map((q) => this.document.querySelector(q).outerHTML)
      .join('\n');
  }

  get storageBlocked(): boolean {
    if (__TARGET__ === 'widget') return true;
    return (
      this.report ||
      this.embed ||
      (typeof window !== 'undefined' && Boolean((window as HostWindow).SLPTuningUtils_NFSU2_NO_STORE))
    );
  }

  readSettings(): unknown {
    if (this.report || this.embed) return null;
    const storage = this.givenSettings ?? (__TARGET__ === 'widget' ? null : localStorage);
    if (!storage) return null;
    try {
      return JSON.parse(storage.getItem('bbx-settings')) || null;
    } catch (e) {
      return null;
    }
  }

  loadSettings(target: object): void {
    const saved = this.readSettings();
    if (saved && typeof saved === 'object') Object.assign(target, saved);
  }

  keepSettings(settings: unknown): void {
    if (this.report || this.embed) return;
    const storage = this.givenSettings ?? (__TARGET__ === 'widget' ? null : localStorage);
    if (!storage) return;
    try {
      storage.setItem('bbx-settings', JSON.stringify(settings));
    } catch (e) {}
  }

  embedPost(message: unknown): void {
    if (this.embed && window.parent !== window) window.parent.postMessage(message, this.parentOrigin);
  }

  setEmbedParentOrigin(value: string): void {
    this.parentOrigin = value;
  }
}
