// The overlay's drawing colours for each built-in look. A custom theme brings its own
// (settings/theme-look.ts, liveLook).
import type { LiveColors } from './types';

export const FRAME_RADIUS: Record<string, number> = { ug: 10, map: 24, min: 4, retro: 6, digi: 0, claude: 14 };

export function frameRadius(theme: string): number {
  return FRAME_RADIUS[theme] ?? FRAME_RADIUS.ug;
}

export const LOOKS: Record<string, LiveColors> = {
  ug: { fg: '#eafff4', soft: '#c4ece2', cool: '#3bd6e6', go: '#b6f12a', stop: '#ef4444', needle: '#ff8a1e', track: 'rgba(59,214,230,.16)', ring: 'rgba(59,214,230,.55)', face: 'rgba(3,16,15,.55)' },
  map: { fg: '#f4f6f1', soft: '#d2d6cc', cool: '#e3e7de', go: '#a6e322', stop: '#ff4b3e', needle: '#a6e322', track: 'rgba(205,210,198,.2)', ring: '#d5dbe0', face: 'rgba(10,11,10,.8)' },
  retro: { fg: '#fff0ff', soft: '#e6b8ff', cool: '#22e6ff', go: '#22e6ff', stop: '#ff3b6b', needle: '#ffb13d', track: 'rgba(255,63,209,.2)', ring: '#ff3fd1', face: 'rgba(26,8,48,.78)' },
  digi: { fg: '#e8fbff', soft: '#8fb3c0', cool: '#00e5ff', go: '#00e5ff', stop: '#ff2d55', needle: '#ffffff', track: 'rgba(0,229,255,.14)', ring: 'rgba(0,229,255,.6)', face: 'rgba(0,0,0,.72)' },
  claude: { fg: '#f5f4ef', soft: '#c9c3b7', cool: '#e8a27f', go: '#d97757', stop: '#e5533d', needle: '#f5f4ef', track: 'rgba(245,244,239,.12)', ring: 'rgba(217,119,87,.55)', face: 'rgba(31,30,29,.72)' },
  min: { fg: '#ffffff', soft: 'rgba(255,255,255,.7)', cool: '#ffffff', go: '#ffffff', stop: '#ff3d81', needle: '#ff3d81', track: 'rgba(255,255,255,.14)', ring: 'rgba(255,255,255,.3)', face: 'rgba(0,0,0,.22)' },
};
