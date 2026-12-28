// Where each part goes in the stacked window. One column is a plain list. Two columns
// (wide) are filled so that both end as level as they can, and there every part keeps the
// size it was given in the free layout.
export const PART_WIDTH = 280;
const PART_GAP = 4;
const MOST_PARTS_TRIED = 14;

export interface StackPart {
  id: string;
  height: number;
  /** its size from the free layout, 1 = the size it is drawn at */
  scale: number;
  /** logical width when a part differs from the default column width */
  width?: number;
}

export interface PlacedPart extends StackPart {
  x: number;
  y: number;
}

export interface StackLayout {
  parts: PlacedPart[];
  width: number;
  height: number;
}

const heightOf = (parts: StackPart[]): number =>
  parts.reduce((sum, part) => sum + part.height * part.scale + PART_GAP, 0) - (parts.length ? PART_GAP : 0);

/** The split into two lists, each in the order given, whose taller side is the shortest. */
function levelColumns(parts: StackPart[]): [StackPart[], StackPart[]] {
  const tried = parts.slice(0, MOST_PARTS_TRIED);
  let best: [StackPart[], StackPart[]] = [parts, []];
  let least = heightOf(parts);
  // the first part always starts the left column, so half of the splits are enough
  for (let right = 1; right < 2 ** (tried.length - 1); right++) {
    const isRight = (_: StackPart, index: number): boolean => index > 0 && index <= tried.length - 1 && Boolean((right >> (index - 1)) & 1);
    const split: [StackPart[], StackPart[]] = [parts.filter((part, index) => !isRight(part, index)), parts.filter(isRight)];
    const tallest = Math.max(...split.map(heightOf));
    if (tallest < least) {
      least = tallest;
      best = split;
    }
  }
  return best;
}

export function layOutStack(parts: StackPart[], columns: 1 | 2): StackLayout {
  const isWide = columns === 2 && parts.length > 1;
  const widthOf = (part: StackPart): number => part.width ?? PART_WIDTH;
  const lists = isWide ? levelColumns(parts) : [parts.map((part) => ({ ...part, scale: 1 }))];
  const placed: PlacedPart[] = [];
  let left = 0;
  for (const list of lists) {
    const columnWidth = Math.max(...list.map((part) => widthOf(part) * part.scale), list.length ? 0 : isWide ? 0 : PART_WIDTH);
    let top = 0;
    for (const part of list) {
      placed.push({ ...part, x: left + (columnWidth - widthOf(part) * part.scale) / 2, y: top });
      top += part.height * part.scale + PART_GAP;
    }
    left += columnWidth;
  }
  return { parts: placed, width: left, height: Math.max(24, ...lists.map(heightOf)) };
}
