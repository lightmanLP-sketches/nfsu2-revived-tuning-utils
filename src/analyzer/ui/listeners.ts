// Every listener and timer the screen installs: the click, change, input and
// keydown handlers, the per-control onclick/onchange assignments, drag and drop,
// the resize timer, and teardown. app.ts owns the state they read, and the state
// that belongs to this module (the drag timer, the resize timer, the torn flag)
// stays here. The route/lap selection, the view state and the replay clock come
// in as the sel, view and clock structs; the screens surface is reached through
// the screens object, so the `view` key stays free for the view struct.
//
// `x = v` became `setX(v)`, which returns the value just like an assignment, so
// the arrow bodies that used to return it still do.
import { sourceText } from '@nfsu2/common/i18n/PageTranslator';
import type { Action, Clock, Corner, ElementLookup, Sel, View, SelectedSegments } from '../contracts';
import type { RouteGroup, Run, Settings, TuneGroup } from '../model';
import type { RecordingRuns } from './runs';
import type { createScreens } from '../screens';
import type { DisplayOptions } from '../display/options';
import type { TablesDisplay } from '../display/tables';
import type { LapsPanel } from '../display/laps';
import type { TabSpec } from '../screens/nav';
import { byOrder } from '../stats';

const targetOf = <T extends HTMLElement = HTMLInputElement>(event: Event): T & HTMLElement =>
  event.target as T & HTMLElement;

type StoredAnswer = { q: string; a: string };
type RunsApi = RecordingRuns;
type ScreensApi = ReturnType<typeof createScreens>;
type OptionsApi = DisplayOptions;
type TablesApi = TablesDisplay;
type LapsPanelApi = LapsPanel;
type CreateListenersDeps = {
  /** the loaded game saves: which car and tune is in view */
  shelf: import('../features/save-shelf').SaveShelf;
  $: ElementLookup;
  ACT: Record<string, () => unknown>;
  QUESTIONS: [string, string][];
  SETUP: string[];
  addEventListener: (type: string, listener: (event: Event) => void, options?: AddEventListenerOptions | boolean) => void;
  applyLook: Action;
  pickLanguage: (language: string) => void;
  announceTheme: Action;
  applyPreset: (name: string) => unknown;
  armed: (button: HTMLButtonElement, label: string, action: Action) => void;
  ask: (question: string) => Promise<void> | void;
  autoFill: (mode: string, quiet?: boolean) => boolean;
  canAsk: () => boolean;
  copyBrief: (question: string) => Promise<void> | void;
  corners: () => Corner[];
  cropper?: { open: Action };
  curRoute: () => RouteGroup;
  document: Document;
  getAnswers: () => StoredAnswer[];
  handGroups: Action;
  jumpTo: (element: HTMLElement | null) => void;
  jumpHeads: () => HTMLElement[];
  keep: Action;
  load: (files: File[]) => Promise<void>;
  msg: (text: string) => void;
  playPause: Action;
  refresh: (reset?: boolean) => void;
  resetMaps: Action;
  redrawDynoCards: (id: string) => void;
  removeRecording: (id: string) => Promise<void>;
  render: Action;
  replayFrame: Action;
  replaySeek: (t: number) => void;
  replayCycleCam: Action;
  replayZoom: (factor: number) => void;
  restoreRecordings: RunsApi['restoreRecordings'];
  run: (id: string) => Run | undefined;
  saveRun: (run: Run) => Promise<unknown> | unknown;
  screens: ScreensApi;
  scroll: { to: (options: { top: number; behavior?: ScrollBehavior }) => void; get y(): number };
  selected: SelectedSegments;
  setAnswers: (answers: StoredAnswer[]) => void;
  setDraft: (text: string) => void;
  setPendingGroup: (group: string | null) => void;
  setRef: (key: string | null) => void;
  showTab: (tab: string) => void;
  span: (list: import('../model').Segment[]) => number;
  stop: Action;
  toast: (text: string, undo?: Action) => void;
  visibleTabs: () => TabSpec[];
  watch: (key: string, other: string, a: number, b: number, title: string) => void;
  openMoment: (key: string, other: string, a: number, b: number, corner: string, title: string) => void;
  options: OptionsApi;
  tables: TablesApi;
  lapsPanel: LapsPanelApi;
  features: import('./feature-actions').FeatureActions;
  clearPanel: { open: Action };
  settingsUI: import('./settings-actions').SettingsUi;
  reparseAll: (then: Action) => void;
  getREPORT: () => boolean;
  view: View;
  sel: Sel;
  clock: Clock;
};
/** Owns document/window listeners, drag/resize timers and analyzer teardown. */
export class AppListeners {
  private dragTimer = 0;
  private rt: ReturnType<typeof setTimeout> | undefined;
  private lastW = innerWidth;
  private torn = false;

