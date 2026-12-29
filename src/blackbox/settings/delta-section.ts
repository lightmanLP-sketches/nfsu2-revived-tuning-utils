// The Delta times section of the live overlay menu: target selection, best-lap CSV
// offer, saving, and saved delta times grouped by race and car. Lists stay folded
// to one line until opened.
import { dialogs } from '@nfsu2/common/i18n/dialogs';
import type { MenuClassNames, SettingsContext, DeltaApi } from './contracts';
import { escapeHtml, lapClock, sizeText, count, when, say, pickJson } from './util';

const OLD_FREE_ROAM = 'Free-roam runs (no longer used)';
const byName = (a: string, b: string): number => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
type SelectBuilder = (name: string, options: Array<[string, string]>, value: string) => string;

interface LapEntry {
  id: string;
  name: string;
  route: string;
  race: string | null;
  lap: boolean;
  named: boolean;
  title: string;
  run: string;
  ss: boolean;
  /** the game said the lap was not clean */
  inv?: boolean;
  car: string;
  model: string;
  time: number | null;
  when: number | null;
  bytes: number;
}

interface CarGroup {
  key: string;
  model: string;
  best: LapEntry | null;
  bests: LapEntry[];
  bestLaps: Array<LapEntry | null>;
  bestLap: LapEntry | null;
  laps: LapEntry[];
  bytes: number;
}

interface RaceGroup {
  key: string;
  old: boolean;
  cars: CarGroup[] | Map<string, CarGroup>;
  runs: LapEntry[];
  bytes: number;
  when: number;
  laps: number;
}

/** Groups saved laps into race -> car -> laps (fastest first), old runs last. */
export function racesOf(all: LapEntry[]): RaceGroup[] {
  const races = new Map<string, RaceGroup>();
  all.forEach((record) => {
    const key = record.named ? OLD_FREE_ROAM : record.route;
    if (!races.has(key)) {
      races.set(key, { key, old: record.named, cars: new Map(), runs: [], bytes: 0, when: 0, laps: 0 });
    }
    const race = races.get(key)!;
    race.bytes += record.bytes;
    race.when = Math.max(race.when, record.when || 0);
    if (record.named) { race.runs.push(record); return; }
    const carKey = String(record.car);
    const cars = race.cars as Map<string, CarGroup>;
    if (!cars.has(carKey)) {
      cars.set(carKey, { key: carKey, model: '', best: null, bests: [], bestLaps: [], bestLap: null, laps: [], bytes: 0 });
    }
    const car = cars.get(carKey)!;
    car.bytes += record.bytes;
    if (!car.model && record.model) car.model = record.model;
    if (record.lap) { car.laps.push(record); race.laps++; } else car.bests.push(record);
  });
  const result = [...races.values()];
  result.forEach((race) => {
    const cars = [...(race.cars as Map<string, CarGroup>).values()]
      .sort((a, b) => byName(a.model || '~', b.model || '~'));
    race.cars = cars;
    cars.forEach((car) => {
      car.laps.sort((a, b) => Number(Boolean(a.inv)) - Number(Boolean(b.inv)) || (a.time || 0) - (b.time || 0));
      car.bests.sort((a, b) => (a.ss ? 1 : 0) - (b.ss ? 1 : 0));
      car.best = car.bests[0] || null;
      const lapOf = (best: LapEntry): LapEntry | null => car.laps.find((lap) =>
        (best.run && lap.run === best.run)
        || (!best.run && lap.time === best.time && Math.abs((lap.when || 0) - (best.when || 0)) < 5000)) || null;
      car.bestLaps = car.bests.map(lapOf);
      car.bestLap = car.bestLaps[0] || null;
    });
  });
  return result.sort((a, b) => Number(a.old) - Number(b.old) || byName(a.key, b.key));
}

const carName = (car: CarGroup): string => car.model || (car.key && car.key !== 'undefined' ? 'car ' + car.key : 'Car');

export class DeltaSection {
  private readonly folds = { pick: false, saved: false };
  private readonly openGroups = new Set<string>();
  private filterText = '';

  constructor(private readonly ctx: SettingsContext) {}

