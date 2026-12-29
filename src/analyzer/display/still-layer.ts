// A part of a picture that stays the same from frame to frame, such as the road under a replay:
// it is painted once on a canvas of its own and copied from there until something it shows changes.
import { speaking } from '../../common/i18n/canvas';

type Area = readonly [x: number, y: number, width: number, height: number];
type Paint = (g: CanvasRenderingContext2D) => void;

const sameKey = (a: readonly unknown[], b: readonly unknown[]): boolean => a.length === b.length && a.every((value, i) => Object.is(value, b[i]));

export class StillLayer {
  private canvas: HTMLCanvasElement | null = null;
  private key: readonly unknown[] = [];

  /** `shows`: everything the picture depends on, compared one by one; objects by identity. */
  draw(g: CanvasRenderingContext2D, [x, y, width, height]: Area, shows: readonly unknown[], paint: Paint): void {
    // pictures for reports are drawn on turned or odd surfaces now and then, and tests have none
    const at = typeof document === 'undefined' ? null : g.getTransform?.();
    if (!at || at.b || at.c || at.a !== at.d || !(width > 0 && height > 0)) {
      paint(g);
      return;
    }
    const scale = at.a;
    const [left, top] = [Math.round(at.e + x * scale), Math.round(at.f + y * scale)];
    const [wide, high] = [Math.ceil(width * scale), Math.ceil(height * scale)];
    const key = [scale, left, top, wide, high, ...shows];
    if (!this.canvas || !sameKey(key, this.key)) {
      this.canvas ??= document.createElement('canvas');
      if (this.canvas.width !== wide || this.canvas.height !== high) [this.canvas.width, this.canvas.height] = [wide, high];
      const own = this.canvas.getContext('2d');
      if (!own) {
        paint(g);
        return;
      }
      speaking(own).save();
      own.setTransform(1, 0, 0, 1, 0, 0);
      own.clearRect(0, 0, wide, high);
      own.setTransform(scale, 0, 0, scale, at.e - left, at.f - top);
      paint(own);
      own.restore();
      this.key = key;
    }
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.canvas, left, top);
    g.restore();
  }
}
