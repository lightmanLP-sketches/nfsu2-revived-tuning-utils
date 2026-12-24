// Compatibility facade over the canonical container/format/pipeline layers.
// The old adapter method surface stays, but parsing and writing are delegated
// to the versioned pipelines instead of a second generic implementation.
import { CsvTelemetryPipeline, type CsvFormatSpec } from './pipeline/text/CsvTelemetryPipeline';
import { JsonlTelemetryPipeline, type JsonlFormatSpec } from './pipeline/text/JsonlTelemetryPipeline';
import { READ_CSV_SOURCE, READ_JSON_FIELDS, READ_PREFER } from './format/ReadFieldSets';
import { resolveCsvColumns, resolveJsonFields, type JsonlHeader } from './format/FieldMapping';
import { jsonlHeader } from './container/jsonl/JsonlContainer';
import { CooperativeWork } from '../../async/CooperativeWork';
import type {
  JsonField,
  PreferTable,
  ResolvedColumns,
  SourceTable,
  TelemetryTake,
} from './format/schema/TelemetrySchema';

export interface CompatAdapterOptions {
  id: string;
  version: number;
  label: string;
  /** Canonical pipelines to which reading/writing is delegated. */
  csvPipeline?: CsvTelemetryPipeline;
  jsonlPipeline?: JsonlTelemetryPipeline;
  /** Compat construction fallback for standalone adapters. */
  writeCsvSource?: SourceTable;
  writeJsonFields?: JsonField[];
  csvSignature?: string[];
  jsonVersion?: number;
  jsonlSyntax?: string;
}

export class FormatAdapter {
  readonly id: string;
  readonly version: number;
  readonly label: string;
  readonly csvPipeline: CsvTelemetryPipeline;
  readonly jsonlPipeline: JsonlTelemetryPipeline;
  private readonly csvSignatureOverride?: string[];
  private readonly jsonVersionOverride?: number;

  constructor(options: CompatAdapterOptions) {
    this.id = options.id;
    this.version = options.version;
    this.label = options.label;
    this.csvPipeline = options.csvPipeline ?? new CsvTelemetryPipeline(this.csvSpec(options));
    this.jsonlPipeline = options.jsonlPipeline ?? new JsonlTelemetryPipeline(this.jsonlSpec(options));
    this.csvSignatureOverride = options.csvSignature;
    this.jsonVersionOverride = options.jsonVersion;
  }

  private csvSpec(options: CompatAdapterOptions): CsvFormatSpec {
    return {
      id: options.id,
      format: options.id,
      version: options.version,
      label: options.label,
      syntax: options.id,
      sourceTable: READ_CSV_SOURCE,
      writeSource: options.writeCsvSource ?? {},
      csvSignature: options.csvSignature ?? [],
      prefer: READ_PREFER,
    };
  }

  private jsonlSpec(options: CompatAdapterOptions): JsonlFormatSpec {
    return {
      id: options.id,
      format: options.id,
      version: options.version,
      label: options.label,
      syntax: options.jsonlSyntax ?? options.id,
      fields: READ_JSON_FIELDS,
      writeFields: options.writeJsonFields ?? [],
      jsonVersion: options.jsonVersion ?? options.version,
    };
  }

  private get csvSignature(): string[] {
    return this.csvSignatureOverride ?? this.csvPipeline.format.csvSignature;
  }

  private get jsonVersion(): number {
    return this.jsonVersionOverride ?? this.jsonlPipeline.format.jsonVersion;
  }

  private get writeCsvSource(): SourceTable {
    return this.csvPipeline.format.writeSource;
  }

  private get writeJsonFields(): JsonField[] {
    return this.jsonlPipeline.format.writeFields;
  }

  private get prefer(): PreferTable {
    return this.csvPipeline.format.prefer;
  }

  mapName(name: string, encoding: 'csv' | 'jsonl'): string {
    if (encoding === 'csv') {
      let mapped = name;
      let mappedScale = 1;
      for (const [internal, [external, scale]] of Object.entries(this.writeCsvSource)) {
        if (internal !== name) continue;
        if (scale !== 1 && mappedScale === 1) {
          mapped = external;
          mappedScale = scale;
        } else if (mappedScale === 1 && mapped === name) {
          mapped = external;
          mappedScale = scale;
        }
      }
      return mapped;
    }
    return this.writeJsonFields.find((field) => field.name === name)?.key ?? name;
  }

  mapExternalName(external: string, encoding: 'csv' | 'jsonl'): string | undefined {
    if (encoding === 'csv') return READ_CSV_SOURCE[external]?.[0];
    return READ_JSON_FIELDS.find((field) => field.key === external)?.name;
  }

  detect(text: string): boolean {
    const head = jsonlHeader(text);
    if (head) {
      if (head.version !== undefined) return head.version === this.jsonVersion;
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
    return resolveCsvColumns(head, READ_CSV_SOURCE, this.prefer);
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

  readAsync(text: string, sourceName?: string, work: CooperativeWork = new CooperativeWork()): Promise<TelemetryTake> {
    if (jsonlHeader(text)) return this.jsonlPipeline.readAsync(text, sourceName, work);
    return this.csvPipeline.readAsync(text, sourceName, work);
  }

  write(take: TelemetryTake, encoding: 'csv' | 'jsonl'): string {
    return encoding === 'jsonl' ? this.jsonlPipeline.write(take) : this.csvPipeline.write(take);
  }

  async writeAsync(
    take: TelemetryTake,
    encoding: 'csv' | 'jsonl',
    work: CooperativeWork = new CooperativeWork(),
  ): Promise<string> {
    const written = encoding === 'jsonl'
      ? await this.jsonlPipeline.writeAsync(take, work)
      : await this.csvPipeline.writeAsync(take, work);
    if (typeof written !== 'string') throw new Error(this.id + ' did not write text');
    return written;
  }
}
