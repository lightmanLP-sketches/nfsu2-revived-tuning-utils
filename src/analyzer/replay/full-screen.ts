// How tall the replay's picture can be in full screen: what the buttons, the play bar, the colour
// keys and the notes around it leave. They wrap and come and go, so they are measured.

/** below this the picture is of no use; the stage scrolls instead */
export const SMALLEST_PICTURE = 200;
/** what is kept free under the last line: the stage's padding and that line's own margin */
const EDGE = 16;

type Box = Pick<Element, 'getBoundingClientRect'>;

export function pictureHeight(stage: Box & { children: ArrayLike<Box> }, picture: Box, screenHeight: number): number {
  const { top } = stage.getBoundingClientRect();
  const shown = Array.from(stage.children, (part) => part.getBoundingClientRect()).filter(({ height }) => height > 0);
  const end = Math.max(top, ...shown.map(({ bottom }) => bottom));
  const around = end - top - picture.getBoundingClientRect().height;
  return Math.max(SMALLEST_PICTURE, Math.floor(screenHeight - around - EDGE));
}
