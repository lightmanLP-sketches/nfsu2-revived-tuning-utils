import type { CanvasSurface } from './CanvasSurface';
import type { TelemetryFrame } from './TelemetryFrame';
import type { WidgetDefinition } from './WidgetDefinition';

export interface WidgetRenderContext {
  readonly surface: CanvasSurface;
  readonly telemetry: TelemetryFrame;
  readonly width: number;
  readonly look: string;
  readonly styleOf: (id: string) => string;
}

export interface LiveWidget {
  readonly definition: WidgetDefinition;
  render(context: WidgetRenderContext): void;
}
