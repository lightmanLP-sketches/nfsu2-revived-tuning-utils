// The Clear… dialog: choose what to delete, with Undo. Recordings, race sheets
// and game saves are ticked at first; settings never are. Everything taken away stays in memory for
// the Undo button.
import type { Action, ElementLookup, Sel, View } from '../contracts';
import type { Run, Settings } from '../model';
import type { SaveShelf } from '../features/save-shelf';

export type ClearChoice = 'recordings' | 'sheets' | 'saves' | 'notes' | 'groups' | 'settings';
type StoredAnswer = { q: string; a: string };

type ClearPanelDeps = {
  $: ElementLookup;
  sel: Sel;
  shelf: SaveShelf;
  viewState: View;
  DEF: Settings;
  getAnswers: () => StoredAnswer[];
  setAnswers: (answers: StoredAnswer[]) => void;
  /** empties the browser's store of recordings */
  emptyStore: () => Promise<unknown>;
  saveRun: (run: Run) => Promise<unknown> | unknown;
  applyLook: Action;
  keep: Action;
  refresh: (reset?: boolean) => void;
  render: Action;
  toast: (text: string, undo?: Action) => void;
};

const count = (n: number, word: string): string => n + ' ' + word + (n === 1 ? '' : 's');
const hasNotes = (run: Run): boolean => Boolean(run.notes || run.why || Object.values(run.setup || {}).some(Boolean));

export class ClearPanel {
  constructor(private readonly deps: ClearPanelDeps) {}

  private get dialog(): HTMLDialogElement {
    return this.deps.$('clearer') as unknown as HTMLDialogElement;
  }

  /** [choice, ticked at first, label, what it covers, how many there are] */
  private rows(): [ClearChoice, boolean, string, string, number][] {
    const { shelf } = this.deps;
    const { S, ALL } = this.deps.sel;
    const loading = this.deps.viewState.loadingRecords;
    const noted = ALL.filter(hasNotes).length;
    const recordings = ALL.length || (loading ? 1 : 0);
    const recordingText = ALL.length
      ? count(ALL.length, 'recording') + (loading ? ' (more are still loading)' : '')
      : loading
        ? 'saved recordings are still loading'
        : 'none';
    const ownCorners = Object.values(S.manual || {}).filter((list) => list.length).length;
    const references = Object.keys(S.refs || {}).length;
    const marks = [
      S.groups.length ? count(S.groups.length, 'tune group') : '',
      ownCorners ? count(ownCorners, 'route') + ' with your own corners' : '',
      references ? count(references, 'chosen reference') : '',
    ].filter(Boolean);
    return [
      ['recordings', true, 'Recordings', recordingText + ', with their notes, typed setups and Ask Claude answers', recordings],
      ['sheets', true, 'Race sheets', S.raceSheets.length ? count(S.raceSheets.length, 'race sheet') : 'none', S.raceSheets.length],
      ['saves', true, 'Game saves', shelf.saves.length ? shelf.saves.map((save) => save.name).join(', ') + ': taken out of the analyzer; your files and the game are not touched' : 'none', shelf.saves.length],
      ['notes', false, 'Notes and typed setups only', noted ? 'on ' + count(noted, 'recording') + '; the recordings stay' : 'none', noted],
      ['groups', false, 'Groups and marks', marks.join(', ') || 'none', marks.length],
      ['settings', false, 'Settings', 'theme, units, thresholds, screens shown, display choices: back to how they came', 1],
    ];
  }

  open(): void {
    const { $ } = this.deps;
    $('clearbody').innerHTML =
      '<p class="dim">Tick what to delete. Undo puts it all back for a few seconds afterwards.</p>' +
      this.rows()
        .map(
          ([choice, ticked, label, covers, amount]) =>
            '<label class="clrrow' + (amount ? '' : ' empty') + '"><input type="checkbox" data-clr="' + choice + '"' +
            (ticked && amount ? ' checked' : '') + (amount ? '' : ' disabled') + '><span><b>' + label + '</b><small>' + covers + '</small></span></label>',
        )
        .join('') +
      '<p class="dim small" id="clrsum"></p><div class="row clrbuttons"><button data-clrgo="no">Cancel</button><button data-clrgo="yes" class="danger">Delete</button></div>';
    const { dialog } = this;
    dialog.onchange = () => this.showChoice();
    dialog.querySelectorAll<HTMLButtonElement>('[data-clrgo]').forEach((button) => {
      button.onclick = (event) => {
        event.preventDefault();
        const choices = this.ticked();
        dialog.close();
        if (button.dataset.clrgo === 'yes' && choices.length) void this.clear(choices);
      };
    });
    this.showChoice();
    dialog.showModal();
  }

