// Base class for every live overlay part: metadata, looks and typed drawing dispatch.
import type { CarMessage, PartStyle } from '../types';
import type { DrawingKit } from '../kit';

export abstract class LivePart {
  abstract readonly id: string;
  abstract readonly name: string;
  abstract readonly height: number;
  readonly styles: readonly PartStyle[] = [];

  get defaultStyle(): string {
    return this.styles[0]?.id ?? '';
  }

  hasStyle(styleId: string): boolean {
    return this.styles.some((style) => style.id === styleId);
  }

  heightForStyle(styleId: string): number {
    return this.styles.find((style) => style.id === styleId)?.height ?? this.height;
  }

  /** Draws the default (first) look. */
  draw(kit: DrawingKit, car: CarMessage, width: number): void {
    this.drawStyle(this.defaultStyle, kit, car, width);
  }

  /** Draws one look; unknown looks fall back to the default look. */
  drawStyle(styleId: string, kit: DrawingKit, car: CarMessage, width: number): void {
    this.render(this.hasStyle(styleId) ? styleId : this.defaultStyle, kit, car, width);
  }

  protected abstract render(styleId: string, kit: DrawingKit, car: CarMessage, width: number): void;
}
