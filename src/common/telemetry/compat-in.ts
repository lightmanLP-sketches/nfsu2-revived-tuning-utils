// One reader for the shapes this project meets, all turned into the same
// canonical columns. The versioned adapters live in `./compat/`; this file is
// the existing public facade over their naming tables and conversion rules.
//
// Units come out fixed: metres, seconds, m/s, radians per second, and degrees
// for `slip_deg` / `steer_deg`, the way the site's export names them. A source
// column this table does not know is dropped - nothing is guessed.
import {
  TELEMETRY_COLUMNS as CANONICAL_COLUMNS,
  REQUIRED_COLUMNS,
  type Column,
  type JsonField,
  type ResolvedColumns,
} from './compat/format/schema/TelemetrySchema';
import { READ_CSV_SOURCE, READ_JSON_FIELDS, READ_PREFER } from './compat/format/ReadFieldSets';
import { resolveCsvColumns } from './compat/format/FieldMapping';
import { jsonlHeader, isJsonl } from './compat/container/jsonl/JsonlContainer';
import { telemetryRecorderCsvV1Pipeline } from './compat/pipeline/site/telemetry-recorder/csv/v1/TelemetryRecorderCsvV1Pipeline';
import { telemetryPipelines } from './compat/pipeline/TelemetryPipelineRegistry';
import type { TelemetryTake } from './compat/format/schema/TelemetrySchema';
import { V4_COLUMNS } from './compat/format/blackbox/v4/BlackboxV4SourceTable';

export type { Column, JsonField, ResolvedColumns };
export { CANONICAL_COLUMNS, REQUIRED_COLUMNS, V4_COLUMNS, jsonlHeader, isJsonl };

/** Back-compat name for the union of accepted CSV naming sets. */
const SOURCE = READ_CSV_SOURCE;
/** Back-compat name for the union of accepted JSONL naming sets. */
const JSONL_FIELDS = READ_JSON_FIELDS;

/** Resolve a CSV header into canonical columns (delegates to the compat layer). */
function resolveColumns(head: string[]): ResolvedColumns {
  return resolveCsvColumns(head, READ_CSV_SOURCE, READ_PREFER);
}

function withDerivedColumns(take: TelemetryTake): TelemetryTake {
  const columns = { ...take.columns };
  if (!columns.dt_s && columns.time_s) {
    columns.dt_s = columns.time_s.map((value, index) => {
      if (index === 0) return '';
      const now = Number(value);
      const before = Number(columns.time_s[index - 1]);
      return Number.isFinite(now) && Number.isFinite(before) ? now - before : '';
    });
  }
  if (!columns.distance_m && columns.pos_x && columns.pos_y) {
    let total = 0;
    columns.distance_m = columns.pos_x.map((value, index) => {
      if (index === 0) return 0;
      const step = Math.hypot(
        Number(columns.pos_x[index]) - Number(columns.pos_x[index - 1]),
        Number(columns.pos_y[index]) - Number(columns.pos_y[index - 1]),
      );
      if (Number.isFinite(step) && step < 25) total += step;
      return total;
    });
  }
  return { ...take, columns };
}

function toColumns(text: string): string {
  const lines = String(text).split(/\r?\n/).filter((line) => line.trim() !== '');
  if (lines.length < 2) return '';
  const pipeline = telemetryPipelines.detect(text) ?? telemetryRecorderCsvV1Pipeline;
  try {
    const result = pipeline.read(text);
    if (result instanceof Promise) return '';
    return telemetryRecorderCsvV1Pipeline.write(withDerivedColumns(result)) as string;
  } catch {
    return '';
  }
}

const toBlackbox = toColumns;
export {
  toColumns,
  toBlackbox,
  resolveColumns,
  SOURCE,
  JSONL_FIELDS,
};
