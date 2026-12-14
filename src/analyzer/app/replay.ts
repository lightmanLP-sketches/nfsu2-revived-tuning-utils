// The replay clock: the playback controls under the ghost canvas, the HUD frame
// that redraws with them, and the panel the replay tab shows. Drawing and geometry
// live in the sibling graphics modules; the clock, the camera and the rate stay in
// app.ts because the video exporter, the scrubber and the keyboard all read them,
// so they come in as accessors.
import { esc, fmtT, num } from '../format';
import { createReplayGraphics } from '../replay';
type CreateReplayDeps = {
  $: any;
  add: any;
  h: any;
  h3: any;
  opts: any;
  V: any;
  selected: any;
  scroll: any;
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
  getTH: any;
  getClip: any;
  getLEN: any;
  getREF: any;
  getSEGS: any;
  getVALID: any;
  getClock: any;
  setClock: any;
  getFollow: any;
  getLeader: any;
  getRate: any;
};
export function createReplay(deps: CreateReplayDeps) {
  const { $, add, h, h3, opts, V, selected, scroll } = deps;
  const { fit, text, projector, refPoints, label, spd, unit, fastest, refState, moments, isTorn } = deps;
  const { getTH, getClip, getLEN, getREF, getSEGS, getVALID } = deps;
  const { getClock, setClock, getFollow, getLeader, getRate } = deps;

  let playing = false,
    last = 0;
  const replayGraphics = createReplayGraphics({
    getTheme: () => getTH(),
    text,
    projector,
    refPoints,
    label,
    spd,
    unit,
    getClip: () => getClip(),
    getLen: () => getLEN(),
    getRef: () => getREF(),
    refState: () => refState(),
    fastest,
    getClock: () => getClock(),
  });
  const { duration, indexAt, drawRace, drawHud, gearText, clipOff, span, gapText } = replayGraphics;

  /* one frame of the race: used on screen, in the video and in the PDF snapshots */

  /* when a clip is on, every lap's clock starts where it reaches the clip */

  /* seconds each car is behind the car it is measured against, at the same spot */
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
    const now = drawRace(g, 0, 0, w, H, list, getClock(), { follow: getFollow(), leader: getLeader(), off: clipOff(list) });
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
          st = c.steer ? c.steer[i] : 0;
        return (
          '<div class="card"><span class="sw" style="background:' +
          s.color +
          '"></span>' +
          esc(label(s)) +
          (c.nitrous_on?.[i] > 0.5 ? ' <b style="color:#ff4fd8">NOS</b>' : '') +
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
    $('scrub').value = getClock();
    $('clock').textContent = fmtT(getClock());
  }
  function stop() {
    playing = false;
    const b = $('play');
    if (b) b.textContent = 'Play';
  }
  function tick(now) {
    if (!playing || isTorn()) return;
    const d = span(selected());
    setClock(Math.min(d, getClock() + (Math.max(0, now - last) / 1000) * getRate()));
    last = now;
    if (getClock() >= d) stop();
    replayFrame();
    if (playing) requestAnimationFrame(tick);
  }
  function playPause() {
    if (playing) return stop();
    if (getClock() >= span(selected())) setClock(0);
    playing = true;
    $('play').textContent = 'Pause';
    last = performance.now();
    requestAnimationFrame(tick);
  }
  V.replay = () => {
    const list = selected();
    setClock(Math.min(getClock(), span(list)));
    add(h('Replay', getClip() ? '' : 'The selected laps start together and race each other.'));
    if (getClip())
      add(
        '<div class="card clipbar"><span>Showing <b>' +
          esc(getClip().title) +
          '</b>: the cars enter it at the same moment.</span><button data-act="fullrace">Back to the full race</button></div>',
      );
    add('<div class="card" style="padding:6px"><canvas id="ghost"></canvas></div>');
    add(
      '<div id="playbar"><div class="row"><button id="play" class="primary" data-act="play" style="min-width:74px">Play</button><input type="range" id="scrub" min="0" step="0.02" style="flex:1;min-width:120px" aria-label="Replay time"><b id="clock"></b></div>' +
        '<div class="row"><label>Speed <select id="rate">' +
        [0.25, 0.5, 1, 2, 4, 8]
          .map((v) => '<option value="' + v + '"' + (v === getRate() ? ' selected' : '') + '>' + v + '×</option>')
          .join('') +
        '</select></label><label><input type="checkbox" id="follow"' +
        (getFollow() ? ' checked' : '') +
        '> Follow camera</label><label>on <select id="leader">' +
        opts(list, getLeader()) +
        '</select></label><button data-act="video">Make video</button><button data-act="replay-html">Replay page</button></div></div>',
    ).style.display = 'contents';
    add('<div id="videoout"></div>');
    add('<div class="grid" id="hud" style="margin-top:10px"></div>');
    const m = moments(getSEGS().length > 6 ? list : getVALID().length ? getVALID().slice(0, 6) : list);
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
