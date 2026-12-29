// A widget speaks the language of the site it is in: it has no page or setting of its own to ask.
import type { WidgetApi } from '../widget-api';
import { AUTO, resolveLanguage } from './languages';
import { pageTranslator } from './PageTranslator';
import { type LoadMessages, translator } from './Translator';

export function followSiteLanguage(api: WidgetApi | undefined, load: LoadMessages): void {
  const follow = (): void => {
    void translator.use(resolveLanguage(AUTO, [api?.lang ?? navigator.language]), load);
  };
  follow();
  pageTranslator.watch(document.body);
  api?.on?.('lang', follow);
}
