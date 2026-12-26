// Base JSONL pipeline for rig-telemetry files: header + non-null samples.
import { TelemetryPipeline, type PipelineDescriptor, type PipelineInput } from '../TelemetryPipeline';
import { JsonlContainer } from '../../container/jsonl/JsonlContainer';
import { READ_JSON_FIELDS } from '../../format/ReadFieldSets';
import {
  REQUIRED_COLUMNS,
  TELEMETRY_COLUMNS,
  type JsonField,
  type TelemetryCell,
  type TelemetryColumns,
  type TelemetryTake,
} from '../../format/schema/TelemetrySchema';
import { JSONL_TRACE, resolveJsonFields, type JsonlHeader } from '../../format/FieldMapping';
import { CooperativeWork } from '../../../../async/CooperativeWork';
import { SoaTableBuilder } from '../../../soa/TelemetryTable';
import { canonicalInfoColumn, isInfoColumn } from '../../format/blackbox/InfoColumns';

export interface JsonlFormatSpec {
  id: string;
  format: string;
  version: number;
  label: string;
  syntax: string;
  fields: JsonField[];
  writeFields: JsonField[];
  jsonVersion: number;
  /** Write the format's own syntax marker in the header (non-Telemetry recorder JSONL formats). */
  writeSyntax?: boolean;
  /** Keep dynamic info_* columns in this format's output. */
  includeInfoColumns?: boolean;
}

function byteText(value: unknown): string {
  const bytes: unknown[] = Array.isArray(value)
    ? value
    : value && typeof value === 'object'
      ? Object.keys(value)
          .sort((left, right) => Number(left) - Number(right))
          .map((key) => (value as Record<string, unknown>)[key])
      : [];
  let out = '';
  for (const byte of bytes) {
    if (typeof byte !== 'number' || byte < 32 || byte >= 127) break;
    out += String.fromCharCode(byte);
  }
  return out;
}

function jsonlCell(sample: Record<string, unknown>, field: JsonField): TelemetryCell {
  let raw: unknown = sample[field.key];
  if (field.axis !== undefined) {
    raw = Array.isArray(raw)
      ? raw[field.axis]
      : raw && typeof raw === 'object'
        ? ((raw as Record<string, unknown>)[field.axis] ?? (raw as Record<string, unknown>)[String(field.axis)])
        : undefined;
  }
  if (raw === undefined || raw === null) return '';
  if (typeof raw === 'number') return Number.isFinite(raw) ? (field.scale === 1 ? raw : raw * field.scale) : '';
  if (typeof raw === 'boolean') return raw ? 1 : 0;
  if (typeof raw === 'string') {
    if (field.name === 'car_model') return raw;
    const number = Number(raw);
    return raw.trim() !== '' && Number.isFinite(number) ? (field.scale === 1 ? number : number * field.scale) : raw;
  }
  if (field.name === 'car_model') return byteText(raw);
  return '';
}

export class JsonlTelemetryPipeline extends TelemetryPipeline {
  readonly descriptor: PipelineDescriptor;
  private readonly container = new JsonlContainer();

  constructor(readonly format: JsonlFormatSpec) {
    super();
    this.descriptor = {
      id: format.id + '-jsonl',
      format: format.format,
      version: format.version,
      container: 'jsonl',
      syntax: format.syntax,
      label: format.label,
      binary: false,
    };
  }

  detect(input: PipelineInput): boolean {
    if (typeof input !== 'string') return false;
    const header = this.container.parse(input).header;
    if (!header) return false;
    if (header.version === undefined) return this.format.jsonVersion === 7;
    return header.version === this.format.jsonVersion;
  }

