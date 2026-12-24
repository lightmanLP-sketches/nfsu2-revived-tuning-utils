// Descriptor-driven format construction. Version files declare their native
// tables and signatures as data; containers and pipelines stay generic.
import type { CsvFormatSpec } from '../pipeline/text/CsvTelemetryPipeline';
import type { JsonlFormatSpec } from '../pipeline/text/JsonlTelemetryPipeline';

export type TelemetryCsvFormatSpec = CsvFormatSpec;
export type TelemetryJsonlFormatSpec = JsonlFormatSpec;
export type TelemetryDualFormatSpec = CsvFormatSpec & JsonlFormatSpec;

export function defineCsvFormat(spec: CsvFormatSpec): CsvFormatSpec {
  return spec;
}

export function defineJsonlFormat(spec: JsonlFormatSpec): JsonlFormatSpec {
  return spec;
}

export function defineDualFormat(
  identity: Pick<CsvFormatSpec, 'id' | 'format' | 'version' | 'label' | 'syntax'>,
  csv: Omit<CsvFormatSpec, 'id' | 'format' | 'version' | 'label' | 'syntax'>,
  jsonl: Omit<JsonlFormatSpec, 'id' | 'format' | 'version' | 'label' | 'syntax'>,
): TelemetryDualFormatSpec {
  return { ...identity, ...csv, ...jsonl };
}