  private get store() { return this.ctx.store; }

  private delta(): DeltaApi | null {
    return this.ctx.delta();
  }

  private filterBox(count: number): string {
    return count > 6
      ? `<input type="text" class="bxc-filter" data-filter placeholder="Find a race…" value="${escapeHtml(this.filterText)}" spellcheck="false">`
      : '';
  }

  html(classes: MenuClassNames, select: SelectBuilder): string {
    const persistent = __TARGET__ !== 'widget';
    const keptText = persistent
      ? 'every lap is kept until you delete it'
      : 'the 10 newest laps of each car are kept for this session only';
    const { store } = this;
    return `<details class="${classes.sec} bxc-delta" data-page="delta"><summary class="${classes.sum}">Delta times</summary>
        <label class="${classes.line}"><input type="checkbox" data-cc="dEnabled"> Enable delta times</label>
        <div class="${classes.note}">Off stops all delta timing and recording: races, free roam, sector flashes and the braking point; live overlays hide the delta. Saved delta times are left untouched and come back when you turn it on again.</div>
        <div class="${classes.note} bxc-races"><b>In races</b> every lap is timed by itself, nothing to press. Each race keeps its laps by car: your fastest lap with each car is your <b>best</b> (a faster lap replaces it at once), with a best of its own for laps from a standing start, and ${keptText}, to race your newest or one you pick. The delta shows how far ahead (−) or behind (+) of that lap you are as you drive; the braking point (corner guide) follows that same lap. A lap much shorter than your other laps there (a lobby left or ended early) is not counted. With <b>Save delta times</b> on, all of this is still there after a restart.</div>
        <label class="${classes.line}">Race against ${select('dTarget', [['best', 'Your best lap'], ['ideal', 'Your ideal lap'], ['newest', 'Your newest lap'], ['pick', 'A lap you pick']], store.dTarget)}</label>
        <div class="${classes.note}" data-cv="dtnote"></div>
        <div class="bxc-fold" data-cv="pickfold"></div>
        <label class="${classes.line}"><input type="checkbox" data-cc="dRoam"> Delta in free roam too</label>
        <div class="${classes.note}"><b>In free roam</b> the streets of Bayview, Olympic City, Rockport and Palmont are cut into stretches by fixed gates, the same for everyone. Each stretch is timed by itself and raced against your best drive over it with this car (or your newest, when you race against your newest lap). The delta is the total since you set off; it starts at the first gate you pass and is over when you stop for more than 3 seconds.</div>
        <label class="${classes.line}"><input type="checkbox" data-cc="dRoamLaps"> Laps and canyon runs in free roam</label>
        <div class="${classes.note}"><b>Laps:</b> drive any loop in one of the cities and come back to where you were: that was a lap. It is saved in the list below with the races, named after its place, length and direction, and from then on the delta (and the braking point) races it like a race lap, for as long as you stay on that loop. The other way round is a loop of its own. Stopping for more than 3 seconds, a reset or turning back ends it. <b>Canyons</b> are timed from end to end: from moving off at either end, or from the line if you come to it at speed. Uphill and downhill keep their own bests, and so do standing and rolling starts.</div>
        <label class="${classes.line}"><input type="checkbox" data-cc="secFlash"> Flash the game's sector times</label>
        <div class="${classes.note}">At each of the game's three sector lines the delta shows that split for a few seconds: its time and how far it is from your best of that sector this session (purple a new best, green quicker, amber slower). The pips at its top left show this lap's sectors so far. The last sector ends at the finish line, so its split shows together with the lap time.</div>
        <label class="${classes.line}"><input type="checkbox" data-cc="bestCsv"> Offer a new best lap to save</label>
        <label class="${classes.line}">Save best laps as ${select('bestFormat', [['auto', 'Same as recordings'], ['csv', 'CSV'], ['zip', 'Compressed (ZIP + Parquet)'], ['jsonl', 'JSONL']], store.bestFormat || 'auto')}</label>
        <label class="${classes.line}"><input type="checkbox" data-cc="bestAuto"> Save each new best lap by itself</label>
        <div class="${classes.note}">A small row on the recorder (★ New best · Save · View · ✕) waits until you get to it, without a pop-up over the race. With <b>Save … by itself</b> on, the lap goes to your downloads as soon as it is ready and the row just says so. The file is written in the recording format chosen under Save as, unless a separate best-lap format is chosen here. <b>Not a real lap</b> on that row deletes it from your delta times (for a best that came from a glitch).</div>
        <div class="${classes.sub}">Saving</div>
        <label class="${classes.line}"><input type="checkbox" data-cc="dSave"> Save delta times (keep them after a restart)</label>
        <div class="${classes.note}" data-cv="dsnote"></div>
        <div class="${classes.sub}">Saved delta times</div>
        <div class="bxc-fold" data-cv="savedfold"></div>
        <div class="${classes.row} bxc-row"><button type="button" data-ca="dbackup" title="Save every best, lap and free roam time to a file of their own (only the delta times)">Back up delta times</button><button type="button" data-ca="drestore" title="Bring delta times back from such a file">Restore delta times</button></div>
        <div class="${classes.note}"><b>Back up</b> saves your delta times, and nothing else, to a file. <b>Restore</b> brings them back from it, here or on another computer, after a mistake or a reinstall: laps you do not have are added, and a best only where you have none of that kind or it is faster than yours; nothing is deleted.</div>
        <label class="${classes.line}"><input type="checkbox" data-cc="sizeCheck"> Check their size once a day (asks above 500 MB)</label></details>`;
  }

