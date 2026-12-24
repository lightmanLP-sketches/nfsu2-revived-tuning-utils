// @ts-nocheck
// The overlay's catalogue, built from the part files: which parts there are (WIDGETS),
// their looks (STYLES) and heights, the presets of "What to show", the parts that repeat
// the game's own speedometer, and what draws each part and look (DRAW, ALT).
import { PARTS } from './parts';

/** The parts that repeat what the game's own speedometer shows ("No speedo" hides them). */
export const SPEEDO = ['dial', 'speed', 'rpm', 'boost'];

export function createCatalog(kit, withDelta = true) {
  // [id, name, height], in the order they show
  const parts = withDelta ? PARTS : PARTS.filter((p) => p.id !== 'delta');
  const WIDGETS = parts.map((p) => [p.id, p.name, p.height]);
  // Other ways to draw some parts: [style, name, height]. The first is the default.
  const STYLES = Object.fromEntries(parts.filter((p) => p.styles).map((p) => [p.id, p.styles]));
  const HEIGHT = Object.fromEntries(WIDGETS.map(([id, , h]) => [id, h]));
  // What draws each part in its default look, and in its other looks.
  const DRAW = Object.fromEntries(parts.map((p) => [p.id, (m, W) => p.draw(kit, m, W)]));
  const ALT = Object.fromEntries(parts.filter((p) => p.alt).map((p) => [p.id, Object.fromEntries(Object.entries(p.alt).map(([look, fn]) => [look, (m, W) => fn(kit, m, W)]))]));
  const keepDelta = (ids) => (withDelta ? ids : ids.filter((id) => id !== 'delta'));
  const PRESETS = {
    Minimal: ['dial'],
    Racing: keepDelta(['delta', 'cue', 'dial', 'pedals', 'race']),
    Everything: WIDGETS.map((w) => w[0]).filter((id) => id !== 'speed' && id !== 'rpm' && id !== 'boost'),
    'No speedo': keepDelta(['delta', 'cue', 'pedals', 'tyres', 'g', 'race', 'graph']),
  };
  return { WIDGETS, STYLES, HEIGHT, DRAW, ALT, PRESETS };
}
