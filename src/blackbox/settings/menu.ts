// Mounts the settings sections into a menu and keeps every open copy in sync.
// The recorder menu gets Keys, Themes, Settings file and Reload BLACKBOX; the
// live overlay menu gets Delta times. The recorder shows them only while the overlay, which
// draws the delta, is not there: never the same section in two menus.
import type { SettingsContext, MenuPart, MenuClassNames, SettingsLook } from './contracts';
import type { KeysSection } from './keys';
import type { ThemeSection } from './theme-section';
import type { ThemeMaker } from './theme-maker';
import type { DeltaSection } from './delta-section';
import type { SettingsFileSection } from './settings-file';
import { escapeHtml } from './util';
import { foldNotes } from './note-fold';
import { BLACKBOX_VERSION } from '../version';
import { BUILD_COMMIT } from '@nfsu2/common/metadata/build';
import { CREDITS_HTML } from '@nfsu2/common/metadata/project';

export interface MenuParts {
  keys?: KeysSection;
  themes?: ThemeSection;
  maker?: ThemeMaker;
  deltaSection?: DeltaSection;
  file: SettingsFileSection;
  look?: SettingsLook;
}

export class SettingsMenu {
  /** the live overlay's menu is there, with the Delta times section in it */
  private isDeltaInLive = false;
  private readonly noteResize = new WeakMap<HTMLElement, (() => void) | undefined>();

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
      `<details class="${classes.sec} bx-common" data-csec="${id}"${this.store.sec[id] ? ' open' : ''}><summary class="${classes.sum}">${title}</summary>${body}</details>`;
    const noLive = Boolean(window.SLPTuningUtils_NFSU2_NO_LIVE);
    const hasExtension = __TARGET__ === 'extension';
    const version = BUILD_COMMIT ? `${BLACKBOX_VERSION} (${BUILD_COMMIT})` : BLACKBOX_VERSION;
    const credit = `<div class="${classes.credit}">BLACKBOX ${version} · by ${CREDITS_HTML}</div>`;
    if (classes.delta) return (this.parts.deltaSection ? this.parts.deltaSection.html(classes, this.select.bind(this)) : '') + credit;
    const reload = `<div class="${classes.row} bxc-reload"><button type="button" data-ca="reload" title="Redraws the recorder, the live telemetry and the analyzer and puts their looks back in order. The game keeps running; nothing is lost.">Reload BLACKBOX</button></div>
        <div class="${classes.note}">Something looks wrong? This redraws the recorder, the live telemetry and the analyzer and puts their looks back in order. The game keeps running; nothing is lost.</div>${hasExtension ? `
        <label class="${classes.line}"><input type="checkbox" data-cc="autoUpdate"> Check for updates on launch</label>
        <div class="${classes.note}">Once each time BLACKBOX starts, it looks at the official GitHub page; when there is a newer version, a row on the recorder offers the download (unzip it over your blackbox folder, then ⟳ on BLACKBOX in chrome://extensions). Nothing about you is sent.</div>` : ''}
        <label class="${classes.line} bxc-calm" title="Hides the notes, explanations and tips in the recorder's and the live telemetry's menus, and the overlay's fit hint. Warnings and update prompts stay."><input type="checkbox" data-cc="declutter"> <span>Declutter the recorder and live telemetry<span class="bxc-aside">The analyzer has its own Declutter, in its Settings.</span></span></label>
        <div class="${classes.note}">For when you know BLACKBOX well: the menus keep only their settings and buttons. Warnings (saved delta times getting big) and update prompts still show. Untick it to bring everything back.</div>`;
    return (classes.keys && this.parts.keys ? this.parts.keys.html(classes, noLive) : '')
      + (this.parts.themes ? this.parts.themes.html(classes, this.select.bind(this), section, noLive) : '')
      + (this.parts.deltaSection && !this.isDeltaInLive ? this.parts.deltaSection.html(classes, this.select.bind(this)) : '')
      + this.parts.file.html(classes, section)
      + reload + credit;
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
    foldNotes(element.parentElement || element, this.noteResize.get(element));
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

  /** The overlay starts after the recorder: its menu takes the section over. */
  private moveDeltaToLive(): void {
    this.isDeltaInLive = true;
    for (const { el } of this.ctx.mounts) el.querySelector('.bxc-delta')?.remove();
  }

  mount(container: Element, classes: MenuClassNames, onResize?: () => void): HTMLDivElement {
    if (classes.delta && !this.isDeltaInLive) this.moveDeltaToLive();
    const element = document.createElement('div');
    element.className = 'bxc';
    element.innerHTML = this.html(classes);
    container.appendChild(element);
    this.noteResize.set(element, onResize);
    this.ctx.mounts.push({ el: element, onResize });
    element.querySelectorAll<HTMLDetailsElement>('details[data-csec]').forEach((details) => {
      details.addEventListener('toggle', () => {
        this.store.sec = Object.assign({}, this.store.sec || {}, { [details.dataset.csec!]: details.open });
        this.ctx.save();
        this.ctx.mounts.forEach((mount) => {
          const twin = mount.el.querySelector<HTMLDetailsElement>(`details[data-csec="${details.dataset.csec}"]`);
          if (twin && twin !== details && twin.open !== details.open) twin.open = details.open;
        });
        foldNotes(container, onResize);
        onResize?.();
      });
    });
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
      if (this.parts.deltaSection && target.closest && this.parts.deltaSection.toggle(target.closest<HTMLDetailsElement>('details.bxc-grp')) && onResize) onResize();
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
    foldNotes(container, onResize);
    return element;
  }
}