  private applyFilter(element: HTMLElement): void {
    const text = this.filterText.trim().toLowerCase();
    element.querySelectorAll<HTMLElement>('[data-race]').forEach((group) => {
      group.hidden = Boolean(text) && !(group.dataset.race || '').toLowerCase().includes(text);
    });
  }

  private lapRow(record: LapEntry, car: CarGroup, pick: boolean): string {
    const star = car.bestLaps.includes(record) ? '★ ' : '';
    const standing = record.ss
      ? ' <em class="bxc-ss" title="Standing start: timed from a standstill at the start of the race, so it is slower than a flying lap (one begun at speed over the line)">standing start</em>'
      : '';
    const unclean = record.inv
      ? ' <em class="bxc-ss bxc-inv" title="Not a clean lap: the game reported a reset, a tow or autopilot on the way. It is kept in the list but is never a best and never raced against.">not clean</em>'
      : '';
    const subtitle = escapeHtml(record.title || when(record.when));
    if (pick && record.inv) {
      return `<button type="button" disabled title="Not a clean lap: it cannot be raced against">${lapClock(record.time)}${unclean}<i>${subtitle}</i></button>`;
    }
    if (pick) {
      return `<button type="button" data-pick="${escapeHtml(record.id)}"${record.id === this.store.dPick ? ' class="on"' : ''} title="Race against this lap">${star}${lapClock(record.time)}${standing}<i>${subtitle}</i></button>`;
    }
    return `<div class="bxc-run bxc-lap"><span title="${record.title ? escapeHtml(record.title) + ' · ' : ''}${escapeHtml(when(record.when))}">${star}${lapClock(record.time)}${standing}${unclean}${record.title ? ` <b>${escapeHtml(record.title)}</b>` : ''}<i>${record.title ? escapeHtml(when(record.when)) : ''}${record.id === this.store.dPick ? (record.title ? ' · ' : '') + 'picked' : ''}</i></span><button type="button" data-ren="${escapeHtml(record.id)}" title="Name this lap (to tell tunes apart)">✎</button><button type="button" data-dell="${escapeHtml(record.id)}" title="Delete this lap${star ? ' (your best: the next fastest lap becomes the best)' : ''}">×</button></div>`;
  }

  private bestOnly(car: CarGroup, pick: boolean): string {
    return car.bests.map((best, index) => car.bestLaps[index] ? '' : (pick
      ? `<button type="button" data-pick="${escapeHtml(best.id)}"${best.id === this.store.dPick ? ' class="on"' : ''}>★ ${best.ss ? 'standing best' : 'best'} ${lapClock(best.time)}<i>${escapeHtml(when(best.when))}</i></button>`
      : `<div class="bxc-run bxc-lap"><span>★ ${best.ss ? 'standing best' : 'best'} ${lapClock(best.time)}<i>only the best was kept</i></span><button type="button" data-dell="${escapeHtml(best.id)}" title="Delete this best (the fastest lap left of its kind becomes the best)">×</button></div>`)).join('');
  }

