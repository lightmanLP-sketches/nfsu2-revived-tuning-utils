// The tab bar: which tabs exist, which are hidden in the simple layout, and the
// markup of the buttons. Pure data and string building, no app state.
import { BLACKBOX_VERSION } from '../../blackbox/version';
import { CREDITS } from '../credits';
import type { Settings } from '../model';
import { levelTabs } from '../settings/levels';
export type TabSpec = [string, string, string?];
export const TABS: TabSpec[] = [
    ['overview', 'Overview', 'Results'],
    ['results', 'Race results'],
    ['laps', 'Laps & sections'],
    ['versus', 'Head to head'],
    ['groups', 'Tune vs tune'],
    ['corners', 'Corners', 'Analysis'],
    ['charts', 'Charts & map'],
    ['replay', 'Replay'],
    ['driving', 'Driving & car'],
    ['tuning', 'Tuning'],
    ['export', 'Export & share', 'Share'],
    ['ask', 'Ask Claude'],
    ['settings', 'Settings & presets'],
    ['guide', 'Help & guide'],
  ];
export const PICKS = ['charts', 'replay', 'corners', 'car', 'driving'];
export const visibleTabsOf = (S: Settings, all: TabSpec[] = TABS): TabSpec[] => {
  const on = levelTabs(S, all);
  return all.filter((t) => on.includes(t[0]));
};

export function navHtml(list: TabSpec[], tab: string): string {
  return list
        .map(
          (t) =>
            (t[2] ? '<small>' + t[2] + '</small>' : '') +
            '<button data-tab="' +
            t[0] +
            '"' +
            (t[0] === tab ? ' class="on" aria-current="page"' : '') +
            '>' +
            t[1] +
            '</button>',
        )
    .join('') + `<div class="navfoot"><b>BLACKBOX ${BLACKBOX_VERSION}</b><br>by ${CREDITS.replace('&', '&amp;')}</div>`;
}
