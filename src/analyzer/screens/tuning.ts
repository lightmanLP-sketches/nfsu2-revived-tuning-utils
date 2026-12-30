// Tuning tab: every recording of this route in order, what the recorder says
// about the car, what changed since the one before, tune history and performance
// tests found automatically in every loaded recording.
import type { CanvasFit, CanvasText, EscapeHtml, FoldList, HtmlBuilder, PerfCell, Seg, Sel, TableBuilder, TableCell, TableModel, TextBuilder, TimeText } from '../contracts';
import type { HistoryEntry, HistoryMetric, createHistory } from '../features/history';
import type { PerfResult, Run } from '../model';
import type { ThemePalette } from '../model';
import type { SetupAdvice } from '../features/setup-advice';
import { EXPERIMENTAL_BADGE, setupAdviceHtml } from './setup-advice';
import type { TunePlanner } from './tune-planner';
import type { SaveShelf } from '../features/save-shelf';
import { RACE_TYPES } from '../game-save';
import { saveHelpHtml } from './save-help';
import { shownSliders } from '../analysis/tune-sliders';

type CreateTuningDeps = {
  sel: Sel;
  add: HtmlBuilder;
  h: TextBuilder;
  h3: TextBuilder;
  esc: EscapeHtml;
  htmlTable: (table: TableModel) => string;
  fmtT: TimeText;
  tuneChanges: typeof import('../analysis/tuning').tuneChanges;
  evidence: typeof import('../analysis/tuning').evidence;
  labelsOf: typeof import('../analysis/tuning').labelsOf;
  labelChanges: typeof import('../analysis/tuning').labelChanges;
  typedFacts: typeof import('../analysis/tuning').typedFacts;
  tuneName: (subject: Run | Seg) => string;
  tuneKey: (subject: Run | Seg) => string;
  setupHistory: TableBuilder;
  perfList: (runs: Run[]) => PerfResult[];
  perfBest: (list: PerfResult[], name: string) => PerfResult | null;
  perfNames: () => [string, string][];
  perfCell: (result: PerfResult | null, best: number | null | undefined) => { t: string; dim?: boolean; best?: boolean };
  SETUP: string[];
  tiles: (list: [string, string, string][]) => string;
  circuit: () => boolean;
  fit: CanvasFit;
  card: (title?: string, key?: string) => HTMLCanvasElement;
  text: CanvasText;
  getTheme: () => ThemePalette;
  fold: FoldList;
  history: ReturnType<typeof createHistory>;
  /** the Dyno card of a recording against the one before it, as HTML */
  dynoCardHtml: (run: Run, before: Run | null) => string;
  /** what each change of tune did */
  effectsTable: (car: string) => TableModel | null;
  sectionWords: () => string;
  setupAdvice: (car: string) => SetupAdvice | null;
  planner: TunePlanner;
  shelf: SaveShelf;
};

