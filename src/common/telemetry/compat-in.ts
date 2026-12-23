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
import { numberText, splitCsvRow as splitRow } from './compat/container/csv/CsvContainer';
import { V4_TEMPORARY_COLUMNS } from './compat/format/blackbox/v4/BlackboxV4SourceTable';

export type { Column, JsonField, ResolvedColumns };
export { CANONICAL_COLUMNS, REQUIRED_COLUMNS, V4_TEMPORARY_COLUMNS, jsonlHeader, isJsonl };

/** Back-compat name for the union of accepted CSV naming sets. */
const SOURCE = READ_CSV_SOURCE;
/** Back-compat name for the union of accepted JSONL naming sets. */
const JSONL_FIELDS = READ_JSON_FIELDS;

/** Resolve a CSV header into canonical columns (delegates to the compat layer). */
function resolveColumns(head: string[]): ResolvedColumns {
  return resolveCsvColumns(head, READ_CSV_SOURCE, READ_PREFER);
}

function readColumn(
  rows: string[][],
  index: Record<string, number>,
  source: string,
  scale: number,
): string[] {
  return rows.map((row) => {
    const text = (row[index[source]] ?? '').trim();
    if (text === '') return '';
    const value = Number(text);
    if (!Number.isFinite(value)) return text;
    return scale === 1 ? text : numberText(value * scale);
  });
}

function toColumns(text: string): string {
  const lines = String(text).split(/\r?\n/).filter((line) => line.trim() !== '');
  if (lines.length < 2) return '';

  const head = splitRow(lines[0]).map((name) => name.trim());
  const { index, source, columns: mapped } = resolveColumns(head);

  if (REQUIRED_COLUMNS.some((target) => !source[target])) return '';

  const rows = lines.slice(1).map(splitRow);
  const values: Record<string, string[]> = {};
  for (const column of mapped) {
    values[column.name] = readColumn(rows, index, source[column.name], column.scale);
  }

  // The two columns a file may omit: both are rebuildable from what it has.
  if (!values.dt_s && values.time_s) {
    values.dt_s = values.time_s.map((text, i) => {
      if (i === 0) return '';
      const now = Number(text);
      const before = Number(values.time_s[i - 1]);
      return Number.isFinite(now) && Number.isFinite(before) ? numberText(now - before) : '';
    });
  }
  if (!values.distance_m && values.pos_x && values.pos_y) {
    let total = 0;
    values.distance_m = values.pos_x.map((text, i) => {
      if (i === 0) return '0';
      const step = Math.hypot(
        Number(values.pos_x[i]) - Number(values.pos_x[i - 1]),
        Number(values.pos_y[i]) - Number(values.pos_y[i - 1]),
      );
      if (Number.isFinite(step) && step < 25) total += step;
      return numberText(total);
    });
  }

  const columns = mapped.map((column) => column.name).filter((target) => values[target]);
  for (const target of Object.keys(values)) {
    if (!columns.includes(target)) columns.push(target);
  }

  const out = [columns.join(',')];
  for (let i = 0; i < rows.length; i++) {
    out.push(columns.map((target) => String(values[target][i] ?? '').replace(/,/g, ' ')).join(','));
  }
  return out.join('\r\n') + '\r\n';
}

const toBlackbox = toColumns;
export {
  toColumns,
  toBlackbox,
  resolveColumns,
  SOURCE,
  JSONL_FIELDS,
};
