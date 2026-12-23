// View levels and group helpers. A level picks how many screens the analyzer
// shows (Simple, Detailed, Full or Custom); it never touches the recordings.
import type { Action, Sel, View } from '../contracts';
import type { Run, Segment, TuneGroup } from '../model';
import { LEVELS, levelTabs } from '../settings/levels';

export interface Preset {
  name: string;
  desc: string;
  tabs: string[] | null;
}

type CreatePresetsDeps = {
  tabs: import('../screens/nav').TabSpec[];
  tuneKey: (subject: Run | Segment) => string;
  tuneName: (subject: Run | Segment) => string;
  keep: Action;
  render: Action;
  refresh: (reset?: boolean) => void;
  showTab: (tab: string) => void;
  toast: (text: string) => void;
  msg: (text: string) => void;
  sel: Sel;
  viewState: View;
};
export function createPresets(deps: CreatePresetsDeps) {
  const { viewState, sel, tabs, tuneKey, tuneName, keep, render, refresh, showTab, toast, msg } = deps;
  const PRESETS = LEVELS;

  const emptyGroups = () => [
    { id: 'g1', name: 'Tune A', keys: [] },
    { id: 'g2', name: 'Tune B', keys: [] },
  ];

  function applyPreset(k: string) {
    const level = LEVELS[k];
    if (!level) return;
    const S = sel.S;
    if (k === 'custom' && !S.tabs) S.tabs = levelTabs(S, tabs).filter((t: string) => t !== 'settings');
    S.level = k;
    keep();
    if (!sel.ALL.length) return render();
    if (k === 'custom' && viewState.tab !== 'settings') showTab('settings');
    else render();
    toast(level.name + ' view. ' + level.desc);
  }
  function autoFill(by: string, quiet?: boolean): boolean {
    if (!quiet && sel.carSel !== 'all') {
      sel.carSel = 'all';
      refresh(true);
    }
    const map = new Map<string, Segment[]>();
    for (const s of sel.VALID) {
      const k = by === 'car' ? s.car : by === 'file' ? s.run.id : tuneKey(s);
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(s);
    }
    if (map.size < 2) {
      if (!quiet)
        msg(
          by === 'setup'
            ? 'Every recording here has the same tune as far as the car data and your typed values show. Try one group per recording, or type setup values on Tuning.'
            : 'There is only one ' + (by === 'car' ? 'car' : 'recording') + ' on this route.',
        );
      return false;
    }
    const multi = new Set(sel.VALID.map((s) => s.car)).size > 1;
    const ids: string[] = [];
    sel.S.groups = [...map]
      .slice(0, 12)
      .map(([k, l]): TuneGroup => {
        let id = 'a' + by + ':' + [...String(k)].reduce((h: number, c: string) => (h * 31 + c.charCodeAt(0)) | 0, 7).toString(36);
        while (ids.includes(id)) id += 'x';
        ids.push(id);
        return {
          id,
          name:
            by === 'car'
              ? l[0].car
              : by === 'file'
                ? l[0].run.name
                : (multi ? l[0].car + ' · ' : '') + String(tuneName(l[0])).replace(/^t/, 'T'),
          keys: l.map((s) => s.key),
        };
      });
    if (!sel.S.groups.some((g) => g.id === sel.S.ga)) sel.S.ga = sel.S.groups[0].id;
    if (!sel.S.groups.some((g) => g.id === sel.S.gb) || sel.S.gb === sel.S.ga)
      sel.S.gb = sel.S.groups.find((g) => g.id !== sel.S.ga)?.id ?? null;
    sel.S.groupsAuto = by;
    keep();
    if (!quiet) render();
    return true;
  }
  const handGroups = () => {
    sel.S.groupsAuto = false;
    keep();
  };

  return { PRESETS, emptyGroups, applyPreset, autoFill, handGroups };
}
