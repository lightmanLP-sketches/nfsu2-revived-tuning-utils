// The Language page of the shared settings window. It belongs to no tool: the recorder and
// the standalone overlay show the same page, and the binding decides where the pick is kept.
import { languageOptions } from '../i18n/languages';
import { PROJECT } from '../metadata/project';

export interface LanguageSectionBinding {
  read(): string;
  write(language: string): void;
}

/** The one Language section every shared settings window has. */
export const languageSectionHtml = (): string => `
    <details class="bxm-sec" data-page="language"><summary class="bxm-h">Language</summary>
    <label class="bxm-line bxc-theme-row"><span>Language</span> <select data-language>${languageOptions().map(([code, name]) => `<option value="${code}">${name}</option>`).join('')}</select></label>
    <div class="bxm-note">For the recorder, the live telemetry and the analyzer. Names of tracks, cars and places, recordings and spreadsheets stay as they are.</div>
    <div class="bxm-note">The translations are made by an AI and can be wrong in places. Corrections are welcome: each language is one file on <a href="${PROJECT.repository}" target="_blank" rel="noopener">GitHub</a>.</div>
    </details>`;

/** Points the page at the current pick and makes a change write it back. */
export function bindLanguageSection(root: ParentNode, binding: LanguageSectionBinding): void {
  const select = root.querySelector<HTMLSelectElement>('[data-language]');
  if (!select) return;
  select.value = binding.read();
  select.addEventListener('change', () => {
    select.blur();
    binding.write(select.value);
  });
}

/** Shows the current pick in an already-bound page. */
export function syncLanguageSection(root: ParentNode, language: string): void {
  const select = root.querySelector<HTMLSelectElement>('[data-language]');
  if (select && select.value !== language) select.value = language;
}
