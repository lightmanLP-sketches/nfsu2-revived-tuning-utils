// The Laps panel: which laps are drawn on a screen and which count everywhere.
// The quick filters and per-lap controls work on the run records' `excl` lists;
// nothing is deleted, so every choice can be undone.
import { esc as defaultEsc, fmtT } from '../format';
import type { Action, EscapeHtml, LabelText, SegmentPick, SelectedSegments, Sel, View } from '../contracts';
import type { CarEvent, Run, Segment } from '../model';

type SaveRun = (run: Run) => Promise<unknown> | unknown;

type LapsDeps = {
  sel: Sel;
  viewState: View;
  fastest: SegmentPick;
  selected: SelectedSegments;
  events: (segment: Segment) => CarEvent[];
  isHard: (segment: Segment, event: CarEvent) => boolean;
  label: LabelText;
  saveRun: SaveRun;
  keep: Action;
  refresh: (reset?: boolean) => void;
  render: Action;
  msg: (t: string) => void;
  PICKS: string[];
  routeId: () => string | null;
};

const NO_COUNT = ['settings', 'guide', 'ask'];

/** Owns the Laps panel's per-lap count/show controls and popup state. */
export class LapsPanel {
  private countOpen = false;
  private readonly sel: Sel;
  private readonly viewState: View;
  private readonly fastest: SegmentPick;
  private readonly selected: SelectedSegments;
  private readonly events: (segment: Segment) => CarEvent[];
  private readonly isHard: (segment: Segment, event: CarEvent) => boolean;
  private readonly label: LabelText;
  private readonly saveRun: SaveRun;
  private readonly refresh: (reset?: boolean) => void;
  private readonly render: Action;
  private readonly msg: (t: string) => void;
  private readonly PICKS: string[];

  constructor(deps: LapsDeps) {
    this.sel = deps.sel;
    this.viewState = deps.viewState;
    this.fastest = deps.fastest;
    this.selected = deps.selected;
    this.events = deps.events;
    this.isHard = deps.isHard;
    this.label = deps.label;
    this.saveRun = deps.saveRun;
    this.refresh = deps.refresh;
    this.render = deps.render;
    this.msg = deps.msg;
    this.PICKS = deps.PICKS;
  }

  private picksHere(): boolean {
    return this.PICKS.includes(this.viewState.tab);
  }

  get open(): boolean {
    return this.countOpen;
  }

  setOpen(v: boolean): void {
    this.countOpen = v;
  }

