// The presets: one click sets the app up for a job. The settings, the loaded
// recordings and the route selection travel in as `sel`, what the screen shows as
// `viewState` and the replay camera as `clockState`.
import type { Clock, Sel, View } from '../contracts';

type CreatePresetsDeps = {
  DEF: any;
  SETUP: any;
  setupKey: any;
  keep: any;
  render: any;
  refresh: any;
  showTab: any;
  toast: any;
  msg: any;
  /** the settings, the recordings and the route/car selection */
  sel: Sel;
  /** the map mode the preset switches */
  viewState: View;
  /** the replay camera the preset resets */
  clockState: Clock;
};
export function createPresets(deps: CreatePresetsDeps) {
  const { clockState, viewState, sel, DEF, SETUP, setupKey, keep, render, refresh, showTab, toast, msg } = deps;

  const PRESETS = {
    mine: {
      name: 'My own lap times',
      desc: 'Bests, newest run, how far off you are.',
      set: { circuit: 'auto', crop: true, charted: 3, section: 500, simple: false },
      tab: 'overview',
    },
    tune: {
      name: 'Testing tunes on one car',
      desc: 'Best and average of each tune, side by side.',
      set: { circuit: 'auto', crop: true, section: 250, simple: false },
      tab: 'groups',
      fill: 'setup',
    },
    cars: {
      name: 'Comparing cars on a track',
      desc: 'One group per car, best and average.',
      set: { circuit: 'auto', crop: true, section: 500, simple: false },
      tab: 'groups',
      fill: 'car',
      allCars: true,
    },
    circuit: {
      name: 'Circuit session',
      desc: 'Lap by lap times and sections.',
      set: { circuit: 'on', crop: true, charted: 4, section: 500 },
      tab: 'laps',
    },
    sprint: {
      name: 'Sprint / point to point',
      desc: 'Start to finish line, cropped.',
      set: { circuit: 'off', crop: true, charted: 5, section: 500 },
      tab: 'overview',
    },
    coach: {
      name: 'Improving my driving',
      desc: 'Newest against fastest, technique and corners.',
      set: { circuit: 'auto', crop: true, charted: 2, simple: false },
      tab: 'driving',
    },
    race: {
      name: 'Ghost race with friends',
      desc: 'Up to 8 on screen in the replay.',
      set: { circuit: 'auto', crop: true, charted: 7 },
      tab: 'replay',
      allCars: true,
    },
    engineer: {
      name: 'Every detail',
      desc: 'More laps charted, shorter sections, all channels.',
      set: { circuit: 'auto', crop: true, charted: 6, section: 200, simple: false },
      tab: 'charts',
    },
    simple: {
      name: 'Simple',
      desc: 'Just results, comparisons and replay.',
      set: { circuit: 'auto', crop: true, charted: 3, section: 500, simple: true },
      tab: 'overview',
    },
  };
  const PKEYS = ['circuit', 'crop', 'charted', 'section', 'simple'];
  const snapshot = () => Object.fromEntries(PKEYS.map((k) => [k, sel.S[k]]));
  const emptyGroups = () => [
    { id: 'g1', name: 'Tune A', keys: [] },
    { id: 'g2', name: 'Tune B', keys: [] },
  ];
  /* a hand-made change turns the preset back into "custom" */
  function custom() {
    const S = sel.S;
    S.preset = '';
    S.custom = snapshot();
    keep();
  }
  function applyPreset(k) {
    const S = sel.S;
    const p = PRESETS[k];
    if (!S.preset) S.custom = snapshot();
    /* every preset starts from the same base, so nothing carries over from the last one */
    Object.assign(
      S,
      p
        ? Object.fromEntries(PKEYS.map((q) => [q, DEF[q]]))
        : S.custom || Object.fromEntries(PKEYS.map((q) => [q, DEF[q]])),
      p ? p.set : {},
      { preset: p ? k : '' },
    );
    keep();
    if (!sel.ALL.length) return render();
    sel.carSel = 'all';
    viewState.mapMode = 'speed';
    clockState.follow = false;
    refresh(true);
    /* groups a preset made itself are replaced; groups you made are kept */
    if (p?.fill && (S.groupsAuto || !S.groups.some((g) => g.keys.length))) {
      S.groups = emptyGroups();
      autoFill(p.fill, true);
      S.groupsAuto = true;
      keep();
    }
    if (p) showTab(p.tab);
    else render();
    toast(p ? 'Preset: ' + p.name : 'Back to your own settings');
  }
  function autoFill(by, quiet) {
    if (sel.carSel !== 'all') {
      sel.carSel = 'all';
      refresh(true);
    }
    const map = new Map();
    for (const s of sel.VALID) {
      const k = by === 'car' ? s.car : by === 'file' ? s.run.id : s.car + '|' + setupKey(s.run);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(s);
    }
    if (map.size < 2) {
      if (!quiet)
        msg(
          by === 'setup'
            ? 'All recordings have the same setup. Type the setups on the Setups & notes tab first, or fill groups by recording.'
            : 'There is only one ' + (by === 'car' ? 'car' : 'recording') + ' on this route.',
        );
      return;
    }
    const S = sel.S;
    S.groups = [...map.values()].slice(0, 12).map((l, i) => {
      const set = SETUP.filter((k) => l[0].run.setup[k])
        .slice(0, 2)
        .map((k) => k + ' ' + l[0].run.setup[k])
        .join(', ');
      return {
        id: 'g' + Date.now() + i,
        name:
          by === 'car'
            ? l[0].car
            : by === 'file'
              ? l[0].run.name
              : 'Setup ' + (i + 1) + (set ? ' (' + set + ')' : ' (none entered)'),
        keys: l.map((s) => s.key),
      };
    });
    S.ga = S.groups[0].id;
    S.gb = S.groups[1].id;
    S.groupsAuto = true;
    keep();
    if (!quiet) render();
  }
  const handGroups = () => {
    sel.S.groupsAuto = false;
    keep();
  };

  return { PRESETS, PKEYS, snapshot, emptyGroups, custom, applyPreset, autoFill, handGroups };
}