  private raceTree(races: RaceGroup[], pick: boolean, picked: LapEntry | null): string {
    return races.map((race) => {
      if (race.old) {
        return pick ? '' : `<div class="bxc-run" data-race="${escapeHtml(race.key)}"><span>${escapeHtml(race.key)}<i>${count(race.runs.length, 'run', 'runs')} · not raced any more · ${sizeText(race.bytes)}</i></span><button type="button" data-delg="${escapeHtml(race.key)}" title="Delete these runs">×</button></div>`;
      }
      const prefix = pick ? 'p:' : 's:';
      const cars = race.cars as CarGroup[];
      const holdsPick = Boolean(picked && cars.some((car) => car.laps.includes(picked) || car.bests.includes(picked)));
      const fastest = cars.map((car) => car.best).filter(Boolean).sort((a, b) => (a!.time || 0) - (b!.time || 0))[0];
      const heading = `${escapeHtml(race.key)}<i>${count(cars.length, 'car', 'cars')} · ${count(race.laps, 'lap', 'laps')}${fastest ? ' · best ' + lapClock(fastest.time) : ''}${pick ? '' : ' · ' + sizeText(race.bytes)}</i>`;
      const carRows = cars.map((car) => {
        const key = prefix + race.key + '\u0001' + car.key;
        const open = this.openGroups.has(key) || (pick && Boolean(picked) && (car.laps.includes(picked) || car.bests.includes(picked)));
        return `<details class="bxc-grp bxc-car" data-g="${escapeHtml(key)}"${open ? ' open' : ''}><summary>${escapeHtml(carName(car))}<i>${car.best ? 'best ' + lapClock(car.best.time) + ' · ' : ''}${count(car.laps.length, 'lap', 'laps')}</i></summary>${this.bestOnly(car, pick)}${car.laps.map((lap) => this.lapRow(lap, car, pick)).join('')}</details>`;
      }).join('');
      const deleteRace = pick ? '' : `<button type="button" class="bxc-delrace" data-delg="${escapeHtml(race.key)}" title="Forget this race: every car's best and laps">Delete race</button>`;
      return `<details class="bxc-grp bxc-race" data-race="${escapeHtml(race.key)}" data-g="${escapeHtml(prefix + race.key)}"${this.openGroups.has(prefix + race.key) || (pick && holdsPick) ? ' open' : ''}><summary>${heading}</summary>${carRows}${deleteRace}</details>`;
    }).join('');
  }

