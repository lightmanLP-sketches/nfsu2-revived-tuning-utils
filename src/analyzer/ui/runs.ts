// The run/record bookkeeping behind the delete and undo buttons: the two-step
// "arm" on a destructive button, the run lookup, and the delete/restore pair that
// has to put the groups, the route and the Claude answers back exactly as they
// were. ALL, S and routeId travel in the sel struct; the answers list stays owned
// by app.ts, so it comes in as an accessor pair.
import type { Sel } from '../contracts';
type CreateRunsDeps = {
  curRoute: any;
  store: any;
  keep: any;
  refresh: any;
  render: any;
  toast: any;
  getAnswers: any;
  setAnswers: any;
  saveRun: any;
  sel: Sel;
};
export function createRuns(deps: CreateRunsDeps) {
  const { sel, curRoute, store, keep, refresh, render, toast, getAnswers, setAnswers, saveRun } = deps;

  /* ---------- two-step confirm ---------- */
  const armed = (btn, label, fn) => {
    if (btn.dataset.armed) {
      fn();
      return;
    }
    const old = btn.textContent;
    btn.dataset.armed = 1;
    btn.textContent = label;
    setTimeout(() => {
      delete btn.dataset.armed;
      btn.textContent = old;
    }, 4000);
  };
  const run = (id) => sel.ALL.find((r) => r.id === id);
  async function removeRecording(id) {
    const r = run(id),
      groups = sel.S.groups.map((g) => ({ ...g, keys: [...g.keys] })),
      back = sel.routeId;
    sel.routeId = curRoute().runs.find((x) => x !== r)?.id ?? sel.routeId;
    sel.ALL = sel.ALL.filter((x) => x !== r);
    await store('readwrite', (s) => s.delete(r.id));
    for (const g of sel.S.groups) g.keys = g.keys.filter((k) => !k.startsWith(r.id + ':'));
    keep();
    refresh(true);
    render();
    toast('Deleted ' + r.name + '.', () => restoreRecordings([r], groups, back, getAnswers()));
  }
  async function restoreRecordings(list, groups, route, talk) {
    toast('Putting it back…');
    for (const r of list) {
      if (!sel.ALL.includes(r)) {
        sel.ALL.push(r);
        await saveRun(r);
      }
    }
    sel.ALL.sort((a, b) => (a.id < b.id ? -1 : 1));
    sel.S.groups = groups;
    setAnswers(talk);
    keep();
    sel.routeId = route;
    refresh(true);
    render();
    toast('Restored.');
  }

  return { armed, run, removeRecording, restoreRecordings };
}
