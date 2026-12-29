// The languages of the tools: those of nfsu2.xyz, and Bulgarian.
export const ENGLISH = 'en';
/** follow the site's or the browser's language */
export const AUTO = 'auto';

/** code → the language's own name, in the order of the picker */
export const LANGUAGES: Readonly<Record<string, string>> = {
  en: 'English',
  bg: 'Български',
  cs: 'Čeština',
  da: 'Dansk',
  de: 'Deutsch',
  el: 'Ελληνικά',
  es: 'Español',
  fi: 'Suomi',
  fr: 'Français',
  hu: 'Magyar',
  it: 'Italiano',
  ja: '日本語',
  ko: '한국어',
  nl: 'Nederlands',
  pl: 'Polski',
  'pt-BR': 'Português (Brasil)',
  ru: 'Русский',
  sk: 'Slovenčina',
  sv: 'Svenska',
  th: 'ไทย',
  tr: 'Türkçe',
  uk: 'Українська',
  'zh-Hant': '繁體中文',
};

/** the choices of a language setting */
export const languageOptions = (): Array<[string, string]> => [[AUTO, 'Same as the browser'], ...Object.entries(LANGUAGES)];

export const isLanguage = (code: unknown): code is string => typeof code === 'string' && Object.hasOwn(LANGUAGES, code);

/** The nearest language there is: 'de-AT' → 'de', 'pt' → 'pt-BR', 'zh-TW' → 'zh-Hant'. */
export function nearestLanguage(tag: string): string | null {
  const wanted = tag.toLowerCase();
  const codes = Object.keys(LANGUAGES);
  const exact = codes.find((code) => code.toLowerCase() === wanted);
  if (exact) return exact;
  const base = wanted.split('-')[0];
  return codes.find((code) => code.toLowerCase().split('-')[0] === base) ?? null;
}

/** The language to show for a setting: the one picked, or the first of the reader's that there is. */
export function resolveLanguage(setting: unknown, readersLanguages: readonly string[] = navigator.languages ?? [navigator.language]): string {
  if (isLanguage(setting)) return setting;
  for (const tag of readersLanguages) {
    const language = tag && nearestLanguage(tag);
    if (language) return language;
  }
  return ENGLISH;
}
