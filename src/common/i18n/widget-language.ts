// A widget speaks the language of the site it is in: it has no page or setting
// of its own to ask. Its host settings can force English instead.
import type { WidgetApi } from '../widget-api';
import { AUTO, ENGLISH, resolveLanguage } from './languages';
import { pageTranslator } from './PageTranslator';
import { type LoadMessages, translator } from './Translator';

export interface WidgetLanguageControl {
  /** The host's Force English setting: keep the widget English whatever the site speaks. */
  forceEnglish(force: boolean): void;
}

export function widgetLanguage(api: WidgetApi | undefined, forceEnglish: boolean): string {
  return forceEnglish ? ENGLISH : resolveLanguage(AUTO, [api?.lang ?? navigator.language]);
}

export function followSiteLanguage(api: WidgetApi | undefined, load: LoadMessages): WidgetLanguageControl {
  let forcedEnglish = false;
  const follow = (): void => {
    void translator.use(widgetLanguage(api, forcedEnglish), load);
  };
  follow();
  pageTranslator.watch(document.body);
  api?.on?.('lang', follow);
  return {
    forceEnglish(force: boolean): void {
      const next = Boolean(force);
      if (forcedEnglish === next) return;
      forcedEnglish = next;
      follow();
    },
  };
}
