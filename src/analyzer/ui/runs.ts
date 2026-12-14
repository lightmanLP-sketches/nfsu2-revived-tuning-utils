// The run/record bookkeeping behind the delete and undo buttons: the two-step
// "arm" on a destructive button, the run lookup, and the delete/restore pair that
// has to put the groups, the route and the Claude answers back exactly as they
// were. ALL, S, routeId and the answers list stay owned by app.ts, so they come in
// as accessors.
type CreateRunsDeps = {
  getALL: any;
  setALL: any;
  getS: any;
  getRouteId: any;
  setRouteId: any;
  curRoute: any;
  store: any;
  keep: any;
  refresh: any;
  render: any;
  toast: any;
  getAnswers: any;
  setAnswers: any;
  saveRun: any;
};
export function createRuns(deps: CreateRunsDeps) {
  const {
    getALL,
    setALL,
    getS,
    getRouteId,
    setRouteId,
    curRoute,
    store,
    keep,
    refresh,
    render,
    toast,
    getAnswers,
    setAnswers,
    saveRun,
  } = deps;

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
  const run = (id) => getALL().find((r) => r.id === id);
  async function removeRecording(id) {
    const r = run(id),
      groups = getS().groups.map((g) => ({ ...g, keys: [...g.keys] })),
      back = getRouteId();
    setRouteId(curRoute().runs.find((x) => x !== r)?.id ?? getRouteId());
    setALL(getALL().filter((x) => x !== r));
    await store('readwrite', (s) => s.delete(r.id));
    for (const g of getS().groups) g.keys = g.keys.filter((k) => !k.startsWith(r.id + ':'));
    keep();
    refresh(true);
    render();
    toast('Deleted ' + r.name + '.', () => restoreRecordings([r], groups, back, getAnswers()));
  }
  async function restoreRecordings(list, groups, route, talk) {
    toast('Putting it back…');
    for (const r of list) {
      if (!getALL().includes(r)) {
        getALL().push(r);
        await saveRun(r);
      }
    }
    getALL().sort((a, b) => (a.id < b.id ? -1 : 1));
    getS().groups = groups;
    setAnswers(talk);
    keep();
    setRouteId(route);
    refresh(true);
    render();
    toast('Restored.');
  }

  return { armed, run, removeRecording, restoreRecordings };
}
