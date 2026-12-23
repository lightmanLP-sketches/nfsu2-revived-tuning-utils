// Nitrous: when the bottle was open, for how long, and the table that lists the
// bursts. The route kind and the table helpers stay owned by app.ts, so they come
// in as deps and every exported signature is identical to the old closure-local
// functions.

import type { KmText, NumberText, SpeedText, StateFlag, TableModel, WatchButton } from '../contracts';
import type { NosBurst, Segment, TableCell } from '../model';

type CreateNitrousDeps = {
  circuit: StateFlag;
  who: (segment: Segment) => TableCell;
  lead: (text: string, watch: string) => TableCell;
  watchBtn: WatchButton;
  km: KmText;
  num: NumberText;
  spd: SpeedText;
};
export type NitrousTable = (list: Segment[], jumps?: boolean, slim?: boolean) => TableModel;

export function createNitrous(deps: CreateNitrousDeps) {
  const { circuit, who, lead, watchBtn, km, num, spd } = deps;

  function nosBursts(s: Segment): NosBurst[] {
    if (s.nb) return s.nb;
    const on = s.c.nitrous_on,
      out: NosBurst[] = [];
    if (!on) return (s.nb = out);
    for (let i = 0; i < s.n; i++) {
      if (!(on[i] > 0.5)) continue;
      const p = out[out.length - 1];
      if (p && s.t[i] - s.t[p.j] < 0.25) p.j = i;
      else out.push({ i, j: i });
    }
    const left = s.c.nitrous;
    return (s.nb = out
      .filter((b) => s.t[b.j] - s.t[b.i] > 0.05)
      .map((b) => ({
        ...b,
        dur: s.t[b.j] - s.t[b.i],
        used: left ? Math.max(0, left[Math.max(0, b.i - 2)] - left[b.j]) : null,
      })));
  }
  function nosTable(list: Segment[], jumps?: boolean, slim?: boolean): TableModel {
    const cols = [circuit() ? 'Lap' : 'Run', 'Burst', 'Starts at', 'For', 'Speed in', 'Speed out', 'Bottles used'];
    const rows: TableModel['rows'] = [];
    for (const s of list)
      nosBursts(s).forEach((b, n) => {
        const at_ = km(s.x[b.i]) + ' km';
        rows.push({
          cells: [
            who(s),
            String(n + 1),
            jumps ? lead(at_, watchBtn(s.key, '', s.x[b.i] - 60, s.x[b.j] + 60, 'Nitrous at ' + at_)) : at_,
            (b.dur ?? 0).toFixed(1) + ' s',
            num(spd(s.kmh[b.i]), 0),
            num(spd(s.kmh[b.j]), 0),
            b.used == null ? '–' : b.used.toFixed(2),
          ],
        });
      });
    if (!slim) return { cols, rows };
    const keep = [2, 3, 4, 5];
    return { cols: keep.map((i) => cols[i]), rows: rows.map((r) => ({ cells: keep.map((i) => r.cells[i]) })) };
  }

  return { nosBursts, nosTable };
}
