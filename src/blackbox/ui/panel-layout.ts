// Pure layout rules for the recorder panel's button row.
export function buttonColumns(visible: number): number {
  // Four buttons (Record, CSV, View, Live) wrap 2x2; fewer fit in one row up to three.
  return visible === 4 ? 2 : Math.min(3, Math.max(1, visible));
}