  private ticked(): ClearChoice[] {
    return [...this.dialog.querySelectorAll<HTMLInputElement>('[data-clr]:checked')].map((box) => box.dataset.clr as ClearChoice);
  }

  private showChoice(): void {
    const notes = this.dialog.querySelector<HTMLInputElement>('[data-clr=notes]');
    // deleting the recordings takes their notes with them
    if (notes && this.deps.sel.ALL.some(hasNotes)) {
      notes.disabled = this.ticked().includes('recordings');
      if (notes.disabled) notes.checked = false;
    }
    const isEmpty = !this.ticked().length;
    const go = this.dialog.querySelector<HTMLButtonElement>('[data-clrgo=yes]');
    if (go) go.disabled = isEmpty;
    this.deps.$('clrsum').textContent = isEmpty ? 'Nothing ticked.' : '';
  }

  async clear(choices: ClearChoice[]): Promise<void> {
    const { shelf, sel, viewState, DEF, setAnswers, emptyStore, saveRun, applyLook, keep, refresh, render, toast } = this.deps;
    const undo = this.snapshot();
    const deleted: string[] = [];
    if (choices.includes('recordings')) {
      const loading = viewState.loadingRecords;
      viewState.loadingRecords = false;
      deleted.push(sel.ALL.length ? count(sel.ALL.length, 'recording') : loading ? 'saved recordings' : count(0, 'recording'));
      sel.ALL = [];
      setAnswers([]);
      await emptyStore();
      sel.routeId = null;
      sel.carSel = 'all';
      viewState.tab = 'overview';
    } else if (choices.includes('notes')) {
      const noted = sel.ALL.filter(hasNotes);
      for (const run of noted) {
        Object.assign(run, { notes: '', why: '', setup: {} });
        await saveRun(run);
      }
      deleted.push('notes and setups on ' + count(noted.length, 'recording'));
    }
    if (choices.includes('sheets')) {
      deleted.push(count(sel.S.raceSheets.length, 'race sheet'));
      sel.S.raceSheets = [];
    }
    if (choices.includes('saves')) {
      deleted.push(count(shelf.saves.length, 'game save'));
      shelf.replace([]);
    }
    if (choices.includes('groups')) {
      deleted.push('groups and marks');
      Object.assign(sel.S, { groups: [], manual: {}, refs: {} });
    }
    if (choices.includes('settings')) {
      deleted.push('settings');
      const { seen, raceSheets, groups, groupsAuto, manual, refs } = sel.S;
      sel.S = { ...DEF, seen, raceSheets, groups, groupsAuto, manual, refs };
      applyLook();
    }
    keep();
    refresh(true);
    render();
    toast('Deleted ' + deleted.join(', ') + '.', () => void undo());
  }

  /** Everything as it is now, as the function that puts it back. */
  private snapshot(): () => Promise<void> {
    const { shelf, sel, viewState, getAnswers, setAnswers, saveRun, applyLook, keep, refresh, render, toast } = this.deps;
    const settings = structuredClone(sel.S);
    const runs = sel.ALL.map((run) => ({ run, notes: run.notes, why: run.why, setup: { ...run.setup } }));
    const answers = getAnswers();
    const { saves } = shelf;
    const { routeId, carSel } = sel;
    const { tab } = viewState;
    return async () => {
      toast('Putting it back…');
      for (const { run, ...texts } of runs) {
        Object.assign(run, texts);
        if (!sel.ALL.includes(run)) sel.ALL.push(run);
        await saveRun(run);
      }
      sel.ALL.sort((a, b) => (a.id < b.id ? -1 : 1));
      sel.S = settings;
      setAnswers(answers);
      shelf.replace(saves);
      sel.routeId = routeId;
      sel.carSel = carSel;
      viewState.tab = tab;
      applyLook();
      keep();
      refresh(true);
      render();
      toast('Restored.');
    };
  }
}
