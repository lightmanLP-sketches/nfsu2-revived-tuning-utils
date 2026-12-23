// The replay clock and screen: playback controls, camera/canvas interaction,
// HUD cards, gap graph, key-moment timeline and the replay tab UI.
// Drawing/timing live in replay.ts + replay/*; the clock itself is in app/index.ts.
import type { Action, AtQuery, CanvasFit, CanvasText, ChartKit, Clock, LabelText, Scope, SelectedSegments, Sel, SegmentPick, SpeedText, Themeish, UnitText, View } from '../contracts';
import type { ReplayEase, ReplayFrameOptions, ReplayHit, ReplayMoment, Segment } from '../model';
import type { createDraw } from '../draw';
import { esc, fmtT, num } from '../format';
import { createReplayGraphics } from '../replay';

type CreateReplayDeps = {
  scope: Scope;
  themeish: Themeish;
  V: Record<string, Action>;
  selected: SelectedSegments;
  fit: CanvasFit;
  text: CanvasText;
  label: LabelText;
  spd: SpeedText;
  unit: UnitText;
  fastest: SegmentPick;
  refState: () => string;
  moments: (list: Segment[]) => ReplayMoment[];
  isTorn: () => boolean;
  view: View;
  sel: Sel;
  clock: Clock;
  at: AtQuery;
  drawLines: ReturnType<typeof createDraw>['drawLines'];
  diffChannel: ChartKit['diffChannel'];
  palette: () => string[];
  isCircuit: () => boolean;
};

/** Owns replay playback, camera/hud state, DOM handlers and the Replay tab view. */
export class ReplayController {
  private playing = false;
  private last = 0;
  private readonly cam = {
    mode: 'track',
    zoom: 1,
    px: 0,
    py: 0,
    sync: 'race',
    trail: 'brake',
    loop: false,
    names: true,
    board: true,
    dash: true,
    cards: true,
  };
  private readonly camMem: ReplayEase = {};
  private hits: ReplayHit[] = [];
  private readonly RATE_MARKS = [0.25, 0.5, 1, 2, 4];
  private readonly clock: Clock;
  private readonly sel: Sel;
  private readonly view: View;
  private readonly themeish: Themeish;
  private readonly V: Record<string, Action>;
  private readonly selected: SelectedSegments;
  private readonly fit: CanvasFit;
  private readonly text: CanvasText;
  private readonly label: LabelText;
  private readonly spd: SpeedText;
  private readonly unit: UnitText;
  private readonly fastest: SegmentPick;
  private readonly refState: () => string;
  private readonly moments: (list: Segment[]) => ReplayMoment[];
  private readonly isTorn: () => boolean;
  private readonly $: Scope['$'];
  private readonly add: Scope['add'];
  private readonly h: Scope['h'];
  private readonly h3: Scope['h3'];
  private readonly opts: Scope['opts'];
  private readonly at: AtQuery;
  private readonly drawLines: CreateReplayDeps['drawLines'];
  private readonly diffChannel: ChartKit['diffChannel'];
  private readonly palette: () => string[];
  private readonly isCircuit: () => boolean;
  private readonly document: Document;
  private readonly graphics: ReturnType<typeof createReplayGraphics>;
  readonly duration: ReturnType<typeof createReplayGraphics>['duration'];
  readonly indexAt: ReturnType<typeof createReplayGraphics>['indexAt'];
  readonly drawRace: ReturnType<typeof createReplayGraphics>['drawRace'];
  readonly drawHud: ReturnType<typeof createReplayGraphics>['drawHud'];
  readonly gearText: ReturnType<typeof createReplayGraphics>['gearText'];
  readonly clipOff: ReturnType<typeof createReplayGraphics>['clipOff'];
  readonly span: ReturnType<typeof createReplayGraphics>['span'];
  readonly gapText: ReturnType<typeof createReplayGraphics>['gapText'];
  readonly carState: ReturnType<typeof createReplayGraphics>['carState'];
  readonly momentTimes: ReturnType<typeof createReplayGraphics>['momentTimes'];
  readonly momentNow: ReturnType<typeof createReplayGraphics>['momentNow'];
  readonly momentOpts: ReturnType<typeof createReplayGraphics>['momentOpts'];
  readonly trailLegend: ReturnType<typeof createReplayGraphics>['trailLegend'];
  readonly tireLegend: ReturnType<typeof createReplayGraphics>['tireLegend'];
  readonly road: ReturnType<typeof createReplayGraphics>['road'];
  readonly pedalCol: ReturnType<typeof createReplayGraphics>['pedalCol'];
  readonly drawCar: ReturnType<typeof createReplayGraphics>['drawCar'];
  readonly drawNos: ReturnType<typeof createReplayGraphics>['drawNos'];
  readonly brakeGlow: ReturnType<typeof createReplayGraphics>['brakeGlow'];
  readonly pedalBars: ReturnType<typeof createReplayGraphics>['pedalBars'];
  readonly PEDAL: ReturnType<typeof createReplayGraphics>['PEDAL'];

