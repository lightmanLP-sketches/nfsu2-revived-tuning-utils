// Where a drawing has something in it. Looks from each side inwards and stops at the first
// pixel, so a part that fills its box costs next to nothing.

/** Outside the drawing on the right and below it, like the edges of a rectangle. */
export interface InkBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** alpha (of 255) up to which a pixel counts as empty */
const FAINT = 10;

type Pixels = Pick<ImageData, 'data' | 'width' | 'height'>;

/** The smallest box around everything drawn; null when there is nothing. */
export function inkBounds({ data, width, height }: Pixels): InkBounds | null {
  const isInk = (x: number, y: number): boolean => data[(y * width + x) * 4 + 3] > FAINT;
  const isRowInked = (y: number): boolean => {
    for (let x = 0; x < width; x++) if (isInk(x, y)) return true;
    return false;
  };
  let top = 0;
  while (top < height && !isRowInked(top)) top++;
  if (top === height) return null;
  let bottom = height;
  while (!isRowInked(bottom - 1)) bottom--;
  const isColumnInked = (x: number): boolean => {
    for (let y = top; y < bottom; y++) if (isInk(x, y)) return true;
    return false;
  };
  let left = 0;
  while (!isColumnInked(left)) left++;
  let right = width;
  while (!isColumnInked(right - 1)) right--;
  return { left, top, right, bottom };
}
