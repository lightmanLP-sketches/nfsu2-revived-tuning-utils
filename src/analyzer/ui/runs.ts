// The run/record bookkeeping behind the delete and undo buttons: the two-step
// "arm" on a destructive button, the run lookup, and the delete/restore pair that
// has to put the groups, the route and the Claude answers back exactly as they
// were. ALL, S and routeId travel in the sel struct; the answers list stays owned
// by app.ts, so it comes in as an accessor pair.
import { sourceText } from '@nfsu2/common/i18n/PageTranslator';
import type { Action, Sel } from '../contracts';
import type { RouteGroup, Run, StoredRun, TuneGroup } from '../model';
import type { RecordStore } from '@nfsu2/common/storage/RecordStore';

type StoredAnswer = { q: string; a: string };

type RunsDeps = {
  curRoute: () => RouteGroup;
  records: RecordStore<StoredRun>;
  keep: Action;
  refresh: (reset?: boolean) => void;
  render: Action;
  toast: (text: string, undo?: () => void) => void;
  getAnswers: () => StoredAnswer[];
  setAnswers: (answers: StoredAnswer[]) => void;
  saveRun: (run: Run) => Promise<unknown> | unknown;
  sel: Sel;
};

/** Owns the delete/undo interaction for recorded runs. */
export class RecordingRuns {
  constructor(private readonly deps: RunsDeps) {}

  /* ---------- two-step confirm ---------- */
  armed(btn: HTMLButtonElement, label: string, fn: () => void): void {
    if (btn.dataset.armed) {
      fn();
      return;
    }
    const old = sourceText(btn);
    btn.dataset.armed = '1';
    btn.textContent = label;
    setTimeout(() => {
      delete btn.dataset.armed;
      btn.textContent = old;
    }, 4000);
  }

  run(id: string): Run | undefined {
    return this.deps.sel.ALL.find((r) => r.id === id);
  }

  async removeRecording(id: string): Promise<void> {
    const { sel, curRoute, records, keep, refresh, render, toast, getAnswers } = this.deps;
    const r = this.run(id);
    const groups: TuneGroup[] = sel.S.groups.map((g) => ({ ...g, keys: [...g.keys] }));
    const back = sel.routeId;
    sel.routeId = curRoute().runs.find((x) => x !== r)?.id ?? sel.routeId;
    sel.ALL = sel.ALL.filter((x) => x !== r);
    await records.remove(r!.id);
    for (const g of sel.S.groups) g.keys = g.keys.filter((k) => !k.startsWith(r!.id + ':'));
    keep();
    refresh(true);
    render();
    toast('Deleted ' + r!.name + '.', () => this.restoreRecordings([r!], groups, back, getAnswers()));
  }

  async restoreRecordings(
    list: Run[],
    groups: TuneGroup[],
    route: string | null,
    talk: StoredAnswer[],
  ): Promise<void> {
    const { sel, keep, refresh, render, toast, setAnswers, saveRun } = this.deps;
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
}
