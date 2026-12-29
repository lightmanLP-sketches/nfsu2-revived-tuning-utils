// The Themes section of the recorder's menu: theme per tool or one for all,
// custom themes (edit, export, delete), the hand-maker and AI template/import.
import { dialogs } from '@nfsu2/common/i18n/dialogs';
import type { MenuClassNames, MenuPart, SettingsContext, SettingsLook, ThemeFile } from './contracts';
import { THEMES, AN_THEMES, SETS, SET_NAMES, BASE_NAMES, themeTemplate, themeFile, themeFileName } from './themes';
import { escapeHtml, download, say } from './util';

type SelectBuilder = (name: string, options: Array<[string, string]>, value: string) => string;
type SectionBuilder = (id: string, title: string, body: string) => string;

export class ThemeSection implements MenuPart {
  constructor(private readonly ctx: SettingsContext, private readonly look: SettingsLook) {}

  private get store() { return this.ctx.store; }

  private customOptions(): Array<[string, string]> {
    return Object.entries(this.store.customThemes).map(([id, theme]) => ['c:' + id, '★ ' + theme.name]);
  }

  private optionsWithCustom(base: Array<[string, string]>): Array<[string, string]> {
    return base.concat(this.customOptions());
  }

  html(classes: MenuClassNames, select: SelectBuilder, section: SectionBuilder, noLive: boolean): string {
    return `<details class="${classes.sec}" data-page="themes"><summary class="${classes.sum}">Themes</summary>
        <label class="${classes.line} bxc-theme-row">Recorder ${select('themeRec', this.optionsWithCustom(THEMES), this.store.themeRec)}</label>
        ${noLive ? '' : `<label class="${classes.line} bxc-theme-row">Live telemetry ${select('themeLive', this.optionsWithCustom(THEMES), this.store.themeLive)}</label>`}
        <label class="${classes.line} bxc-theme-row">Analyzer ${select('themeAnalyzer', this.optionsWithCustom(AN_THEMES), this.store.themeAnalyzer)}</label>
        <label class="${classes.line} bxc-theme-row">All tools <select data-cc="all"><option value="">Pick one for everything…</option>${Object.keys(SETS).map((name) => `<option value="${name}">${SET_NAMES[name]}</option>`).join('')}${this.customOptions().map(([value, label]) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`).join('')}</select></label>
        <div class="${classes.sub}">Your own themes</div>
        <div class="bxc-themes" data-cv="themes"></div>
        <div class="${classes.row}"><button type="button" data-ca="tmake" title="Pick every colour yourself, with a colour picker or #hex codes">Make one by hand</button></div>
        <div class="bxc-editor" data-cv="editor" hidden></div>
        <div class="${classes.row}"><button type="button" data-ca="tpl" title="A theme file with every colour explained, the built-in themes as examples and a prompt: give it to an AI chat with what you would like">AI template</button><button type="button" data-ca="timport" title="Load a theme file (made from the template)">Import theme</button></div>
        <div class="${classes.note}">Save the template and give it to an AI chat (Claude at claude.ai is recommended): it asks what you like, offers choices and writes the theme. Save its answer as a .json file and import it here; it shows in every theme list with a ★. AI can make mistakes: if the import reports an error, give the message to the AI to fix.</div></details>`;
  }

  refresh(element: HTMLElement, query: (name: string) => HTMLElement | null): void {
    element.querySelectorAll<HTMLSelectElement>('select[data-cc^="theme"]').forEach((select) => {
      const list = this.optionsWithCustom(select.dataset.cc === 'themeAnalyzer' ? AN_THEMES : THEMES);
      const signature = list.map(([value]) => value).join('|');
      if (select.dataset.list !== signature) {
        select.innerHTML = list.map(([value, label]) => `<option value="${value}">${escapeHtml(label)}</option>`).join('');
        select.dataset.list = signature;
      }
      select.value = this.store[select.dataset.cc!] as string;
    });
    const allSelect = element.querySelector<HTMLSelectElement>('select[data-cc="all"]');
    if (allSelect) {
      const signature = Object.keys(this.store.customThemes).join('|');
      if (allSelect.dataset.list !== signature) {
        allSelect.querySelectorAll('option[value^="c:"]').forEach((option) => option.remove());
        Object.entries(this.store.customThemes).forEach(([id, theme]) => {
          allSelect.insertAdjacentHTML('beforeend', `<option value="c:${escapeHtml(id)}">★ ${escapeHtml(theme.name)}</option>`);
        });
        allSelect.dataset.list = signature;
      }
    }
    const themesList = query('themes');
    if (themesList) {
      themesList.innerHTML = Object.keys(this.store.customThemes).length
        ? Object.entries(this.store.customThemes).map(([id, theme]) => `<div class="bxc-run"><span>★ ${escapeHtml(theme.name)}<i>${BASE_NAMES[theme.base]} shapes · <b data-sw="${escapeHtml(theme.colors.accent)}">■</b><b data-sw="${escapeHtml(theme.colors.accent2)}">■</b><b data-sw="${escapeHtml(theme.colors.good)}">■</b><b data-sw="${escapeHtml(theme.colors.bad)}">■</b></i></span><button type="button" data-tedit="${escapeHtml(id)}" title="Change its colours">✎</button><button type="button" data-texp="${escapeHtml(id)}" title="Save this theme as a .json file to share or keep (Import a theme loads it)">⤓</button><button type="button" data-tdel="${escapeHtml(id)}" title="Delete this theme">×</button></div>`).join('')
        : '<div class="bxc-empty">None yet.</div>';
      themesList.querySelectorAll<HTMLElement>('[data-sw]').forEach((swatch) => {
        swatch.style.color = swatch.dataset.sw || '';
      });
    }
  }

  input(control: HTMLInputElement | HTMLSelectElement): boolean {
    const name = control.dataset.cc;
    if (name === 'all') {
      if (control.value.startsWith('c:')) {
        this.look.setTheme('rec', control.value);
        this.look.setTheme('live', control.value);
        this.look.setTheme('analyzer', control.value);
      } else if (control.value) this.look.setAll(control.value);
      control.value = '';
      control.blur();
    } else if (name === 'themeRec') this.look.setTheme('rec', control.value);
    else if (name === 'themeLive') this.look.setTheme('live', control.value);
    else if (name === 'themeAnalyzer') this.look.setTheme('analyzer', control.value);
    else return false;
    return true;
  }

  click(button: HTMLButtonElement): string {
    if (button.dataset.ca === 'tpl') {
      download('blackbox-theme-template.json', JSON.stringify(themeTemplate(), null, 2), 'application/json');
      say('THEME TEMPLATE SAVED');
      return 'done';
    }
    if (button.dataset.ca === 'timport') { this.look.importTheme(); return 'done'; }
    if (button.dataset.texp) {
      const theme = this.store.customThemes[button.dataset.texp];
      if (!theme) return 'done';
      download(themeFileName(theme.name), JSON.stringify(themeFile(theme), null, 2), 'application/json');
      say('THEME SAVED');
      return 'done';
    }
    if (button.dataset.tdel) {
      const id = button.dataset.tdel;
      const theme = this.store.customThemes[id];
      if (!theme || !dialogs.confirm(`Delete the theme "${theme.name}"?`)) return 'done';
      const remaining: Record<string, ThemeFile> = Object.assign({}, this.store.customThemes);
      delete remaining[id];
      this.store.customThemes = remaining;
      (['themeRec', 'themeLive'] as const).forEach((key) => {
        if (this.store[key] === 'c:' + id) this.store[key] = theme.base;
      });
      if (this.store.themeAnalyzer === 'c:' + id) this.look.setTheme('analyzer', theme.base === 'map' ? 'menu' : theme.base);
      return 'changed';
    }
    return '';
  }
}
