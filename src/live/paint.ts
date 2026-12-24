// Draws live overlay parts into a canvas: which parts show now (races-only parts leave
// free roam), how they stack in one or two columns, backing plate, and screen scale.
import type { CarMessage, DeltaSnapshot, LiveRuntime } from './types';
import { SPEEDO } from './catalog';

export const BASE_W = 280;
const PART_GAP = 4;

export class OverlayPainter {
  readonly racesOnly: Set<string>;
  readonly ready: Record<string, (delta: DeltaSnapshot) => boolean>;

  constructor(private readonly ctx: LiveRuntime) {
    this.racesOnly = ctx.catalog.racesOnly;
    this.ready = ctx.catalog.ready;
  }

  drawPart(id: string, car: CarMessage, width: number): void {
    this.ctx.catalog.draw(id, this.ctx.styleOf(id), car, width);
  }

  arranged(durationMs = 3000): void {
    this.ctx.arrangeUntil = Math.max(this.ctx.arrangeUntil, performance.now() + durationMs);
  }

  /** Parts that only mean something in a race; shown in free roam while arranging. */
  shownIds(): string[] {
    const { menu, kit, state } = this.ctx;
    if (menu && !menu.hidden) this.arranged(1500);
    const delta = kit.best();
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

  /** Draws the given parts into one canvas, `cssWidth` pixels wide. True when resized. */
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
    layout.forEach(({ id, x, y, height }) => {
      g.save();
      g.translate(x, y);
      if (ctx.state.plate > 0) {
        g.fillStyle = `rgba(0,0,0,${ctx.state.plate})`;
        g.beginPath();
        if (g.roundRect) g.roundRect(1, -1, BASE_W - 2, height + 2, 7);
        else g.rect(1, -1, BASE_W - 2, height + 2);
        g.fill();
      }
      this.drawPart(id, ctx.message as CarMessage, BASE_W);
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
    if (!this.ctx.message) return;
    const shown = this.shownIds();
    if (state.free) {
      this.ctx.drawPieces(shown);
      return;
    }
    const columns = state.columns === 2 && shown.length > 1 ? 2 : 1;
    if (this.paint(this.ctx.canvas, shown, columns, this.ctx.box.clientWidth)) this.ctx.place();
  }
}

export function createPainter(ctx: LiveRuntime): OverlayPainter {
  return new OverlayPainter(ctx);
}
