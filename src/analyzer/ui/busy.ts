// The busy indicator: the job line over the veil, and the painted() pause that
// lets the spinner reach the screen before heavy work starts. jobStop is
// reassigned by app.ts (the stop button and teardown), so it comes in as accessors.
export function createBusy(deps: {
  $: (id: string) => any;
  getJobStop: () => any;
  setJobStop: (v: any) => void;
  msg: (text: string) => void;
}) {
  const { $, getJobStop, setJobStop, msg } = deps;

  /* ================= busy indicator ================= */
  function job(t: string, o: any = {}) {
    const el = $('job');
    el.hidden = !t;
    $('veil').hidden = !(t && o.block);
    setJobStop(o.stop || null);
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

  /* run fn behind the spinner and the veil, and report whatever it throws */
  async function busy(text, fn) {
    job(text, { block: true });
    await painted();
    try {
      await fn();
    } catch (e) {
      msg('That did not work: ' + ((e && e.message) || e));
    }
    job('');
  }

  return { job, painted, busy };
}

// The two-column helper: the thing you control (side) is drawn first and stays in
// view. target is owned by app.ts because it is reassigned rather than mutated, so
// it comes in as an accessor.
export function createColumns(deps: { add: (html: string) => any; setTarget: (v: any) => void }) {
  const { add, setTarget } = deps;

  /* ================= two columns: the thing you control stays in view ================= */
  function split(main: () => void, side: () => void) {
    const wrap = add('<div class="split"><div class="col"></div><div class="side"></div></div>').firstChild;
    setTarget(wrap.children[1]);
    side();
    setTarget(wrap.children[0]);
    main();
    setTarget(null);
  }

  return { split };
}
