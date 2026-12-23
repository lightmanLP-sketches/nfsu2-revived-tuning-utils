// The built-in themes, the theme file (made by hand, by an AI chat from the template, or
// exported) and how one is checked. Data and plain functions only.
import type { ThemeFile } from './contracts';

export const THEMES: Array<[string, string]> = [['ug', 'XYX'], ['map', 'UG2'], ['min', 'MINIMAL'], ['retro', 'RETRO'], ['digi', 'DIGITAL'], ['claude', 'CLAUDE']];
export const AN_THEMES: Array<[string, string]> = [['ug', 'XYX'], ['menu', 'UG2'], ['min', 'MINIMAL'], ['retro', 'RETRO'], ['digi', 'DIGITAL'], ['claude', 'CLAUDE'], ['dark', 'Plain dark'], ['light', 'Light']];
/** One name for all three tools: [recorder, live overlay, analyzer]. */
export const SETS = { xyx: ['ug', 'ug', 'ug'], ug2: ['map', 'map', 'menu'], min: ['min', 'min', 'min'], retro: ['retro', 'retro', 'retro'], digi: ['digi', 'digi', 'digi'], claude: ['claude', 'claude', 'claude'] };
export const SET_NAMES = { xyx: 'XYX', ug2: 'UG2', min: 'MINIMAL', retro: 'RETRO', digi: 'DIGITAL', claude: 'CLAUDE' };
/** The built-in looks a theme can take its shapes (corners, fonts) from. */
export const BASES = ['ug', 'map', 'min', 'retro', 'digi', 'claude'];
export const BASE_NAMES = { ug: 'XYX', map: 'UG2', min: 'MINIMAL', retro: 'RETRO', digi: 'DIGITAL', claude: 'CLAUDE' };

// --- custom themes ----------------------------------------------------------
// A theme file: a built-in look to start from (shapes, corners, fonts) and ten colours.
// "AI template" saves a file to hand to an AI chat with your wishes; it answers with
// a filled-in file, which "Import theme" loads. The analyzer reads the same file.
export const COLOR_KEYS = ['background', 'panel', 'line', 'text', 'dim', 'accent', 'accent2', 'good', 'bad', 'needle'];
export const EXAMPLES = {
  XYX: { base: 'ug', colors: { background: '#04100f', panel: '#0a2623', line: '#2b6f69', text: '#eafff4', dim: '#a9d3c9', accent: '#b6f12a', accent2: '#3bd6e6', good: '#b6f12a', bad: '#ef4444', needle: '#ff8a1e' } },
  UG2: { base: 'map', colors: { background: '#0a0b0a', panel: '#161816', line: '#5d635a', text: '#f4f6f1', dim: '#b4baad', accent: '#a6e322', accent2: '#e3e7de', good: '#a6e322', bad: '#ff4b3e', needle: '#a6e322' } },
  MINIMAL: { base: 'min', colors: { background: '#0a0c10', panel: '#1b1f26', line: '#3a414d', text: '#ffffff', dim: '#b9c0cc', accent: '#ff3d81', accent2: '#ffffff', good: '#ffffff', bad: '#ff3d81', needle: '#ff3d81' } },
  RETRO: { base: 'retro', colors: { background: '#160928', panel: '#1d0f33', line: '#4a2370', text: '#fff0ff', dim: '#e6b8ff', accent: '#ff3fd1', accent2: '#22e6ff', good: '#22e6ff', bad: '#ff3b6b', needle: '#ffb13d' } },
  DIGITAL: { base: 'digi', colors: { background: '#000000', panel: '#05080a', line: '#16323c', text: '#e8fbff', dim: '#8fb3c0', accent: '#00e5ff', accent2: '#00e5ff', good: '#00e5ff', bad: '#ff2d55', needle: '#ffffff' } },
  CLAUDE: { base: 'claude', colors: { background: '#1f1e1d', panel: '#2a2927', line: '#3e3c38', text: '#f5f4ef', dim: '#c9c3b7', accent: '#d97757', accent2: '#e8a27f', good: '#d97757', bad: '#e5533d', needle: '#f5f4ef' } },
};

