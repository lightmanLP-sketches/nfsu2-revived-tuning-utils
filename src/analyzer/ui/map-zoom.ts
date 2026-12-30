// Zoom and pan for the track maps: + − Fit on the map; Ctrl + wheel (or a touchpad
// pinch) zooms where the pointer is, and so does the plain wheel once zoomed in, so
// scrolling the page over a whole-track map still scrolls the page; drag to move. Each
// map keeps its zoom while you move between screens of the same route.

/** The part of the whole-track picture in view: `zoom` times larger, with (x, y) in the middle. */
export interface MapView {
  zoom: number;
  x: number;
  y: number;
}
/** Where the picture sits on the canvas (css px). */
export interface MapFrame {
  centreX: number;
  centreY: number;
  width: number;
  height: number;
}

const LARGEST = 16;
const STEP = 1.5;
const WHEEL_STEP = 1.2;
/** movement under this is a click, not a drag */
const DRAG_PX = 4;
const CLICK_AFTER_DRAG_MS = 350;

export const zoomButtons = (): string =>
  '<div class="zoomfloat"><button data-mapzoom="in" title="Zoom in (or Ctrl + wheel, or pinch)">+</button><button data-mapzoom="out" title="Zoom out">−</button><button data-mapzoom="fit" title="The whole track">Fit</button></div>';

const views = new Map<string, MapView>();

/** The view of a map by its name; the whole track the first time. */
export function mapViewOf(key: string): MapView {
  let view = views.get(key);
  if (!view) views.set(key, (view = { zoom: 1, x: 0, y: 0 }));
  return view;
}

/** A cut changes the route's stretch: forget the old zoom and pan so maps fit it again. */
export function resetMapViews(routeId?: string): void {
  if (!routeId) {
    views.clear();
    return;
  }
  const prefix = routeId + '|';
  for (const key of [...views.keys()]) if (key.startsWith(prefix)) views.delete(key);
}

export class MapZoom {
  private draggedAt = -Infinity;

  constructor(
    private readonly wrap: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    readonly view: MapView,
    private readonly paint: () => void,
    private readonly frame: () => MapFrame | null,
  ) {
    this.buttons();
    this.wheel();
    this.drag();
    this.showState();
  }

  /** The click that ends a drag is not a click on the map. */
  wasDragged(): boolean {
    return performance.now() - this.draggedAt < CLICK_AFTER_DRAG_MS;
  }

  private button(name: string): HTMLButtonElement | null {
    return this.wrap.querySelector(`[data-mapzoom="${name}"]`);
  }

  private showState(): void {
    const isWhole = this.view.zoom <= 1;
    for (const name of ['out', 'fit']) {
      const button = this.button(name);
      if (button) button.disabled = isWhole;
    }
    this.canvas.classList.toggle('zoomed', !isWhole);
  }

  private keepInside({ centreX, centreY, width, height }: MapFrame): void {
    const { view } = this;
    view.x = Math.max(centreX - width / 2, Math.min(centreX + width / 2, view.x));
    view.y = Math.max(centreY - height / 2, Math.min(centreY + height / 2, view.y));
  }

  /** Zooms by a factor around a point of the canvas, which stays where it is; 0 fits the whole track. */
  private zoomAt(pointX: number, pointY: number, factor: number): void {
    const { view } = this;
    const frame = this.frame();
    if (!frame) return;
    if (view.zoom <= 1) Object.assign(view, { x: frame.centreX, y: frame.centreY });
    const zoom = factor === 0 ? 1 : Math.max(1, Math.min(LARGEST, view.zoom * factor));
    const under = [(pointX - frame.centreX) / view.zoom + view.x, (pointY - frame.centreY) / view.zoom + view.y];
    if (zoom <= 1.001) Object.assign(view, { zoom: 1, x: frame.centreX, y: frame.centreY });
    else {
      Object.assign(view, { zoom, x: under[0] - (pointX - frame.centreX) / zoom, y: under[1] - (pointY - frame.centreY) / zoom });
      this.keepInside(frame);
    }
    this.paint();
    this.showState();
  }

  private buttons(): void {
    for (const [name, factor] of [['in', STEP], ['out', 1 / STEP], ['fit', 0]] as const) {
      const button = this.button(name);
      if (!button) continue;
      button.onclick = (event) => {
        event.stopPropagation();
        const frame = this.frame();
        if (frame) this.zoomAt(frame.centreX, frame.centreY, factor);
      };
    }
  }

  private wheel(): void {
    this.canvas.addEventListener('wheel', (event) => {
      if (!event.ctrlKey && !event.metaKey && this.view.zoom <= 1) return;
      event.preventDefault();
      const bounds = this.canvas.getBoundingClientRect();
      this.zoomAt(event.clientX - bounds.left, event.clientY - bounds.top, event.deltaY < 0 ? WHEEL_STEP : 1 / WHEEL_STEP);
    }, { passive: false });
  }

  private drag(): void {
    const { canvas, view } = this;
    let start: { pointerX: number; pointerY: number; x: number; y: number } | null = null;
    let isMoving = false;
    canvas.addEventListener('pointerdown', (event) => {
      if (view.zoom <= 1 || event.button) return;
      start = { pointerX: event.clientX, pointerY: event.clientY, x: view.x, y: view.y };
      isMoving = false;
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!start) return;
      const [dx, dy] = [event.clientX - start.pointerX, event.clientY - start.pointerY];
      if (!isMoving) {
        if (Math.hypot(dx, dy) < DRAG_PX) return;
        isMoving = true;
        canvas.setPointerCapture(event.pointerId);
        canvas.classList.add('dragging');
      }
      Object.assign(view, { x: start.x - dx / view.zoom, y: start.y - dy / view.zoom });
      const frame = this.frame();
      if (frame) this.keepInside(frame);
      this.paint();
    });
    const end = (): void => {
      if (isMoving) this.draggedAt = performance.now();
      canvas.classList.remove('dragging');
      start = null;
      isMoving = false;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }
}
