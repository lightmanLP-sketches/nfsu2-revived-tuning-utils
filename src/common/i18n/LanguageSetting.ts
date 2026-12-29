// Keeps the tools in the language of the setting: the one picked, or the reader's own.
import { AUTO, resolveLanguage } from './languages';
import { type LoadMessages, translator } from './Translator';

export class LanguageSetting {
  private setting: unknown = AUTO;

  constructor(private readonly load: LoadMessages, private readonly readersLanguages: () => readonly string[] = languagesOfPage) {}

  use(setting: unknown = this.setting): Promise<void> {
    this.setting = setting;
    return translator.use(resolveLanguage(setting, this.readersLanguages()), this.load);
  }
}

/** The language a page says it is in tells something only if it is not the English every page starts with. */
export function languagesOfPage(): string[] {
  const own = document.documentElement.lang;
  const browsers = navigator.languages?.length ? navigator.languages : [navigator.language];
  return [...(own && !/^en\b/i.test(own) ? [own] : []), ...browsers].filter(Boolean);
}