  constructor(deps: CreateReplayDeps) {
    this.clock = deps.clock;
    this.sel = deps.sel;
    this.view = deps.view;
    this.themeish = deps.themeish;
    this.V = deps.V;
    this.selected = deps.selected;
    this.fit = deps.fit;
    this.text = deps.text;
    this.label = deps.label;
    this.spd = deps.spd;
    this.unit = deps.unit;
    this.fastest = deps.fastest;
    this.refState = deps.refState;
    this.moments = deps.moments;
    this.isTorn = deps.isTorn;
    this.$ = deps.scope.$;
    this.add = deps.scope.add;
    this.h = deps.scope.h;
    this.h3 = deps.scope.h3;
    this.opts = deps.scope.opts;
    this.at = deps.at;
    this.drawLines = deps.drawLines;
    this.diffChannel = deps.diffChannel;
    this.palette = deps.palette;
    this.isCircuit = deps.isCircuit;
    this.document = deps.scope.document;
    this.graphics = createReplayGraphics({
      getTheme: () => this.themeish.look(),
      text: this.text,
      label: this.label,
      spd: this.spd,
      unit: this.unit,
      getClip: () => this.view.clip,
      getLen: () => this.sel.LEN,
      getRef: () => this.sel.REF,
      refState: () => this.refState(),
      fastest: this.fastest,
      getClock: () => this.clock.clock,
      S: () => this.sel.S,
      palette: this.palette,
      isCircuit: this.isCircuit,
      at: this.at,
    });
    this.duration = this.graphics.duration;
    this.indexAt = this.graphics.indexAt;
    this.drawRace = this.graphics.drawRace;
    this.drawHud = this.graphics.drawHud;
    this.gearText = this.graphics.gearText;
    this.clipOff = this.graphics.clipOff;
    this.span = this.graphics.span;
    this.gapText = this.graphics.gapText;
    this.carState = this.graphics.carState;
    this.momentTimes = this.graphics.momentTimes;
    this.momentNow = this.graphics.momentNow;
    this.momentOpts = this.graphics.momentOpts;
    this.trailLegend = this.graphics.trailLegend;
    this.tireLegend = this.graphics.tireLegend;
    this.road = this.graphics.road;
    this.pedalCol = this.graphics.pedalCol;
    this.drawCar = this.graphics.drawCar;
    this.drawNos = this.graphics.drawNos;
    this.brakeGlow = this.graphics.brakeGlow;
    this.pedalBars = this.graphics.pedalBars;
    this.PEDAL = this.graphics.PEDAL;
    this.V.replay = () => this.render();
    this.installListeners();
  }

  private rateText(r: number): string {
    return (r >= 1 ? Math.round(r * 10) / 10 : Math.round(r * 100) / 100) + '×';
  }

  private rateOf(v: string | number): number {
  const l = +v;
  if (Math.abs(l) < 0.035) return 1;
  return Math.round(Math.pow(10, l) * 100) / 100;
  }

  private pedalOn(): number {
    return this.sel.S.pedalOn / 100;
  }

