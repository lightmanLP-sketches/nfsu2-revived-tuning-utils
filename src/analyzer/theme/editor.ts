// The theme maker: a draft of the user's own theme. While it is being edited the
// draft is worn by the whole analyzer; cancelling puts the previous theme back.
import type { Sel, EscapeHtml } from '../contracts';
import type { ThemeColors, ThemeFile } from '../model';
import { cleanTheme, hex6, THEME_COLORS, THEME_EXAMPLES, themeTemplate, type ThemeColorKey } from './themes';

const TNAMES: Record<string, string> = {
  background: 'Background',
  panel: 'Cards and buttons',
  line: 'Borders',
  text: 'Text',
  dim: 'Quiet text',
  accent: 'Accent',
  accent2: 'Second accent',
  good: 'Ahead / good',
  bad: 'Behind / bad',
  needle: 'Dial needle',
};
const TBASES: [string, string][] = [
  ['ug', 'XYX'],
  ['map', 'UG2'],
  ['min', 'MINIMAL'],
  ['retro', 'RETRO'],
  ['digi', 'DIGITAL'],
  ['claude', 'CLAUDE'],
];

type EditorDeps = {
  sel: Sel;
  esc: EscapeHtml;
  keep: () => void;
  render: () => void;
  msg: (t: string) => void;
  applyLook: () => void;
  saved?: (theme: ThemeFile) => void;
};

type Draft = { edit: boolean; name: string; base: string; colors: ThemeColors };

/** Owns the theme-maker draft and applies it live until saved or cancelled. */
export class ThemeEditor {
  private draft: Draft | null = null;
  private before: { custom: ThemeFile | null; theme: string } | null = null;
  constructor(private readonly deps: EditorDeps) {}

  get active(): boolean {
    return !!this.draft;
  }

  html(): string {
    const { esc } = this.deps;
    if (!this.draft) return '';
    const hint = themeTemplate()._colors || {};
    return (
      '<div class="card tmaker"><b>' +
      (this.before && this.before.custom && this.draft.edit ? 'Change your theme' : 'A theme of your own') +
      '</b><div class="row"><label>Name <input data-td="name" value="' +
      esc(this.draft.name) +
      '" maxlength="30"></label><label>Shapes <select data-td="base">' +
      TBASES.map(
        ([v, t]) => '<option value="' + v + '"' + (this.draft.base === v ? ' selected' : '') + '>' + t + '</option>',
      ).join('') +
      '</select></label><label>Colours of <select data-td="from"><option value="">Start from a theme…</option>' +
      Object.keys(THEME_EXAMPLES)
        .map((n) => '<option value="' + n + '">' + n + '</option>')
        .join('') +
      '</select></label></div><div class="tgrid">' +
      THEME_COLORS.map(
        (k) =>
          '<label class="tcol" title="' +
          esc(hint[k] || '') +
          '"><span>' +
          TNAMES[k] +
          '<i>' +
          esc(hint[k] || '') +
          '</i></span><input type="color" data-tdc="' +
          k +
          '" value="' +
          hex6(this.draft.colors[k]) +
          '"><input data-tdh="' +
          k +
          '" value="' +
          hex6(this.draft.colors[k]) +
          '" maxlength="7" spellcheck="false"></label>',
      ).join('') +
      '</div><p class="dim note">The whole analyzer shows the colours while you pick. Click a swatch for a colour picker, or type a #hex code.</p>' +
      '<div class="row"><button class="primary" data-act="themesave">Save and use</button><button data-act="themecancel">Cancel</button></div></div>'
    );
  }

  start(): void {
    const { sel } = this.deps;
    if (this.draft) return;
    const S = sel.S;
    this.before = { custom: S.custom, theme: S.theme };
    const builtin =
      {
        ug: 'XYX',
        menu: 'UG2',
        min: 'MINIMAL',
        retro: 'RETRO',
        digi: 'DIGITAL',
        claude: 'CLAUDE',
      }[S.theme] || 'XYX';
    const from = S.custom || THEME_EXAMPLES[builtin];
    this.draft = {
      edit: !!S.custom,
      name: S.custom ? S.custom.name : 'My theme',
      base: from.base,
      colors: { ...from.colors },
    };
  }

