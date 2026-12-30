// The shared pages of the settings window: delta times, keys, themes, the settings file, and
// what is left (updates, declutter, Reload BLACKBOX).
import type { SettingsContext, MenuPart, MenuClassNames, SettingsLook } from './contracts';
import type { KeysSection } from './keys';
import type { ThemeSection } from './theme-section';
import type { ThemeMaker } from './theme-maker';
import type { DeltaSection } from './delta-section';
import type { SettingsFileSection } from './settings-file';
import { escapeHtml } from './util';
import { foldNotes } from '@nfsu2/common/ui/note-fold';
import { BLACKBOX_VERSION } from '../version';
import { BUILD_COMMIT } from '@nfsu2/common/metadata/build';
import { CREDITS_HTML } from '@nfsu2/common/metadata/project';
import { bindLanguageSection, languageSectionHtml, syncLanguageSection } from '@nfsu2/common/ui/language-section';

export interface MenuParts {
  keys?: KeysSection;
  themes?: ThemeSection;
  maker?: ThemeMaker;
  deltaSection?: DeltaSection;
  file: SettingsFileSection;
  look?: SettingsLook;
}

export class SettingsMenu {
  constructor(
    private readonly ctx: SettingsContext,
    private readonly parts: MenuParts,
  ) {
    // the context redraws every open menu after a change, and only the menu knows how
    ctx.refresh = (openMenu) => this.refresh(openMenu);
  }

  private get store() { return this.ctx.store; }

