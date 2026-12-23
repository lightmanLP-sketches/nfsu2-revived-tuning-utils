// The busy indicator: the job line over the veil, and the painted() pause that
// lets the spinner reach the screen before heavy work starts. jobStop is
// reassigned by app.ts (the stop button and teardown), so it travels in the
// `view` struct.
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
};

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

  /* hand the thread back for a moment, so what is already on screen can paint */
  const breathe = () => new Promise<void>((ok) => setTimeout(ok, 0));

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
