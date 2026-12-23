// Buttons of the race sheets, the Dyno card, the per-wheel charts and the pasted
// texts: the ones that carry an id or a number beside their name.
import type { Action, Sel, View } from '../contracts';
import type { Run } from '../model';
import type { RaceSheetLibrary } from '../features/race-sheet-library';

type FeatureActionsDeps = {
  sel: Sel;
  viewState: View;
  sheets: RaceSheetLibrary;
  showTab: (tab: string) => void;
  refresh: (reset?: boolean) => void;
  render: Action;
  run: (id: string) => Run | undefined;
  saveDynoPicture: (run: Run) => void;
  copyDynoText: (run: Run) => void;
  copyAnswer: (index: number) => void;
};

export class FeatureActions {
  constructor(private readonly deps: FeatureActionsDeps) {}

  /** Handles a click by its data-* names; false when it is none of ours. */
  click(data: DOMStringMap): boolean {
    const { showTab, saveDynoPicture, copyDynoText, copyAnswer } = this.deps;
    if (data.gotab) showTab(data.gotab);
    else if (data.sheetopen) this.openRecording(data.sheetopen);
    else if (data.sheetdel) this.removeSheet(data.sheetdel);
    else if (data.dynopng) this.withRun(data.dynopng, saveDynoPicture);
    else if (data.dynotext) this.withRun(data.dynotext, copyDynoText);
    else if (data.wheel) this.toggleWheel(Number(data.wheel));
    else if (data.copyans) copyAnswer(Number(data.copyans));
    else return false;
    return true;
  }

  private withRun(id: string, action: (run: Run) => void): void {
    const run = this.deps.run(id);
    if (run) action(run);
  }

  private openRecording(id: string): void {
    const { sel, refresh, showTab } = this.deps;
    const route = sel.ROUTES.find((group) => group.runs.some((run) => run.id === id));
    if (!route) return;
    sel.routeId = route.id;
    sel.carSel = 'all';
    refresh(true);
    showTab('laps');
  }

  private removeSheet(id: string): void {
    this.deps.sheets.remove(id);
    this.deps.render();
  }

  /** One wheel shown or hidden on the per-wheel charts; the last one stays. */
  private toggleWheel(wheel: number): void {
    const { viewState, render } = this.deps;
    const shown = viewState.wheelsShown.map((on, i) => (i === wheel ? !on : on));
    if (shown.some(Boolean)) viewState.wheelsShown = shown;
    render();
  }
}