  constructor(private readonly deps: CreateListenersDeps) {
    this.install();
  }

  private hasFiles(event: Event): boolean {
    return [...(((event as DragEvent).dataTransfer?.types || []) as string[])].includes('Files');
  }

  private install(): void {
    this.deps.document.addEventListener('click', (e) => void this.onClick(e));
    this.deps.document.addEventListener('change', (e) => this.onChange(e));

    this.deps.document.addEventListener('toggle', (e) => this.deps.tables.onToggle(e), true);
    this.deps.document.addEventListener('pointerdown', (e) => this.deps.tables.pointerDown(e));
    this.deps.document.addEventListener('pointermove', (e) => this.deps.tables.pointerMove(e));
    this.deps.document.addEventListener('pointerup', () => this.deps.tables.pointerUp());
    this.deps.document.addEventListener('pointercancel', () => this.deps.tables.pointerUp());

    this.deps.document.addEventListener('input', (e) => this.onInput(e));
    this.bindControls();
    this.deps.document.addEventListener('keydown', (e) => this.onKeyDown(e));
    this.deps.addEventListener('dragover', (e) => this.onDragOver(e));
    this.deps.addEventListener('drop', (e) => this.onDrop(e));
    this.deps.addEventListener('resize', () => this.onResize());
  }

  private dialogOf(id: string): HTMLDialogElement {
    return this.deps.$(id) as unknown as HTMLDialogElement;
  }

