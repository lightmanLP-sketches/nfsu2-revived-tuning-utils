// Help & guide screen: getting started, what each screen is for, glossary, tips
// and about. Pure screen module; data lives in content.ts.
import type { EscapeHtml, HtmlBuilder, TextBuilder } from '../contracts';
import { BRAND_SVG, COLHELP, glossName, TABHELP } from './content';

export function createGuide(deps: {
  add: HtmlBuilder;
  h: TextBuilder;
  h3: TextBuilder;
  esc: EscapeHtml;
  tabs: [string, string, string?][];
}) {
  const { add, h, h3, esc, tabs } = deps;
  const view = () => {
    add(h('Help & guide', 'Everything BLACKBOX does, in plain words. Every (?) in the app explains the thing beside it.'));
    const sec = (t: string, html: string): HTMLDivElement => add(h3(t) + '<div class="card guide">' + html + '</div>');
    sec(
      'Getting started',
      '<ol><li><b>Record.</b> In the game, press <b>Y</b> or Record on the BLACKBOX window, drive, then Stop and press <b>CSV</b> to save the file. Record whole laps or whole runs, ideally several.</li><li><b>Load.</b> Drop the CSV files here or press Add recordings. Laps and routes are sorted out for you, and everything stays in this browser.</li><li><b>Read.</b> Start on Overview, then Corners and Replay. Every (?) explains what you are looking at.</li><li><b>Improve.</b> Fix the top lines of Where to find time, record again, and watch the time trend on Tuning.</li></ol>',
    );
    sec(
      'The screens',
      '<table class="glossary">' +
        tabs
          .filter((t) => TABHELP[t[0]])
          .map((t) => '<tr><td><b>' + esc(t[1]) + '</b></td><td>' + esc(TABHELP[t[0]][0]) + ' ' + esc(TABHELP[t[0]][2]) + '</td></tr>')
          .join('') +
        '</table><p class="dim">Missing a screen? Pick Full under View in the top bar, or choose screens with Custom on Settings.</p>',
    );
    sec(
      'Making screens calmer',
      '<ul><li><b>Tires on the cars</b> (Replay → Display and video, and the Corners close-up, on by default): each wheel takes the colour of what its tire is doing: green slip (working hard, which is good), orange slide, red spin, blue lock, dark for plain grip. Untick it for plain cars.</li><li><b>Laps</b> at the top of every screen: click a lap to show or hide it on Corners, Replay, Charts and Driving &amp; car; ⊘ leaves it out of every screen (on the other screens a click does that). Quick picks: fastest 3, best of each recording, flying laps only and more.</li><li><b>Display</b> in the pinned toolbar hides sections you do not need; hidden ones wait in the bar at the bottom.</li><li><b>Click a column heading</b> to sort any table; click again to reverse.</li><li><b>My presets</b> on Settings saves the whole setup so you can switch in one click.</li></ul>',
    );
    sec(
      'Words and numbers',
      '<table class="glossary">' +
        COLHELP.map(([re, t]) => '<tr><td><b>' + esc(glossName(re)) + '</b></td><td>' + esc(t) + '</td></tr>').join('') +
        '</table>',
    );
    sec(
      'Recording tips',
      "<ul><li>Record several laps in a row: the more laps, the better the best possible lap and the averages.</li><li>Use the same car and route to compare tunes. The recorder notes optional car data (power, torque, gearing) by itself, so Tune vs tune can group the laps by tune for you; type springs, shocks and the like on Tuning if you change those.</li><li>Leave warm-up laps and crashes out with <b>Laps</b> at the top of any screen (⊘ next to a lap).</li><li>Sort any table by clicking its heading; hold and drag to scroll a wide one.</li><li>The grey road in Corners and Replay is drawn a set width around the lines that were driven so they stand out. It is not to scale.</li><li>A recording needs at least 200 m of driving to be analysed.</li><li>Recordings from the site's own session export (CSV or JSONL) work too.</li></ul>",
    );
    sec(
      'Keyboard',
      '<table class="glossary"><tr><td><b>1 – 9</b></td><td>Jump to a screen</td></tr><tr><td><b>[ ]</b></td><td>Previous and next screen</td></tr><tr><td><b>Space</b></td><td>Play or pause the replay</td></tr><tr><td><b>← →</b></td><td>Step the replay 1 s; previous and next corner on Corners</td></tr><tr><td><b>Z</b></td><td>Zoom charts out</td></tr><tr><td><b>?</b></td><td>Quick help</td></tr><tr><td><b>Y / Shift+Y</b></td><td>In the game: record, and lock or unlock the BLACKBOX windows</td></tr></table>',
    );
    sec(
      'Themes',
      "<p>Six looks, chosen in the top bar or on Settings: <b>XYX</b> (the original green), <b>UG2</b> (the 2004 game menus), <b>MINIMAL</b> (see-through), <b>RETRO</b> (80s synthwave), <b>DIGITAL</b> (hypercar dash) and <b>CLAUDE</b> (warm paper and clay, made by Claude), plus plain dark and light. Inside the game, the recorder's ⚙ menu can give all three tools the same theme.</p><p><b>Your own theme</b> (Settings): <b>Make one by hand</b> picks every colour with a colour picker or a #hex code, and shows it on the whole analyzer while you pick; or save the <b>Theme template for AI</b>, let an AI write the theme and import it. <b>Export</b> saves your theme as a file to share or keep.</p>",
    );
    sec(
      'Something looks wrong?',
      "<ul><li><b>A lap time differs from the game:</b> use Start &amp; finish in the top bar to set the timed stretch to the metre; it shows the resulting time so you can match the game's.</li><li><b>A pedal shows input while released:</b> raise its dead zone under Controller, wheel and pedal calibration.</li><li><b>Laps are missing:</b> check the <b>Laps</b> button at the top of every screen, and the Car filter in the top bar.</li><li><b>Too much on screen:</b> use Display, Laps on screen, or the Simple view.</li><li><b>Start fresh:</b> Reset settings on Settings keeps your recordings, groups and presets.</li></ul>",
    );
    sec(
      'About BLACKBOX',
      '<div class="about"><div class="brandmark">' +
        BRAND_SVG +
        '</div><div><p><b>BLACKBOX 4.2</b>: a telemetry recorder, live overlay and analyzer for NFSU2.XYZ.</p><p>Made by <b>LightmanLP</b>, <b>SCANDALOUZ</b> &amp; <b>Claude</b>.</p><p class="dim">Your recordings never leave your computer: everything is worked out in this browser. Fonts: Saira Semi Condensed (SIL Open Font License).</p></div></div>',
    );
  };
  return { view };
}
