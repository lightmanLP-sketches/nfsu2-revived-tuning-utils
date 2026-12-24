// The replay jump points: each watch button, moment button and the cached key
// moments shown on the replay timeline. It owns only its moment cache; the
// current selection, clock and replay controls stay with the app and are
// reached through explicit accessors/callbacks.
import type { ElementLookup, LossRow, Sel, View, Clock } from '../contracts';
import type { CarEvent, Corner, ReplayMoment, Segment } from '../model';

type MomentDeps = {
  sel: Sel;
  view: View;
  clock: Clock;
  $: ElementLookup;
  esc: (value: unknown) => string;
  km: (metres: number) => string;
  at: (segment: Segment, values: number[] | null | undefined, x: number) => number | null;
  who: (segment: Segment) => { t: string };
  cornerName: (corner: Corner) => string;
  segment: (segment: Segment, a: number, b: number) => { time: number } | null;
  fastest: (list: Segment[]) => Segment | null;
  lossRows: (list: Segment[]) => LossRow[];
  corners: () => Corner[];
  events: (segment: Segment) => CarEvent[];
  isHard: (segment: Segment, event: CarEvent) => boolean;
  isCircuit: () => boolean;
  refState: () => string;
  showTab: (tab: string) => void;
  render: () => void;
  stop: () => void;
  playPause: () => void;
  setCam: (cam: string) => void;
  jumpTo: (element: HTMLElement | null) => void;
};

export class ReplayMoments {
  private momentCache: { key: string; moments: ReplayMoment[] } | null = null;

  constructor(private readonly deps: MomentDeps) {}

  /** show the stretch from a to b metres, both cars entering it at the same moment */
  watch(key: string, other: string | null | undefined, a: number, b: number, title: string): void {
    const { sel, view, clock, refState, setCam, showTab, playPause } = this.deps;
    const me = sel.SEGS.find((s) => s.key === key);
    if (!me) return;
    const ref =
      sel.SEGS.find((s) => s.key === other && s !== me) ||
      (refState() === 'lap' && sel.REF !== me ? sel.REF : [...sel.VALID].sort((x, y) => x.time - y.time).find((s) => s !== me)) ||
      null;
    view.picked = new Set([key, ref?.key].filter(Boolean) as string[]);
    clock.leader = key;
    setCam('chase');
    view.clip = { a: Math.max(sel.WIN.a, a), b: Math.min(sel.WIN.b, b), title, ref: ref?.key };
    clock.clock = 0;
    showTab('replay');
    playPause();
  }

  watchBtn(
    key: string,
    other: string | null | undefined,
    a: number,
    b: number,
    title: string,
    text?: string,
  ): string {
    return (
      '<button class="play" data-watch="' +
      this.deps.esc([key, other || '', Math.round(a), Math.round(b), title].join('|')) +
      '" title="Watch in the replay">▶' +
      (text ? ' ' + this.deps.esc(text) : '') +
      '</button>'
    );
  }

  /** a key moment opens its close-up: the corner, or the same view of any other stretch */
  momentBtn(
    key: string,
    other: string | null | undefined,
    a: number,
    b: number,
    corner: number | null,
    title: string,
  ): string {
    return (
      '<button class="play" data-moment="' +
      this.deps.esc([key, other || '', Math.round(a), Math.round(b), corner ?? '', title].join('|')) +
      '" title="Open the close-up">▶ Watch</button>'
    );
  }

  openMoment(key: string, other: string | null | undefined, a: number, b: number, corner: string, title: string): void {
    const { sel, view, $, refState, stop, showTab, render, jumpTo } = this.deps;
    const me = sel.SEGS.find((s) => s.key === key);
    if (!me) return;
    const ref =
      sel.SEGS.find((s) => s.key === other && s !== me) ||
      (refState() === 'lap' && sel.REF !== me ? sel.REF : [...sel.VALID].sort((x, y) => x.time - y.time).find((s) => s !== me)) ||
      null;
    stop();
    view.clip = null;
    view.picked = new Set([key, ref?.key].filter(Boolean) as string[]);
    this.deps.clock.leader = key;
    if (corner === '') {
      view.stretch = { a: Math.max(0, a), b: Math.min(sel.LEN, b), title, n: 's' + Math.round(a) };
    } else {
      view.stretch = null;
      view.cornerSel = +corner;
    }
    view.cornerAuto = true;
    if (view.tab !== 'corners') showTab('corners');
    else render();
    const closeup = $('closeup');
    if (closeup) jumpTo(closeup);
  }

  lead(text: unknown, btn: string): { t: string; html: string } {
    return { t: String(text), html: btn + ' ' + this.deps.esc(text) };
  }

  cornerWatch(x: LossRow, other: string | null | undefined, text?: string): string {
    return this.watchBtn(x.s.key, other, x.c.a - 80, x.c.b + 80, this.deps.cornerName(x.c), text);
  }

  private slowSpan(s: Segment, a: number, b: number): { sa: number; sb: number } {
    if (b - a <= 240) return { sa: a, sb: b };
    let low = a;
    let value = 1e9;
    for (let d = a; d <= b; d += 5) {
      const k = this.deps.at(s, s.kmh, d);
      if (k != null && k < value) { value = k; low = d; }
    }
    const sa = Math.max(a, Math.min(b - 220, low - 130));
    return { sa, sb: sa + 220 };
  }