  private async onClick(e: Event): Promise<unknown> {
    if ((this.deps.view.lapsOpen || this.deps.options.open || this.deps.lapsPanel.open) && !targetOf(e).closest('.lapsbox') && targetOf(e).isConnected) {
      this.deps.view.lapsOpen = false;
      this.deps.options.toggle(false);
      this.deps.lapsPanel.setOpen(false);
      this.deps.document.querySelectorAll<HTMLElement>('#dock .pop').forEach((c) => (c.hidden = true));
    }
    if (this.deps.settingsUI.click(e)) return;
    if (this.deps.options.click(e)) return;
    if (this.deps.tables.click(e)) return;
    if (this.deps.lapsPanel.click(e)) return;
    const t = targetOf(e).closest<HTMLElement>('button,tr[data-lib],tr[data-corner],th[data-sort],th[data-mx]');
    if (!t) return;
    const d = t.dataset;
    if (d.moment) {
      const [k, o, a, b, corner, title] = d.moment.split('|');
      return this.deps.openMoment(k, o, +a, +b, corner, title);
    }
    if (d.watch) {
      const [k, o, a, b, title] = d.watch.split('|');
      return this.deps.watch(k, o, +a, +b, title);
    }
    if (this.deps.features.click(d)) return;
    if (d.ref != null) return this.deps.setRef(d.ref);
    if (d.part) {
      const el = this.deps.document.getElementById(d.part);
      if (el) this.deps.jumpTo(el);
      return;
    }
    if (d.tab) {
      this.deps.showTab(d.tab);
      const heading = d.heading && [...this.deps.document.querySelectorAll<HTMLElement>('h2.part,h3')].find((each) => each.offsetHeight > 0 && sourceText(each).startsWith(d.heading ?? ''));
      if (heading) this.deps.jumpTo(heading);
      return;
    }
    if (d.act) return this.deps.ACT[d.act]?.();
    if (d.chart) {
      const set = new Set(this.deps.sel.S.charts || []);
      set.has(d.chart) ? set.delete(d.chart) : set.add(d.chart);
      this.deps.sel.S.charts = [...set];
      this.deps.keep();
      return this.deps.render();
    }
    if (d.mx != null) {
      const cur = this.deps.view.mxSort || { c: -1, dir: 1 };
      this.deps.view.mxSort = { c: +d.mx, dir: cur.c === +d.mx ? -cur.dir : 1 };
      return this.deps.render();
    }
    if (d.sort) {
      this.deps.view.sort = {
        k: d.sort,
        dir: this.deps.view.sort.k === d.sort ? -this.deps.view.sort.dir : d.sort === 'top' || d.sort === 'avg' || d.sort === 'thr' ? -1 : 1,
      };
      return this.deps.render();
    }
    if (d.lib != null) {
      const x = this.deps.sel.library[+d.lib];
      this.deps.sel.routeId = x.g.id;
      this.deps.sel.carSel = x.car;
      this.deps.refresh(true);
      return this.deps.showTab('overview');
    }
    if (d.mshow != null) {
      this.deps.view.stretch = null;
      this.deps.view.cornerSel = this.deps.corners().length + (+d.mshow);
      return this.deps.render();
    }
    if (d.mdel) {
      const mine = (this.deps.sel.S.manual && this.deps.sel.S.manual[this.deps.sel.routeId]) || [];
      this.deps.sel.S.manual = { ...(this.deps.sel.S.manual || {}), [this.deps.sel.routeId]: mine.filter((m) => m.id !== d.mdel) };
      this.deps.keep();
      return this.deps.render();
    }
    if (d.avg) {
      this.deps.sel.S.avgMode = d.avg;
      this.deps.keep();
      return this.deps.render();
    }
    if (d.corner != null) {
      this.deps.view.stretch = null;
      this.deps.view.cornerSel = +d.corner;
      if (this.deps.view.tab !== 'corners') this.deps.showTab('corners');
      else this.deps.render();
      if (innerWidth < 1000) this.deps.jumpTo(this.deps.$('closeup'));
      return;
    }
    if (d.q != null) {
      this.deps.$('question').value = this.deps.QUESTIONS[+d.q][1];
      if (this.deps.canAsk()) this.deps.ask(this.deps.QUESTIONS[+d.q][1]);
      else this.deps.copyBrief(this.deps.QUESTIONS[+d.q][1]);
      return;
    }
    if (d.auto) {
      if (d.auto === 'manual') {
        this.deps.handGroups();
        return this.deps.render();
      }
      this.deps.autoFill(d.auto);
      return;
    }
    if (d.gshow) {
      this.deps.sel.S.gshow = d.gshow;
      this.deps.keep();
      const sc = this.deps.document.scrollingElement || this.deps.document.documentElement;
      const y = sc.scrollTop;
      this.deps.render();
      sc.scrollTop = y;
      return;
    }
    if (d.gfiles) {
      this.deps.handGroups();
      this.deps.setPendingGroup(d.gfiles);
      this.deps.$('file').click();
      return;
    }
    if (d.gclear) {
      this.deps.handGroups();
      this.deps.sel.S.groups.find((g) => g.id === d.gclear).keys = [];
      this.deps.keep();
      return this.deps.render();
    }
    if (d.gdel) {
      this.deps.handGroups();
      this.deps.sel.S.groups = this.deps.sel.S.groups.filter((g) => g.id !== d.gdel);
      this.deps.keep();
      return this.deps.render();
    }
    if (d.preset) return this.deps.applyPreset(d.preset);
    if (d.pick) {
      const by = (a) =>
        [...this.deps.sel.VALID]
          .sort(a)
          .slice(0, 3)
          .map((s) => s.key);
      this.deps.view.clip = null;
      this.deps.view.picked =
        d.pick === 'auto'
          ? null
          : new Set(
              d.pick === 'all'
                ? this.deps.sel.SEGS.map((s) => s.key)
                : d.pick === 'best'
                  ? by((a, b) => a.time - b.time)
                  : by((a, b) => byOrder(b, a)),
            );
      return this.deps.render();
    }
    if (d.del) return this.deps.armed(t as HTMLButtonElement, 'Click again to delete', () => this.deps.removeRecording(d.del));
    if (d.copy) {
      const src = this.deps.run(d.copy);
      let n = 0;
      for (const r of new Set<Run>(this.deps.sel.SEGS.map((s) => s.run)))
        if (r !== src && !this.deps.SETUP.some((k) => r.setup[k])) {
          r.setup = { ...src.setup };
          await this.deps.saveRun(r);
          n++;
        }
      this.deps.render();
      this.deps.msg('Setup copied to ' + n + ' recording' + (n === 1 ? '' : 's') + '.');
    }
  }

