// The replay clock: the playback controls under the ghost canvas, the HUD frame
// that redraws with them, and the panel the replay tab shows. Drawing and geometry
// live in the sibling graphics modules; the clock, the camera and the rate stay in
// app.ts because the video exporter, the scrubber and the keyboard all read them,
// so they come in as accessors.
import type { Clock, Scope, Sel, Themeish, View } from '../contracts';
import { esc, fmtT, num } from '../format';
import { createReplayGraphics } from '../replay';
type CreateReplayDeps = {
  scope: Scope;
  themeish: Themeish;
  V: any;
  selected: any;
  fit: any;
  text: any;
  projector: any;
  refPoints: any;
  label: any;
  spd: any;
  unit: any;
  fastest: any;
  refState: any;
  moments: any;
  isTorn: any;
  view: View;
  sel: Sel;
  clock: Clock;
};
export function createReplay(deps: CreateReplayDeps) {
  const { clock: clockState, sel, view: viewState, themeish, scope, V, selected } = deps;
  const { fit, text, projector, refPoints, label, spd, unit, fastest, refState, moments, isTorn } = deps;
  const { $, add, h, h3, opts, scroll } = scope;

  let playing = false,
    last = 0;
  const replayGraphics = createReplayGraphics({
    getTheme: () => themeish.look(),
    text,
    projector,
    refPoints,
    label,
    spd,
    unit,
    getClip: () => viewState.clip,
    getLen: () => sel.LEN,
    getRef: () => sel.REF,
    refState: () => refState(),
    fastest,
    getClock: () => clockState.clock,
  });
  const { duration, indexAt, drawRace, drawHud, gearText, clipOff, span, gapText, stateAt } = replayGraphics;

  function replayFrame() {
    const cv = $('ghost');
    if (!cv) return;
    const list = selected(),
      H = Math.max(
        230,
        Math.min(
          620,
          innerHeight - (cv.getBoundingClientRect().top + scroll.y) - ($('playbar')?.offsetHeight || 100) - 10,
        ),
      ),
      [g, w] = fit(cv, H);
    const now = drawRace(g, 0, 0, w, H, list, clockState.clock, { follow: clockState.follow, leader: clockState.leader, off: clipOff(list) });
    const meter = (v, col) =>
      '<div class="meter"><i style="width:' +
      Math.round(100 * Math.max(0, Math.min(1, v || 0))) +
      '%;background:' +
      col +
      '"></i></div>';
    $('hud').innerHTML = list
      .map((s, n) => {
        const i = now[n],
          c = s.c,
          st = c.steer ? c.steer[i] : 0,
          // the clock is inside this recording's own window, or the card says why not
          state = stateAt(s, clockState.clock + (clipOff(list)?.[s.key] || 0)),
          head =
            '<div class="card"><span class="sw" style="background:' +
            s.color +
            '"></span>' +
            esc(label(s)) +
            (state === 'live' && c.nitrous_on?.[i] > 0.5 ? ' <b style="color:#ff4fd8">NOS</b>' : '');
        if (state !== 'live')
          return (
            head +
            '<div class="dim" style="margin-top:6px">' +
            (state === 'ended'
              ? 'recording ended at ' + fmtT(s.end == null ? s.time : s.end)
              : 'first sample at ' + fmtT(s.t[0]) + ', waiting') +
            '</div></div>'
          );
        return (
          head +
          '<div style="font-size:24px"><b>' +
          num(spd(s.kmh[i]), 0) +
          '</b> <span class="dim" style="font-size:13px">' +
          unit() +
          ' · gear ' +
          gearText(s, i) +
          (c.rpm ? ' · ' + Math.round(c.rpm[i]) + ' rpm' : '') +
          gapText(list, s, i) +
          '</span></div><span class="dim">Throttle</span>' +
          meter(c.throttle?.[i], '#2fb574') +
          '<span class="dim">Brake</span>' +
          meter(c.brake?.[i], '#e5604d') +
          '<span class="dim">Steering: ' +
          (Math.abs(st) < 0.05 ? 'straight' : Math.round(Math.abs(st) * 100) + '% ' + (st < 0 ? 'left' : 'right')) +
          '</span></div>'
        );
      })
      .join('');
    $('scrub').max = span(list);
    $('scrub').value = clockState.clock;
    $('clock').textContent = fmtT(clockState.clock);
  }
  function stop() {
    playing = false;
    const b = $('play');
    if (b) b.textContent = 'Play';
  }
  function tick(now) {
    if (!playing || isTorn()) return;
    const d = span(selected());
    clockState.clock = Math.min(d, clockState.clock + (Math.max(0, now - last) / 1000) * clockState.rate);
    last = now;
    if (clockState.clock >= d) stop();
    replayFrame();
    if (playing) requestAnimationFrame(tick);
  }
  function playPause() {
    if (playing) return stop();
    if (clockState.clock >= span(selected())) clockState.clock = 0;
    playing = true;
    $('play').textContent = 'Pause';
    last = performance.now();
    requestAnimationFrame(tick);
  }
  V.replay = () => {
    const list = selected();
    clockState.clock = Math.min(clockState.clock, span(list));
    add(
      h(
        'Replay',
        viewState.clip
          ? ''
          : [
              sel.S.startMode === 'outer'
                ? 'track drawn from the earliest first sample'
                : 'track drawn from where every recording is present, to the finish line',
            ].join(', ') +
            ' — the race still plays to the last recorded moment, and a car that runs out of data holds its last sample and says so. Same point of the route, same clock, so nothing drifts.',
      ),
    );
    if (viewState.clip)
      add(
        '<div class="card clipbar"><span>Showing <b>' +
          esc(viewState.clip.title) +
          '</b>: the cars enter it at the same moment.</span><button data-act="fullrace">Back to the full race</button></div>',
      );
    add('<div class="card" style="padding:6px"><canvas id="ghost"></canvas></div>');
    add(
      '<div id="playbar"><div class="row"><button id="play" class="primary" data-act="play" style="min-width:74px">Play</button><input type="range" id="scrub" min="0" step="0.02" style="flex:1;min-width:120px" aria-label="Replay time"><b id="clock"></b></div>' +
        '<div class="row"><label>Speed <select id="rate">' +
        [0.25, 0.5, 1, 2, 4, 8]
          .map((v) => '<option value="' + v + '"' + (v === clockState.rate ? ' selected' : '') + '>' + v + '×</option>')
          .join('') +
        '</select></label><label><input type="checkbox" id="follow"' +
        (clockState.follow ? ' checked' : '') +
        '> Follow camera</label><label>on <select id="leader">' +
        opts(list, clockState.leader) +
        '</select></label><button data-act="video">Make video</button><button data-act="replay-html">Replay page</button></div></div>',
    ).style.display = 'contents';
    add('<div id="videoout"></div>');
    add('<div class="grid" id="hud" style="margin-top:10px"></div>');
    const m = moments(sel.SEGS.length > 6 ? list : sel.VALID.length ? sel.VALID.slice(0, 6) : list);
    if (m.length)
      add(
        h3('Key moments', 'Where time was lost or something happened. Press Watch to see it.') +
          '<div class="moments">' +
          m
            .map(
              (x) =>
                '<div class="card"><span><b>' +
                esc(x.title) +
                '</b><br><span class="dim">' +
                esc(x.text) +
                '</span></span>' +
                x.btn +
                '</div>',
            )
            .join('') +
          '</div>',
      );
    replayFrame();
  };
  return { duration, indexAt, drawRace, drawHud, gearText, clipOff, span, gapText, replayFrame, stop, playPause };
}
