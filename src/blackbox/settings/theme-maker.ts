// Making a theme by hand: a name, the shapes of a built-in look and ten colours,
// each with a colour picker and a #hex field. The draft lives in the settings
// context; ThemeLook previews it on the recorder and overlay while editing.
import { dialogs } from '@nfsu2/common/i18n/dialogs';
import type { MenuPart, SettingsContext, SettingsLook, ThemeFile } from './contracts';
import { EXAMPLES, BASES, BASE_NAMES, COLOR_KEYS, themeTemplate, cleanTheme, newThemeId } from './themes';
import { escapeHtml, say } from './util';

const COLOR_NAMES: Record<string, string> = {
  background: 'Background', panel: 'Buttons and boxes', line: 'Borders', text: 'Text',
  dim: 'Quiet text', accent: 'Accent', accent2: 'Second accent', good: 'Ahead / good',
  bad: 'Behind / bad', needle: 'Dial needle',
};
const COLOR_HINTS: Record<string, string> = themeTemplate()._colors as Record<string, string>;
const SIX_DIGIT_HEX = /^#[0-9a-f]{6}$/;

function normalizeHex(value: unknown): string | null {
  let hex = String(value || '').trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(hex)) hex = '#' + hex.slice(1).split('').map((part) => part + part).join('');
  if (SIX_DIGIT_HEX.test(hex)) return hex;
  return /^#[0-9a-f]{8}$/.test(hex) ? hex.slice(0, 7) : null;
}

export class ThemeMaker implements MenuPart {
  private draftSequence = 0;
  private typingKey: string | null = null;

  constructor(private readonly ctx: SettingsContext, private readonly look: SettingsLook) {}

  private get store() { return this.ctx.store; }

  private startDraft(id: string | null): void {
    const theme = id ? this.store.customThemes[id] : null;
    const source = theme || this.look.customOf(this.store.themeRec);
    const example = EXAMPLES[(BASE_NAMES as Record<string, string>)[this.look.baseOf(this.store.themeRec)] || 'XYX'] || EXAMPLES.XYX;
    this.ctx.draft = {
      n: ++this.draftSequence,
      id: id || null,
      name: theme ? theme.name : 'My theme',
      base: source ? source.base : example.base,
      colors: Object.assign({}, (source || example).colors),
    };
  }

  renderEditor(box: HTMLElement | null): void {
    if (!box) return;
    const draft = this.ctx.draft;
    box.hidden = !draft;
    if (!draft) { box.innerHTML = ''; return; }
    if (box.dataset.for !== String(draft.n)) {
      box.dataset.for = String(draft.n);
      box.innerHTML = `<div class="bxc-edh">${draft.id ? 'Change your theme' : 'A theme of your own'}</div>
        <label class="bxc-edl">Name <input type="text" data-ed="name" maxlength="30" spellcheck="false"></label>
        <label class="bxc-edl">Shapes <select data-ed="base">${BASES.map((base) => `<option value="${base}">${BASE_NAMES[base]}</option>`).join('')}</select></label>
        <label class="bxc-edl">Colours of <select data-ed="from"><option value="">Start from a theme…</option>${Object.keys(EXAMPLES).map((name) => `<option value="x:${name}">${name}</option>`).join('')}${Object.entries(this.store.customThemes).map(([id, theme]) => `<option value="c:${escapeHtml(id)}">★ ${escapeHtml(theme.name)}</option>`).join('')}</select></label>
        ${COLOR_KEYS.map((key) => `<div class="bxc-col" title="${escapeHtml(COLOR_HINTS[key] || '')}"><span>${COLOR_NAMES[key]}<i>${escapeHtml(COLOR_HINTS[key] || '')}</i></span><input type="color" data-edc="${key}" tabindex="-1"><input type="text" data-edh="${key}" maxlength="7" spellcheck="false"></div>`).join('')}
        <div class="bxc-note">Shown on the recorder and the overlay while you pick. Click a swatch for a colour picker, or type a #hex code.</div>
        <div class="bxc-row"><button type="button" data-ca="edsave">Save and use</button><button type="button" data-ca="edcancel">Cancel</button></div>`;
    }
    const nameInput = box.querySelector<HTMLInputElement>('[data-ed="name"]')!;
    const root = nameInput.getRootNode() as Document | ShadowRoot;
    if (nameInput.value !== draft.name && root.activeElement !== nameInput) nameInput.value = draft.name;
    (box.querySelector<HTMLSelectElement>('[data-ed="base"]')!).value = draft.base;
    COLOR_KEYS.forEach((key) => {
      const colorInput = box.querySelector<HTMLInputElement>(`[data-edc="${key}"]`)!;
      const hexInput = box.querySelector<HTMLInputElement>(`[data-edh="${key}"]`)!;
      if (colorInput.value !== draft.colors[key]) colorInput.value = draft.colors[key];
      if (this.typingKey !== key) {
        if (hexInput.value !== draft.colors[key]) hexInput.value = draft.colors[key];
        hexInput.classList.remove('bad');
      }
    });
  }