  private onChange(e: Event): unknown {
    const t = targetOf(e),
      d = t.dataset,
      v = t.value;
    if (t.id === 'file') {
      const f = [...t.files];
      t.value = '';
      return f.length && this.deps.load(f);
    }
    if (t.id === 'preset') return this.deps.applyPreset(v);
    if (t.id === 'language') return this.deps.pickLanguage(v);
    if (t.id === 'themesel') {
      this.deps.sel.S.theme = v;
      this.deps.keep();
      if (this.deps.sel.SEGS.length) this.deps.render();
      else this.deps.applyLook();
      this.deps.announceTheme();
      return;
    }
    if (t.id === 'refsel') return this.deps.setRef(v);
    if (this.deps.options.change(t)) return;
    if (this.deps.lapsPanel.change(t)) return;
    if (t.id === 'jump') {
      const el = this.deps.jumpHeads()[+v];
      t.value = '';
      return this.deps.jumpTo(el || null);
    }
    if (t.id === 'route') {
      this.deps.sel.routeId = v;
      this.deps.sel.carSel = 'all';
      this.deps.refresh(true);
      return this.deps.render();
    }
    if (t.id === 'car') {
      this.deps.sel.carSel = v;
      this.deps.refresh(true);
      return this.deps.render();
    }
    if (t.id === 'circuit') {
      this.deps.sel.S.circuit = v;
      this.deps.keep();
      this.deps.refresh(true);
      this.deps.msg(
        v === 'on' && !this.deps.sel.isCircuit
          ? 'No lap found on this route (the car never passed its start again), so it is shown as a point-to-point run.'
          : '',
      );
      return this.deps.render();
    }
    if (t.id === 'crop') {
      this.deps.sel.S.crop = t.checked;
      this.deps.keep();
      this.deps.resetMaps();
      this.deps.refresh(true);
      return this.deps.render();
    }
    if (t.id === 'startmode') {
      this.deps.sel.S.startMode = v === 'outer' ? 'outer' : 'inner';
      this.deps.keep();
      // no reset: the alignment only moves the clock inside the same route
      this.deps.refresh();
      return this.deps.render();
    }
    if (t.id === 'finish') {
      const m = +v * 1000;
      if (!(m > 50)) return this.deps.render();
      for (const r of this.deps.curRoute().runs) {
        r.fin = m;
        this.deps.saveRun(r);
      }
      this.deps.resetMaps();
      this.deps.refresh();
      return this.deps.render();
    }
    if (d.incl) {
      const s = this.deps.sel.SEGS.find((q) => q.key === d.incl),
        r = s.run;
      r.excl = t.checked ? r.excl.filter((x) => x !== s.lap) : [...r.excl, s.lap];
      this.deps.saveRun(r);
      this.deps.refresh();
      return this.deps.render();
    }
    if (d.chip) {
      const set = new Set(this.deps.selected().map((s) => s.key));
      t.checked ? set.add(d.chip) : set.delete(d.chip);
      if (!set.size) {
        t.checked = true;
        return;
      }
      this.deps.view.picked = set;
      this.deps.view.clip = null;
      return this.deps.render();
    }
    if (d.gkey) {
      this.deps.handGroups();
      const g = this.deps.sel.S.groups.find((x) => x.id === d.gkey);
      g.keys = t.checked ? [...g.keys, v] : g.keys.filter((k) => k !== v);
      this.deps.keep();
      const box = t.closest('div').scrollTop;
      this.deps.render();
      const el = this.deps.document.querySelector('[data-gkey="' + d.gkey + '"]');
      if (el) el.closest('div').scrollTop = box;
      return;
    }
    if (d.gname) {
      this.deps.handGroups();
      this.deps.sel.S.groups.find((x) => x.id === d.gname).name = v || 'Group';
      this.deps.keep();
      return this.deps.render();
    }
    if (d.name) {
      const r = this.deps.run(d.name);
      r.name = v.trim() || r.name;
      this.deps.saveRun(r);
      return this.deps.render();
    }
    if (d.setup) {
      const r = this.deps.run(d.setup);
      r.setup[d.k] = v.trim();
      this.deps.saveRun(r);
      this.deps.redrawDynoCards(d.setup);
      return this.deps.toast('Setup saved.');
    }
    if (d.notes) {
      const r = this.deps.run(d.notes);
      r.notes = v;
      r.why = '';
      this.deps.saveRun(r);
      return this.deps.toast('Note saved.');
    }
    if (d.why) {
      const r = this.deps.run(d.why);
      r.why = v.trim();
      this.deps.saveRun(r);
      return this.deps.toast('Saved.');
    }
    if (d.tabpick) {
      const set = new Set(this.deps.sel.S.tabs || []);
      t.checked ? set.add(d.tabpick) : set.delete(d.tabpick);
      this.deps.sel.S.tabs = [...set];
      this.deps.keep();
      return this.deps.render();
    }
    if (d.set) {
      const k = d.set;
      let val: string | number | boolean | string[] = v;
      if (t.type === 'checkbox') val = t.checked;
      else if (k === 'driverName') val = v.trim();
      else if (k === 'simple') val = v === 'true';
      else if (
        !['units', 'theme', 'accent', 'bestMode', 'bestScope', 'secView', 'lapView', 'lapOrder', 'matrixRows', 'matrixCols'].includes(k)
      ) {
        val = +v;
        if (!isFinite(val) || v === '' || val < +t.min) return this.deps.render();
      }
      (this.deps.sel.S as unknown as Record<string, unknown>)[k] = val;
      if (k === 'theme' || k === 'accent') this.deps.applyLook();
      if (k === 'theme') this.deps.announceTheme();
      this.deps.keep();
      if (/^(thr|brk|str)/.test(k)) {
        return this.deps.reparseAll(() => {
          this.deps.refresh(true);
          this.deps.render();
        });
      }
      this.deps.refresh();
      return this.deps.render();
    }
    const simple = {
      va: () => (this.deps.view.va = v),
      vb: () => (this.deps.view.vb = v),
      ga: () => {
        this.deps.sel.S.ga = v;
        this.deps.keep();
      },
      gb: () => {
        this.deps.sel.S.gb = v;
        this.deps.keep();
      },
      cornersel: () => (this.deps.view.cornerSel = +v),
      susp: () => (this.deps.view.suspKey = v),
      brk: () => (this.deps.view.brakeKey = v),
      extra: () => (this.deps.view.extra = v),
      pdfstyle: () => {
        this.deps.sel.S.pdf = v;
        this.deps.keep();
      },
    };
    if (simple[t.id]) {
      simple[t.id]();
      return this.deps.render();
    }
    if (t.id === 'follow') {
      this.deps.clock.follow = t.checked;
      this.deps.replayFrame();
    }
    if (t.id === 'leader') {
      this.deps.clock.leader = v;
      this.deps.replayFrame();
    }
    if (t.dataset.saveCar !== undefined || t.dataset.saveRace !== undefined) {
      if (t.dataset.saveCar !== undefined) this.deps.shelf.pickCar(v);
      else this.deps.shelf.pickRace(Number(v));
      return this.deps.render();
    }
    if (['bestMode', 'bestScope', 'secView', 'lapView', 'lapOrder', 'matrixRows', 'matrixCols', 'avgwho', 'gearCar', 'tuneCar'].includes(t.id)) {
      this.deps.sel.S[t.id] = v;
      this.deps.keep();
      return this.deps.render();
    }
    if (['bestJoin', 'perfNos', 'perfFlat', 'plannerOnly', 'offRoadLabels', 'slowmo', 'marks', 'tyres', 'vslow'].includes(t.id)) {
      this.deps.sel.S[t.id] = t.checked;
      this.deps.keep();
      return this.deps.render();
    }
    if (d.ideal != null || d.barriers != null || d.streets != null || d.lineWidth != null) {
      if (d.ideal != null) this.deps.sel.S.idealLine = t.checked;
      else if (d.barriers != null) this.deps.sel.S.showBarriers = t.checked;
      else if (d.streets != null) this.deps.sel.S.showStreets = t.checked;
      else this.deps.sel.S.lineWidth = v;
      this.deps.keep();
      return this.deps.render();
    }
    if (t.id === 'mxsec') {
      this.deps.sel.S.gameSectors = v === 'game';
      if (v !== 'game') this.deps.sel.S.section = +v;
      this.deps.keep();
      return this.deps.render();
    }
    if (['vcam', 'vq', 'vfps', 'vspeed'].includes(t.id)) {
      this.deps.sel.S[t.id] = t.id === 'vcam' || t.id === 'vq' ? v : +v;
      this.deps.keep();
      return this.deps.render();
    }
    if (t.id === 'tirecol') {
      this.deps.sel.S.tyres = t.checked;
      this.deps.keep();
      return this.deps.render();
    }
    if (t.id === 'slowrate') {
      this.deps.sel.S.slowrate = +v;
      this.deps.keep();
      return this.deps.render();
    }
    if (t.id === 'cardlap') {
      this.deps.sel.S.cardKey = v;
      this.deps.keep();
      const sc = this.deps.document.scrollingElement || this.deps.document.documentElement;
      const y = sc.scrollTop;
      this.deps.render();
      sc.scrollTop = y;
      return;
    }
  }

