// The recorder in the reader's language: its panel, the settings window, and everything it puts
// into the page later.
import { LanguageSetting } from '@nfsu2/common/i18n/LanguageSetting';
import { pageTranslator } from '@nfsu2/common/i18n/PageTranslator';
import { type LoadMessages, translator } from '@nfsu2/common/i18n/Translator';
import { SettingsWindow } from '@nfsu2/common/ui/settings-window';

export function installLanguage(panel: HTMLElement, load: LoadMessages): void {
  const common = window.SLPTuningUtils_NFSU2Common;
  const settings = new SettingsWindow();
  const language = new LanguageSetting(load);
  pageTranslator.watch(panel);
  pageTranslator.watch(settings.element);
  // the list on the left repeats the titles of the pages
  translator.onChange(() => settings.arrange());
  const follow = (): void => { void language.use(common?.get('language')); };
  follow();
  common?.on(follow);
}
