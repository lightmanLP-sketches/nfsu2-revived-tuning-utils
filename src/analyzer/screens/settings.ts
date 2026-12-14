// Settings & presets tab: the preset buttons and the customise table. Every
// control carries data-preset / data-set, which the change handler in
// ui/listeners.ts turns into a write to S. The settings travel in as the `sel` struct.
import type { Sel } from '../contracts';

type CreateSettingsDeps = {
  /** the settings and the presets */
  sel: Sel;
  add: any;
  h: any;
  h3: any;
  presets: () => Record<string, any>;
};

export function createSettings(deps: CreateSettingsDeps) {
  const { sel } = deps;
  const { add, h, h3, presets } = deps;
  const view = () => {
    const pick = (k, list) =>
      '<select data-set="' +
      k +
      '">' +
      list
        .map(
          ([v, t]) =>
            '<option value="' + v + '"' + (String(sel.S[k]) === String(v) ? ' selected' : '') + '>' + t + '</option>',
        )
        .join('') +
      '</select>';
    const inp = (k, step, min) =>
      '<input type="number" data-set="' +
      k +
      '" value="' +
      sel.S[k] +
      '" step="' +
      step +
      '" min="' +
      min +
      '" style="width:90px">';
    const row = (l, c, d) =>
      '<tr><td>' + l + '</td><td style="text-align:left">' + c + '</td><td class="wrap dim">' + d + '</td></tr>';
    add(h('Settings & presets'));
    add(
      h3('Presets', 'One click sets the app up for a job.') +
        '<div class="grid presets">' +
        Object.entries<any>(presets())
          .map(
            ([k, p]) =>
              '<button data-preset="' +
              k +
              '" class="' +
              (sel.S.preset === k ? 'on' : '') +
              '"><b>' +
              p.name +
              '</b><br><span class="dim">' +
              p.desc +
              '</span></button>',
          )
          .join('') +
        '</div>',
    );
    add(
      h3('Customise') +
        '<div class="card tw"><table>' +
        row(
          'Speed unit',
          pick('units', [
            ['kmh', 'km/h'],
            ['mph', 'mph'],
          ]),
          'Used everywhere.',
        ) +
        row(
          'Theme',
          pick('theme', [
            ['dark', 'Dark'],
            ['light', 'Light'],
          ]),
          '',
        ) +
        row(
          'Accent colour',
          '<input type="color" data-set="accent" value="' + sel.S.accent + '">',
          'Buttons and best times.',
        ) +
        row('Section length (m)', inp('section', 50, 100), 'For section by section times.') +
        row('Laps charted by default', inp('charted', 1, 1), 'Your fastest ones plus the newest.') +
        row('Hard hit (m/s)', inp('hard', 1, 0), 'Impacts that change your speed by more than this count as hard.') +
        row('Full steering lock (%)', inp('full', 1, 50), 'For the full-lock press count.') +
        row('Understeer above (front ÷ rear)', inp('under', 0.1, 1), '') +
        row('Oversteer below (front ÷ rear)', inp('over', 0.05, 0), '') +
        row(
          'Simple view',
          pick('simple', [
            ['false', 'Off'],
            ['true', 'On'],
          ]),
          'Hides the deeper analysis tabs.',
        ) +
        '</table></div>',
    );
    add(
      h3('Keyboard') +
        '<p class="card">1 to 9: jump to a tab. [ and ]: previous and next tab. Space: play or pause the replay. ← → on the replay: step 1 s. Z: zoom out. ← → on Corners: previous and next corner.</p>',
    );
    add('<div class="row"><button data-act="defaults">Reset settings</button></div>');
  };
  return { view };
}