  private onInput(e: Event): void {
    if (this.deps.tables.input(targetOf(e))) return;
    if (this.deps.lapsPanel.input(targetOf(e))) return;
    if (targetOf(e).id === 'question') this.deps.setDraft(targetOf(e).value);
    if (targetOf(e).id === 'scrub') {
      this.deps.stop();
      this.deps.clock.clock = +targetOf(e).value;
      this.deps.replayFrame();
    }
  }

  private bindControls(): void {
    this.deps.$('add').onclick = () => {
      this.deps.setPendingGroup(null);
      this.deps.$('file').click();
    };

    this.deps.$('clearall').onclick = () => this.deps.clearPanel.open();

    this.deps.$('undo').onclick = () => {
      const f = this.deps.screens.getUndo();
      this.deps.toast('');
      f?.();
    };

    this.deps.$('toastx').onclick = () => this.deps.toast('');

    this.deps.$('jobstop').onclick = () => this.deps.view.jobStop?.();

    this.deps.$('topbtn').onclick = () => this.deps.scroll.to({ top: 0, behavior: 'smooth' });

    this.deps.addEventListener(
      'scroll',
      () => {
        this.deps.$('topbtn').hidden = this.deps.scroll.y < 500 || this.deps.$('layout').hidden;
      },
      { passive: true },
    );

    this.deps.$('helpbtn').onclick = () => this.dialogOf('help').showModal();

    this.deps.$('helpclose').onclick = () => this.dialogOf('help').close();

    this.deps.$('help').onclick = (e) => {
      if (e.target === this.deps.$('help')) this.dialogOf('help').close();
    };

    if (this.deps.$('themebtn'))
      this.deps.$('themebtn').onclick = () => {
        this.deps.sel.S.theme = this.deps.sel.S.theme === 'dark' ? 'light' : 'dark';
        this.deps.keep();
        if (this.deps.sel.SEGS.length) this.deps.render();
        else this.deps.applyLook();
        this.deps.announceTheme();
      };

    this.deps.$('drop').onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.deps.$('file').click();
      }
    };

    this.deps.$('rename').onclick = () => {
      const b = this.deps.$('rename'),
        g = this.deps.curRoute(),
        i = this.deps.document.createElement('input');
      i.value = g.name;
      i.setAttribute('aria-label', 'Route name');
      b.replaceWith(i);
      i.focus();
      i.select();
      let done = false;
      const end = (save) => {
        if (done) return;
        done = true;
        const name = i.value.trim();
        i.replaceWith(b);
        if (save && name) {
          for (const r of g.runs) {
            r.routeName = name;
            this.deps.saveRun(r);
          }
          this.deps.refresh();
          this.deps.render();
        }
      };
      i.onkeydown = (e) => {
        if (e.key === 'Enter') end(true);
        if (e.key === 'Escape') end(false);
      };
      i.onblur = () => end(true);
    };

    if (this.deps.cropper) this.deps.$('cropedit')?.addEventListener('click', () => this.deps.cropper.open());
    this.deps.$('finauto').onclick = () => {
      for (const r of this.deps.curRoute().runs) {
        r.fin = null;
        this.deps.saveRun(r);
      }
      this.deps.refresh();
      this.deps.render();
    };
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(targetOf(e).tagName) || this.dialogOf('help').open) return;
    if (e.key === '?') return this.dialogOf('help').showModal();
    if (e.key === 'Escape' && (this.deps.view.lapsOpen || this.deps.options.open || this.deps.lapsPanel.open)) {
      this.deps.view.lapsOpen = false;
      this.deps.options.toggle(false);
      this.deps.lapsPanel.setOpen(false);
      this.deps.document.querySelectorAll<HTMLElement>('#dock .pop').forEach((c) => (c.hidden = true));
      return;
    }
    if (!this.deps.sel.SEGS.length) return;
    const list = this.deps.visibleTabs(),
      i = list.findIndex((t) => t[0] === this.deps.view.tab);
    const digit = Number(e.key);
    if (digit >= 1 && digit <= 9 && list[digit - 1]) this.deps.showTab(list[digit - 1][0]);
    else if (e.key === '[' || e.key === ']')
      this.deps.showTab(list[(i + (e.key === ']' ? 1 : list.length - 1)) % list.length][0]);
    else if (e.key === 'z') {
      this.deps.ACT.unzoom();
    } else if (this.deps.view.tab === 'corners' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && this.deps.corners().length) {
      e.preventDefault();
      this.deps.ACT[e.key === 'ArrowLeft' ? 'cprev' : 'cnext']();
    } else if (this.deps.view.tab === 'replay' && e.key === ' ' && targetOf(e).tagName !== 'BUTTON') {
      e.preventDefault();
      this.deps.playPause();
    } else if (this.deps.view.tab === 'replay' && (e.key === ',' || e.key === '.')) {
      this.deps.replaySeek(this.deps.clock.clock + (e.key === '.' ? 1 : -1) / 60);
    } else if (this.deps.view.tab === 'replay' && e.key === 'r') {
      this.deps.replaySeek(0);
    } else if (this.deps.view.tab === 'replay' && e.key === 'c') {
      this.deps.replayCycleCam();
    } else if (this.deps.view.tab === 'replay' && (e.key === '+' || e.key === '=' || e.key === '-')) {
      this.deps.replayZoom(e.key === '-' ? 1 / 1.3 : 1.3);
    } else if (this.deps.view.tab === 'replay' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      this.deps.stop();
      this.deps.clock.clock = Math.max(0, Math.min(this.deps.span(this.deps.selected()), this.deps.clock.clock + (e.key === 'ArrowRight' ? 1 : -1)));
      this.deps.replayFrame();
    }
  }

  private onDragOver(e: Event): void {
    if (!this.hasFiles(e)) return;
    e.preventDefault();
    if (this.deps.getREPORT()) return;
    this.deps.$('dragover').hidden = false;
    clearTimeout(this.dragTimer);
    this.dragTimer = setTimeout(() => (this.deps.$('dragover').hidden = true), 200);
  }

  private onDrop(e: Event): void {
    if (!this.hasFiles(e)) return;
    e.preventDefault();
    this.deps.$('dragover').hidden = true;
    if (this.deps.getREPORT()) return;
    this.deps.setPendingGroup(null);
    if ((e as DragEvent).dataTransfer!.files.length) this.deps.load([...(e as DragEvent).dataTransfer!.files]);
  }

  private onResize(): void {
    clearTimeout(this.rt);
    this.rt = setTimeout(() => {
      if (innerWidth !== this.lastW) {
        this.lastW = innerWidth;
        this.deps.render();
      }
    }, 200);
  }

  teardown(): void {
    this.torn = true;
    this.deps.stop();
    this.deps.screens.pause();
    this.deps.screens.clearTimer();
    clearTimeout(this.dragTimer);
    clearTimeout(this.rt);
    const stopping = this.deps.view.jobStop;
    this.deps.view.jobStop = null;
    if (stopping)
      try {
        stopping();
      } catch (_) {}
  }

  isTorn(): boolean {
    return this.torn;
  }
}
