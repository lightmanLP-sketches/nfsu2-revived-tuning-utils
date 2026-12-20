// Pure layout rules for the recorder panel.
export function buttonColumns(visible: number): number {
  // Four buttons (Record, CSV, View, Live) wrap 2x2; fewer fit in one row up to three.
  return visible === 4 ? 2 : Math.min(3, Math.max(1, visible));
}

export interface PanelBareState {
  bare: boolean;
  autoBare?: boolean;
}

export interface ButtonShowState {
  csv?: boolean;
  view?: boolean;
  live?: boolean;
}

export function visibleButtonCount(show: ButtonShowState, noLive: boolean): number {
  // Record is always present; CSV/View/Live follow their toggles.
  return 1 + (show.csv ? 1 : 0) + (show.view ? 1 : 0) + (show.live && !noLive ? 1 : 0);
}

export function shouldUseBareLayout(state: PanelBareState, visibleButtons: number): boolean {
  // Manual "No title bar" always wins. The Buttons preset hides the title only
  // for the four-button Live layout, where the head sits beside the 2x2 grid;
  // with three buttons the title stays above the row.
  return Boolean(state.bare) || (Boolean(state.autoBare) && visibleButtons === 4);
}
