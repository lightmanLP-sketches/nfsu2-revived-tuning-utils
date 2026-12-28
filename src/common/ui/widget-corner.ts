// Puts a widget at the corner its box has in the site's Arrange overlays. The host gives a
// widget the whole stage and uses the chosen anchor only as the point it scales around; it
// neither moves the widget there nor tells it which anchor was chosen (ISSUE-0005). So the
// corner is a setting of the widget too, and the player picks the same one in both places.

export const WIDGET_CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center'] as const;
export type WidgetCorner = (typeof WIDGET_CORNERS)[number];

/** the editor's own insets for its boxes: from the edges, and what it keeps free at the bottom */
const EDGE = '16px';
const BOTTOM = '128px';

const PLACES: Record<WidgetCorner, Record<string, string>> = {
  'top-left': { left: EDGE, top: EDGE },
  'top-right': { right: EDGE, top: EDGE },
  'bottom-left': { left: EDGE, bottom: BOTTOM },
  'bottom-right': { right: EDGE, bottom: BOTTOM },
  center: { left: '50%', top: '50%', transform: 'translate(-50%, -50%)' },
};

export const isWidgetCorner = (value: unknown): value is WidgetCorner => WIDGET_CORNERS.includes(value as WidgetCorner);

/** The host measures an interactive element again when its style changes, so inline styles are enough. */
export function placeInCorner(element: HTMLElement, corner: WidgetCorner): void {
  const place = { position: 'fixed', margin: '0', left: 'auto', right: 'auto', top: 'auto', bottom: 'auto', transform: 'none', ...PLACES[corner] };
  for (const [name, value] of Object.entries(place)) element.style.setProperty(name, value, 'important');
}
