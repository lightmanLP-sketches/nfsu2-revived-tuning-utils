// View levels: how many screens the analyzer shows. The level is a view
// preference, not a restriction on the data, so switching never changes laps.
import type { Preset } from '../ui/presets';
import type { Settings } from '../model';

export const LEVELS: Record<string, Preset> = {
  simple: {
    name: 'Simple',
    desc: 'Only the most important things: your times, where you stand, the ghost race.',
    tabs: ['overview', 'results', 'laps', 'versus', 'replay', 'export', 'settings', 'guide'],
  },
  detailed: {
    name: 'Detailed',
    desc: 'A sensible middle ground: adds corners, charts, comparing everything, setups and Ask Claude.',
    tabs: ['overview', 'results', 'laps', 'versus', 'groups', 'corners', 'charts', 'replay', 'driving', 'tuning', 'export', 'ask', 'settings', 'guide'],
  },
  full: { name: 'Full', desc: 'Every tool the analyzer has.', tabs: null },
  custom: { name: 'Custom', desc: 'You pick which screens are shown.', tabs: null },
};

/** Old tab ids that moved into another screen in 4.2. */
export const OLD_TABS: Record<string, string> = {
  progress: 'tuning',
  notebook: 'tuning',
  setups: 'tuning',
  tests: 'tuning',
  matrix: 'laps',
  gears: 'driving',
  car: 'driving',
};

export function levelTabs(S: Settings, allTabs: Array<[string, string, string?]>): string[] {
  const ids = allTabs.map((t) => t[0]);
  if (S.level === 'full') return ids;
  if (S.level === 'custom') {
    const chosen = (S.tabs || LEVELS.detailed.tabs || []).map((t: string) => OLD_TABS[t] || t);
    // Race results shows only while there are any, so it needs no tick of its own
    return [...new Set([...chosen, 'results', 'settings', 'guide'])].filter((t: string) => ids.includes(t));
  }
  return (LEVELS[S.level] || LEVELS.detailed).tabs || ids;
}
