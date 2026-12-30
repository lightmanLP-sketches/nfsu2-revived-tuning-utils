// Help & guide screen: getting started, what each screen is for, glossary, tips
// and about. Pure screen module; data lives in content.ts.
import { saveHelpHtml } from '../screens/save-help';
import type { Sel } from '../contracts';
import type { EscapeHtml, HtmlBuilder, TextBuilder } from '../contracts';
import { ANALYZER_VERSION } from '../version';
import { AUTHORS_HTML } from '@nfsu2/common/metadata/project';
import { BRAND_SVG, COLHELP, glossName, TABHELP } from './content';

export function createGuide(deps: {
  sel: Sel;
  add: HtmlBuilder;
  h: TextBuilder;
  h3: TextBuilder;
  esc: EscapeHtml;
  tabs: [string, string, string?][];
}) {
  const { sel, add, h, h3, esc, tabs } = deps;
  const view = () => {
    add(h('Help & guide', 'Everything BLACKBOX does, in plain words. Every (?) in the app explains the thing beside it.') +
      '<p><button class="primary" data-act="tour">Take the guided tour</button> <span class="dim">A few steps through the screens you have, with your own recordings.</span></p>' +
      '<p><label><input type="checkbox" data-set="guidesOff"' + (sel.S.guidesOff ? ' checked' : '') + '> Offer guides automatically</label> <span class="dim">Untick to skip every automatic guide offer; the Guide buttons on pages and this tour still work.</span></p>' +
      '<p><button data-act="reset-guides">Forget guide progress</button> <span class="dim">Lets the tour and page guides be offered again on the next visit.</span></p>');
    const sec = (t: string, html: string): HTMLDivElement => add(h3(t) + '<div class="card guide">' + html + '</div>');
    sec(
      'Getting started',
      '<ol><li><b>Record.</b> In the game, press <b>Y</b> or Record on the BLACKBOX window, drive, then Stop and press <b>Save</b>. Record whole laps or whole runs, ideally several.</li><li><b>Load.</b> Drop the saved files here (as they are, compressed or CSV) or press Add recordings. Laps and routes are sorted out for you, and everything stays in this browser.</li><li><b>Read.</b> Start on Overview, then Corners and Replay. Every (?) explains what you are looking at.</li><li><b>Improve.</b> Fix the top lines of Where to find time, record again, and watch the time trend on Tuning.</li></ol>',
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
      '<ul><li><b>The Corners player</b> has a <b>Display</b> section under it: whole lines or lines that grow behind the cars, Follow one car, car tags, inputs boxes, a dashboard, each marker, the sector lines, the direction arrow and slow motion at the apex, each on or off.</li><li><b>Off road pop-ups</b> (Replay → Display and video, and the Corners player\'s Display, on by default): a car with all 4 wheels off the road gets an orange <b>OFF ROAD</b> label, one with 2 or 3 off a smaller label with the number. Both name what it is on: grass, dirt, gravel, sidewalk or water. Kerbs and rough road count as road.</li><li><b>Hide the Dyno cards</b> (top of Tuning): leaves the cards out and puts the tune planner first.</li><li><b>Declutter</b> (Settings, off by default) hides the (?) marks, the descriptions under the titles, the notes and the disclaimers, so every screen shows only its titles, numbers, charts and controls. Meant for when you know the analyzer well; this guide still explains everything. The recorder and the live telemetry have their own Declutter, in the recorder\'s ⚙.</li><li><b>Tires on the cars</b> (Replay → Display and video, and the Corners close-up, on by default): each wheel takes the colour of what its tire is doing: green slip (working hard, which is good), orange slide, red spin, blue lock, dark for plain grip. Untick it for plain cars.</li><li><b>Laps</b> at the top of every screen: click a lap to show or hide it on Corners, Replay, Charts and Driving &amp; car; ⊘ leaves it out of every screen (on the other screens a click does that). Quick picks: fastest 3, best of each recording, flying laps only and more.</li><li><b>Display</b> in the pinned toolbar hides sections you do not need; hidden ones wait in the bar at the bottom.</li><li><b>Click a column heading</b> to sort any table; click again to reverse.</li><li><b>My presets</b> on Settings saves the whole setup so you can switch in one click.</li></ul>',
    );
    sec(
      'Words and numbers',
      '<table class="glossary">' +
        COLHELP.map(([re, t]) => '<tr><td><b>' + esc(glossName(re)) + '</b></td><td>' + esc(t) + '</td></tr>').join('') +
        '</table>',
    );
    sec(
      'Recording tips',
      "<ul><li>Record several laps in a row: the more laps, the better the best possible lap and the averages.</li><li>Use the same car and route to compare tunes. The recorder notes the car by itself (power, torque, gearing, the parts fitted and the Dyno sliders), so Tune vs tune can group the laps by tune for you.</li><li>Leave warm-up laps and crashes out with <b>Laps</b> at the top of any screen (⊘ next to a lap).</li><li>Sort any table by clicking its heading; hold and drag to scroll a wide one.</li><li>The road in Corners, Replay and the track maps is the game's own when a recording carries its outline of the track: its course smoothed through the game's points, with the width from the game's track files. On a track that is not in them the width is partly assumed. Without an outline the road is made from your own laps, just wide enough to hold every line shown.</li><li><b>Ideal line</b> (Corners and Replay, off by default) draws the smoothest line the road allows. It is generated by the analyzer, not driven by anyone: a guide, to be taken with a grain of salt.</li><li>A recording needs at least 200 m of driving to be analysed.</li><li>Recordings from the site's built-in Telemetry recorder (CSV or JSONL) work too.</li></ul>",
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
      'Race sheets',
      "<p>After an online race the game seals a result sheet, signed by nfsu2.xyz: press <b>F9 → Friends &amp; crews</b> in the game, then copy its link (JSON) or save it as a CSV (the site keeps the last five races for a day). Drop it in here like a recording.</p><ul><li><b>Race results</b> shows the finishing order, cars, total times, gaps and DNF/DQ. The signature is shown, not checked here: that needs the site's key, online.</li><li>When one of your recordings is that race (same track and laps, recorded around that time) it is paired: your row is the one whose total time is your recording's race time, and <b>Open my recording</b> takes you to its laps. Without a recording, your name under Settings marks your row.</li><li>A sheet has total times only, so gaps to other drivers are for the whole race, not lap by lap.</li></ul>",
    );
    sec(
      'Your game save (experimental)',
      '<p>The analyzer can open your save, show the Dyno tune of every car in it, and write a changed tune into a copy that you put back in the game. No recording is needed.</p>' + saveHelpHtml(true),
    );
    sec(
      'About BLACKBOX',
      '<div class="about"><div class="brandmark">' +
        BRAND_SVG +
        '</div><div><p><b>BLACKBOX ' + ANALYZER_VERSION + '</b>: a telemetry recorder, live overlay and analyzer for NFSU2.XYZ.</p>' + '<p>Made by ' + AUTHORS_HTML + '.</p>' + '<p class="dim">Your recordings never leave your computer: everything is worked out in this browser. Fonts: Saira Semi Condensed (SIL Open Font License).</p></div></div>',
    );
  };
  return { view };
}