  private select(name: string, list: Array<[string, string]>, value: string): string {
    return `<select data-cc="${escapeHtml(name)}">${list.map(([optionValue, label]) => `<option value="${escapeHtml(optionValue)}"${optionValue === value ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('')}</select>`;
  }

  html(classes: MenuClassNames): string {
    const section = (id: string, title: string, body: string): string =>
      `<details class="${classes.sec}" data-page="${id}"><summary class="${classes.sum}">${title}</summary>${body}</details>`;
    const noLive = Boolean(window.SLPTuningUtils_NFSU2_NO_LIVE);
    const hasExtension = __TARGET__ === 'extension';
    const version = BUILD_COMMIT ? `${BLACKBOX_VERSION} (${BUILD_COMMIT})` : BLACKBOX_VERSION;
    const credit = `<div class="${classes.credit}">BLACKBOX ${version} · by ${CREDITS_HTML}</div>`;
    const reload = `<div class="${classes.row} bxc-reload"><button type="button" data-ca="reload" title="Redraws the recorder, the live telemetry and the analyzer and puts their looks back in order. The game keeps running; nothing is lost.">Reload BLACKBOX</button></div>
        <div class="${classes.note}">Something looks wrong? This redraws the recorder, the live telemetry and the analyzer and puts their looks back in order. The game keeps running; nothing is lost.</div>${hasExtension ? `
        <label class="${classes.line}"><input type="checkbox" data-cc="autoUpdate"> Check for updates on launch</label>
        <div class="${classes.note}">Once each time BLACKBOX starts, it looks at the official GitHub page; when there is a newer version, a row on the recorder offers the download (unzip it over your blackbox folder, then ⟳ on BLACKBOX in chrome://extensions). Nothing about you is sent.</div>` : ''}
        <label class="${classes.line} bxc-calm" title="Hides the notes, explanations and tips in these settings, and the overlay's fit hint. Warnings and update prompts stay."><input type="checkbox" data-cc="declutter"> <span>Declutter the recorder and live telemetry<span class="bxc-aside">The analyzer has its own Declutter, in its Settings.</span></span></label>
        <div class="${classes.note}">For when you know BLACKBOX well: these pages keep only their settings and buttons. Warnings (saved delta times getting big) and update prompts still show. Untick it to bring everything back.</div>`;
    return languageSectionHtml()
      + (this.parts.keys ? this.parts.keys.html(classes, noLive) : '')
      + (this.parts.themes ? this.parts.themes.html(classes, this.select.bind(this), section, noLive) : '')
      + (this.parts.deltaSection ? this.parts.deltaSection.html(classes, this.select.bind(this)) : '')
      + this.parts.file.html(classes, section)
      + section('more', 'Updates and more', reload + credit);
  }

  refresh(element: HTMLElement): void {
    const query = (name: string): HTMLElement | null => element.querySelector(`[data-cv="${name}"]`);
    element.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-cc]').forEach((control) => {
      const name = control.dataset.cc!;
      if (control.tagName === 'SELECT') return;
      if ((control as HTMLInputElement).type === 'checkbox') (control as HTMLInputElement).checked = this.store[name] !== false;
    });
    this.parts.deltaSection?.refresh(element, query);
    this.parts.themes?.refresh(element, query);
    this.parts.maker?.renderEditor(query('editor'));
    this.parts.keys?.refresh(element);
    element.querySelectorAll<HTMLElement>('button,input,summary').forEach((item) => { item.tabIndex = -1; });
    syncLanguageSection(element, this.store.language);
    foldNotes(element);
  }

  private onInput(control: EventTarget | null): void {
    const element = control as HTMLInputElement | HTMLSelectElement | null;
    const name = element && element.dataset ? element.dataset.cc : undefined;
    if (!name || !element) return;
    if (this.parts.themes && this.parts.themes.input(element)) return this.ctx.changed();
    if (this.parts.deltaSection) {
      const result = this.parts.deltaSection.input(element);
      if (result === 'done') return;
      if (result) return this.ctx.changed();
    }
    if (element instanceof HTMLInputElement && element.type === 'checkbox') this.store[name] = element.checked;
    else if (element.tagName === 'SELECT' && name !== 'all') this.store[name] = (element as HTMLSelectElement).value;
    this.ctx.changed();
  }

  private onClick(button: HTMLButtonElement | null): void {
    if (!button) return;
    if (button.dataset.ca === 'reload') {
      window.dispatchEvent(new CustomEvent('nfsu2-blackbox-reload'));
      return;
    }
    const sections = [this.parts.deltaSection, this.parts.keys, this.parts.themes, this.parts.maker, this.parts.file];
    for (const section of sections) {
      if (!section || !section.click) continue;
      const result = section.click(button);
      if (result === 'changed') this.ctx.changed();
      if (result) return;
    }
  }

  mount(container: Element, classes: MenuClassNames): HTMLDivElement {
    const element = document.createElement('div');
    element.className = 'bxc';
    element.innerHTML = this.html(classes);
    container.appendChild(element);
    bindLanguageSection(element, {
      read: () => this.store.language,
      write: (language) => {
        this.store.language = language;
        this.parts.look?.tellAnalyzer();
        this.ctx.changed();
      },
    });
    this.ctx.mounts.push({ el: element });
    element.querySelectorAll<HTMLElement>('button,input,summary').forEach((item) => {
      item.addEventListener('focus', () => { if (!item.matches('input[type=text]')) item.blur(); });
    });
    element.addEventListener('input', (event) => {
      if (this.parts.maker && this.parts.maker.input(event.target)) return;
      if (this.parts.deltaSection && this.parts.deltaSection.filter(event.target, element)) return;
      this.onInput(event.target);
    });
    element.addEventListener('toggle', (event) => {
      const target = event.target as Element;
      this.parts.deltaSection?.toggle(target.closest?.<HTMLDetailsElement>('details.bxc-grp') ?? null);
    }, true);
    ['keydown', 'keyup', 'keypress'].forEach((type) => {
      element.addEventListener(type, (event) => {
        const target = event.target as HTMLElement | null;
        if (target && target.matches && target.matches('input[type=text]')) event.stopPropagation();
      });
    });
    element.addEventListener('change', (event) => {
      if (this.parts.maker && this.parts.maker.change(event.target, element)) return;
      const target = event.target as HTMLElement;
      if (target.tagName === 'SELECT') target.blur();
    });
    element.addEventListener('click', (event) => {
      const target = event.target as Element;
      this.onClick(target.closest('button'));
    });
    this.refresh(element);
    return element;
  }
}
