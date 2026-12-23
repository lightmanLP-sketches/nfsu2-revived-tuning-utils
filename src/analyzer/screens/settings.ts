// Settings & presets: the view level, the customize table, the theme maker,
// controller calibration, personal presets and the keyboard reference. Every
// control carries data-preset / data-set / data-tabpick, which ui/listeners.ts
// turns into a write to S. The settings travel in as the `sel` struct.
import type { EscapeHtml, HtmlBuilder, Sel, TextBuilder } from '../contracts';
import { DEF } from '../settings/defaults';
import { LEVELS } from '../settings/levels';
import { TABS } from './nav';
import { themeList } from '../theme/themes';
import { accentFor } from '../theme/apply';

type CreateSettingsDeps = {
  sel: Sel;
  add: HtmlBuilder;
  h: TextBuilder;
  h3: TextBuilder;
  esc: EscapeHtml;
  themeEditor: import('../theme/editor').ThemeEditor;
  /** opened from the recorder, which can take over the theme */
  isInRecorder: boolean;
};

export function createSettings(deps: CreateSettingsDeps) {
  const { sel, add, h, h3, esc, themeEditor, isInRecorder } = deps;
  const view = () => {
    const pick = (k: string, list: [string, string][]) =>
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
    const inp = (k: string, step: number, min: number) =>
      '<input type="number" data-set="' +
      k +
      '" value="' +
      sel.S[k] +
      '" step="' +
      step +
      '" min="' +
      min +
      '" style="width:90px">';
    const row = (l: string, c: string, d: string) =>
      '<tr><td>' + l + '</td><td style="text-align:left">' + c + '</td><td class="wrap dim">' + d + '</td></tr>';
    add(h('Settings & presets'));
    add(
      h3('How much to show', 'Pick a view. Your recordings and settings stay the same.') +
        '<div class="grid presets">' +
        Object.entries(LEVELS)
          .map(
            ([k, p]) =>
              '<button data-preset="' +
              k +
              '" class="' +
              (sel.S.level === k ? 'on' : '') +
              '"><b>' +
              p.name +
              '</b><br><span class="dim">' +
              p.desc +
              '</span></button>',
          )
          .join('') +
        '</div>',
    );
    if (sel.S.level === 'custom')
      add(
        '<div class="card" style="margin-top:8px"><b>Screens to show</b><div class="row">' +
          TABS.filter((t) => t[0] !== 'settings')
            .map(
              (t) =>
                '<label class="chip"><input type="checkbox" data-tabpick="' +
                t[0] +
                '"' +
                ((sel.S.tabs || []).includes(t[0]) ? ' checked' : '') +
                '> ' +
                t[1] +
                '</label>',
            )
            .join('') +
          '</div></div>',
      );
    const topRows =
      row(
        'Speed unit',
        pick('units', [
          ['kmh', 'km/h'],
          ['mph', 'mph'],
        ]),
        'Used everywhere.',
      ) +
      row(
        'Your name in race sheets',
        '<input type="text" data-set="driverName" value="' + esc(sel.S.driverName) + '" maxlength="40" placeholder="as in the game" style="width:180px">',
        'Marks your row on Race results when no recording of that race is loaded. Kept in this browser only.',
      ) +
      row(
        'Theme',
        pick('theme', themeList(sel.S.custom)),
        'XYX is the original look, UG2 follows the 2004 menus, MINIMAL is see-through, RETRO is 80s synthwave, DIGITAL is a hypercar dash, CLAUDE is warm paper and clay.',
      ) +
      (isInRecorder
        ? row('Recorder and live telemetry', '<button data-act="theme-all">Use this style for them too</button>', 'Gives the recorder and live telemetry the same theme.')
        : '') +
      row(
        'Your own theme',
        '<button data-act="thememake">' +
          (sel.S.custom ? 'Change ★ ' + esc(sel.S.custom.name) : 'Make one by hand') +
          '</button> <button data-act="themetpl">Theme template for AI</button> <button data-act="themeimp">Import a theme</button>' +
          (sel.S.custom
            ? ' <button data-act="themeexp" title="Save your own theme as a .json file to share or keep">Export ★ ' +
              esc(sel.S.custom.name) +
              '</button> <button data-act="themedel">Remove ★ ' +
              esc(sel.S.custom.name) +
              '</button>'
            : ''),
        'Save the template and give it to an AI chat (Claude at claude.ai is recommended): it asks what you like, offers choices and writes the theme. Save its answer as a .json file and import it; it shows as ★ in the theme list. AI can make mistakes: if the import reports an error, give the message to the AI to fix. The recorder\'s theme files work here too.',
      );
    const bottomRows =
      row(
        'Accent colour',
        '<input type="color" data-set="accent" value="' +
          accentFor(sel.S.theme, sel.S) +
          '">' +
          (sel.S.accent !== DEF.accent ? ' <button data-act="accentdef">Theme default</button>' : ''),
        'Buttons, highlights and best times. Each theme has its own until you pick one.',
      ) +
      row(
        'Declutter',
        '<label><input type="checkbox" data-set="declutter"' + (sel.S.declutter ? ' checked' : '') + '> Hide the (?) marks, descriptions and notes</label>',
        "For when you know the analyzer well: only titles, numbers, charts and controls stay. Help &amp; guide still explains everything. The recorder and live telemetry have their own, in the recorder's ⚙.",
      ) +
      row(
        'Something looks wrong?',
        '<button data-act="reloadall">Reload the analyzer</button>',
        'Loads the analyzer again and puts its look back in order. Your recordings and settings stay.',
      ) +
      row('Section length (m)', inp('section', 50, 100), 'For section by section times.') +
        row('Laps charted by default', inp('charted', 1, 1), 'Your fastest ones plus the newest.') +
        row('Hard hit (m/s)', inp('hard', 1, 0), 'Impacts that change your speed by more than this count as hard.') +
        row(
          'Pedal counts as pressed from (%)',
          inp('pedalOn', 1, 1),
          'Lower catches lighter braking on pads and wheels.',
        ) +
        row('Throttle counts as full from (%)', inp('fullAt', 1, 50), '') +
        row('Full steering lock (%)', inp('full', 1, 50), 'For the full-lock press count.') +
        row(
          'Oversteer from (body slip angle, °)',
          inp('overAngle', 0.5, 1),
          'The car points this far into the turn beyond where it travels. Countersteering always counts, and so does the rear slipping more than the front past half this angle.',
        ) +
        row(
          'Understeer when the front slips more by (°)',
          inp('underDeg', 0.5, 1),
          "The front tires' slip angle is this many degrees above the rears' while you steer, and the fronts are past 5°.",
        );
    const maker = themeEditor.active ? '</table></div>' + themeEditor.html() + '<div class="card tw"><table class="settab">' : '';
    add(h3('Customise') + '<div class="card tw"><table class="settab">' + topRows + maker + bottomRows + '</table></div>');
    const seen = (k: string) => {
      const vals = sel
      .ALL.map((r) => (r.seen as Record<string, [number, number] | undefined> | undefined)?.[k])
      .filter((v): v is [number, number] => !!v);
      return vals.length
        ? [Math.min(...vals.map((v) => v[0])), Math.max(...vals.map((v) => v[1]))].map(
            (v) => (v * 100).toFixed(1) + '%',
          )
        : null;
    };
    const saw = (k: string, t: string) => {
      const v = seen(k);
      return v ? t + ' Your recordings: smallest reading ' + v[0] + ', largest ' + v[1] + '.' : t;
    };
    add(
      h3(
        'Controller, wheel and pedal calibration',
        'The defaults suit keyboards, pads and wheels. Change these only if a pedal or stick rests slightly off zero or never quite reaches the end. Recordings are re-read straight away; the files are not altered.',
      ) +
        '<div class="card tw"><table class="settab">' +
        row(
          'Throttle dead zone (%)',
          inp('thrDead', 0.1, 0),
          saw('throttle', 'Readings below this count as released.'),
        ) +
        row('Throttle top point (%)', inp('thrMax', 0.5, 50), 'Readings from here up count as floored.') +
        row(
          'Brake dead zone (%)',
          inp('brkDead', 0.1, 0),
          saw('brake', 'Raise it if the brake shows while your foot is off.'),
        ) +
        row('Brake top point (%)', inp('brkMax', 0.5, 50), 'Also used for the handbrake.') +
        row(
          'Steering dead zone (%)',
          inp('strDead', 0.1, 0),
          saw('steer', 'Stick drift and wheel play below this read as straight.'),
        ) +
        row(
          'Steering full lock at (%)',
          inp('strMax', 0.5, 30),
          'Lower it if your wheel or stick never reaches full lock.',
        ) +
        '</table></div>',
    );
    add(
      h3('Keyboard') +
        '<p class="card">1 to 9: jump to a tab. [ and ]: previous and next tab. Space: play or pause the replay. ← → on the replay: step 1 s. , and .: step one frame. R: back to the start. C: change the camera. + / = / −: zoom the replay. Z: zoom out charts. ← → on Corners: previous and next corner.</p>',
    );
    const mine = Object.keys(sel.S.mine || {});
    add(
      h3(
        'My presets',
        'Save how you like the analyzer set up (view, screens, what each screen shows, theme, units, calibration) and switch back to it in one click. Your recordings are not part of a preset.',
      ) +
        '<div class="card"><div class="row" style="margin-top:0">' +
        (mine.length
          ? mine
              .map(
                (n) =>
                  '<span class="chipbtn"><button data-mine="' +
                  esc(n) +
                  '" title="Load this preset">' +
                  esc(n) +
                  '</button><button data-unmine="' +
                  esc(n) +
                  '" title="Delete this preset">×</button></span>',
              )
              .join('')
          : '<span class="dim">None yet.</span>') +
        '</div><div class="row"><button class="primary" data-act="savemine">Save current setup as a preset</button><button data-act="exportset">Export settings file</button><button data-act="importset">Import settings file</button></div><p class="dim note" style="margin:0">A settings file carries every setting and preset to another browser or computer. Backups on Export &amp; share carry the recordings.</p></div>',
    );
    add('<div class="row"><button data-act="defaults">Reset settings</button></div>');
  };
  return { view };
}
