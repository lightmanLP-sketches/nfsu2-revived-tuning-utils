// Start & finish dialog: move the timed stretch to the metre and show the
// resulting time for every lap/run so it can be matched to the game's time.
// Works on untrimmed route segments; Apply writes r.trim on the route's runs.
import type { Action, ElementLookup, EscapeHtml, KmText, LabelText, NumberText, Sel, TimeText, UnitText } from '../contracts';
import type { RouteGroup, Run, Segment } from '../model';

type CropperDeps = {
  document?: Document;
  keep: Action;
  sel: Sel;
  $: ElementLookup;
  esc: EscapeHtml;
  routeSegs: (route: RouteGroup, crop: boolean, applyTrim?: boolean) => Segment[];
  curRoute: () => RouteGroup;
  saveRun: (run: Run) => Promise<unknown> | unknown;
  refresh: () => void;
  render: Action;
  toast: (text: string) => void;
  label: LabelText;
  km: KmText;
  circuit: () => boolean;
  unit: UnitText;
  num: NumberText;
  spd: import('../contracts').SpeedText;
};

/** Start/finish dialog controller: edits the timed stretch and applies r.trim. */
export class Cropper {
  constructor(private readonly deps: CropperDeps) {}

  open(): void {
    const { sel, $, esc, routeSegs, curRoute, saveRun, refresh, render, toast, label, km, circuit, unit, num } = this.deps;
  const fmt3 = (v: number | null | undefined): string => {
    if (v == null || !isFinite(v)) return '–';
    const value = Math.round(v * 1000) / 1000;
    const m = Math.floor(value / 60 + 1e-9);
    return m + ':' + (value - m * 60).toFixed(3).padStart(6, '0');
  };
  const readTime = (t: unknown): number | null => {
    const m = String(t).trim().replace(',', '.').match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/);
    return m ? (+m[1] || 0) * 60 + +m[2] : null;
  };
  const timeAt = (s: Segment, m: number): number => {
    if (m <= 0) return s.t[0] || 0;
    if (m >= s.d[s.n - 1]) return s.t[s.n - 1];
    let lo = 0, hi = s.n - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (s.d[mid] < m) lo = mid + 1; else hi = mid; }
    const p = Math.max(0, lo - 1), f = (m - s.d[p]) / ((s.d[lo] - s.d[p]) || 1);
    return s.t[p] + (s.t[lo] - s.t[p]) * Math.max(0, Math.min(1, f));
  };
  const spanTime = (s: Segment, from: number, to: number): number => {
    const whole = !to || to >= s.d[s.n - 1];
    return (whole ? s.t[s.n - 1] : timeAt(s, to)) - timeAt(s, from);
  };

    const g = curRoute();
    if (!g) return toast('Load a recording first.');
    const items = routeSegs(g, sel.S.crop, false).filter((s) => s.n > 2);
    if (!items.length) return toast('No laps or runs to trim.');
    const existing = g.runs.find((r) => r.trim)?.trim;
    const st = {
      key: items[0].key,
      from: existing?.from || 0,
      to: existing?.to || 0,
    };
    const dlg = $('cropper') as unknown as HTMLDialogElement;
    const body = $('cropbody');
    const item = (): Segment => items.find((s) => s.key === st.key) || items[0];
    const draw = () => {
      const s = item(), len = s.d[s.n - 1];
      const from = Math.max(0, Math.min(len - 5, st.from)), to = st.to > 0 ? Math.max(from + 5, Math.min(len, st.to)) : len;
      const t = spanTime(s, from, to);
      const fromEl = body.querySelector<HTMLInputElement>('#crfrom'), toEl = body.querySelector<HTMLInputElement>('#crto');
      if (fromEl) fromEl.value = km(from);
      if (toEl) toEl.value = km(to);
      const timeEl = body.querySelector('#crtime');
      if (timeEl) timeEl.textContent = fmt3(t);
      const wt = body.querySelector('#crwhole');
      if (wt) wt.textContent = (to >= len - 0.5 ? 'to the end' : 'to ' + km(to) + ' km');
      const sum = body.querySelector('#crsum');
      if (sum)
        sum.textContent =
          'Timed distance: ' + ((to - from) / 1000).toFixed(3) + ' km. Speed at start ' +
          num(timeAtSpeed(s, from), 0) + ' ' + unit() + ', at finish ' + num(timeAtSpeed(s, to), 0) + ' ' + unit() + '.';
      const all = body.querySelector('#crall');
      if (all)
        all.innerHTML =
          items.length < 2
            ? ''
            : '<details' + (items.length < 6 ? ' open' : '') + '><summary>Times of all ' + items.length + ' ' + (circuit() ? 'laps' : 'runs') + ' with these points</summary><div class="tw"><table><tr><th>' +
              (circuit() ? 'Lap' : 'Run') + '</th><th>Time</th></tr>' +
              items
                .map((q) => {
                  const qlen = q.d[q.n - 1];
                  const qt = spanTime(q, Math.min(from, qlen - 5), st.to > 0 ? Math.min(to, qlen) : qlen);
                  return '<tr data-item="' + esc(q.key) + '" style="cursor:pointer"><td>' + esc(label(q)) + '</td><td' + (q === s ? ' class="best"' : '') + '>' + fmt3(qt) + '</td></tr>';
                })
                .join('') +
              '</table></div></details>';
    };
    function timeAtSpeed(s: Segment, m: number): number {
      if (m <= 0) return s.kmh[0] ?? 0;
      if (m >= s.d[s.n - 1]) return s.kmh[s.n - 1] ?? 0;
      let lo = 0, hi = s.n - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (s.d[mid] < m) lo = mid + 1; else hi = mid; }
      const p = Math.max(0, lo - 1), f = (m - s.d[p]) / ((s.d[lo] - s.d[p]) || 1);
      return s.kmh[p] + (s.kmh[lo] - s.kmh[p]) * Math.max(0, Math.min(1, f));
    }
    body.innerHTML =
      '<p class="sub">Move From and Finish until the time matches what the game showed. Click Apply to set every lap or run of this route to the same points.</p>' +
      '<div class="card croptime"><div class="row"><label>From <input type="number" id="crfrom" step="0.001" min="0" style="width:96px"> km</label>' +
      '<label>to <input type="number" id="crto" step="0.001" min="0" style="width:96px"> km <span id="crwhole" class="dim"></span></label>' +
      '<span class="dim">Timed</span> <b class="bigtime" id="crtime"></b></div>' +
      '<div class="row"><label>Measured on <select id="critem">' +
      items.map((q) => '<option value="' + esc(q.key) + '"' + (q.key === st.key ? ' selected' : '') + '>' + esc(label(q)) + '</option>').join('') +
      '</select></label><label>Game showed <input type="text" id="crtarget" placeholder="1:23.45" style="width:96px"></label><button type="button" data-cr="match" title="Move the finish so the time is exactly this">Set finish to match</button></div>' +
      '<p id="crsum" class="dim"></p><div id="crall"></div>' +
      '<div class="row" style="justify-content:flex-end"><button type="button" data-cr="auto">Back to automatic</button><button type="button" data-cr="cancel">Cancel</button><button type="button" data-cr="ok" class="primary">Apply</button></div></div>';
    const readInputs = () => {
      const s0 = item(), len = s0.d[s0.n - 1];
      const fromEl = body.querySelector<HTMLInputElement>('#crfrom') as HTMLInputElement;
      const toEl = body.querySelector<HTMLInputElement>('#crto') as HTMLInputElement;
      const a = Math.max(0, Math.min(len - 5, +fromEl.value * 1000));
      let b = Math.max(0, Math.min(len, +toEl.value * 1000));
      if (toEl.value === '') b = len;
      st.from = a;
      st.to = b >= len - 0.5 ? 0 : b;
      draw();
    };
    body.onclick = (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('button,tr[data-item]');
      if (!t) return;
      const d = t.dataset;
      if (d.item) { st.key = d.item; (body.querySelector('#critem') as HTMLSelectElement).value = d.item; draw(); return; }
      if (d.cr === 'cancel') return dlg.close();
      if (d.cr === 'auto') {
        for (const r of g.runs) { r.trim = null; r.fin = null; saveRun(r); }
        dlg.close();
        refresh();
        render();
        return toast('Start and finish are back to automatic.');
      }
      if (d.cr === 'ok') {
        const s0 = item(), len = s0.d[s0.n - 1];
        const from = st.from, to = st.to;
        if (to > 0 && to - from < 20) { (body.querySelector('#crsum') as HTMLElement).textContent = 'Pick a start and a finish at least 20 m apart.'; return; }
        for (const r of g.runs) {
          r.trim = !from && (!to || to >= len - 0.5) ? null : { from: Math.round(from * 10) / 10, ...(to > 0 ? { to: Math.round(to * 10) / 10 } : {}) };
          saveRun(r);
        }
        dlg.close();
        refresh();
        render();
        return toast('Start and finish set.');
      }
      if (d.cr === 'match') {
        const target = readTime((body.querySelector('#crtarget') as HTMLInputElement).value);
        if (target == null) { (body.querySelector('#crsum') as HTMLElement).textContent = 'Type the time like 1:23.45 or 83.45.'; return; }
        const s0 = item(), len = s0.d[s0.n - 1], from = st.from;
        const lo = from + 20, hi = len;
        const tlo = spanTime(s0, from, lo), thi = spanTime(s0, from, hi);
        if (target < Math.min(tlo, thi) - 0.02 || target > Math.max(tlo, thi) + 0.02) {
          (body.querySelector('#crsum') as HTMLElement).textContent = 'That time cannot be reached by moving the finish on this ' + (circuit() ? 'lap' : 'run') + '.';
          return;
        }
        let a = lo, b = hi;
        for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (spanTime(s0, from, m) < target) a = m; else b = m; }
        st.to = Math.max(lo, Math.min(hi, Math.round(((a + b) / 2) * 100) / 100));
        draw();
      }
    };
    body.oninput = (e) => {
      e.stopPropagation();
      const target = e.target as HTMLInputElement;
      if (target.id === 'crfrom' || target.id === 'crto') readInputs();
    };
    body.onchange = (e) => {
      e.stopPropagation();
      const target = e.target as HTMLSelectElement;
      if (target.id === 'critem') { st.key = target.value; draw(); }
    };
    body.onkeydown = (e) => {
      const target = e.target as HTMLInputElement;
      if (e.key === 'Enter' && target.id === 'crtarget') { e.preventDefault(); (body.querySelector('[data-cr="match"]') as HTMLButtonElement).click(); }
    };
    dlg.showModal();
    draw();
  }
}
