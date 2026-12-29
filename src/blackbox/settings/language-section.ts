// The Language page of the settings.
import { AUTO, LANGUAGES } from '@nfsu2/common/i18n/languages';
import { PROJECT } from '@nfsu2/common/metadata/project';
import type { MenuClassNames, SettingsContext } from './contracts';

type SectionBuilder = (id: string, title: string, body: string) => string;
type SelectBuilder = (name: string, options: Array<[string, string]>, value: string) => string;

export const languageOptions = (): Array<[string, string]> => [[AUTO, 'Same as the browser'], ...Object.entries(LANGUAGES)];

export function languageHtml(ctx: SettingsContext, classes: MenuClassNames, select: SelectBuilder, section: SectionBuilder): string {
  return section('language', 'Language', `
        <label class="${classes.line} bxc-theme-row"><span>Language</span> ${select('language', languageOptions(), ctx.store.language)}</label>
        <div class="${classes.note}">For the recorder, the live telemetry and the analyzer. Names of tracks, cars and places, recordings and spreadsheets stay as they are.</div>
        <div class="${classes.note}">The translations are made by an AI and can be wrong in places. Corrections are welcome: each language is one file on <a href="${PROJECT.repository}" target="_blank" rel="noopener">GitHub</a>.</div>`);
}