  private worstWindow(s: Segment, best: Segment, a: number, b: number, len = 150): [number, number] {
    let top: [number, number] = [a, Math.min(b, a + len)];
    let value = -1e9;
    for (let d = a; d + len <= b; d += 10) {
      const x = this.deps.at(s, s.t, d);
      const y = this.deps.at(s, s.t, d + len);
      const p = this.deps.at(best, best.t, d);
      const q = this.deps.at(best, best.t, d + len);
      if (x == null || y == null || p == null || q == null) continue;
      const loss = y - x - (q - p);
      if (loss > value) { value = loss; top = [d, d + len]; }
    }
    return top;
  }

  private moments(list: Segment[]): ReplayMoment[] {
    const { sel, km, who, cornerName, segment, fastest, lossRows, corners, events, isHard } = this.deps;
    const out: ReplayMoment[] = [];
    const byCorner = new Map<number, LossRow[]>();
    for (const x of lossRows(list)) {
      if (!byCorner.has(x.c.n)) byCorner.set(x.c.n, []);
      byCorner.get(x.c.n)!.push(x);
    }
    for (const l of [...byCorner.values()].slice(0, 6)) {
      const x = l[0];
      out.push({
        a: x.c.a,
        b: x.c.b,
        corner: x.c.n,
        title: cornerName(x.c),
        text: who(x.s).t + ' loses ' + x.loss.toFixed(2) + ' s' + (l.length > 1 ? ' (' + (l.length - 1) + ' more ' + (this.deps.isCircuit() ? 'lap' : 'run') + (l.length > 2 ? 's' : '') + ' lose time here too)' : ''),
        key: x.s.key,
        ...this.slowSpan(x.s, x.c.a, x.c.b),
        btn: this.momentBtn(x.s.key, x.top.key, x.c.a, x.c.b, x.c.n, cornerName(x.c)),
      });
    }
    const cs = corners();
    const best = fastest(sel.VALID);
    if (best) {
      const gaps: [number, number][] = [];
      let from = 0;
      for (const c of [...cs, { a: sel.LEN, b: sel.LEN }]) {
        if (c.a - from > 200) gaps.push([from, c.a]);
        from = c.b;
      }
      const worst: { s: Segment; a: number; b: number; loss: number }[] = [];
      for (const s of list) {
        if (s === best || !s.complete) continue;
        for (const [a, b] of gaps) {
          if (a < 10 && s.standing) continue;
          const m = segment(s, a, b);
          const r = segment(best, a, b);
          if (m && r && m.time - r.time > 0.1) worst.push({ s, a, b, loss: m.time - r.time });
        }
      }
      for (const w of worst.sort((a, b) => b.loss - a.loss).slice(0, 3)) {
        const [sa, sb] = this.worstWindow(w.s, best, w.a, w.b);
        out.push({
          a: w.a,
          b: w.b,
          title: 'Straight from ' + km(w.a) + ' to ' + km(w.b) + ' km',
          text: who(w.s).t + ' loses ' + w.loss.toFixed(2) + ' s',
          key: w.s.key,
          sa,
          sb,
          btn: this.momentBtn(w.s.key, best.key, sa - 40, sb + 40, null, 'Straight from ' + km(w.a) + ' to ' + km(w.b) + ' km, where most is lost'),
        });
      }
    }
    const seen: [string, number][] = [];
    for (const s of list) {
      for (const e of events(s)
        .filter((e) => isHard(s, e) || e.label === 'Reset' || (e.label === 'Landing' && s.c['events_landing_air']?.[e.i] > 0.6))
        .slice(0, 3)) {
        const d = s.x[e.i];
        if (seen.some((q) => q[0] === e.label && Math.abs(q[1] - d) < 150)) continue;
        seen.push([e.label, d]);
        const t = (e.label === 'Impact' ? 'Hard hit' : e.label) + ' at ' + km(d) + ' km';
        out.push({
          a: Math.max(0, d - 60),
          b: d + 60,
          title: t,
          text: who(s).t,
          key: s.key,
          sa: Math.max(0, d - 30),
          sb: Math.min(sel.LEN, d + 35),
          btn: this.momentBtn(s.key, '', d - 90, d + 90, null, t),
        });
      }
    }
    const top = out.slice(0, 14).sort((a, b) => a.sa - b.sa);
    top.forEach((m, i) => {
      m.n = i + 1;
      m.f = (m.sa + m.sb) / 2;
    });
    return top;
  }

  /** worked out once per screen, not once per frame */
  momentsOf(list: Segment[]): ReplayMoment[] {
    const { sel } = this.deps;
    const key = [sel.routeId, sel.REF?.key ?? '', sel.LEN, sel.WIN.a, sel.S.hard, ...list.map((s) => s.key)].join('|');
    if (this.momentCache?.key !== key) this.momentCache = { key, moments: this.moments(list) };
    return this.momentCache.moments;
  }
}
