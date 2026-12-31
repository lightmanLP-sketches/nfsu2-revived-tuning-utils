// The analyzer in the reader's language, and the picker for it in the top bar. By itself the
// analyzer keeps the choice in its settings; in the game the recorder keeps it for all the tools.
import { markPageFont } from '@nfsu2/common/i18n/typography';
import type { AnalyzerHost } from '../app/environment';
import type { Settings } from '../model';
import { AUTO, LANGUAGES } from '@nfsu2/common/i18n/languages';
import { LanguageSetting } from '@nfsu2/common/i18n/LanguageSetting';
import { pageTranslator } from '@nfsu2/common/i18n/PageTranslator';
import { type LoadMessages, translator } from '@nfsu2/common/i18n/Translator';

export interface AnalyzerLanguageDeps {
  document: Document;
  settings: () => Settings;
  keep: () => void;
  /** the pictures are drawn again: they do not follow the page by themselves */
  redraw: () => void;
  isTorn: () => boolean;
  host?: AnalyzerHost;
  /** where the languages are; without it the page it is in decides */
  load?: LoadMessages;
}

export class AnalyzerLanguage {
  private readonly own: LanguageSetting | null;

  constructor(private readonly deps: AnalyzerLanguageDeps) {
    this.own = deps.load ? new LanguageSetting(deps.load) : null;
    const { document, host } = deps;
    const page = document.getElementById('layout')!.getRootNode();
    if (page === globalThis.document) markPageFont();
    pageTranslator.watch(page === globalThis.document ? globalThis.document.body : page);
    const picker = this.picker;
    if (picker) {
      picker.append(...[[AUTO, 'Same as the browser'], ...Object.entries(LANGUAGES)].map(([value, name]) => new Option(name, value)));
      if (__TARGET__ === 'widget') picker.hidden = true;
      if (!this.own && host?.language) deps.settings().language = host.language;
    }
    const leave = translator.onChange(() => {
      if (deps.isTorn()) {
        leave();
        pageTranslator.forget(page);
      } else deps.redraw();
    });
  }

  private get picker(): HTMLSelectElement | null {
    return this.deps.document.getElementById('language') as HTMLSelectElement | null;
  }

  /** After the settings were read or changed. */
  follow(): void {
    const { language } = this.deps.settings();
    if (this.picker) this.picker.value = language;
    void this.own?.use(language);
  }

  pick(language: string): void {
    this.deps.settings().language = language;
    this.deps.keep();
    this.follow();
    this.deps.host?.post?.({ type: 'nfsu2-blackbox-language', language });
  }
}