  cameraOpts(list: Segment[], extra: ReplayFrameOptions = {}): ReplayFrameOptions {
    return {
      trail: this.cam.trail,
      cam: this.cam.mode,
    zoomMul: this.cam.zoom,
    px: this.cam.px,
    py: this.cam.py,
    sync: this.cam.sync,
    names: this.cam.names,
    board: this.cam.board,
    tags: this.cam.names,
    dash: this.cam.dash,
    ease: this.camMem,
    minimap: true,
    splits: true,
    leader: this.clock.leader,
    off: this.graphics.clipOff(list),
    t: this.clock.clock,
    ...extra,
    };
  }

  private rateSlider(): string {
    return '<label class="rateset" title="Replay speed: drag it; it snaps to 1×. Double-click for 1×.">Speed <span class="ratewrap"><input type="range" id="rate" min="-1" max="0.903" step="0.005" value="' +
    Math.log10(this.clock.rate || 1) +
    '" aria-label="Replay speed"><span class="ratemarks">' +
    this.RATE_MARKS.map(
      (m) => '<i style="left:' + ((Math.log10(m) + 1) / 1.903) * 100 + '%' + (m === 1 ? ' class="one"' : '') + '"></i>',
    ).join('') +
    '</span></span><b id="ratev">' +
    this.rateText(this.clock.rate || 1) +
    '</b></label>';
  }

  private fullBtn(): string {
    return this.document.fullscreenElement
      ? '<button data-full title="Back to the normal view (Esc)">⤡ Minimize</button>'
      : '<button data-full title="Full screen">⛶ Full screen</button>';
  }

  private hudHtml(list, now) {
  const bar = (v, col, n) =>
    '<div class="vbar2" title="' +
    n +
    '"><i style="height:' +
    Math.round(100 * Math.max(0, Math.min(1, v || 0))) +
    '%;background:' +
    col +
    '"></i><span>' +
    Math.round(100 * (v || 0)) +
    '</span></div>';
  const off = this.graphics.clipOff(list) || {};
  return list
    .map((s, n) => {
      const cs = this.graphics.carState(s, this.clock.clock + (off[s.key] || 0));
      if (cs.k === 'wait' || cs.k === 'end' || cs.k === 'done')
        return (
          '<div class="card hud" style="border-top:3px solid ' +
          s.color +
          '"><div class="hudname">' +
          esc(this.label(s)) +
          '</div><div class="hudwait">' +
          (cs.k === 'wait'
            ? 'Recording starts at ' + fmtT(cs.at - (off[s.key] || 0)) + ' · waiting'
            : cs.k === 'done'
              ? 'Finished at ' + fmtT(s.time)
              : 'Recording ended at ' + fmtT(cs.at - (off[s.key] || 0)) + ' · no data after this') +
          '</div></div>'
        );
      const i = now[n],
        c = s.c,
        st = c.steer ? c.steer[i] : 0,
        red = c.rpm_max?.[i] || c.rpm_redline?.[i] || 8000,
        rp = c.rpm ? c.rpm[i] / red : 0,
        g = c.accel_x ? Math.hypot(c.accel_x[i], c.accel_y?.[i] || 0) / 9.81 : null;
      return (
        '<div class="card hud" style="border-top:3px solid ' +
        s.color +
        '"><div class="hudname">' +
        esc(this.label(s)) +
        (c.nitrous_on?.[i] > 0.5 ? ' <b style="color:#ff4fd8">NOS</b>' : '') +
        (c.handbrake?.[i] > this.pedalOn() ? ' <b style="color:#ffb020">HANDBRAKE</b>' : '') +
        '</div><div class="hudmain"><div><b class="spd">' +
        num(this.spd(s.kmh[i]), 0) +
        '</b> <span class="dim">' +
        this.unit() +
        '</span><div class="dim">gear <b>' +
        this.graphics.gearText(s, i) +
        '</b>' +
        this.graphics.gapText(list, s, i) +
        (g == null ? '' : ' · ' + g.toFixed(1) + ' g') +
        '</div></div>' +
        bar(c.throttle?.[i], '#2fb574', 'Throttle %') +
        bar(c.brake?.[i], '#e5604d', 'Brake %') +
        '<div class="wheel" title="Steering ' +
        Math.round(Math.abs(st) * 100) +
        '% ' +
        (st < 0 ? 'left' : 'right') +
        '"><i style="transform:rotate(' +
        Math.round(st * 135) +
        'deg)"></i></div></div>' +
        (c.rpm
          ? '<div class="meter" title="' +
            Math.round(c.rpm[i]) +
            ' rpm"><i style="width:' +
            Math.round(100 * Math.min(1, rp)) +
            '%;background:' +
            (rp > 0.95 ? '#e5604d' : rp > 0.8 ? '#e5c33a' : '#6f8cf0') +
            '"></i></div>'
          : '') +
        '</div>'
      );
    })
    .join('');
  }

