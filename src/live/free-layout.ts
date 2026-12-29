// The free layout: every part is its own floating piece in a full-screen layer,
// dragged to move, scrolled to resize, double-clicked for default size.
import { inkBounds } from './ink-bounds';
import { PART_WIDTH } from './stack-layout';
import type { FloatingPiece, LiveRuntime } from './types';

const TRIM_PADDING = 5;
const GRIP_PADDING = 15;
const LAYOUT_GAP = 6;

interface DragOrigin {
  pointerX: number;
  pointerY: number;
  x: number;
  y: number;
}

export class FreeLayout {
  /** Parts are measured on this canvas, never on the ones on the screen (see `measure`). */
  private gauge: { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } | null = null;

  constructor(private readonly ctx: LiveRuntime) {}

  private get layer(): HTMLDivElement {
    return this.ctx.free as HTMLDivElement;
  }

  private piece(id: string): FloatingPiece {
    const existing = this.ctx.pieces.get(id);
    if (existing) return existing;
    const element = document.createElement('div');
    element.className = 'bxl-piece';
    element.dataset.id = id;
    const widget = this.ctx.catalog.WIDGETS.find(([widgetId]) => widgetId === id);
    const name = widget?.[1] || id;
    element.title = name + ' · drag to move, scroll to resize';
    const canvas = document.createElement('canvas');
    const label = document.createElement('span');
    label.className = 'bxl-name';
    label.textContent = name;
    element.append(canvas, label);
    const grip = document.createElement('div');
    grip.className = 'bxl-grip';
    grip.title = 'Resize';
    element.appendChild(grip);
    this.layer.appendChild(element);
    let origin: DragOrigin | null = null;
    element.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || this.ctx.state.locked) return;
      const bounds = element.getBoundingClientRect();
      const crop = this.ctx.pieces.get(id)?.crop || { x: 0, y: 0 };
      origin = { pointerX: event.clientX, pointerY: event.clientY, x: bounds.left - crop.x, y: bounds.top - crop.y };
      this.ctx.arranged();
      element.setPointerCapture(event.pointerId);
      element.classList.add('bxl-moving');
      event.preventDefault();
    });
    element.addEventListener('pointermove', (event) => {
      if (!origin) return;
      this.ctx.state.pos[id] = { x: origin.x + event.clientX - origin.pointerX, y: origin.y + event.clientY - origin.pointerY };
      this.ctx.arranged();
      this.placePiece(id, element);
    });
    const endDrag = (): void => {
      if (!origin) return;
      origin = null;
      element.classList.remove('bxl-moving');
      this.ctx.save();
    };
    element.addEventListener('pointerup', endDrag);
    element.addEventListener('pointercancel', endDrag);
    const scaleBy = (scale: number): void => {
      this.ctx.state.wscale[id] = Math.max(0.5, Math.min(3, scale));
      this.ctx.arranged();
      this.ctx.dirty = true;
      this.ctx.draw();
    };
    element.addEventListener('wheel', (event) => {
      if (this.ctx.state.locked) return;
      event.preventDefault();
      scaleBy((this.ctx.state.wscale[id] || 1) * (event.deltaY < 0 ? 1.08 : 1 / 1.08));
      this.ctx.save();
    }, { passive: false });
    let resizeOrigin: { pointerX: number; width: number; scale: number } | null = null;
    grip.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || this.ctx.state.locked) return;
      resizeOrigin = { pointerX: event.clientX, width: element.offsetWidth, scale: this.ctx.state.wscale[id] || 1 };
      grip.setPointerCapture(event.pointerId);
      event.preventDefault();
      event.stopPropagation();
    });
    grip.addEventListener('pointermove', (event) => {
      if (!resizeOrigin) return;
      const width = Math.max(1, resizeOrigin.width + event.clientX - resizeOrigin.pointerX);
      scaleBy(resizeOrigin.scale * (width / resizeOrigin.width));
    });
    const endResize = (): void => {
      if (!resizeOrigin) return;
      resizeOrigin = null;
      this.ctx.save();
    };
    grip.addEventListener('pointerup', endResize);
    grip.addEventListener('pointercancel', endResize);
    element.addEventListener('dblclick', () => {
      if (this.ctx.state.locked) return;
      delete this.ctx.state.wscale[id];
      this.ctx.dirty = true;
      this.ctx.draw();
      this.ctx.save();
    });
    element.addEventListener('mousedown', (event) => event.preventDefault());
    const piece: FloatingPiece = { el: element, cv: canvas, crop: null, key: '', looks: 0, lookedAt: -Infinity };
    this.ctx.pieces.set(id, piece);
    return piece;
  }

  /**
   * Draws a part once more into a canvas the browser keeps in main memory, and returns that.
   * The part's own canvas lives on the graphics card, and asking for its pixels makes the page wait
   * until the card has finished everything before it, the game's frames included. The page is where
   * the keys arrive, so for that long the car keeps the last ones pressed (REG-90021).
   */
  private measure(id: string, width: number, partWidth: number): CanvasRenderingContext2D | null {
    if (!this.gauge) {
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) return null;
      this.gauge = { canvas, context };
    }
    this.ctx.paint(this.gauge.canvas, [id], 1, width, partWidth);
    return this.gauge.context;
  }

  /** Measure what a part actually draws and trim see-through margins (box only grows). */
  private trim(id: string, piece: FloatingPiece, width: number, partWidth: number): boolean {
    const now = performance.now();
    if (now - piece.lookedAt < (piece.looks >= 8 ? 10000 : 700)) return false;
    const canvas = piece.cv;
    const scale = canvas.width / width;
    const fullWidth = canvas.width / scale;
    const fullHeight = canvas.height / scale;
    if (piece.crop && piece.looks >= 8
      && piece.crop.x <= 0 && piece.crop.y <= 0 && piece.crop.w >= fullWidth - 1 && piece.crop.h >= fullHeight - 1) return false;
    piece.looks++;
    piece.lookedAt = now;
    const context = this.measure(id, width, partWidth);
    const ink = context && inkBounds(context.getImageData(0, 0, canvas.width, canvas.height));
    if (!ink) return false;
    const bounds = {
      x: Math.max(0, ink.left / scale - TRIM_PADDING),
      y: Math.max(0, ink.top / scale - TRIM_PADDING),
      right: Math.min(fullWidth, ink.right / scale + GRIP_PADDING),
      bottom: Math.min(fullHeight, ink.bottom / scale + GRIP_PADDING),
    };
    const current = piece.crop;
    const next = current
      ? {
          x: Math.min(current.x, bounds.x),
          y: Math.min(current.y, bounds.y),
          right: Math.max(current.x + current.w, bounds.right),
          bottom: Math.max(current.y + current.h, bounds.bottom),
        }
      : bounds;
    const crop = {
      x: Math.round(next.x),
      y: Math.round(next.y),
      w: Math.round(next.right - next.x),
      h: Math.round(next.bottom - next.y),
    };
    if (current && current.x === crop.x && current.y === crop.y && current.w === crop.w && current.h === crop.h) return false;
    piece.crop = crop;
    return true;
  }

  private placePiece(id: string, element: HTMLDivElement): void {
    const piece = this.ctx.pieces.get(id);
    const crop = piece?.crop || { x: 0, y: 0, w: element.offsetWidth, h: element.offsetHeight };
    const position = this.ctx.state.pos[id] || { x: 12, y: 12 };
    const left = Math.max(0, Math.min(position.x + crop.x, window.innerWidth - crop.w));
    const top = Math.max(0, Math.min(position.y + crop.y, window.innerHeight - crop.h));
    const signature = `${crop.x},${crop.y},${crop.w},${crop.h},${left},${top}`;
    if (piece?.placed === signature) return;
    if (piece) {
      piece.placed = signature;
      element.style.setProperty('width', crop.w + 'px', 'important');
      element.style.setProperty('height', crop.h + 'px', 'important');
      piece.cv.style.transform = `translate(${-crop.x}px, ${-crop.y}px)`;
    }
    element.style.setProperty('left', left + 'px', 'important');
    element.style.setProperty('top', top + 'px', 'important');
  }

  private seedPositions(ids: string[]): void {
    if (ids.every((id) => this.ctx.state.pos[id])) return;
    const bounds = this.ctx.box.getBoundingClientRect();
    let y = this.ctx.box.isConnected ? bounds.top : 12;
    Object.entries(this.ctx.state.pos).forEach(([id, position]) => {
      if (Math.abs(position.x - bounds.left) >= 4) return;
      let height = 30;
      try {
        height = this.ctx.heightOf(id) * (this.ctx.state.wscale[id] || 1);
      } catch {
        // A part no longer there.
      }
      y = Math.max(y, position.y + height + LAYOUT_GAP);
    });
    ids.forEach((id) => {
      if (this.ctx.state.pos[id]) return;
      this.ctx.state.pos[id] = { x: bounds.left, y };
      y += this.ctx.heightOf(id) * (this.ctx.state.wscale[id] || 1) + LAYOUT_GAP;
    });
  }

  private settle(ids: string[]): void {
    if (document.querySelector('.bxl-moving')) return;
    let moved = false;
    for (let pass = 0; pass < 4; pass++) {
      const boxes = ids
        .filter((id) => this.ctx.pieces.has(id) && this.ctx.pieces.get(id)?.crop && this.ctx.state.pos[id])
        .map((id) => {
          const element = this.ctx.pieces.get(id)!.el;
          return {
            id,
            el: element,
            x: parseFloat(element.style.left) || 0,
            y: parseFloat(element.style.top) || 0,
            w: element.offsetWidth,
            h: element.offsetHeight,
          };
        })
        .sort((first, second) => first.y - second.y || first.x - second.x);
      let changed = false;
      for (let index = 1; index < boxes.length; index++) {
        const lower = boxes[index];
        for (let earlier = 0; earlier < index; earlier++) {
          const upper = boxes[earlier];
          const overlapX = Math.min(upper.x + upper.w, lower.x + lower.w) - Math.max(upper.x, lower.x);
          const overlapY = Math.min(upper.y + upper.h, lower.y + lower.h) - Math.max(upper.y, lower.y);
          if (overlapX > 8 && overlapY > 2) {
            const shiftY = upper.y + upper.h + LAYOUT_GAP - lower.y;
            if (lower.y + shiftY + lower.h > window.innerHeight) continue;
            lower.y += shiftY;
            this.ctx.state.pos[lower.id].y += shiftY;
            this.placePiece(lower.id, lower.el);
            changed = moved = true;
          }
        }
      }
      if (!changed) break;
    }
    if (moved) this.ctx.saveAtRest();
  }

  drawPieces(ids: string[]): void {
    for (const [id, piece] of this.ctx.pieces) {
      if (!ids.includes(id)) {
        piece.el.remove();
        this.ctx.pieces.delete(id);
      }
    }
    this.seedPositions(ids);
    let grew = false;
    ids.forEach((id) => {
      if (!this.ctx.pieces.has(id)) grew = true;
      const piece = this.piece(id);
      const minimalWidth = this.ctx.catalog?.minimalWidthOf?.(id) ?? null;
      const baseWidth = minimalWidth !== null && this.ctx.state.minimal?.[id] !== false ? minimalWidth : PART_WIDTH;
      const width = Math.round(baseWidth * (this.ctx.state.wscale[id] || 1));
      const key = [baseWidth, width, this.ctx.styleOf(id), this.ctx.state.outline, this.ctx.state.borderless, this.ctx.state.bare, this.ctx.theme()].join('|');
      if (piece.key !== key) {
        piece.key = key;
        piece.crop = null;
        piece.looks = 0;
        piece.lookedAt = -Infinity;
        grew = true;
      }
      piece.cv.style.width = width + 'px';
      this.ctx.paint(piece.cv, [id], 1, width, baseWidth);
      if (this.ctx.FULL.has(id)) {
        piece.crop = { x: 0, y: 0, w: width, h: Math.round(parseFloat(piece.cv.style.height) || piece.cv.clientHeight) };
      } else if (this.trim(id, piece, width, baseWidth)) {
        grew = true;
      }
      this.placePiece(id, piece.el);
    });
    if (grew) this.settle(ids);
  }
}

export function createFreeLayout(ctx: LiveRuntime): FreeLayout {
  return new FreeLayout(ctx);
}
