// DOM drawing for the replay HUD: the status cards, the gap graph and the
// key-moment timeline. The playback controller owns the clock and state; this
// view only renders what the controller hands it.
import type { AtQuery, CanvasFit, Clock, ElementLookup, LabelText, Sel, SpeedText, UnitText, View } from '../contracts';
import type { ReplayMoment, Segment } from '../model';
import type { ChartKit } from '../contracts';
import type { createDraw } from '../draw';
import type { createReplayGraphics } from '../replay';
import { StillLayer } from '../display/still-layer';
import { esc, fmtT, num } from '../format';

type ReplayHudDeps = {
  $: ElementLookup;
  fit: CanvasFit;
  view: View;
  sel: Sel;
  clock: Clock;
  label: LabelText;
  spd: SpeedText;
  unit: UnitText;
  at: AtQuery;
  drawLines: ReturnType<typeof createDraw>['drawLines'];
  diffChannel: ChartKit['diffChannel'];
  graphics: ReturnType<typeof createReplayGraphics>;
  pedalOn: () => number;
  sync: () => string;
  seek: (time: number) => void;
};

export class ReplayHudView {
  constructor(private readonly deps: ReplayHudDeps) {}

  hudHtml(list: Segment[], now: number[]): string {
    const { $, clock, label, spd, unit, graphics, pedalOn } = this.deps;
    const bar = (v: number | undefined, col: string, n: string): string =>
      '<div class="vbar2" title="' +
      n +
      '"><i style="height:' +
      Math.round(100 * Math.max(0, Math.min(1, v || 0))) +
      '%;background:' +
      col +
      '"></i><span>' +
      Math.round(100 * (v || 0)) +
      '</span></div>';
    const off = graphics.clipOff(list) || {};
    return list
      .map((s, n) => {
        const cs = graphics.carState(s, clock.clock + (off[s.key] || 0));
        if (cs.k === 'wait' || cs.k === 'end' || cs.k === 'done')
          return (
            '<div class="card hud" style="border-top:3px solid ' +
            s.color +
            '"><div class="hudname">' +
            esc(label(s)) +
            '</div><div class="hudwait">' +
            (cs.k === 'wait'
              ? 'Recording starts at ' + fmtT(cs.at - (off[s.key] || 0)) + ' · waiting'
              : cs.k === 'done'
                ? 'Finished at ' + fmtT(s.time)
                : 'Recording ended at ' + fmtT(cs.at - (off[s.key] || 0)) + ' · no data after this') +
            '</div></div>'
          );
        const i = now[n];
        const c = s.c;
        const st = c.steer ? c.steer[i] : 0;
        const red = c.rpm_max?.[i] || c.rpm_redline?.[i] || 8000;
        const rp = c.rpm ? c.rpm[i] / red : 0;
        const g = c.accel_x ? Math.hypot(c.accel_x[i], c.accel_y?.[i] || 0) / 9.81 : null;
        return (
          '<div class="card hud" style="border-top:3px solid ' +
          s.color +
          '"><div class="hudname">' +
          esc(label(s)) +
          (c.nitrous_on?.[i] > 0.5 ? ' <b style="color:#ff4fd8">NOS</b>' : '') +
          (c.handbrake?.[i] > pedalOn() ? ' <b style="color:#ffb020">HANDBRAKE</b>' : '') +
          '</div><div class="hudmain"><div><b class="spd">' +
          num(spd(s.kmh[i]), 0) +
          '</b> <span class="dim">' +
          unit() +
          '</span><div class="dim">gear <b>' +
          graphics.gearText(s, i) +
          '</b>' +
          graphics.gapText(list, s, i) +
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

  /** the curves of the gap graph; only the cars' marks on them move */
  private readonly gaps = new StillLayer();

  gapGraph(list: Segment[], now: number[]): void {
    const { $, fit, view, sel, clock, at, drawLines, diffChannel, graphics, seek } = this.deps;
    const cv = $('gapg');
    if (!cv) return;
    const lead = list.find((q) => q.key === clock.leader) || list[0];
    const others = list.filter((s) => s !== lead);
    if (!others.length) return;
    const H = 130;
    const [g, w] = fit(cv as unknown as HTMLCanvasElement, H);
    const x0 = view.clip ? view.clip.a : 0;
    const x1 = view.clip ? view.clip.b : sel.LEN;
    const { line, dim, fg, upright } = graphics.look();
    this.gaps.draw(g, [0, 0, w, H], [lead, ...others, ...others.map((s) => s.color), x0, x1, line, dim, fg, upright], (still) =>
      drawLines(still, 0, 0, w, H, others.map((s) => ({ color: s.color, f: diffChannel(lead, s) })), x0, x1, true));
    const X = (d: number): number => 46 + ((w - 50) * (d - x0)) / (x1 - x0 || 1);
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
      const b = cv.getBoundingClientRect();
      const d = x0 + (x1 - x0) * Math.max(0, Math.min(1, (e.clientX - b.left - 46) / (b.width - 50)));
      const t = at(lead, lead.t, d);
      if (t == null) return;
      seek(Math.max(0, Math.min(graphics.span(list), t - (graphics.clipOff(list)?.[lead.key] || 0))));
    };
  }

  tickBar(list: Segment[], ms: ReplayMoment[]): void {
    const { $, clock, graphics, sync } = this.deps;
    const el = $('ticks');
    if (!el) return;
    const o = { leader: clock.leader, off: graphics.clipOff(list) || {}, sync: sync() };
    const dur = graphics.span(list);
    const W = el.clientWidth || 600;
    const atP = (p: number): string => 'calc(8px + (100% - 16px) * ' + p.toFixed(4) + ')';
    let html = '';
    const spans = ms
      .map((m) => ({ m, q: graphics.momentTimes(list, m, o) }))
      .filter((x) => x.q && x.q.B > 0 && x.q.A < dur)
      .sort((a, b) => a.q.A - b.q.A);
    interface TickGroup { x: number; p: number; list: { m: ReplayMoment; q: { s: Segment; A: number; B: number } }[] }
    const groups: TickGroup[] = [];
    for (const s of spans) {
      const x = 8 + ((W - 16) * Math.max(0, s.q.A)) / dur;
      const gp = groups[groups.length - 1];
      if (gp && x - gp.x < 24) gp.list.push(s);
      else groups.push({ x, p: Math.max(0, s.q.A) / dur, list: [s] });
    }
    for (const { q } of spans) {
      const p = Math.max(0, q.A) / dur;
      const p2 = Math.min(dur, q.B) / dur;
      html += '<i style="left:' + atP(p) + ';width:calc((100% - 16px) * ' + Math.max(0, p2 - p).toFixed(4) + ')"></i>';
    }
    for (const gp of groups) {
      const one = gp.list.length === 1;
      const m = gp.list[0].m;
      html += one
        ? '<button data-mjump="' + m.n + '" style="left:' + atP(gp.p) + '" title="' + esc(m.n + '. ' + m.title + ': ' + m.text) + '">' + m.n + '</button>'
        : '<button class="many" data-mgroup="' + gp.list.map((s) => s.m.n).join(',') + '" style="left:' + atP(gp.p) + '" title="' + esc(gp.list.map((s) => s.m.n + '. ' + s.m.title).join('\n')) + '">' + gp.list.length + '×</button>';
    }
    el.style.height = html ? '28px' : '0';
    el.innerHTML = html;
    el.dataset.lit = '';
  }
}