  countMenu(): string {
  if (!this.sel.SEGS.length || NO_COUNT.includes(this.viewState.tab)) return '';
  const runs: Run[] = [...new Set<Run>(this.sel.SEGS.map((s) => s.run))];
  const on = this.sel.SEGS.filter((s) => !s.excluded).length;
  const word = this.sel.isCircuit ? 'laps' : 'runs';
  const W = this.sel.isCircuit ? 'Laps' : 'Runs';
  const pick = this.picksHere();
  const shown = new Set(pick ? this.selected().map((s) => s.key) : []);
  const fast = this.fastest(this.sel.VALID);
  const many = this.sel.SEGS.length > runs.length;
  const quickShow = [
    ...[1, 3, 5]
      .filter((n) => n < this.sel.VALID.length)
      .map((n) => ['fast' + n, n === 1 ? 'Fastest' : 'Fastest ' + n] as [string, string]),
    ...(many && runs.length > 1 ? ([['each', 'Best of each recording']] as [string, string][]) : []),
    ['latest', 'Newest 3'] as [string, string],
    ['all', 'All'] as [string, string],
    ['auto', 'Auto'] as [string, string],
  ];
  const quickCount = [
    ['all', 'All'] as [string, string],
    ...(this.sel.isCircuit ? ([['flying', 'Flying laps only']] as [string, string][]) : []),
    ['clean', 'Clean only'] as [string, string],
    ['fast3', 'Fastest 3'] as [string, string],
    ['fast5', 'Fastest 5'] as [string, string],
    ...(runs.length > 1 ? ([['newest', 'Newest recording']] as [string, string][]) : []),
  ];
  const chip = (s: Segment): string => {
    const isShown = pick && shown.has(s.key);
    return (
      '<span class="lapitem' +
      (s.excluded ? ' out' : '') +
      '"><button class="lapchip' +
      ((pick ? isShown : !s.excluded) ? ' on' : '') +
      (s.excluded ? ' out' : '') +
      '" data-lap="' +
      defaultEsc(s.key) +
      '" title="' +
      (pick
        ? isShown
          ? 'Shown here: click to hide'
          : 'Click to show here'
        : s.excluded
          ? 'Left out: click to count it again'
          : 'Counted: click to leave it out') +
      '"><i style="background:' +
      s.color +
      '"></i>' +
      defaultEsc(many ? (this.sel.isCircuit ? 'L' : 'R') + s.lap : this.label(s)) +
      ' <span>' +
      (s.complete ? fmtT(s.time) : 'part') +
      '</span>' +
      (this.sel.isCircuit && s.standing
        ? ' <em class="ss" title="Standing start: timed from a standstill, so slower than a flying lap">standing</em>'
        : '') +
      (s === fast ? ' <b>★</b>' : '') +
      '</button>' +
      (pick
        ? '<button class="lapout" data-out="' +
          defaultEsc(s.key) +
          '" title="' +
          (s.excluded
            ? 'Left out everywhere: click to count it again'
            : 'Leave out of bests, averages and every screen') +
          '">' +
          (s.excluded ? '↺' : '⊘') +
          '</button>'
        : '') +
      '</span>'
    );
  };
  return (
    '<div class="lapsbox countbox"><button data-act="count" aria-expanded="' +
    this.countOpen +
    '" title="Choose which ' +
    word +
    ' are drawn here and which count everywhere">' +
    W +
    ': ' +
    (pick ? shown.size + ' shown · ' : '') +
    on +
    ' of ' +
    this.sel.SEGS.length +
    ' counted ▾</button><div class="pop"' +
    (this.countOpen ? '' : ' hidden') +
    '>' +
    (pick
      ? '<div class="lprow"><b>Show here</b>' +
        quickShow.map(([k, t]) => '<button data-pick="' + k + '">' + t + '</button>').join('') +
        '</div>'
      : '') +
    '<div class="lprow"><b>Count</b>' +
    quickCount.map(([k, t]) => '<button data-lsel="' + k + '">' + t + '</button>').join('') +
    '</div><p class="dim lpnote note">' +
    (pick
      ? 'Click a ' +
        word.slice(0, -1) +
        ' to show or hide it on this screen. ⊘ leaves it out of bests, averages and every screen (nothing is deleted).'
      : 'Click a ' +
        word.slice(0, -1) +
        ' to leave it out of bests, averages and every screen, or to count it again. Nothing is deleted.') +
    '</p>' +
    (this.sel.SEGS.length > 12
      ? '<input id="lapfind" placeholder="Find a ' + word.slice(0, -1) + ' or recording" aria-label="Find" style="width:100%;margin:0 0 6px">'
      : '') +
    runs
      .map((r) => {
        const l = this.sel.SEGS.filter((s) => s.run === r);
        const any = l.some((s) => !s.excluded);
        return (
          '<div class="countrun"><label class="chip" title="Count or leave out the whole recording"><input type="checkbox" data-inclrun="' +
          defaultEsc(r.id) +
          '"' +
          (any ? ' checked' : '') +
          '> <b>' +
          defaultEsc(r.name) +
          '</b></label><span>' +
          l.map(chip).join('') +
          '</span></div>'
        );
      })
      .join('') +
    '</div></div>'
  );
  }

  pickLaps(how: string) {
  const by = (compare: (a: Segment, b: Segment) => number, n: number): string[] =>
    [...this.sel.VALID].sort(compare).slice(0, n).map((s) => s.key);
  const order = (s: Segment): string => s.run.id + String(s.lap).padStart(3, '0');
  this.viewState.clip = null;
  if (how === 'auto') {
    this.viewState.picked = null;
    return;
  }
  let picked: Set<string>;
  if (how === 'all') picked = new Set(this.sel.SEGS.map((s) => s.key));
  else if (how === 'best') picked = new Set(by((a, b) => a.time - b.time, 3));
  else if (how.startsWith('fast')) picked = new Set(by((a, b) => a.time - b.time, +how.slice(4)));
  else if (how === 'latest') picked = new Set(by((a, b) => (order(b) > order(a) ? 1 : -1), 3));
  else if (how === 'each')
    picked = new Set(
      [...new Set<Run>(this.sel.VALID.map((s) => s.run))].map(
        (r) => this.sel.VALID.filter((s) => s.run === r).sort((a, b) => a.time - b.time)[0].key,
      ),
    );
  else picked = new Set();
  this.viewState.picked = picked.size ? picked : null;
  }

