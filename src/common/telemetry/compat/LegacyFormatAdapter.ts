// Compatibility adapter over the new container/format/pipeline layers. It
// keeps the old adapter method surface for callers not yet migrated.
import { CsvTelemetryPipeline } from './pipeline/text/CsvTelemetryPipeline';
import { JsonlTelemetryPipeline } from './pipeline/text/JsonlTelemetryPipeline';
import { READ_CSV_SOURCE, READ_JSON_FIELDS, READ_PREFER } from './format/ReadFieldSets';
import { resolveCsvColumns, resolveJsonFields, type JsonlHeader } from './format/FieldMapping';
import { jsonlHeader } from './container/jsonl/JsonlContainer';
import type {
  JsonField,
  PreferTable,
  ResolvedColumns,
  SourceTable,
  TelemetryTake,
} from './format/schema/TelemetrySchema';

export interface LegacyAdapterOptions {
  id: string;
  version: number;
  label: string;
  writeCsvSource: SourceTable;
  writeJsonFields: JsonField[];
  csvSignature?: string[];
  jsonVersion?: number;
  /** Temporary format: identifies itself in the JSONL header. */
  temporary?: boolean;
  jsonlSyntax?: string;
}

export class FormatAdapter {
  readonly id: string;
  readonly version: number;
  readonly label: string;
  private readonly writeCsvSource: SourceTable;
  private readonly writeJsonFields: JsonField[];
  private readonly csvSignature: string[];
  private readonly jsonVersion?: number;
  private readonly csvWriteByInternal = new Map<string, [string, number]>();
  private readonly jsonWriteByInternal = new Map<string, JsonField>();
  private readonly csvPipeline: CsvTelemetryPipeline;
  private readonly jsonlPipeline: JsonlTelemetryPipeline;

  constructor(options: LegacyAdapterOptions) {
    this.id = options.id;
    this.version = options.version;
    this.label = options.label;
    this.writeCsvSource = options.writeCsvSource;
    this.writeJsonFields = options.writeJsonFields;
    this.csvSignature = options.csvSignature ?? [];
    this.jsonVersion = options.jsonVersion ?? options.version;
    for (const field of options.writeJsonFields) {
      if (!this.jsonWriteByInternal.has(field.name)) this.jsonWriteByInternal.set(field.name, field);
    }
    for (const [external, [internal, scale]] of Object.entries(options.writeCsvSource)) {
      const previous = this.csvWriteByInternal.get(internal);
      if (!previous || (previous[1] !== 1 && scale === 1)) this.csvWriteByInternal.set(internal, [external, scale]);
    }
    this.csvPipeline = new CsvTelemetryPipeline({
      id: this.id,
      format: this.id,
      version: this.version,
      label: this.label,
      syntax: this.id,
      sourceTable: READ_CSV_SOURCE,
      writeSource: this.writeCsvSource,
      csvSignature: this.csvSignature,
      prefer: READ_PREFER,
    });
    this.jsonlPipeline = new JsonlTelemetryPipeline({
      id: this.id,
      format: this.id,
      version: this.version,
      label: this.label,
      syntax: options.jsonlSyntax ?? this.id,
      fields: READ_JSON_FIELDS,
      writeFields: this.writeJsonFields,
      jsonVersion: this.version,
      temporary: options.temporary,
    });
  }

  mapName(name: string, encoding: 'csv' | 'jsonl'): string {
    if (encoding === 'csv') return this.csvWriteByInternal.get(name)?.[0] ?? name;
    return this.jsonWriteByInternal.get(name)?.key ?? name;
  }

  mapExternalName(external: string, encoding: 'csv' | 'jsonl'): string | undefined {
    if (encoding === 'csv') return READ_CSV_SOURCE[external]?.[0];
    return READ_JSON_FIELDS.find((field) => field.key === external)?.name;
  }

  detect(text: string): boolean {
    const head = jsonlHeader(text);
    if (head) {
      if (this.jsonVersion !== undefined && head.version !== undefined) return head.version === this.jsonVersion;
      const fields = head.fields ?? [];
      const ownKeys = this.writeJsonFields.map((field) => field.key);
      return ownKeys.some((key) => fields.includes(key));
    }
    if (!this.csvSignature.length) return false;
    const first = text.split(/\r?\n/, 1)[0] ?? '';
    const header = first.split(',').map((name) => name.trim().replace(/^"|"$/g, ''));
    return this.csvSignature.every((name) => header.includes(name));
  }

  resolveCsvColumns(head: string[]): ResolvedColumns {
    return resolveCsvColumns(head, READ_CSV_SOURCE, READ_PREFER);
  }

  resolveJsonFields(head: JsonlHeader, lines: string[]): JsonField[] {
    const declared = head.fields ?? [];
    let sampleKeys: string[] = [];
    if (!declared.length) {
      try {
        const probe: unknown = JSON.parse(lines[1] || '');
        if (probe && typeof probe === 'object' && !Array.isArray(probe)) sampleKeys = Object.keys(probe);
      } catch {
        sampleKeys = [];
      }
    }
    const carries = (key: string): boolean => declared.length ? declared.includes(key) : sampleKeys.includes(key);
    return resolveJsonFields(carries, READ_JSON_FIELDS);
  }

  read(text: string, sourceName?: string): TelemetryTake {
    if (jsonlHeader(text)) return this.jsonlPipeline.read(text, sourceName);
    return this.csvPipeline.read(text, sourceName);
  }

  write(take: TelemetryTake, encoding: 'csv' | 'jsonl'): string {
    return encoding === 'jsonl' ? this.jsonlPipeline.write(take) : this.csvPipeline.write(take);
  }
}