  read(input: PipelineInput, sourceName?: string): TelemetryTake {
    if (typeof input !== 'string') throw new Error((sourceName || 'take') + ' is not a text JSONL');
    const doc = this.container.parse(input);
    const header = doc.header;
    if (!header) throw new Error((sourceName || 'take') + ' is not a telemetry JSONL');
    const declared = header.fields ?? [];
    const sampleKeys = declared.length ? declared : Object.keys(doc.samples[0] ?? {});
    const carries = (key: string): boolean =>
      declared.length ? declared.includes(key) : sampleKeys.includes(key);
    const fields = resolveJsonFields(carries, READ_JSON_FIELDS);
    for (const key of sampleKeys) {
      const name = canonicalInfoColumn(key);
      if (!name || fields.some((field) => field.name === name)) continue;
      fields.push({ key, name, scale: 1 });
    }
    const missing = REQUIRED_COLUMNS.filter((name) => !fields.some((field) => field.name === name));
    if (missing.length) {
      throw new Error((sourceName || 'take') + ' is not a telemetry JSONL (missing ' + missing.join(', ') + ')');
    }
    const builder = new SoaTableBuilder();
    for (const field of fields) builder.addColumn(field.name);
    for (const sample of doc.samples) {
      builder.beginRow();
      for (let index = 0; index < fields.length; index++) builder.setValue(index, jsonlCell(sample, fields[index]));
      builder.endRow();
    }
    return builder.build(sourceName);
  }

  private writePlan(take: TelemetryTake): { header: JsonlHeader; fields: JsonField[] } {
    const names = this.columnNames(take);
    const fields: JsonField[] = names.map((name) => {
      const field = this.format.writeFields.find((item) => item.name === name && item.axis === undefined)
        ?? this.format.writeFields.find((item) => item.name === name);
      return field ?? { key: name, name, scale: 1 };
    });
    const header: JsonlHeader = {
      trace: 'rig-telemetry',
      version: this.format.jsonVersion,
      fields: [...new Set(fields.map((field) => field.key))],
    };
    if (this.format.writeSyntax) header.syntax = this.format.syntax;
    return { header, fields };
  }

  private sampleForRow(take: TelemetryTake, fields: JsonField[], rowIndex: number): Record<string, unknown> {
    const sample: Record<string, unknown> = {};
    const arrays = new Map<string, { axis: number; value: unknown }[]>();
    for (const field of fields) {
      const raw = take.columns[field.name]?.[rowIndex];
      const finite = typeof raw === 'number' && Number.isFinite(raw);
      const value = raw === '' || raw == null || (typeof raw === 'number' && !finite)
        ? ''
        : finite && field.scale !== 1 ? raw / field.scale : raw;
      if (field.axis !== undefined) {
        const values = arrays.get(field.key) ?? [];
        values.push({ axis: field.axis, value });
        arrays.set(field.key, values);
      } else {
        sample[field.key] = value;
      }
    }
    for (const [key, values] of arrays) {
      const array = new Array(Math.max(...values.map((item) => item.axis)) + 1).fill(null);
      for (const item of values) array[item.axis] = item.value;
      sample[key] = array;
    }
    return sample;
  }

  write(take: TelemetryTake): string {
    const { header, fields } = this.writePlan(take);
    const samples: Record<string, unknown>[] = [];
    for (let rowIndex = 0; rowIndex < take.n; rowIndex++) {
      samples.push(this.sampleForRow(take, fields, rowIndex));
    }
    return this.container.serialize({ header, samples });
  }

  async writeAsync(take: TelemetryTake, work: CooperativeWork = new CooperativeWork()): Promise<string> {
    const { header, fields } = this.writePlan(take);
    const lines: string[] = [JSON.stringify({ trace: JSONL_TRACE, ...header })];
    for (let rowIndex = 0; rowIndex < take.n; rowIndex++) {
      lines.push(JSON.stringify(this.sampleForRow(take, fields, rowIndex)));
      if ((rowIndex & 0xFF) === 0) await work.checkpoint();
    }
    await work.checkpoint(true);
    return lines.join('\n') + '\n';
  }

  private columnNames(take: TelemetryTake): string[] {
    const declared = new Set(this.format.writeFields.map((field) => field.name));
    const names: string[] = TELEMETRY_COLUMNS.filter((name) => take.columns[name] && declared.has(name));
    for (const name of Object.keys(take.columns)) {
      if (names.includes(name)) continue;
      if (declared.has(name) || (this.format.includeInfoColumns && isInfoColumn(name))) names.push(name);
    }
    return names;
  }
}