  refresh(element: HTMLElement, query: (name: string) => HTMLElement | null): void {
    if (!query('dtnote')) return;
    const active = document.activeElement as HTMLInputElement | null;
    const typing = active && active.matches && active.matches('[data-filter]') && element.contains(active)
      ? { view: active.closest<HTMLElement>('[data-cv]')!.dataset.cv, at: active.selectionStart }
      : null;
    const delta = this.delta();
    const all = (delta ? delta.list() : []) as LapEntry[];
    const races = racesOf(all);
    const real = races.filter((race) => !race.old);
    const lapCount = all.filter((record) => record.lap).length;
    const { store } = this;
    const formatSelect = element.querySelector<HTMLSelectElement>('[data-cc="bestFormat"]');
    if (formatSelect) formatSelect.value = String(store.bestFormat || 'auto');
    query('dtnote')!.textContent = store.dTarget === 'newest'
      ? 'Each lap is raced against the lap you drove just before it (same car and race).'
      : store.dTarget === 'pick'
        ? 'In the race and car it belongs to, the lap you pick is the one to beat; anywhere else your best is used.'
        : store.dTarget === 'ideal'
          ? 'Each lap is raced against your ideal lap: your fastest stretch of each part of the track with this car (about 150 m each), from all your laps there, stitched together. It is made again whenever a lap is kept.'
          : 'Each lap is raced against your fastest lap with this car in this race, of the same kind: the first lap of a race (from a standing start) against your standing-start best, flying laps against your flying best.';

    const pickFold = query('pickfold')!;
    pickFold.hidden = store.dTarget !== 'pick';
    if (!pickFold.hidden) {
      const picked = all.find((record) => record.id === store.dPick) || null;
      const heading = picked
        ? `Picked: ${escapeHtml(picked.route)} · ${picked.lap ? '' : '★ '}${lapClock(picked.time)}${picked.model ? ' · ' + escapeHtml(picked.model) : ''}`
        : 'Pick a lap';
      pickFold.innerHTML = `<button type="button" class="bxc-foldbtn${this.folds.pick ? ' open' : ''}" data-fold="pick" title="${count(real.length, 'race', 'races')}, ${count(lapCount, 'lap', 'laps')} to pick from">${heading}<i>${real.length ? count(real.length, 'race', 'races') : ''}</i></button>`
        + (!this.folds.pick ? '' : `<div class="bxc-list">${this.filterBox(real.length)}${real.length ? this.raceTree(real, true, picked) : '<div class="bxc-empty">No race laps kept yet. Drive a lap in a race first.</div>'}</div>`);
    }

    const persistent = __TARGET__ !== 'widget';
    query('dsnote')!.textContent = store.dSave !== false
      ? (persistent ? 'Your bests and laps are kept and are there after a restart.' : 'Your bests and your 10 newest laps per car and race last for this session only.')
      : 'Off: delta times last for this session only and are gone after a restart. Nothing is written. Times saved earlier are left untouched and come back if you turn saving on again.';

    const savedFold = query('savedfold')!;
    const bytes = all.reduce((total, record) => total + record.bytes, 0);
    const roam = delta?.roam() ?? { stretches: 0, cars: 0, bytes: 0 };
    const roamRow = roam.stretches
      ? `<div class="bxc-run"><span>Free roam streets<i>${count(roam.stretches, 'stretch', 'stretches')} · ${count(roam.cars, 'car', 'cars')} · ${sizeText(roam.bytes)}</i></span><button type="button" data-ca="clearroam" title="Forget every free roam time">×</button></div>`
      : '';
    savedFold.innerHTML = roamRow + (!all.length ? (roamRow ? '' : '<div class="bxc-empty">Nothing saved yet.</div>')
      : `<button type="button" class="bxc-foldbtn${this.folds.saved ? ' open' : ''}" data-fold="saved">${real.length || !races.some((race) => race.old) ? count(real.length, 'race', 'races') + ' · ' + count(lapCount, 'lap', 'laps') : count(all.length, 'old free-roam run', 'old free-roam runs')}<i>${sizeText(bytes)}</i></button>`
        + (!this.folds.saved ? '' : `<div class="bxc-list">${this.filterBox(races.length)}${this.raceTree(races, false, null)}</div>
          <div class="bxc-row"><button type="button" data-ca="keep10" title="In every race, each car keeps its 10 fastest laps; the rest are deleted"${lapCount ? '' : ' disabled'}>Keep 10 fastest</button><button type="button" data-ca="clear" title="Forget every saved best and lap">Clear all</button></div>
          <div class="bxl-note bxc-note"><b>Keep 10 fastest</b> deletes every lap but the 10 fastest of each car in each race; your best stays, and so do laps you named (✎) and the lap you picked. <b>Clear all</b> deletes every saved delta time, bests and free roam included: each race is learned again from your next lap. A lap marked <b>standing start</b> was timed from a standstill (the start of a race) and is slower than a flying lap. ✎ names a lap (to tell tunes apart); × deletes one lap (if it was your best, the next fastest becomes the best). Recordings and CSV files are never touched.</div>`));
    if (this.filterText) this.applyFilter(element);
    if (typing && typing.view) {
      const box = query(typing.view)?.querySelector<HTMLInputElement>('[data-filter]');
      if (box) {
        box.focus();
        try { box.setSelectionRange(typing.at, typing.at); } catch (_) { /* fine */ }
      }
    }
  }

