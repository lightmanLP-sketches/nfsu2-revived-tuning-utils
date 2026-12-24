import type { AddonDrawingKit, AddonPartDefinition } from '../types';
import { WidgetDefinition } from './WidgetDefinition';
import type { LiveWidget, WidgetRenderContext } from './Widget';

/** Adapts the public add-on callback contract to an overlay widget. */
export class AddonWidget implements LiveWidget {
  readonly definition: WidgetDefinition;

  constructor(private readonly part: AddonPartDefinition) {
    this.definition = new WidgetDefinition(part.id, part.name, part.height, part.styles);
  }

  render(context: WidgetRenderContext): void {
    const drawingKit = this.drawingKit(context);
    const alt = this.part.alt?.[context.look];
    if (alt) alt(drawingKit, context.telemetry.car, context.width);
    else this.part.draw(drawingKit, context.telemetry.car, context.width);
  }

  private drawingKit({ surface, telemetry, styleOf }: WidgetRenderContext): AddonDrawingKit {
    return {
      g: surface.context,
      C: surface.colors,
      text: (text, x, y, size, color, align, weight) => surface.text(text, x, y, size, color, align, weight),
      label: (text, x, y, size, color, align, weight) => surface.label(text, x, y, size, color, align, weight),
      bare: () => surface.bare,
      arranging: () => telemetry.now <= telemetry.arrangeUntil,
      bar: (x, y, width, height, value, color) => surface.bar(x, y, width, height, value, color),
      clamp: (value) => telemetry.clamp(value),
      num: (value) => telemetry.number(value),
      lapClock: (seconds) => telemetry.lapClock(seconds),
      kmhShown: (kmh) => telemetry.kmhShown(kmh),
      unitText: () => telemetry.unitText(),
      best: () => telemetry.delta,
      styleOf,
      theme: surface.theme,
    };
  }
}