  private previewDraft(): void {
    this.look.customCss();
    this.ctx.mounts.forEach((mount) => {
      if (mount.el.isConnected) this.renderEditor(mount.el.querySelector<HTMLElement>('[data-cv="editor"]'));
    });
    this.ctx.notify();
  }

  private saveDraft(): boolean {
    const draft = this.ctx.draft!;
    let theme: ThemeFile;
    try {
      theme = cleanTheme({ kind: 'nfsu2-blackbox-theme', name: draft.name, base: draft.base, colors: draft.colors });
    } catch (error: any) {
      dialogs.alert('That theme is not complete: ' + (error.message || error));
      return false;
    }
    const id = draft.id || newThemeId(theme.name);
    this.store.customThemes = Object.assign({}, this.store.customThemes, { [id]: theme });
    this.ctx.draft = null;
    this.look.setTheme('rec', 'c:' + id);
    this.look.setTheme('live', 'c:' + id);
    this.look.setTheme('analyzer', 'c:' + id);
    say(`THEME "${theme.name.toUpperCase()}" SAVED AND IN USE`);
    return true;
  }

  input(target: EventTarget | null): boolean {
    const control = target as HTMLInputElement | HTMLSelectElement;
    const draft = this.ctx.draft;
    if (!draft || !control || !control.dataset) return false;
    if (control.dataset.ed !== 'name' && (control.dataset.ed || control.dataset.edc || control.dataset.edh)) draft.dirty = true;
    if (control.dataset.ed === 'name') { draft.name = control.value; return true; }
    if (control.dataset.ed === 'base') { draft.base = control.value; this.previewDraft(); return true; }
    if (control.dataset.ed === 'from') {
      const value = control.value;
      const source = value.startsWith('x:') ? EXAMPLES[value.slice(2)]
        : value.startsWith('c:') ? this.store.customThemes[value.slice(2)] : null;
      if (source) { draft.colors = Object.assign({}, source.colors); draft.base = source.base; }
      control.value = '';
      this.previewDraft();
      return true;
    }
    if (control.dataset.edc) {
      this.typingKey = null;
      draft.colors[control.dataset.edc] = control.value.toLowerCase();
      this.previewDraft();
      return true;
    }
    if (control.dataset.edh) {
      this.typingKey = control.dataset.edh;
      const value = normalizeHex(control.value.startsWith('#') ? control.value : '#' + control.value);
      control.classList.toggle('bad', !value);
      if (value) { draft.colors[control.dataset.edh] = value; this.previewDraft(); }
      return true;
    }
    return false;
  }

  /** A #hex field was left: show the actual colour again. */
  change(target: EventTarget | null, editor: HTMLElement): boolean {
    const control = target as HTMLInputElement;
    if (!control || !control.dataset || !control.dataset.edh) return false;
    this.typingKey = null;
    this.renderEditor(editor.querySelector<HTMLElement>('[data-cv="editor"]'));
    return true;
  }

  /** 'done' / 'changed' when the button was the maker's, else ''. */
  click(button: HTMLButtonElement): string {
    if (button.dataset.ca === 'tmake') {
      if (!this.ctx.draft) { this.startDraft(null); this.previewDraft(); }
      return 'done';
    }
    if (button.dataset.tedit) { this.startDraft(button.dataset.tedit); this.previewDraft(); return 'done'; }
    if (button.dataset.ca === 'edcancel') { this.ctx.draft = null; this.previewDraft(); return 'done'; }
    if (button.dataset.ca === 'edsave') return this.saveDraft() ? 'changed' : 'done';
    return '';
  }
}