  /** Typing in the find box: every open copy filters alike. */
  filter(target: EventTarget | null, source: HTMLElement): boolean {
    const input = target as HTMLInputElement;
    if (!input || !input.matches || !input.matches('[data-filter]')) return false;
    this.filterText = input.value;
    this.ctx.mounts.forEach((mount) => {
      if (mount.el !== source) {
        const field = mount.el.querySelector<HTMLInputElement>('[data-filter]');
        if (field) field.value = this.filterText;
      }
      this.applyFilter(mount.el);
    });
    return true;
  }

  toggle(group: HTMLDetailsElement | null): boolean {
    if (!group || !group.dataset.g) return false;
    if (group.open) this.openGroups.add(group.dataset.g);
    else this.openGroups.delete(group.dataset.g);
    return true;
  }

  input(control: HTMLInputElement | HTMLSelectElement): string {
    const name = control.dataset.cc;
    if (name === 'bestFormat') {
      this.store.bestFormat = ['csv', 'zip', 'jsonl'].includes(control.value) ? control.value : 'auto';
      return 'changed';
    }
    if (name === 'dTarget') {
      this.store.dTarget = control.value;
      this.delta()?.setTarget(this.store.dTarget, this.store.dPick);
      return 'changed';
    }
    if (name === 'dEnabled') {
      this.store.dEnabled = (control as HTMLInputElement).checked;
      this.delta()?.setEnabled(this.store.dEnabled);
      return 'changed';
    }
    if (name === 'dRoam') {
      this.store.dRoam = (control as HTMLInputElement).checked;
      this.delta()?.setRoam(this.store.dRoam);
      return 'changed';
    }
    if (name === 'dRoamLaps') {
      this.store.dRoamLaps = (control as HTMLInputElement).checked;
      this.delta()?.setRoamLaps(this.store.dRoamLaps);
      return 'changed';
    }
    if (name === 'dSave') {
      const checkbox = control as HTMLInputElement;
      if (!checkbox.checked && !dialogs.confirm('Turn off saving? From now on delta times last for this session only and are gone after a restart. Times saved earlier stay untouched.')) {
        checkbox.checked = true;
        return 'done';
      }
      this.store.dSave = checkbox.checked;
      this.delta()?.setSave(this.store.dSave);
      return 'changed';
    }
    return '';
  }