export function themeTemplate(): ThemeFile & { _read_me: string; _instructions_for_ai: string; _base: Record<string, string>; _colors: Record<string, string>; _examples: typeof EXAMPLES } {
  return {
    kind: 'nfsu2-blackbox-theme',
    version: 1,
    name: 'My theme',
    base: 'ug',
    colors: Object.assign({}, EXAMPLES.XYX.colors),
    _read_me: "How to use this file: open an AI chat (Claude at claude.ai is recommended; others work too), attach or paste this whole file and say \"Make me a theme\". It will ask you a few questions about what you like and offer choices, then give you a finished file. Save its answer as a .json file and import it. Note: AI can make mistakes. If the import says a colour is missing or wrong, tell the AI the message and ask it to fix the file; if a colour is hard to read, ask it to change that colour.",
    _instructions_for_ai: "You are helping someone design their own colour theme for BLACKBOX, a telemetry recorder, live overlay and lap analyzer for Need for Speed Underground 2 (nfsu2.xyz). This file is the template: fill it in together with them. First, interview them before you write anything. Ask a few short questions at a time and offer concrete choices they can pick from (for example 3 or 4 named palettes with swatches described in words), not open-ended questions only: 1) the mood or a reference (a car, a livery, a game, a film, a brand colour, a favourite colour), 2) dark or light, and how bright the accents may be, 3) the shapes and type: pick a base from _base (show them the choices), 4) which colour should stand out for highlights, and which two colours they want for ahead/behind (good/bad), keeping them easy to tell apart (ask about colour blindness), 5) whether they race on bright roads (then text needs more contrast). Then propose one palette with a one-line reason per colour and ask if they want changes; adjust until they are happy. Rules for the finished file: keep \"kind\" and \"version\" as they are; a short \"name\" (30 characters at most); \"base\" is one of ug, map, min, retro, digi, claude; every key in \"colors\" is a #rrggbb colour as described in _colors; text and dim must read well on background and on panel (contrast 4.5:1 or better); good and bad must be clearly different. Use _examples for how the built-in themes do it. When they are happy, give the finished JSON in one code block, without the keys that start with an underscore, and tell them to save it as a .json file and load it with Import a theme (in the recorder: gear → Themes; in the analyzer: Settings → Your own theme).",
    _base: { ug: 'XYX: slanted, sharp cut corners, italic condensed type', map: 'UG2: the game\'s own menus, square, upright', min: 'MINIMAL: round, light, plain type', retro: 'RETRO: 80s synthwave, neon glow', digi: 'DIGITAL: hypercar HUD, square, thin', claude: 'CLAUDE: warm, soft corners, serif titles' },
    _colors: { background: 'window and menu background', panel: 'buttons, cards, inputs', line: 'borders and dividers', text: 'main text and numbers', dim: 'secondary text and notes', accent: 'titles, active buttons, highlights', accent2: 'second accent: headings, rpm, rings', good: 'ahead of your best, throttle, gripping', bad: 'behind, brake, recording, warnings', needle: 'the dial needle' },
    _examples: EXAMPLES,
  };
}

const hex = (v: unknown): boolean => typeof v === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v.trim());

export const themeFileName = (name: string): string => 'blackbox-theme-' + (String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mine') + '.json';

/** A new id for a theme kept under `name`. */
export const newThemeId = (name: string): string => (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom') + '-' + Date.now().toString(36).slice(-4);

/** Checks a theme file; answers the clean theme or throws why it does not work. */
export function cleanTheme(t: any): ThemeFile {
  if (!t || typeof t !== 'object') throw new Error('not a theme file');
  if (t.kind !== 'nfsu2-blackbox-theme') throw new Error('this is not a BLACKBOX theme (kind is missing)');
  const colors = {};
  for (const k of COLOR_KEYS) {
    const v = t.colors && t.colors[k];
    if (!hex(v)) throw new Error(`colour "${k}" is missing or not a #rrggbb colour`);
    colors[k] = v.trim().toLowerCase();
  }
  const name = String(t.name || 'Custom').replace(/[<>&"]/g, '').trim().slice(0, 30) || 'Custom';
  return { kind: 'nfsu2-blackbox-theme', version: 1, name, base: BASES.includes(t.base) ? t.base : 'ug', colors };
}

/** The file written by ⤓ (export one of your themes). */
export const themeFile = (t: ThemeFile): ThemeFile => ({ kind: 'nfsu2-blackbox-theme', version: 1, name: t.name, base: t.base, colors: t.colors });