  private gapGraph(list, now) {
  const cv = this.$('gapg');
  if (!cv) return;
  const lead = list.find((q) => q.key === this.clock.leader) || list[0],
    others = list.filter((s) => s !== lead);
  if (!others.length) return;
  const H = 130,
    [g, w] = this.fit(cv as unknown as HTMLCanvasElement, H),
    x0 = this.view.clip ? this.view.clip.a : 0,
    x1 = this.view.clip ? this.view.clip.b : this.sel.LEN;
  this.drawLines(g, 0, 0, w, H, others.map((s) => ({ color: s.color, f: this.diffChannel(lead, s) })), x0, x1, true);
  const X = (d) => 46 + ((w - 50) * (d - x0)) / (x1 - x0 || 1);
  list.forEach((s, n) => {
    const x = X(s.x[now[n]]);
    if (x < 46 || x > w) return;
    g.strokeStyle = s.color;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, 4);
    g.lineTo(x, H - 18);
    g.stroke();
  });
  cv.onclick = (e) => {
    const b = cv.getBoundingClientRect(),
      d = x0 + (x1 - x0) * Math.max(0, Math.min(1, (e.clientX - b.left - 46) / (b.width - 50))),
      t = this.at(lead, lead.t, d);
    if (t == null) return;
    this.seek(Math.max(0, Math.min(this.graphics.span(list), t - (this.graphics.clipOff(list)?.[lead.key] || 0))));
  };
  }

  private tickBar(list, ms) {
  const el = this.$('ticks');
  if (!el) return;
  const o = { leader: this.clock.leader, off: this.graphics.clipOff(list) || {}, sync: this.cam.sync },
    dur = this.graphics.span(list),
    W = el.clientWidth || 600,
    atP = (p) => 'calc(8px + (100% - 16px) * ' + p.toFixed(4) + ')';
  let html = '';
  const spans = ms
    .map((m) => ({ m, q: this.graphics.momentTimes(list, m, o) }))
    .filter((x) => x.q && x.q.B > 0 && x.q.A < dur)
    .sort((a, b) => a.q.A - b.q.A);
  interface TickGroup { x: number; p: number; list: { m: ReplayMoment; q: { s: Segment; A: number; B: number } }[] }
  const groups: TickGroup[] = [];
  for (const s of spans) {
    const x = 8 + ((W - 16) * Math.max(0, s.q.A)) / dur,
      gp = groups[groups.length - 1];
    if (gp && x - gp.x < 24) gp.list.push(s);
    else groups.push({ x, p: Math.max(0, s.q.A) / dur, list: [s] });
  }
  for (const { q } of spans) {
    const p = Math.max(0, q.A) / dur,
      p2 = Math.min(dur, q.B) / dur;
    html += '<i style="left:' + atP(p) + ';width:calc((100% - 16px) * ' + Math.max(0, p2 - p).toFixed(4) + ')"></i>';
  }
  for (const gp of groups) {
    const one = gp.list.length === 1,
      m = gp.list[0].m;
    html += one
      ? '<button data-mjump="' + m.n + '" style="left:' + atP(gp.p) + '" title="' + esc(m.n + '. ' + m.title + ': ' + m.text) + '">' + m.n + '</button>'
      : '<button class="many" data-mgroup="' + gp.list.map((s) => s.m.n).join(',') + '" style="left:' + atP(gp.p) + '" title="' + esc(gp.list.map((s) => s.m.n + '. ' + s.m.title).join('\n')) + '">' + gp.list.length + '×</button>';
  }
  el.style.height = html ? '28px' : '0';
  el.innerHTML = html;
  }

  replayFrame() {
  const cv = this.$('ghost');
  if (!cv) return;
  const list = this.selected(),
    full = this.document.fullscreenElement,
    bar = this.$('playbar')?.offsetHeight || 100,
    H = full
      ? Math.max(200, innerHeight - 160)
      : Math.max(260, Math.min(760, innerHeight - bar - (parseFloat(this.document.documentElement.style.getPropertyValue('--dockh')) || 60) - 70)),
    [g, w] = this.fit(cv as unknown as HTMLCanvasElement, H);
  this.hits = [];
  this.camMem.live = this.playing;
  const ms = this.moments(list),
    now = this.graphics.drawRace(g, 0, 0, w, H, list, this.clock.clock, this.graphics.momentOpts(list, { ...this.cameraOpts(list, { moments: ms, hit: this.hits }), marks: this.sel.S.marks ? ms : null }));
  const hud = this.$('hud');
  if (hud) hud.innerHTML = this.cam.cards ? this.hudHtml(list, now) : '';
  this.gapGraph(list, now);
  const scrub = this.$('scrub') as HTMLInputElement | null;
  if (scrub) {
    scrub.max = String(this.graphics.span(list));
    scrub.value = String(this.clock.clock);
  }
  const cl = this.$('clock');
  if (cl) cl.textContent = fmtT(this.clock.clock);
  const on = this.graphics.momentNow(list, this.clock.clock, { leader: this.clock.leader, off: this.graphics.clipOff(list), sync: this.cam.sync, moments: ms });
  const ticks = this.$('ticks');
  if (ticks)
    ticks.querySelectorAll<HTMLElement>(':scope>button').forEach((b) => {
      const onIt = on && on.w > 0.5 && (b.dataset.mgroup ? b.dataset.mgroup.split(',').includes(String(on.m.n)) : +b.dataset.mjump === on.m.n);
      b.classList.toggle('on', !!onIt);
    });
  }

  stop() {
  this.playing = false;
  const b = this.$('play');
  if (b) b.textContent = 'Play';
  }

  private readonly tick = (now: number): void => {
  if (!this.playing || this.isTorn()) return;
  const list = this.selected(),
    d = this.graphics.span(list),
    q = this.graphics.momentNow(list, this.clock.clock, { leader: this.clock.leader, off: this.graphics.clipOff(list), sync: this.cam.sync, moments: this.moments(list) }),
    slow = q ? 1 + (this.sel.S.slowrate - 1) * q.w : 1;
  this.clock.clock = Math.min(d, this.clock.clock + (Math.max(0, now - this.last) / 1000) * this.clock.rate * slow);
  this.last = now;
  if (this.clock.clock >= d) {
    if (this.cam.loop) this.clock.clock = 0;
    else this.stop();
  }
  this.replayFrame();
  if (this.playing) requestAnimationFrame(this.tick);
  };

  playPause() {
  if (this.playing) return this.stop();
  if (this.clock.clock >= this.graphics.span(this.selected())) this.clock.clock = 0;
  this.playing = true;
  const b = this.$('play');
  if (b) b.textContent = 'Pause';
  this.last = performance.now();
  requestAnimationFrame(this.tick);
  }

  seek(t: number): void {
  this.stop();
  this.clock.clock = Math.max(0, Math.min(this.graphics.span(this.selected()), t));
  this.replayFrame();
  }

  setCam(m) {
  this.cam.mode = m;
  this.cam.zoom = 1;
  this.cam.px = this.cam.py = 0;
  this.document.querySelectorAll<HTMLElement>('[data-cam]').forEach((b) => b.classList.toggle('on', b.dataset.cam === m));
  this.replayFrame();
  }

  cycleCam(): void {
  const modes = ['track', 'follow', 'chase', 'battle'];
  const i = modes.indexOf(this.cam.mode);
  this.setCam(modes[(i + 1) % modes.length]);
  }

  camZoom(f: number): void {
  this.cam.zoom = Math.max(0.3, Math.min(8, this.cam.zoom * f));
  this.replayFrame();
  }

  render(): void {
    const list = this.selected(),
      small = this.sel.S.level === 'simple';
    this.clock.clock = Math.min(this.clock.clock, this.graphics.span(list));
    if (!list.some((s) => s.key === this.clock.leader)) this.clock.leader = list[0]?.key;
    this.add(
      this.h(
        'Ghost race',
        this.view.clip
          ? ''
          : 'Scroll to zoom, drag to move, click a car to put the camera on it. Start: ' +
              (this.sel.S.startMode === 'outer' ? 'Full' : 'Common') +
              '.',
      ),
    );
    if (this.view.clip)
      this.add(
        '<div class="card clipbar"><span>Showing <b>' +
          esc(this.view.clip.title) +
          '</b>: the cars enter it at the same moment.</span><button data-act="fullrace">Back to the full race</button></div>',
      );
    const seg = (attr, cur, items) =>
      '<span class="seg">' +
      items
        .map(
          ([v, t, tip]) =>
            '<button data-' +
            attr +
            '="' +
            v +
            '"' +
            (v === cur ? ' class="on"' : '') +
            (tip ? ' title="' + tip + '"' : '') +
            '>' +
            t +
            '</button>',
        )
        .join('') +
      '</span>';
    const stage = this.add(
      '<div id="racestage"><div class="row" style="margin-top:0">' +
        seg('cam', this.cam.mode, [
          ['track', 'Whole track'],
          ['follow', 'Follow'],
          ['chase', 'Chase', 'The road turns, your car always points up'],
          ['battle', 'Battle', 'Zooms to keep every car in view'],
        ]) +
        '<label>Camera on <select id="leader">' +
        this.opts(list, this.clock.leader) +
        '</select></label>' +
        (small
          ? ''
          : seg('sync', this.cam.sync, [
              ['race', 'Race', 'Cars race on the clock'],
              ['spot', 'Same spot', 'All cars shown at the same place, to compare lines'],
            ])) +
        '<span style="margin-left:auto"></span><button data-zoom="1.3" title="Zoom in (+)">+</button><button data-zoom="0.77" title="Zoom out (−)">−</button>' +
        this.fullBtn() +
        '</div>' +
        '<div class="card stagecard" style="padding:4px"><canvas id="ghost" style="cursor:grab;touch-action:none"></canvas><div id="playbar"><div class="row"><button data-seek="0" title="Back to the start (R)">⏮</button><button data-step="-1" title="One frame back (,)">◀</button><button id="play" class="primary" data-act="play" style="min-width:74px">Play</button><button data-step="1" title="One frame on (.)">▶</button><span class="scrubwrap"><span id="ticks"></span><input type="range" id="scrub" min="0" step="0.02" aria-label="Replay time"></span><b id="clock"></b>' +
        this.rateSlider() +
        '</div></div></div><div id="trailkey">' +
        this.graphics.trailLegend(this.cam.trail) +
        (this.sel.S.tyres ? '<div class="legend">' + this.graphics.tireLegend() + '</div>' : '') +
        '</div></div>',
    ).firstChild;
    if (!small)
      this.add(
        '<details class="card"><summary>Display and video</summary><div class="row">' +
          '<label>Trails show <select id="trail">' +
          [
            ['brake', 'Car colour, braking marked'],
            ['pedal', 'Throttle and brake'],
            ['lap', 'Car colour only'],
          ]
            .map(([v, t]) => '<option value="' + v + '"' + (v === this.cam.trail ? ' selected' : '') + '>' + t + '</option>')
            .join('') +
          '</select></label>' +
          '<label><input type="checkbox" data-r="names"' +
          (this.cam.names ? ' checked' : '') +
          '> Car tags</label><label><input type="checkbox" data-r="board"' +
          (this.cam.board ? ' checked' : '') +
          '> Live order and inputs</label><label><input type="checkbox" data-r="dash"' +
          (this.cam.dash ? ' checked' : '') +
          '> Dashboard</label><label><input type="checkbox" data-r="cards"' +
          (this.cam.cards ? ' checked' : '') +
          '> Extra detail below</label><label><input type="checkbox" data-r="loop"' +
          (this.cam.loop ? ' checked' : '') +
          '> Loop</label><label title="Each wheel in the colour of what its tire is doing: slip (working), slide, spin, lock, or dark for grip"><input type="checkbox" id="tirecol"' +
          (this.sel.S.tyres ? ' checked' : '') +
          '> Tires on the cars</label><label><input type="checkbox" id="marks"' +
          (this.sel.S.marks ? ' checked' : '') +
          '> Numbered markers</label></div>' +
          '<div class="row"><label><input type="checkbox" id="slowmo"' +
          (this.sel.S.slowmo ? ' checked' : '') +
          '> Auto slow motion and zoom at key moments</label><label>Slow to <select id="slowrate">' +
          [0.15, 0.25, 0.35, 0.5]
            .map((v) => '<option value="' + v + '"' + (v === this.sel.S.slowrate ? ' selected' : '') + '>' + v + '×</option>')
            .join('') +
          '</select></label>' +
          '<label title="Camera for the video">Video camera <select id="vcam">' +
          [
            ['same', 'As on screen'],
            ['track', 'Whole track'],
            ['follow', 'Follow'],
            ['chase', 'Chase'],
            ['battle', 'Battle'],
          ]
            .map(([v, t]) => '<option value="' + v + '"' + (this.sel.S.vcam === v ? ' selected' : '') + '>' + t + '</option>')
            .join('') +
          '</select></label><label>Quality <select id="vq">' +
          [
            ['720', '720p'],
            ['1080', '1080p'],
          ]
            .map(([v, t]) => '<option value="' + v + '"' + (this.sel.S.vq === v ? ' selected' : '') + '>' + t + '</option>')
            .join('') +
          '</select></label><label>Frame rate <select id="vfps">' +
          [30, 60]
            .map((v) => '<option value="' + v + '"' + (+this.sel.S.vfps === v ? ' selected' : '') + '>' + v + ' fps</option>')
            .join('') +
          '</select></label><label title="Slow down and zoom in at each key moment in the video"><input type="checkbox" id="vslow"' +
          (this.sel.S.vslow ? ' checked' : '') +
          '> Slow motion at key moments</label><label>Video speed <select id="vspeed">' +
          [0.25, 0.5, 0.75, 1, 1.5, 2, 4, 8]
            .map((v) => '<option value="' + v + '"' + (v === this.sel.S.vspeed ? ' selected' : '') + '>' + v + '×</option>')
            .join('') +
          '</select></label></div><div class="row"><span style="margin-left:auto"></span><button data-act="video">Make video</button><button data-act="replay-html">Download replay page</button></div></details>',
      );
    this.add('<div id="videoout"></div>');
    this.add('<div class="grid" id="hud" style="margin-top:10px"></div>');
    if (list.length > 1)
      this.add(
        '<div class="card" style="margin-top:10px"><b>Gap to the camera car (s)</b> <span class="dim">above the middle = behind it. Click to jump there.</span><canvas id="gapg" style="cursor:pointer"></canvas></div>',
      );
    const m = this.moments(list);
    if (m.length && !small)
      this.add(
        this.h3('Key moments', 'Where time was lost or something happened, numbered in the order you reach them. Watch opens the close-up.') +
          '<div class="moments">' +
          m
            .map(
              (x) =>
                '<div class="card"><i class="mnum">' +
                x.n +
                '</i><span><b>' +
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

    const cv = this.$('ghost') as unknown as HTMLCanvasElement;
    let drag: [number, number, number, number] | null = null;
    cv.onpointerdown = (e) => {
      drag = [e.clientX - this.cam.px, e.clientY - this.cam.py, e.clientX, e.clientY];
      cv.setPointerCapture(e.pointerId);
    };
    cv.onpointermove = (e) => {
      if (!drag) return;
      if (this.cam.mode !== 'track') {
        if (Math.hypot(e.clientX - drag[2], e.clientY - drag[3]) < 12) return;
        this.setCam('track');
      }
      this.cam.px = e.clientX - drag[0];
      this.cam.py = e.clientY - drag[1];
      this.replayFrame();
    };
    cv.onpointerup = (e) => {
      const moved = drag && Math.hypot(e.clientX - drag[2], e.clientY - drag[3]) > 6;
      drag = null;
      if (moved) return;
      const b = cv.getBoundingClientRect(),
        x = e.clientX - b.left,
        y = e.clientY - b.top,
        hit = [...this.hits].reverse().find((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
      if (hit) {
        this.clock.leader = hit.key;
        (this.$('leader') as unknown as HTMLSelectElement).value = hit.key;
        this.tickBar(list, this.moments(list));
        this.replayFrame();
      }
    };
    cv.onpointercancel = () => (drag = null);
    cv.onwheel = (e) => {
      e.preventDefault();
      this.camZoom(e.deltaY < 0 ? 1.15 : 1 / 1.15);
    };

    stage.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!b) return;
      const d = b.dataset;
      if (d.cam) this.setCam(d.cam);
      else if (d.zoom) this.camZoom(+d.zoom);
      else if (d.seek != null) this.seek(+d.seek);
      else if (d.mgroup) {
        const el = this.$('ticks'),
          open = el.querySelector('.tickmenu') as HTMLElement | null;
        open?.remove();
        if (open && open.dataset.group === d.mgroup) return;
        const ms = this.moments(list),
          menu = this.document.createElement('div');
        menu.className = 'tickmenu';
        menu.dataset.group = d.mgroup;
        menu.style.left = b.style.left;
        menu.innerHTML = d.mgroup
          .split(',')
          .map((n) => ms.find((x) => x.n === +n))
          .filter(Boolean)
          .map((mm) => '<button data-mjump="' + mm.n + '"><b>' + mm.n + '</b> ' + esc(mm.title) + '<span class="dim"> · ' + esc(mm.text) + '</span></button>')
          .join('');
        el.appendChild(menu);
      } else if (d.mjump) {
        this.$('ticks').querySelector('.tickmenu')?.remove();
        const mm = this.moments(list).find((x) => x.n === +d.mjump),
          q = mm && this.graphics.momentTimes(list, mm, { leader: this.clock.leader, off: this.graphics.clipOff(list), sync: this.cam.sync });
        if (q) {
          this.seek(q.A - 1.4 - 0.6);
          this.playPause();
        }
      } else if (d.step) this.seek(this.clock.clock + +d.step / 60);
      else if (d.sync) {
        this.cam.sync = d.sync;
        (stage as HTMLElement).querySelectorAll('[data-sync]').forEach((q) => q.classList.toggle('on', q === b));
        this.replayFrame();
      } else if (d.full != null) {
        if (this.document.fullscreenElement) this.document.exitFullscreen();
        else (stage as HTMLElement).requestFullscreen?.().catch(() => {});
      }
    });
    const rate = this.$('rate') as unknown as HTMLInputElement;
    if (rate) {
      rate.value = String(Math.log10(this.clock.rate || 1));
      rate.oninput = () => {
        this.clock.rate = this.rateOf(rate.value);
        const b = this.$('ratev');
        if (b) b.textContent = this.rateText(this.clock.rate);
      };
      rate.ondblclick = () => {
        this.clock.rate = 1;
        rate.value = '0';
        const b = this.$('ratev');
        if (b) b.textContent = '1×';
      };
    }
    const trailSel = this.$('trail') as unknown as HTMLSelectElement;
    if (trailSel) trailSel.onchange = () => ((this.cam.trail = trailSel.value), this.replayFrame());
    this.document.querySelectorAll<HTMLInputElement>('[data-r]').forEach((el) => {
      el.onchange = () => {
        (this.cam as unknown as Record<string, boolean>)[el.dataset.r!] = el.checked;
        this.replayFrame();
      };
    });
    this.tickBar(list, this.moments(list));
    this.replayFrame();
  
  }

  private installListeners(): void {
this.document.addEventListener('fullscreenchange', () => {
      const b = this.document.querySelector('#racestage [data-full]');
      if (b) b.outerHTML = this.fullBtn();
      if (this.view.tab === 'replay') this.replayFrame();
    });
    this.document.addEventListener('click', (e) => {
      const m = this.document.querySelector('#ticks .tickmenu');
      if (m && !(e.target as HTMLElement).closest?.('.tickmenu,[data-mgroup]')) m.remove();
    });
  }
}
