// The overlay catalogue: widget metadata, looks, presets and drawing dispatch.
import type { DrawingKit } from './kit';
import type { AddonDrawingKit, AddonPartDefinition, CarMessage, CompatPartStyle, LiveExtra, PartStyle } from './types';
import { createDefaultParts } from './parts';
import type { LivePart } from './parts/part';

export type WidgetEntry = [id: string, name: string, height: number];
export type DrawCall = (car: CarMessage, width: number) => void;

/** Parts that repeat what the game's own speedometer shows ("No speedo" hides them). */
export const SPEEDO = ['dial', 'speed', 'rpm', 'boost'];

export class LiveCatalog {
  readonly WIDGETS: WidgetEntry[] = [];
  readonly STYLES: Record<string, PartStyle[]> = {};
  readonly HEIGHT: Record<string, number> = {};
  readonly DRAW: Record<string, DrawCall> = {};
  readonly ALT: Record<string, Record<string, DrawCall>> = {};
  readonly PRESETS: Record<string, string[]> = {};
  readonly racesOnly = new Set<string>(['delta']);
  readonly ready: Record<string, (delta: import('./types').DeltaSnapshot) => boolean>;
  private readonly parts = new Map<string, LivePart>();

  constructor(
    private readonly kit: DrawingKit,
    withDelta = true,
    private readonly sectorFlash: () => boolean = () => false,
  ) {
    this.withDelta = withDelta;
    this.ready = {
      delta: (delta) => Boolean(delta.flash) || delta.status === 'ok' || delta.status === 'off' || Boolean(this.sectorFlash()),
    };
    const parts = createDefaultParts().filter((part) => withDelta || part.id !== 'delta');
    parts.forEach((part) => this.registerPart(part));
    this.PRESETS.Minimal = ['dial'];
    this.PRESETS.Racing = this.keepDelta(['delta', 'cue', 'dial', 'pedals', 'race']);
    this.PRESETS.Everything = this.WIDGETS
      .map(([id]) => id)
      .filter((id) => id !== 'speed' && id !== 'rpm' && id !== 'boost');
    this.PRESETS['No speedo'] = this.keepDelta(['delta', 'cue', 'pedals', 'tyres', 'g', 'race', 'graph']);
  }

  private withDelta: boolean;

  private keepDelta(ids: string[]): string[] {
    return this.withDelta ? ids : ids.filter((id) => id !== 'delta');
  }

  private registerPart(part: LivePart): void {
    this.parts.set(part.id, part);
    this.WIDGETS.push([part.id, part.name, part.height]);
    this.HEIGHT[part.id] = part.height;
    if (part.styles.length) this.STYLES[part.id] = [...part.styles];
    this.DRAW[part.id] = (car, width) => part.draw(this.kit, car, width);
    const alternatives: Record<string, DrawCall> = {};
    part.styles.slice(1).forEach((style) => {
      alternatives[style.id] = (car, width) => part.drawStyle(style.id, this.kit, car, width);
    });
    if (Object.keys(alternatives).length) this.ALT[part.id] = alternatives;
  }

  private normaliseStyles(styles: readonly (PartStyle | CompatPartStyle)[]): PartStyle[] {
    return styles.map((style) => Array.isArray(style)
      ? { id: style[0], label: style[1], height: style[2] }
      : { id: (style as PartStyle).id, label: (style as PartStyle).label, height: (style as PartStyle).height });
  }

  /** Registers an add-on part and keeps WIDGETS/PRESETS/STYLES/DRAW/ALT in sync. */
  registerAddon(part: AddonPartDefinition, makeKit: () => AddonDrawingKit): LiveExtra | null {
    if (this.WIDGETS.some(([id]) => id === part.id)) return null;
    const afterIndex = part.after ? this.WIDGETS.findIndex(([id]) => id === part.after) : -1;
    this.WIDGETS.splice(afterIndex < 0 ? this.WIDGETS.length : afterIndex + 1, 0, [part.id, part.name, part.height]);
    this.HEIGHT[part.id] = part.height;
    if (part.racesOnly) this.racesOnly.add(part.id);
    if (part.ready) this.ready[part.id] = part.ready;
    const everything = this.PRESETS.Everything;
    if (!everything.includes(part.id)) {
      const afterPreset = part.after ? everything.indexOf(part.after) : -1;
      everything.splice(afterPreset < 0 ? everything.length : afterPreset + 1, 0, part.id);
    }
    if (part.styles) this.STYLES[part.id] = this.normaliseStyles(part.styles);
    this.DRAW[part.id] = (car, width) => part.draw(makeKit(), car, width);
    if (part.alt) {
      this.ALT[part.id] = Object.fromEntries(
        Object.entries(part.alt).map(([look, draw]) => [look, (car: CarMessage, width: number) => draw(makeKit(), car, width)]),
      );
    }
    return part;
  }

  lookFor(id: string, requested: string | undefined): string {
    const styles = this.STYLES[id];
    if (!styles || !styles.length) return '';
    return styles.some((style) => style.id === requested) ? requested! : styles[0].id;
  }

  heightFor(id: string, look: string): number {
    const styles = this.STYLES[id];
    return styles?.find((style) => style.id === look)?.height ?? this.HEIGHT[id];
  }

  draw(id: string, look: string, car: CarMessage, width: number): void {
    const draw = this.ALT[id]?.[look] ?? this.DRAW[id];
    draw(car, width);
  }
}

export function createCatalog(kit: DrawingKit, withDelta = true, sectorFlash: () => boolean = () => false): LiveCatalog {
  return new LiveCatalog(kit, withDelta, sectorFlash);
}
