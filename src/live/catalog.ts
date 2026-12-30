// The overlay catalogue: widget metadata, looks, presets and drawing dispatch.
import type { AddonPartDefinition, DeltaSnapshot, LiveExtra, PartStyle } from './types';
import { AddonWidget } from './overlay/AddonWidget';
import type { LiveWidget, WidgetRenderContext } from './overlay/Widget';
import type { WidgetDefinition } from './overlay/WidgetDefinition';
import { createDefaultWidgets } from './overlay/widgets';

export type WidgetEntry = [id: string, name: string, height: number];

/** Parts that repeat what the game's own speedometer shows ("No speedo" hides them). */
export const SPEEDO = ['dial', 'speed', 'rpm', 'boost'];

export class LiveCatalog {
  readonly WIDGETS: WidgetEntry[] = [];
  readonly STYLES: Record<string, PartStyle[]> = {};
  readonly HEIGHT: Record<string, number> = {};
  readonly PRESETS: Record<string, string[]> = {};
  readonly racesOnly = new Set<string>(['delta']);
  readonly ready: Record<string, (delta: DeltaSnapshot) => boolean>;
  private readonly widgets = new Map<string, LiveWidget>();
  private readonly withDelta: boolean;

  constructor(
    withDelta = true,
    private readonly sectorFlash: () => boolean = () => false,
  ) {
    this.withDelta = withDelta;
    this.ready = {
      delta: (delta) => !delta.disabled && (Boolean(delta.flash) || delta.status === 'ok' || delta.status === 'off' || Boolean(this.sectorFlash())),
    };
    createDefaultWidgets(withDelta).forEach((widget) => this.register(widget));
    this.PRESETS.Minimal = ['dial'];
    this.PRESETS.Racing = this.keepDelta(__TARGET__ === 'widget' ? ['dial', 'pedals'] : ['delta', 'cue', 'dial', 'pedals', 'race']);
    this.PRESETS.Everything = this.WIDGETS
      .map(([id]) => id)
      .filter((id) => id !== 'speed' && id !== 'rpm' && id !== 'boost');
    this.PRESETS['No speedo'] = this.keepDelta(__TARGET__ === 'widget' ? ['pedals', 'tyres', 'g', 'graph'] : ['delta', 'cue', 'pedals', 'tyres', 'g', 'race', 'graph']);
  }

  private keepDelta(ids: string[]): string[] {
    return this.withDelta ? ids : ids.filter((id) => id !== 'delta');
  }

  private register(widget: LiveWidget): void {
    const definition = widget.definition;
    this.widgets.set(definition.id, widget);
    this.WIDGETS.push([definition.id, definition.name, definition.height]);
    this.HEIGHT[definition.id] = definition.height;
    if (definition.styles.length) this.STYLES[definition.id] = [...definition.styles];
  }

  /** Registers an add-on widget and keeps WIDGETS/PRESETS/STYLES in sync. */
  registerAddon(part: AddonPartDefinition): LiveExtra | null {
    if (this.widgets.has(part.id)) return null;
    const widget = new AddonWidget(part);
    const definition: WidgetDefinition = widget.definition;
    this.widgets.set(definition.id, widget);
    const afterIndex = part.after ? this.WIDGETS.findIndex(([id]) => id === part.after) : -1;
    this.WIDGETS.splice(afterIndex < 0 ? this.WIDGETS.length : afterIndex + 1, 0, [definition.id, definition.name, definition.height]);
    this.HEIGHT[definition.id] = definition.height;
    if (part.racesOnly) this.racesOnly.add(definition.id);
    if (part.ready) this.ready[definition.id] = part.ready;
    const everything = this.PRESETS.Everything;
    if (!everything.includes(definition.id)) {
      const afterPreset = part.after ? everything.indexOf(part.after) : -1;
      everything.splice(afterPreset < 0 ? everything.length : afterPreset + 1, 0, definition.id);
    }
    if (definition.styles.length) this.STYLES[definition.id] = [...definition.styles];
    return part;
  }

  hasWidget(id: string): boolean {
    return this.widgets.has(id);
  }

  /** The narrower width a part can use as a free-layout piece, or null when it has none. */
  minimalWidthOf(id: string): number | null {
    return this.widgets.get(id)?.definition.minimalWidth ?? null;
  }

  hasLook(id: string, look: string): boolean {
    return this.widgets.get(id)?.definition.hasLook(look) ?? false;
  }

  lookFor(id: string, requested: string | undefined): string {
    const widget = this.widgets.get(id);
    if (!widget || !widget.definition.styles.length) return '';
    return widget.definition.resolveLook(requested);
  }

  heightFor(id: string, look: string): number {
    const widget = this.widgets.get(id);
    return widget ? widget.definition.heightFor(look) : (this.HEIGHT[id] ?? 0);
  }

  draw(id: string, look: string, context: WidgetRenderContext): void {
    const widget = this.widgets.get(id);
    if (!widget) return;
    widget.render({ ...context, look: widget.definition.resolveLook(look) });
  }
}

export function createCatalog(withDelta = true, sectorFlash: () => boolean = () => false): LiveCatalog {
  return new LiveCatalog(withDelta, sectorFlash);
}