  show(): void {
    const { sel, applyLook } = this.deps;
    const S = sel.S;
    S.custom = {
      kind: 'nfsu2-blackbox-theme',
      version: 1,
      name: this.draft.name || 'My theme',
      base: this.draft.base,
      colors: { ...this.draft.colors },
    };
    S.theme = 'custom';
    applyLook();
  }

  syncFields() {
    const root = document;
    const base = root.querySelector<HTMLSelectElement>('[data-td=base]');
    if (base) base.value = this.draft.base;
    for (const k of THEME_COLORS) {
      const c = root.querySelector<HTMLInputElement>('[data-tdc="' + k + '"]');
      const h = root.querySelector<HTMLInputElement>('[data-tdh="' + k + '"]');
      if (c) c.value = hex6(this.draft.colors[k]);
      if (h) {
        h.value = hex6(this.draft.colors[k]);
        h.classList.remove('bad');
      }
    }
  }

  input(t: HTMLInputElement | HTMLSelectElement): boolean {
    if (!this.draft) return false;
    const d = t.dataset || {};
    if (d.td === 'name') {
      this.draft.name = t.value;
      return true;
    }
    if (d.td === 'base') {
      this.draft.base = t.value;
      this.show();
      return true;
    }
    if (d.td === 'from') {
      const ex = THEME_EXAMPLES[t.value];
      if (ex) {
        this.draft.colors = { ...ex.colors };
        this.draft.base = ex.base;
        this.syncFields();
      }
      t.value = '';
      this.show();
      return true;
    }
    if (d.tdc) {
      this.draft.colors[d.tdc as ThemeColorKey] = t.value.toLowerCase();
      const h = document.querySelector<HTMLInputElement>('[data-tdh="' + d.tdc + '"]');
      if (h) {
        h.value = t.value.toLowerCase();
        h.classList.remove('bad');
      }
      this.show();
      return true;
    }
    if (d.tdh) {
      let v = t.value.trim().toLowerCase();
      if (v && v[0] !== '#') v = '#' + v;
      const ok = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(v);
      t.classList.toggle('bad', !ok);
      if (ok) {
        this.draft.colors[d.tdh as ThemeColorKey] = hex6(v);
        const c = document.querySelector<HTMLInputElement>('[data-tdc="' + d.tdh + '"]');
        if (c) c.value = hex6(v);
        this.show();
      }
      return true;
    }
    return false;
  }

  change(t: HTMLInputElement): boolean {
    if (t.dataset?.tdh && this.draft) {
      t.value = hex6(this.draft.colors[t.dataset.tdh as ThemeColorKey]);
      t.classList.remove('bad');
      return true;
    }
    return false;
  }

  save(): void {
    const { sel, keep, applyLook, render, msg } = this.deps;
    if (!this.draft) return;
    let theme: ThemeFile;
    try {
      theme = cleanTheme({
        kind: 'nfsu2-blackbox-theme',
        name: this.draft.name,
        base: this.draft.base,
        colors: this.draft.colors,
      });
    } catch (error) {
      const e = error as Error;
      msg('That theme is not complete: ' + (e.message || String(error)));
      return;
    }
    sel.S.custom = theme;
    sel.S.theme = 'custom';
    this.draft = null;
    this.before = null;
    keep();
    applyLook();
    this.deps.saved?.(theme);
    const sc = document.scrollingElement || document.documentElement;
    const y = sc?.scrollTop || 0;
    render();
    if (sc) sc.scrollTop = y;
    msg('Theme “' + theme.name + '” is on.');
  }

  cancel(): void {
    const { sel, applyLook, render } = this.deps;
    if (this.before) {
      sel.S.custom = this.before.custom;
      sel.S.theme = this.before.theme;
    }
    this.draft = null;
    this.before = null;
    applyLook();
    const sc = document.scrollingElement || document.documentElement;
    const y = sc?.scrollTop || 0;
    render();
    if (sc) sc.scrollTop = y;
  }

}
