import type { LiveColors, LiveSettings } from '../types';

export interface SurfaceAppearance {
  readonly colors: LiveColors;
  readonly bare: boolean;
  readonly outline: LiveSettings['outline'];
  readonly theme: string;
}

/** Style-aware canvas drawing surface. Geometry stays on the raw 2D context. */
export class CanvasSurface {
  constructor(
    readonly context: CanvasRenderingContext2D,
    readonly appearance: SurfaceAppearance,
  ) {}

  get colors(): LiveColors {
    return this.appearance.colors;
  }

  get bare(): boolean {
    return this.appearance.bare;
  }

  get theme(): string {
    return this.appearance.theme;
  }

  get amber(): string {
    return '#f59e0b';
  }

  text(
    text: string,
    x: number,
    y: number,
    size: number,
    color?: string,
    align?: CanvasTextAlign,
    weight?: number,
    widest?: number,
  ): void {
    const context = this.context;
    const { outline, theme } = this.appearance;
    const thin = theme === 'min' || theme === 'digi';
    const claude = theme === 'claude';
    context.font = claude
      ? `${(weight || 600) >= 700 ? 700 : 500} ${size <= 10 ? Math.max(11, size + 2) : size + 1}px Georgia, "Iowan Old Style", serif`
      : `${thin ? '' : 'italic '}${(weight || 600) >= 700 ? (thin ? 600 : 800) : 500} ${size <= 10 ? Math.max(11, size + 2) : size + 1}px BBXG, 'Arial Narrow', sans-serif`;
    context.fillStyle = color || this.colors.fg;
    context.textAlign = align || 'left';
    context.lineJoin = 'round';
    context.lineWidth = 2.5;
    const edge = outline === 'strong' ? 4.5 : outline === 'off' ? 0 : thin ? 2 : 2.5;
    if (edge) {
      context.strokeStyle = outline === 'strong' ? '#000' : thin ? 'rgba(0,0,0,.45)' : 'rgba(0,0,0,.8)';
      context.lineWidth = edge;
      context.strokeText(text, x, y, widest);
    }
    context.fillText(text, x, y, widest);
  }

  /** A display heading or legend; omitted when Values only is on. A word longer than `widest` is drawn narrower: other languages have those. */
  label(
    text: string,
    x: number,
    y: number,
    size: number,
    color?: string,
    align?: CanvasTextAlign,
    weight?: number,
    widest?: number,
  ): void {
    if (!this.appearance.bare) this.text(text, x, y, size, color, align, weight, widest);
  }

  bar(x: number, y: number, width: number, height: number, value: number, color: string): void {
    const context = this.context;
    context.fillStyle = this.colors.track;
    context.fillRect(x, y, width, height);
    context.fillStyle = color;
    context.fillRect(x, y, width * Math.max(0, Math.min(1, value)), height);
  }

  /** Double silver ring with four notches, like the in-game map's frame. */
  mapRing(cx: number, cy: number, radius: number): void {
    const context = this.context;
    context.strokeStyle = this.colors.ring;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(cx, cy, radius, 0, 7);
    context.stroke();
    context.lineWidth = 1;
    context.beginPath();
    context.arc(cx, cy, radius - 4, 0, 7);
    context.stroke();
    context.lineWidth = 4;
    for (let index = 0; index < 4; index++) {
      const angle = (index * Math.PI) / 2 - Math.PI / 2;
      context.beginPath();
      context.moveTo(cx + Math.cos(angle) * (radius - 7), cy + Math.sin(angle) * (radius - 7));
      context.lineTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
      context.stroke();
    }
  }
}
