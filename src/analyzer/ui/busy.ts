// The busy indicator: the job line over the veil, and the painted() pause that
// lets the spinner reach the screen before heavy work starts. jobStop is
// reassigned by app.ts (the stop button and teardown), so it travels in the
// `view` struct.
import { CooperativeWork } from '@nfsu2/common/async/CooperativeWork';
import type { Action, ElementLookup, HtmlBuilder, View } from '../contracts';

export interface JobOptions {
  block?: boolean;
  stop?: Action;
}

type CreateBusyDeps = {
  $: ElementLookup;
  /** the view state, for the jobStop the stop button clears */
  view: View;
  msg: (text: string) => void;
  /** the game runs in the same window: it gets more of each frame */
  besideGame: boolean;
};

/** ms of work per frame; the rest of the frame is the page's (and the game's) */
const SLICE_ALONE_MS = 11;
const SLICE_BESIDE_GAME_MS = 5;

export function createBusy(deps: CreateBusyDeps) {
  const { $, view: viewState, msg } = deps;

  /* ================= busy indicator ================= */
  function job(t: string, o: JobOptions = {}) {
    const el = $('job');
    el.hidden = !t;
    $('veil').hidden = !(t && o.block);
    viewState.jobStop = o.stop || null;
    if (!t) return;
    $('jobtext').textContent = t;
    $('jobstop').hidden = !o.stop;
  }
  /* let the spinner reach the screen before heavy work starts */
  const painted = () =>
    new Promise<void>((ok) => {
      let done = false;
      const go = () => {
        if (!done) {
          done = true;
          ok();
        }
      };
      requestAnimationFrame(() => requestAnimationFrame(go));
      setTimeout(go, 120);
    });

  /* long work asks this often; it only waits for the next frame once its share of this one is used up */
  const work = new CooperativeWork({ budgetMs: deps.besideGame ? SLICE_BESIDE_GAME_MS : SLICE_ALONE_MS });
  const breathe = () => work.checkpoint();

  /* run fn behind the spinner and the veil, and report whatever it throws */
  async function busy(text: string, fn: () => Promise<void> | void): Promise<void> {
    job(text, { block: true });
    await painted();
    try {
      await fn();
    } catch (e) {
      msg('That did not work: ' + ((e && e instanceof Error && e.message) || String(e)));
    }
    job('');
  }

  return { job, painted, breathe, busy };
}

// The two-column helper: the thing you control (side) is drawn first and stays in
// view. target is owned by app.ts because it is reassigned rather than mutated, so
// it travels in the `view` struct.
type CreateColumnsDeps = {
  add: HtmlBuilder;
  /** the view state, for the column target */
  view: View;
};

export function createColumns(deps: CreateColumnsDeps) {
  const { add, view: viewState } = deps;

  /* ================= two columns: the thing you control stays in view ================= */
  function split(main: () => void, side: () => void) {
    const wrap = add('<div class="split"><div class="col"></div><div class="side"></div></div>').firstChild as HTMLElement;
    try {
      viewState.target = wrap.children[1] as HTMLElement;
      side();
      viewState.target = wrap.children[0] as HTMLElement;
      main();
    } finally {
      viewState.target = null; // a throw must not send every later add() to one column
    }
  }

  return { split };
}
