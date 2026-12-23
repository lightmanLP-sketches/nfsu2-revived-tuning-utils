// Pipeline for external result sheets: closes one format-version + container pair.
// Unlike telemetry pipelines these carry result rows, not telemetry samples.
import type { PipelineDescriptor } from './TelemetryPipeline';
import type { RaceSheet } from '../format/site/race-sheet/schema/RaceSheetSchema';

export abstract class RaceSheetPipeline {
  abstract readonly descriptor: PipelineDescriptor;

  abstract detect(input: string): boolean;

  abstract read(input: string, sourceName?: string): RaceSheet[];
}