  countOnly(how: string) {
  const runs: Run[] = [...new Set<Run>(this.sel.SEGS.map((s) => s.run))];
  const done = this.sel.SEGS.filter((s) => s.complete);
  const hard = (s: Segment): boolean => this.events(s).some((e) => this.isHard(s, e) || e.label === 'Reset');
  const fastN = (n: number): Set<Segment> =>
    new Set([...done].sort((a, b) => a.time - b.time).slice(0, n));
  const newestRun = runs.reduce<Run | null>((a, r) => (!a || r.id > a.id ? r : a), null);
  const keepFn: (s: Segment) => boolean =
    how === 'all'
      ? () => true
      : how === 'flying'
        ? (s) => !s.standing
        : how === 'clean'
          ? (s) => !hard(s)
          : how === 'fast3'
            ? ((f) => (s: Segment) => f.has(s))(fastN(3))
            : how === 'fast5'
              ? ((f) => (s: Segment) => f.has(s))(fastN(5))
              : how === 'newest'
                ? (s) => s.run === newestRun
                : () => true;
  if (!this.sel.SEGS.some(keepFn)) return this.msg('That would leave nothing to look at.');
  for (const r of runs) {
    r.excl = this.sel.SEGS.filter((s) => s.run === r && !keepFn(s)).map((s) => s.lap);
    this.saveRun(r);
  }
  this.refresh();
  this.countOpen = true;
  this.render();
  }

  toggleCounted(key: string) {
  const s = this.sel.SEGS.find((q) => q.key === key);
  if (!s) return;
  const r = s.run;
  if (!s.excluded && this.sel.SEGS.filter((q) => !q.excluded).length <= 1)
    return this.msg('At least one ' + (this.sel.isCircuit ? 'lap' : 'run') + ' has to count.');
  r.excl = s.excluded ? r.excl.filter((x) => x !== s.lap) : [...r.excl, s.lap];
  this.saveRun(r);
  this.refresh();
  this.countOpen = true;
  this.render();
  }

  toggleRun(id: string, checked: boolean) {
  const r = this.sel.ALL.find((q) => q.id === id);
  if (!r) return;
  r.excl = checked ? [] : this.sel.SEGS.filter((s) => s.run === r).map((s) => s.lap);
  this.saveRun(r);
  this.refresh();
  this.countOpen = true;
  this.render();
  }

    click(e: Event): boolean {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-pick],[data-lsel],[data-lap],[data-out]');
    if (!t) return false;
    const d = t.dataset;
    const y = globalThis.scrollY;
    if (d.lsel) {
      this.countOnly(d.lsel);
      return true;
    }
    if (d.pick) {
      this.pickLaps(d.pick);
      this.countOpen = !!t.closest('.countbox');
      this.render();
      globalThis.scrollTo?.(0, y);
      return true;
    }
    if (d.lap) {
      if (!this.picksHere()) {
        this.toggleCounted(d.lap);
        return true;
      }
      const set = new Set(this.selected().map((s) => s.key));
      set.has(d.lap) ? set.delete(d.lap) : set.add(d.lap);
      if (!set.size) return true;
      this.viewState.picked = set;
      this.viewState.clip = null;
      this.countOpen = !!t.closest('.countbox');
      this.render();
      globalThis.scrollTo?.(0, y);
      return true;
    }
    if (d.out) {
      this.toggleCounted(d.out);
      return true;
    }
    return false;
  }

    change(target: HTMLInputElement): boolean {
    const d = target.dataset;
    if (!d) return false;
    if (d.inclrun) {
      this.toggleRun(d.inclrun, target.checked);
      return true;
    }
    if (d.incl) {
      const s = this.sel.SEGS.find((q) => q.key === d.incl);
      const r = s?.run;
      if (!r || !s) return true;
      r.excl = target.checked ? r.excl.filter((x) => x !== s.lap) : [...r.excl, s.lap];
      this.saveRun(r);
      const keepOpen = !!target.closest('.countbox');
      this.refresh();
      if (keepOpen) this.countOpen = true;
      const y = globalThis.scrollY;
      this.render();
      globalThis.scrollTo?.(0, y);
      return true;
    }
    return false;
  }

    input(target: HTMLInputElement): boolean {
    if (target.id !== 'lapfind') return false;
    const q = target.value.toLowerCase();
    document.querySelectorAll<HTMLElement>('.countbox .countrun').forEach((r) => {
      const name = (r.querySelector('label')!.textContent || '').toLowerCase().includes(q);
      let any = false;
      r.querySelectorAll<HTMLElement>('.lapitem').forEach((l) => {
        const m = name || (l.textContent || '').toLowerCase().includes(q);
        l.hidden = !m;
        any ||= m;
      });
      r.hidden = !any;
    });
    return true;
  }
}
