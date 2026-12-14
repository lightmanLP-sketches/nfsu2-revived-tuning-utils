// The tab bar: which tabs exist, which are hidden in the simple layout, and the
// markup of the buttons. Pure data and string building, no app state.
export const TABS = [
    ['overview', 'Overview', 'Results'],
    ['laps', 'Laps & sections'],
    ['versus', 'Head to head'],
    ['groups', 'Tune vs tune'],
    ['corners', 'Corners', 'Analysis'],
    ['charts', 'Charts & map'],
    ['replay', 'Replay'],
    ['driving', 'Driving'],
    ['car', 'Car & grip'],
    ['setups', 'Setups & notes'],
    ['export', 'Export & backup', 'Share'],
    ['ask', 'Ask Claude'],
    ['settings', 'Settings & presets'],
  ];
export const SIMPLE_HIDE = ['corners', 'driving', 'car', 'setups'];
export const PICKS = ['charts', 'replay', 'corners', 'car', 'driving'];
export const visibleTabsOf = (simple) => TABS.filter((t) => !(simple && SIMPLE_HIDE.includes(t[0])));

export function navHtml(list, tab) {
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
    .join('');
}
