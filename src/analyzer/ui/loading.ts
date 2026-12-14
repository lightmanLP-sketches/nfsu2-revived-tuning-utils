// Taking files in: sorting them by their stamp, unpacking backups, parsing each
// take into a run and then working out laps and routes for the whole library.
// State that only this flow owns (the group awaited by the next load) lives here;
// everything it touches in the app comes in through the deps below.
export function createLoading(deps: {
  torn: () => boolean;
  getALL: () => any[];
  getSEGS: () => any[];
  getS: () => any;
  setRouteId: (v: any) => void;
  setCarSel: (v: any) => void;
  makeRun: (rec: any) => any;
  saveRun: (r: any) => any;
  job: (t: string, o?: any) => void;
  painted: () => Promise<void>;
  unzipText: (f: any) => Promise<string>;
  fromBackup: (txt: string) => any[];
  refresh: (reset?: boolean) => void;
  render: () => void;
  msg: (t: string) => void;
  keep: () => void;
}) {
  const { torn, getALL, getSEGS, getS, setRouteId, setCarSel, makeRun, saveRun, job, painted, unzipText, fromBackup, refresh, render, msg, keep } =
    deps;
  let pendingGroup = null;
  async function load(files) {
    const errors = [],
      added = [],
      touched = [];
    const group = pendingGroup;
    pendingGroup = null;
    const when = (f) => f.name.match(/\d{4}-\d\d-\d\d_[\d-]+/)?.[0] || '0 ' + f.name;
    files = [...files].sort((a, b) => when(a).localeCompare(when(b)));
    // torn is set by teardown when the host removes this analyzer. Any await
    // below can straddle that, so each one checks before doing more work: a
    // closed View must not keep parsing a take or drawing a screen behind the game.
    const take = async (rec) => {
      if (torn()) return false;
      const dup = getALL().find((r) => r.text === rec.text);
      if (dup) {
        touched.push(dup);
        return false;
      }
      const r = makeRun(rec);
      if (torn()) return false;
      while (getALL().some((q) => q.id === r.id)) r.id += 'b';
      getALL().push(r);
      added.push(r);
      touched.push(r);
      await saveRun(r);
      return true;
    };
    let n = 0;
    for (const f of files) {
      if (torn()) return;
      job('Loading ' + ++n + ' of ' + files.length + '…', { block: true });
      await painted();
      if (torn()) return;
      try {
        const txt = /\.zip$/i.test(f.name) ? await unzipText(f) : await f.text();
        if (torn()) return;
        if (/\.(json|zip)$/i.test(f.name)) {
          for (const rec of fromBackup(txt)) {
            if (torn()) return;
            await take(rec);
          }
          continue;
        }
        const st = f.name.match(/(\d{4})-(\d\d)-(\d\d)_(\d\d)-(\d\d)/),
          plain = f.name.replace(/\.csv$/i, '').replace(/^[0-9a-f]{8}-/, '');
        if (
          !(await take({
            id: Date.now() + '-' + String(n).padStart(3, '0'),
            name: st ? st[3] + '/' + st[2] + ' ' + st[4] + ':' + st[5] : plain,
            text: txt,
          })) &&
          !group
        )
          errors.push(f.name + ' is already loaded');
      } catch (e) {
        errors.push(e.message);
      }
    }
    if (torn()) return;
    getALL().sort((a, b) => (a.id < b.id ? -1 : 1));
    if (touched.length) {
      if (!group) {
        setRouteId(null);
        setCarSel('all');
      } else setCarSel('all');
      refresh(true);
      if (group) {
        const ids = new Set(touched.map((r) => r.id));
        if (!getSEGS().some((s) => ids.has(s.run.id))) {
          setRouteId(null);
          refresh(true);
        }
        const G = getS().groups.find((x) => x.id === group),
          keys = getSEGS()
            .filter((s) => ids.has(s.run.id) && s.complete)
            .map((s) => s.key);
        if (G) {
          G.keys = [...new Set([...G.keys, ...keys])];
          keep();
          if (!keys.length) errors.push('Those files have no complete lap or run on this route');
        }
      }
      const short = touched.filter((r) => r.d[r.n - 1] < 200);
      if (short.length) errors.push(short.map((r) => r.name).join(', ') + ': under 200 m, too short to analyze');
    }
    job('Working out laps and routes…', { block: true });
    await painted();
    if (torn()) {
      job('');
      return;
    }
    try {
      render();
    } finally {
      job('');
    }
    if (errors.length) msg(errors.join('. '));
    else if (added.length) msg('Added ' + added.length + ' recording' + (added.length > 1 ? 's' : '') + '.');
  }

  return { load, getPendingGroup: () => pendingGroup, setPendingGroup: (v) => (pendingGroup = v) };
}