export function createTuning(deps: CreateTuningDeps) {
  const { sel, add, h, h3, esc, htmlTable, fmtT } = deps;
  const { tuneChanges, evidence, labelsOf, labelChanges, typedFacts, tuneName, setupHistory } = deps;
  const { perfList, perfBest, perfNames, perfCell } = deps;
  const { SETUP, tiles, circuit, fit, card, text, getTheme, fold } = deps;
  const { runHistory, metrics, dated } = deps.history;
  const withId = (id, html) => html.replace('<h3>', '<h3 id="' + id + '">');
  const pick = (id, q, list, val) =>
    '<label>' +
    q +
    ' <select id="' +
    id +
    '">' +
    list.map(([v, t]) => '<option value="' + v + '"' + (String(v) === String(val) ? ' selected' : '') + '>' + t + '</option>').join('') +
    '</select></label>';
  function timeTrend(hs: HistoryEntry[]) {
    const TH = getTheme();
    const marks = hs
      .map((x, i) => (i && tuneChanges(hs[i - 1].r, x.r).length ? i - 0.5 : null))
      .filter((v) => v != null);
    add(
      h3('Time trend', 'Best and typical time per recording. A dashed line marks a change of tune.') +
        '<div class="row"><span><span class="sw" style="background:' +
        TH.accent +
        '"></span>Best</span> &nbsp; <span><span class="sw" style="background:' +
        TH.dim +
        '"></span>Typical (dashed)</span></div>',
    );
    const cv = card('Time in seconds, lower is faster');
    const [g, w] = fit(cv, 230);
    const H = 230, L = 46, B = 30, pw = w - L - 10, ph = H - B - 8;
    const series = [
      { color: TH.accent, p: hs.map((x, i) => [i, x.best.time]) },
      { color: TH.dim, dash: [5, 4], p: hs.map((x, i) => [i, x.typical]) },
    ];
    const all = series.flatMap((s) => s.p), ys = all.map((p) => p[1]);
    if (!all.length) return;
    let x0 = -0.2, x1 = hs.length - 0.8, y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (x1 - x0 < 1e-6) x1 = x0 + 1;
    if (y1 - y0 < 1e-6) y1 = y0 + 1;
    const X = (v: number) => L + ((v - x0) / (x1 - x0)) * pw,
      Y = (v: number) => 8 + ph - ((v - y0) / (y1 - y0)) * ph;
    g.lineWidth = 1;
    g.strokeStyle = TH.line;
    for (let i = 0; i <= 4; i++) {
      const v = y0 + ((y1 - y0) * i) / 4;
      g.beginPath();
      g.moveTo(L, Y(v));
      g.lineTo(w - 10, Y(v));
      g.stroke();
      text(g, fmtT(v), L - 5, Y(v) + 4, 11, TH.dim, 400, 'right');
    }
    const xi = hs.map((_, i) => String(i + 1));
    const nx = Math.min(xi.length, 12), step = Math.ceil(xi.length / nx);
    xi.forEach((t, i) => {
      if (i % step === 0) text(g, t, X(i), H - 14, 11, TH.dim, 400, 'center');
    });
    text(g, 'recording', L + pw / 2, H - 2, 11, TH.dim, 400, 'center');
    for (const m of marks) {
      g.strokeStyle = '#ffb020';
      g.setLineDash([4, 4]);
      g.beginPath();
      g.moveTo(X(m), 8);
      g.lineTo(X(m), 8 + ph);
      g.stroke();
      g.setLineDash([]);
    }
    for (const s of series) {
      g.strokeStyle = g.fillStyle = s.color;
      g.lineWidth = 2;
      g.setLineDash(s.dash || []);
      g.beginPath();
      s.p.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))));
      g.stroke();
      g.setLineDash([]);
      for (const p of s.p) {
        g.beginPath();
        g.arc(X(p[0]), Y(p[1]), 3.5, 0, 7);
        g.fill();
      }
    }
  }

  function effectsSection(car: string) {
    const table = deps.effectsTable(car);
    if (!table) return;
    add(
      withId('tune-changes', h3(
        'What each change did',
        'Each change of tune against the tune before it, best against best (seconds; green is faster). Sections are ' + deps.sectionWords() +
          '; corners are grouped by their slowest speed. One change at a time tells you the most.',
      )) + htmlTable(table),
    );
  }

  function adviceSection(car: string) {
    const advice = deps.setupAdvice(car);
    if (!advice) return;
    add(
      withId('tune-advice', h3(
        'Setup advice ' + EXPERIMENTAL_BADGE("Experimental: rules of thumb from your data, not the game's handling model. Check every change with a new recording."),
        "Experimental. Suggestions for this car's tune, from your newest recording of it (" + esc(advice.run.name) + '). Each one names what was measured and why the change should help.',
      )) + setupAdviceHtml(advice),
    );
  }

  const SAVE_BADGE = EXPERIMENTAL_BADGE('Experimental: checked against the game\'s own code, not on every save there is. Keep the backup you downloaded.');

  /** A Dyno card with its export buttons. */
  const dynoCard = (run: Run, before: Run | null, id: string): string =>
    deps.dynoCardHtml(run, before) +
    '<div class="row dynoexp"><button data-dynopng="' + esc(id) + '">Save Dyno card as PNG</button><button data-dynotext="' + esc(id) + '">Copy as text</button></div>';

  /** The save in view: which car and race type, its Dyno card, and the planner that writes into a copy of it. */
  function saveSection(model: string | undefined) {
    const { shelf } = deps;
    const chosen = shelf.current(model);
    if (!chosen) return;
    const inView = shelf.keyInView(model);
    const cars = shelf.cars();
    const several = shelf.saves.length > 1;
    const groupOf = (place: string): string => (place.startsWith('garage') ? 'Garage' : 'Customize');
    const groups = [...new Set(cars.map(({ save, car }) => (several ? save.name + ': ' : '') + groupOf(car.place)))];
    const options = groups.map((group) =>
      '<optgroup label="' + esc(group) + '">' + cars
        .filter(({ save, car }) => (several ? save.name + ': ' : '') + groupOf(car.place) === group)
        .map(({ key, car }) => '<option value="' + esc(key) + '"' + (key === inView ? ' selected' : '') + '>' + esc(car.model + ' · ' + car.place) + '</option>')
        .join('') + '</optgroup>');
    add(
      h3('Your save ' + SAVE_BADGE, 'Experimental. The cars of the save you loaded, each with one Dyno tune per race type. Pick a car and a race type: the card and the sliders below follow. Nothing changes in the game until you restore a file you saved here.') +
        '<div class="card savepick"><div class="row" style="margin-top:0"><label>Car <select data-save-car>' + options.join('') + '</select></label><label>Race type <select data-save-race>' +
        RACE_TYPES.map((name, i) => '<option value="' + i + '"' + (i === chosen.race ? ' selected' : '') + '>' + name + '</option>').join('') +
        '</select></label><span class="dim">profile ' + esc(chosen.save.name) + '</span></div></div>' +
        (sel.S.plannerOnly ? '' : '<div class="card tunecard">' + dynoCard(chosen.run, null, chosen.run.id) + '</div>'),
    );
    if (!plannerSection(chosen.car.model)) add('<p class="card">The engine of this car is upgraded in a mix the analyzer cannot work out, so there is no planner for it.</p>');
    add(saveHelpHtml(false));
  }

  /** How to bring a save in, while there is none. */
  function saveInvitation() {
    add(
      h3('Edit the tune in your save ' + SAVE_BADGE, 'Experimental. Load the backup of your save, pick a car, move its Dyno sliders here and put the result back in the game.') +
        '<div class="card"><div class="row" style="margin-top:0"><button class="primary" data-act="loadsave">Load your save</button><span class="dim">the zip from Saves, Download backup on nfsu2.xyz</span></div></div>' +
        saveHelpHtml(false),
    );
  }

  /** The tune planner of a car; false when nothing says how it was set. */
  function plannerSection(car: string): boolean {
    const { planner } = deps;
    const html = planner.html(car);
    if (!html) return false;
    add(
      withId('tune-planner', h3(
        'Tune planner ' + EXPERIMENTAL_BADGE('Experimental: the engine, gears and brakes follow the game\'s own arithmetic; how the car then feels does not show here.'),
        'Experimental. Move the Dyno\'s sliders here and see what the engine, the gears and the brakes become, before you set them in the game.',
      )),
    );
    const holder = add(html);
    const attach = (): void =>
      planner.bind(holder.querySelector('.planner') as HTMLElement, () => {
        holder.innerHTML = planner.html(car);
        attach();
      });
    attach();
    return true;
  }

  function perfSection() {
    const runs = sel.ALL.filter((r) => sel.carSel === 'all' || r.car === sel.carSel);
    const list = perfList(runs),
      names = perfNames();
    add(
      h3(
        'Performance tests',
        'Found automatically in every loaded recording, on any route. Do a standing start or a hard stop from speed while recording and it shows up here. Braking needs the brake held the whole way. These time the car from its first movement; how well you got away at the go of a race is under <button class="link" data-tab="driving" data-heading="Start">Start</button> on Driving &amp; car.',
      ),
    );
    add(
      '<div class="row"><label><input type="checkbox" id="perfNos"' +
        (sel.S.perfNos ? ' checked' : '') +
        '> Leave out runs with nitrous</label><label><input type="checkbox" id="perfFlat"' +
        (sel.S.perfFlat ? ' checked' : '') +
        '> Flat road only (under 3% slope)</label></div>',
    );
    if (!list.length) {
      add(
        '<p class="card">Nothing found yet. For 0 to ' +
          (sel.S.units === 'mph' ? '60' : '100') +
          ', stop completely, then accelerate without braking. For braking, get above ' +
          (sel.S.units === 'mph' ? '60 mph' : '100 km/h') +
          ' and hold the brake to the end.</p>',
      );
      return;
    }
    add(
      tiles(names.map(([n]) => {
        const b = perfBest(list, n);
        return [n, b ? b.t.toFixed(2) + ' s' : '–', b ? b.run.name + (b.kind === 'stop' ? ' · ' + Math.round(b.d) + ' m' : '') : 'not driven yet'];
      })),
    );
    const ok = new Map();
    for (const x of list) {
      const k = x.run.car + ' · ' + tuneName(x.run);
      if (!ok.has(k)) ok.set(k, []);
      ok.get(k).push(x);
    }
    add(
      htmlTable({
        cols: ['Car and tune', ...names.map((n) => n[0])],
        rows: [...ok].map(([k, l]) => ({
          cells: [{ t: k, wrap: true }, ...names.map(([n]) => perfCell(perfBest(l, n), perfBest(list, n)?.t))],
        })),
      }),
    );
  }

  /** The fields for the Dyno's numbers, for a recording that does not carry them (or that has some typed in already). */
  function setupFields(run: Run): string {
    const typed = typedFacts(run).length;
    if (!typed && run.info && shownSliders(run.car, run.info).length) return '';
    const field = (name: string): string =>
      '<label>' + name + '<input data-setup="' + run.id + '" data-k="' + name + '" value="' + esc(run.setup[name] || '') + '" inputmode="decimal"></label>';
    return (
      '<details class="tunemore"><summary>Your own setup values' + (typed ? ' (' + typed + ')' : '') +
      '</summary><p class="dim">Copy the numbers from the game\'s Dyno screens: the Dyno card shows them, and they count as part of the tune. Optional.</p><div class="setup">' +
      SETUP.map(field).join('') +
      '</div><div class="row"><button data-copy="' + run.id + '" title="Copy these values to every recording that has none">Copy to recordings with none</button></div></details>'
    );
  }

  const view = () => {
    add(
      h(
        'Tuning ' + EXPERIMENTAL_BADGE('Experimental: the whole Tuning screen. It shows what the game reports and what was measured; how a tune feels and what to change still needs checking in the game.'),
        'Experimental. Every tune in every recording of this route in order: what the car data the game reported says, what changed since the one before, and whether it got faster. Power, torque, gearing, the Dyno sliders and the parts fitted tell tunes apart (the sliders and parts are in recordings made with BLACKBOX 5 or later); the Dyno slot is shown as a label only. A recording that covers a tune change shows each tune episode separately. Car data is optional: a recording made without a matching car-info message has none. The sliders read as on the game\'s Dyno; a recording that lacks them has fields to type them in.',
      ),
    );
    const cars = [...new Set(sel.VALID.map((s) => s.car))];
    const hasSave = deps.shelf.saves.length > 0;
    if (hasSave || cars.length)
      add(
        '<div class="row"><label title="The Dyno cards are hidden and the planner\'s sliders come first, under the car picker"><input type="checkbox" id="plannerOnly"' +
          (sel.S.plannerOnly ? ' checked' : '') + '> Hide the Dyno cards, show the tune planner first</label></div>',
      );
    if (hasSave) saveSection(cars.includes(sel.S.tuneCar) ? sel.S.tuneCar : cars[0]);
    // a save on its own is enough for this screen
    if (!sel.ALL.length) return;
    if (!cars.length) {
      add('<p class="card">No complete ' + (circuit() ? 'lap' : 'run') + ' yet.</p>');
      if (!hasSave) saveInvitation();
      perfSection();
      return;
    }
    if (!cars.includes(sel.S.tuneCar)) sel.S.tuneCar = cars[0];
    if (cars.length > 1) add('<div class="row">' + pick('tuneCar', 'Car', cars.map((c) => [c, c]), sel.S.tuneCar) + '</div>');
    const car = sel.S.tuneCar;
    const isPlannerFirst = sel.S.plannerOnly && !hasSave;
    if (isPlannerFirst && !plannerSection(car))
      add('<p class="card">No recording of this car says how it was tuned, so there is no planner for it. Record it with BLACKBOX 5 or later, or load your save.</p>');
    const hs = runHistory(car),
      ms = hs.map(metrics);
    if (hs.length > 1) timeTrend(hs);
    add(
      withId('tune-records', h3(
        'Recordings',
        'Newest first, split into tune episodes when the tune changed inside one recording. Car data comes from the recorder by itself; older recordings may have none. Type a short note on what you tried.',
      )) +
        '<div class="row"><button data-act="csv-notebook">Save as CSV</button></div>',
    );
    let pb = Infinity;
    const rec = hs.map((x) => {
      const r = x.best.time < pb;
      pb = Math.min(pb, x.best.time);
      return r;
    });
    const cards: string[] = [];
    for (let i = hs.length - 1; i >= 0; i--) {
      const x = hs[i],
        r = x.r,
        prev = hs[i - 1],
        m = ms[i],
        old = prev && ms[i - 1],
        ch = prev ? tuneChanges(prev.r, r) : [],
        lch = prev ? labelChanges(prev.r, r) : [],
        facts = evidence(r),
        labels = labelsOf(r);
      const better: string[] = [],
        worse: string[] = [];
      const rows = m.map((metric: HistoryMetric, j) => {
        const { label: name, value: v, format: f, direction: dir, tolerance: min } = metric;
        const o = old ? old[j][1] : null,
          d = v != null && o != null ? v - o : null;
        let c_: TableCell = { t: '–', dim: true };
        if (d != null) {
          const big = Math.abs(d) >= min;
          c_ = {
            t:
              (d > 0 ? '+' : d < 0 ? '−' : '') +
              Math.abs(d).toFixed(2) +
              (big && dir ? (d * dir > 0 ? ' better' : ' worse') : big ? ' changed' : ' same'),
            color: big && dir ? (d * dir > 0 ? '#4cc38a' : '#e5604d') : null,
          };
          if (big && dir) (d * dir > 0 ? better : worse).push(name.replace(/ \(.*/, '').toLowerCase());
        }
        return { cells: [name, v == null ? '–' : f(v), o == null ? '–' : f(o), c_] };
      });
      const note = [r.notes, r.why].filter(Boolean).join(' · ');
      cards.push(
        '<div class="card tunecard"><div class="row" style="margin-top:0"><b>' +
          esc(r.name) +
          '</b><span class="pill">' +
          esc(tuneName(r)) +
          '</span><span class="dim">' +
          esc(dated(r)) +
          ' · ' +
          x.l.length +
          (circuit() ? ' lap' : ' run') +
          (x.l.length === 1 ? '' : 's') +
          '</span><span style="margin-left:auto">' +
          (rec[i] ? '<b class="best">best ' + fmtT(x.best.time) + (i ? ' ★ new best' : '') + '</b>' : 'best ' + fmtT(x.best.time)) +
          ' · typical ' +
          fmtT(x.typical) +
          '</span></div>' +
          (facts.length || labels.length
            ? sel.S.plannerOnly ? '' : dynoCard(r, prev?.r ?? null, x.base.id)
            : '<p class="dim">No optional car data in this recording (the recorder had no car-info for this car).</p>') +
          '<p><b>Changed:</b>' +
          (prev
            ? esc(
                ch.join('; ') ||
                  (evidence(prev.r).length && facts.length
                    ? 'nothing that the recorder or your typed values show'
                    : 'unknown: ' + (facts.length ? 'the one before' : 'this one') + ' has no car data from the recorder'),
              ) +
              (lch.length ? ' <span class="dim">Also different, not counted: ' + esc(lch.join('; ')) + '.</span>' : '')
            : ' first recording of this car here') +
          '</p>' +
          (prev
            ? '<p>' +
              (better.length ? '<span style="color:#4cc38a">Better: ' + esc(better.join(', ')) + '.</span> ' : '') +
              (worse.length ? '<span style="color:#e5604d">Worse: ' + esc(worse.join(', ')) + '.</span>' : '') +
              (!better.length && !worse.length ? '<span class="dim">No clear difference.</span>' : '') +
              (ch.length > 1 ? ' <span class="dim">Several things changed at once, so it is not certain which one did it.</span>' : '') +
              '</p>'
            : '') +
          '<input data-notes="' +
          r.id +
          '" value="' +
          esc(note) +
          '" placeholder="Short note: what you tried and how it felt" aria-label="Note" style="width:100%">' +
          '<details class="tunemore"><summary>Numbers against the one before</summary>' +
          (prev ? htmlTable({ cols: ['Measure', 'This', 'Before', 'Difference'], rows }) : '<p class="dim">Nothing before this one.</p>') +
          '</details>' +
          setupFields(r) +
          '</div>',
      );
    }
    if (cards.length <= 4) add(cards.join(''));
    else {
      add(cards.slice(0, 2).join(''));
      const n = cards.length - 2;
      add(
        fold('tune-' + sel.routeId, n + ' older recording' + (n === 1 ? '' : 's'), cards.slice(2), {
          count: 'newest first',
          cls: 'tunelist',
          find: 'Find a recording, tune or note',
        }),
      );
    }
    effectsSection(car);
    add(h3('Tunes tried', 'Every tune of this car on this route, fastest typical time first, with how it handled.') + htmlTable(setupHistory(car)));
    adviceSection(car);
    if (!hasSave) {
      if (!isPlannerFirst) plannerSection(car);
      saveInvitation();
    }
    perfSection();
  };
  return { view };
}