  click(button: HTMLButtonElement): string {
    const delta = this.delta();
    const { store } = this;
    if (button.dataset.fold === 'pick' || button.dataset.fold === 'saved') {
      const key = button.dataset.fold;
      if (key === 'pick' || key === 'saved') this.folds[key] = !this.folds[key];
      if (!this.folds.pick && !this.folds.saved) this.filterText = '';
      return 'changed';
    }
    if (button.dataset.pick) {
      store.dPick = button.dataset.pick;
      store.dTarget = 'pick';
      this.folds.pick = false;
      delta?.setTarget('pick', store.dPick);
      return 'changed';
    }
    if (button.dataset.ren) {
      const record = delta && delta.list().find((item) => item.id === button.dataset.ren);
      if (!record) return 'done';
      const name = dialogs.prompt(`A name for this lap (${lapClock(record.time)}${record.model ? ', ' + record.model : ''}); empty takes the name away:`, record.title || '');
      if (name === null) return 'done';
      delta!.rename(record.id, name);
      return 'changed';
    }
    if (button.dataset.dell) {
      const record = delta && delta.list().find((item) => item.id === button.dataset.dell);
      if (!record) return 'done';
      if (!dialogs.confirm(`Delete the lap ${lapClock(record.time)}${record.title ? ' "' + record.title + '"' : ''} (${record.route}${record.model ? ', ' + record.model : ''})?`)) return 'done';
      delta!.remove(record.id);
      if (store.dPick === record.id) { store.dPick = ''; delta!.setTarget(store.dTarget, ''); }
      return 'changed';
    }
    if (button.dataset.delg) {
      const race = delta && racesOf(delta.list()).find((group) => group.key === button.dataset.delg);
      if (!race) return 'done';
      const ids = race.old
        ? race.runs.map((run) => run.id)
        : (race.cars as CarGroup[]).flatMap((car) => [...car.bests, ...car.laps]).map((record) => record.id);
      const question = race.old
        ? `Delete ${count(race.runs.length, 'saved free-roam run', 'saved free-roam runs')}? They are not used any more.`
        : `Forget "${race.key}": the best and ${count(race.laps, 'lap', 'laps')} of ${count((race.cars as CarGroup[]).length, 'car', 'cars')}?`;
      if (!dialogs.confirm(question)) return 'done';
      ids.forEach((id) => delta!.forget(id));
      if (ids.includes(store.dPick)) { store.dPick = ''; delta!.setTarget(store.dTarget, ''); }
      return 'changed';
    }
    if (button.dataset.ca === 'clear') {
      if (!delta || !dialogs.confirm('Forget every saved best and lap, and every free roam time?')) return 'done';
      delta.clear();
      return 'changed';
    }
    if (button.dataset.ca === 'clearroam') {
      if (!delta || !dialogs.confirm('Forget every free roam time, of every car? Race laps are kept.')) return 'done';
      delta.clearRoam();
      return 'changed';
    }
    if (button.dataset.ca === 'dbackup') {
      if (!delta) return 'done';
      delta.backup().then((laps) => {
        const roam = delta.backupRoam();
        if (!laps.length && !roam.length) { say('NO DELTA TIMES TO BACK UP YET'); return; }
        const blob = new Blob([
          JSON.stringify({ kind: 'nfsu2-blackbox-delta', version: 1, saved: new Date().toISOString(), laps, roam }),
        ], { type: 'application/json' });
        const anchor = document.createElement('a');
        anchor.href = URL.createObjectURL(blob);
        anchor.download = 'blackbox-delta-times-' + new Date().toISOString().slice(0, 10) + '.json';
        (document.body || document.documentElement).appendChild(anchor);
        anchor.click();
        setTimeout(() => { URL.revokeObjectURL(anchor.href); anchor.remove(); }, 2000);
        say(`DELTA TIMES BACKED UP · ${laps.length} ${laps.length === 1 ? 'LAP' : 'LAPS'}${roam.length ? ` · ${roam.length} FREE ROAM` : ''}`);
      });
      return 'done';
    }
    if (button.dataset.ca === 'drestore') {
      if (!delta) return 'done';
      pickJson(async (file) => {
        try {
          if (!file || file.size > 400e6) throw new Error('that file is too big');
          const data = JSON.parse(await file.text());
          const laps = data && data.kind === 'nfsu2-blackbox-delta' ? data.laps
            : data && data.kind === 'nfsu2-blackbox-settings' ? data.bests : null;
          if (!Array.isArray(laps)) throw new Error('not a BLACKBOX delta times backup');
          const result = await delta.restore(laps);
          const added = result.added + delta.restoreRoam(data.roam);
          say(added
            ? `DELTA TIMES RESTORED · ${added} ADDED${result.skipped ? ` · ${result.skipped} ALREADY HERE OR SLOWER` : ''}${result.bad ? ` · ${result.bad} COULD NOT BE READ` : ''}`
            : result.bad && !result.skipped
              ? 'NONE OF THE DELTA TIMES IN THAT FILE COULD BE READ'
              : 'NOTHING NEW IN THAT FILE: YOU HAVE THOSE DELTA TIMES ALREADY');
          this.ctx.refreshAll();
        } catch (error: any) {
          say('THAT FILE DID NOT WORK: ' + String(error.message || error).toUpperCase());
        }
      });
      return 'done';
    }
    if (button.dataset.ca === 'keep10') {
      if (!delta || !dialogs.confirm('Keep only the 10 fastest laps of each car in each race? The rest are deleted. Your bests stay, and so do laps you named and the lap you picked.')) return 'done';
      const removed = delta.keepFastest(10, store.dPick ? [store.dPick] : []);
      if ((window as any).SLPTuningUtils_NFSU2Say) {
        (window as any).SLPTuningUtils_NFSU2Say(removed
          ? `${removed} SLOWER ${removed === 1 ? 'LAP' : 'LAPS'} DELETED`
          : 'NOTHING TO DELETE: EVERY LAP LEFT IS A TOP 10, NAMED OR PICKED');
      }
      return 'changed';
    }
    return '';
  }
}
