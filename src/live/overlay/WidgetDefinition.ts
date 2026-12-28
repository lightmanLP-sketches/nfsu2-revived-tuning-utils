import type { CompatPartStyle, PartStyle } from '../types';

/** Immutable metadata for one overlay display: id, name, size and its looks. */
export class WidgetDefinition {
  readonly styles: readonly PartStyle[];
  readonly height: number;
  readonly defaultLook: string;

  constructor(
    readonly id: string,
    readonly name: string,
    height: number,
    styles: readonly (PartStyle | CompatPartStyle)[] = [],
    /** narrower logical width for a free-layout piece when minimal is on */
    readonly minimalWidth?: number,
  ) {
    this.height = height;
    this.styles = styles.map((style): PartStyle => {
      if (Array.isArray(style)) {
        const tuple = style as CompatPartStyle;
        return { id: tuple[0], label: tuple[1], height: tuple[2] };
      }
      const objectStyle = style as PartStyle;
      return { id: objectStyle.id, label: objectStyle.label, height: objectStyle.height };
    });
    this.defaultLook = this.styles[0]?.id ?? '';
  }

  hasLook(look: string): boolean {
    return this.styles.some((style) => style.id === look);
  }

  resolveLook(look: string | undefined): string {
    return look !== undefined && this.hasLook(look) ? look : this.defaultLook;
  }

  heightFor(look: string | undefined): number {
    return this.styles.find((style) => style.id === look)?.height ?? this.height;
  }
}
