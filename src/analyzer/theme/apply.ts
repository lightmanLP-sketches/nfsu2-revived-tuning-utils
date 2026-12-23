// Applying a theme: the palette used by the canvas and the CSS variables used by
// the page. The theme file model lives in themes.ts; this module turns either a
// built-in name or the user's own theme into the colours both views paint with.
import { customBase, hex6, THEME_EXAMPLES } from './themes';
import { DEF } from '../settings/defaults';
import type { Settings, ThemeFile, ThemePalette } from '../model';

/** Themes that carry their own accent when the user has not picked one. */
export const SKIN_ACCENT: Record<string, string> = {
  menu: '#a6e322',
  min: '#ff3d81',
  retro: '#ff3fd1',
  digi: '#00e5ff',
  claude: '#d97757',
};

/** On a white page a bright accent is unreadable as text: darken until it reads. */
export function readableOnWhite(hex: string): string {
  let [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const lum = () => 0.299 * r + 0.587 * g + 0.114 * b;
  for (let k = 0; k < 12 && lum() > 110; k++) {
    r *= 0.85;
    g *= 0.85;
    b *= 0.85;
  }
  return '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}

/** The accent a theme actually uses: the user's pick, or the theme's own default. */
export function accentFor(name: string, S: Settings): string {
  if (name === 'custom' && S.custom) return hex6(S.custom.colors.accent);
  const own = SKIN_ACCENT[name];
  const base = S.accent === (S.__defAccent ?? DEF.accent) && own ? own : S.accent;
  return name === 'light' ? readableOnWhite(base) : base;
}

/** The canvas palette (TH) for a theme name. */
export function paletteFor(name: string, S: Settings): ThemePalette {
  if (name === 'custom') {
    if (!S.custom) return paletteFor('ug', S);
    const k = S.custom.colors;
    return {
      ...paletteFor(customBase(S.custom), S),
      bg: hex6(k.background),
      card: hex6(k.panel),
      fg: hex6(k.text),
      dim: hex6(k.dim),
      line: hex6(k.line),
      accent: hex6(k.accent),
    };
  }
  const accent = accentFor(name, S);
  const table: Record<string, ThemePalette> = {
    claude: { bg: '#1f1e1d', card: '#2a2927', fg: '#f5f4ef', dim: '#bdb8ad', line: '#3e3c38', track: '#5c5852', accent, upright: true },
    menu: { bg: '#050605', card: '#0e0f0e', fg: '#f1f3ee', dim: '#b4baad', line: '#34372f', track: '#55594f', accent },
    retro: { bg: '#12081f', card: '#1d0f33', fg: '#fdf0ff', dim: '#cfaee9', line: '#4a2370', track: '#6b3d96', accent },
    digi: { bg: '#000000', card: '#05080a', fg: '#e8fbff', dim: '#8aa8b4', line: '#16323c', track: '#2c4350', accent, upright: true },
    min: { bg: '#0c0e12', card: '#181b21', fg: '#ffffff', dim: '#b9c0cc', line: '#343a45', track: '#565e6c', accent, upright: true },
    ug: { bg: '#050b0b', card: '#0b1817', fg: '#e9f5ef', dim: '#b2d2ca', line: '#1e4642', track: '#3c5f59', accent },
    light: { bg: '#ffffff', card: '#ffffff', fg: '#171a21', dim: '#5d6472', line: '#dde0e7', track: '#c3c8d2', accent },
    dark: { bg: '#111215', card: '#1a1c21', fg: '#e9ebef', dim: '#949ba8', line: '#2d3038', track: '#454954', accent },
  };
  return table[name] || table.dark;
}

/** Write the theme to the page: shapes via data-theme, colours via CSS variables. */
export function applyLook(document: Document, S: Settings, defaults: Settings = DEF): void {
  if (S.theme === 'custom' && !S.custom) S.theme = 'ug';
  const root = document.documentElement;
  const style = root.style;
  const own = S.theme === 'custom' && !!S.custom;
  const custom: ThemeFile | null = own ? S.custom : null;
  root.dataset.theme = custom ? customBase(custom) : S.theme;
  root.classList.toggle('own', own);
  if (S.declutter) root.dataset.calm = '1';
  else delete root.dataset.calm;
  const vars: [string, string][] = [
    ['--bg', 'background'],
    ['--card', 'panel'],
    ['--line', 'line'],
    ['--fg', 'text'],
    ['--dim', 'dim'],
  ];
  for (const [v, k] of vars) {
    if (custom) style.setProperty(v, hex6(custom.colors[k as keyof ThemeFile['colors']]));
    else style.removeProperty(v);
  }
  const accent = accentFor(S.theme, { ...S, __defAccent: defaults.accent });
  style.setProperty('--acc', accent);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16));
  style.setProperty('--on', 0.299 * r + 0.587 * g + 0.114 * b > 145 ? '#07110a' : '#ffffff');
  const pick = document.querySelector<HTMLSelectElement>('#themesel');
  if (pick) {
    let opt = pick.querySelector<HTMLOptionElement>('option[value=custom]');
    if (S.custom) {
      if (!opt) {
        opt = document.createElement('option');
        opt.value = 'custom';
        pick.appendChild(opt);
      }
      opt.textContent = '★ ' + S.custom.name;
    } else if (opt) opt.remove();
    pick.value = S.theme;
  }
}

export { THEME_EXAMPLES };
