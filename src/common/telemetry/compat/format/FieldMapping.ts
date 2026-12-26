// Field-name mapping shared by format descriptors: external names are resolved
// into internal schema names; unknown external columns are dropped.
import {
  TELEMETRY_COLUMNS,
  type Column,
  type JsonField,
  type PreferTable,
  type ResolvedColumns,
  type SourceTable,
  type TelemetryCell,
} from './schema/TelemetrySchema';

/** The site's JSONL trace marker in the header line. */
export const JSONL_TRACE = 'rig-telemetry';

/** Parsed rig-telemetry JSONL header line. */
export interface JsonlHeader {
  trace: string;
  version?: number;
  fields?: string[];
  [key: string]: unknown;
}

export function toJsonlHeader(value: unknown): JsonlHeader | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const head = value as Record<string, unknown>;
  if (head.trace !== JSONL_TRACE) return null;
  return {
    ...head,
    trace: JSONL_TRACE,
    version: typeof head.version === 'number' ? head.version : undefined,
    fields: Array.isArray(head.fields) ? head.fields.map(String) : undefined,
  };
}

/** One CSV/recorder cell text to the canonical value: blank, scaled number, flag, or text. */
export function cellFromText(text: string, scale: number): TelemetryCell {
  const trimmed = text.trim();
  if (trimmed === '') return '';
  const value = Number(trimmed);
  if (Number.isFinite(value)) return scale === 1 ? value : value * scale;
  return trimmed === 'true' ? 1 : trimmed === 'false' ? 0 : text;
}

/** Resolve a CSV header into internal columns. */
export function resolveCsvColumns(
  head: string[],
  sourceTable: SourceTable,
  prefer: PreferTable = {},
): ResolvedColumns {
  const index: Record<string, number> = {};
  head.forEach((name, at) => {
    index[name.trim()] = at;
  });
  const source: Record<string, string> = {};
  for (const name of Object.keys(sourceTable)) {
    if (index[name] === undefined) continue;
    const target = sourceTable[name][0];
    if (source[target] === undefined) source[target] = name;
  }
  for (const target of Object.keys(prefer)) {
    for (const name of prefer[target]) {
      if (index[name] !== undefined) {
        source[target] = name;
        break;
      }
    }
  }
  const names: string[] = TELEMETRY_COLUMNS.filter((target) => source[target] !== undefined);
  for (const target of Object.keys(source)) if (!names.includes(target)) names.push(target);
  const columns: Column[] = names.map((target) => ({
    name: target,
    index: index[source[target]],
    scale: sourceTable[source[target]]?.[1] ?? 1,
  }));
  return { index, source, columns };
}

export function resolveJsonFields(
  carries: (key: string) => boolean,
  fields: JsonField[],
): JsonField[] {
  const first = new Map<string, JsonField>();
  for (const field of fields) {
    if (!carries(field.key) || first.has(field.name)) continue;
    first.set(field.name, field);
  }
  return [...first.values()];
}

export function sourceTableToJsonFields(source: SourceTable): JsonField[] {
  return Object.entries(source).map(([key, [name, scale]]) => ({ key, name, scale }));
}
