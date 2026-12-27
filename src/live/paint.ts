// Draws live overlay widgets into a canvas: which widgets show now (races-only
// widgets leave free roam), how they stack, backing plate and screen scale.
import type { CarMessage, DeltaSnapshot, LiveRuntime } from './types';
import type { WidgetRenderContext } from './overlay/Widget';
import { CanvasSurface } from './overlay/CanvasSurface';
import { DeltaSnapshotCache, type DeltaReader } from './overlay/DeltaSnapshotCache';
import { TelemetryFrame } from './overlay/TelemetryFrame';
import { SPEEDO } from './catalog';
import { frameRadius } from './looks';
import { shouldShowLiveOverlay } from './driving-visibility';

export const BASE_W = 280;
const PART_GAP = 4;

export class OverlayPainter {
  readonly racesOnly: Set<string>;
  readonly ready: Record<string, (delta: DeltaSnapshot) => boolean>;
  private readonly deltaSnapshots: DeltaSnapshotCache;

  constructor(private readonly ctx: LiveRuntime, readDelta?: DeltaReader) {
    this.racesOnly = ctx.catalog.racesOnly;
    this.ready = ctx.catalog.ready;
    this.deltaSnapshots = new DeltaSnapshotCache(readDelta);
  }

  private delta(): DeltaSnapshot {
    return this.deltaSnapshots.read(this.ctx.message, this.ctx.deltaVersion);
  }

  private surface(): CanvasSurface {
    const { ctx } = this;
    return new CanvasSurface(ctx.g, {
      colors: ctx.C,
      bare: ctx.state.bare,
      outline: ctx.state.outline,
      theme: ctx.theme(),
    });
  }

  private frameFor(car: CarMessage): TelemetryFrame {
    const { ctx } = this;
    return new TelemetryFrame({
      car,
      carInfo: ctx.carInfo,
      nosSeen: ctx.nosSeen,
      history: ctx.history,
      sectors: ctx.sectors,
      delta: this.delta(),
      settings: ctx.state,
      now: performance.now(),
      arrangeUntil: ctx.arrangeUntil,
    });
  }

  private renderContext(car: CarMessage, surface: CanvasSurface, telemetry: TelemetryFrame): WidgetRenderContext {
    return {
      surface,
      telemetry,
      width: BASE_W,
      look: '',
      styleOf: (id) => this.ctx.styleOf(id),
    };
  }

  drawPart(id: string, car: CarMessage, width: number): void {
    const surface = this.surface();
    const telemetry = this.frameFor(car);
    const context = { ...this.renderContext(car, surface, telemetry), width };
    this.ctx.catalog.draw(id, this.ctx.styleOf(id), context);
  }

  arranged(durationMs = 3000): void {
    this.ctx.arrangeUntil = Math.max(this.ctx.arrangeUntil, performance.now() + durationMs);
  }

  /** Widgets that only mean something in a race; shown in free roam while arranging. */
  shownIds(): string[] {
    const { menu, state } = this.ctx;
    if (menu && !menu.hidden) this.arranged(1500);
    const delta = this.delta();
    const hide = (id: string): boolean => {
      if (!this.racesOnly.has(id) || performance.now() <= this.ctx.arrangeUntil) return false;
      if (delta.status === 'roam') return true;
      const ready = this.ready[id];
      return Boolean(ready && !ready(delta));
    };
    const ids = this.ctx.catalog.WIDGETS
      .map(([id]) => id)
      .filter((id) => state.show.includes(id) && !(state.noSpeedo && SPEEDO.includes(id)) && !hide(id));
    return state.reversed ? ids.reverse() : ids;
  }

  /** Draws the given widgets into one canvas, `cssWidth` pixels wide. True when resized. */
  paint(canvas: HTMLCanvasElement, ids: string[], columns: number, cssWidth: number): boolean {
    const ctx = this.ctx;
    if (!ctx.message) return false;
    const g = ctx.g = canvas.getContext('2d') as CanvasRenderingContext2D;
    const heights = new Array<number>(columns).fill(0);
    const layout = ids.map((id) => {
      const column = heights.indexOf(Math.min(...heights));
      const item = { id, x: column * BASE_W, y: heights[column], height: ctx.heightOf(id) };
      heights[column] += item.height + PART_GAP;
      return item;
    });
    const logicalWidth = BASE_W * columns;
    const logicalHeight = Math.max(24, ...heights.map((height) => height - (ids.length ? PART_GAP : 0)));
    const scale = cssWidth / logicalWidth;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.max(1, Math.round(cssWidth * ratio));
    const pixelHeight = Math.max(1, Math.round(logicalHeight * scale * ratio));
    const resized = canvas.width !== pixelWidth || canvas.height !== pixelHeight;
    if (resized) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
      canvas.style.height = logicalHeight * scale + 'px';
    }
    g.setTransform(scale * ratio, 0, 0, scale * ratio, 0, 0);
    g.clearRect(0, 0, logicalWidth, logicalHeight);
    const surface = this.surface();
    const telemetry = this.frameFor(ctx.message);
    const renderContext = this.renderContext(ctx.message, surface, telemetry);
    layout.forEach(({ id, x, y, height }) => {
      g.save();
      g.translate(x, y);
      // Free pieces carry their backing in the single CSS frame, so the canvas
      // must not paint a second plate inside them. Stacked and embedded widgets
      // have no frame element of their own and draw it here with the theme radius.
      if (!ctx.state.free && !ctx.state.borderless && ctx.state.plate > 0) {
        g.fillStyle = `rgba(0,0,0,${ctx.state.plate})`;
        g.beginPath();
        const radius = frameRadius(ctx.theme());
        if (g.roundRect) g.roundRect(1, -1, BASE_W - 2, height + 2, radius);
        else g.rect(1, -1, BASE_W - 2, height + 2);
        g.fill();
      }
      ctx.catalog.draw(id, ctx.styleOf(id), renderContext);
      g.restore();
    });
    ctx.g = ctx.mainG;
    return resized;
  }

  /** Draws the overlay once, if it is open and something changed. */
  draw(): void {
    const { state } = this.ctx;
    if (!state.open || document.hidden || !this.ctx.dirty) return;
    this.ctx.dirty = false;
    if (!this.ctx.message || !shouldShowLiveOverlay(this.ctx.message)) return;
    const shown = this.shownIds();
    if (state.free) {
      this.ctx.drawPieces(shown);
      return;
    }
    const columns = state.columns === 2 && shown.length > 1 ? 2 : 1;
    if (this.paint(this.ctx.canvas, shown, columns, this.ctx.box.clientWidth)) this.ctx.place();
  }
}

export function createPainter(ctx: LiveRuntime, readDelta?: DeltaReader): OverlayPainter {
  return new OverlayPainter(ctx, readDelta);
}
