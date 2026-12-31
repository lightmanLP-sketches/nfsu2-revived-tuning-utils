// The start page and the converter in the reader's language, with a picker in their top bar.
import { markPageFont } from './typography';
import { messageFiles } from './files';
import { AUTO, LANGUAGES } from './languages';
import { LanguageSetting } from './LanguageSetting';
import { pageTranslator } from './PageTranslator';

export function translatePage(): void {
  markPageFont();
  const language = new LanguageSetting(messageFiles((path) => path));
  const picker = document.getElementById('language') as HTMLSelectElement;
  picker.append(...[[AUTO, 'Same as the browser'], ...Object.entries(LANGUAGES)].map(([value, name]) => new Option(name, value)));
  picker.addEventListener('change', () => { void language.use(picker.value); });
  pageTranslator.watch(document.body);
  void language.use();
}
