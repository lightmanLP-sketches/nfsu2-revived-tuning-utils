// Base CSV pipeline: container parsing plus generic field mapping. Concrete
// pipelines only supply their format version descriptor.
import { TelemetryPipeline, type PipelineDescriptor, type PipelineInput } from '../TelemetryPipeline';
import { CsvContainer, numberText, type CsvTable } from '../../container/csv/CsvContainer';
import { READ_CSV_SOURCE, READ_PREFER } from '../../format/ReadFieldSets';
import {
  REQUIRED_COLUMNS,
  TELEMETRY_COLUMNS,
  type Column,
  type JsonField,
  type PreferTable,
  type ResolvedColumns,
  type SourceTable,
  type TelemetryCell,
  type TelemetryColumns,
  type TelemetryTake,
} from '../../format/schema/TelemetrySchema';
import { resolveCsvColumns } from '../../format/FieldMapping';
import { canonicalInfoColumn } from '../../format/blackbox/InfoColumns';

export interface CsvFormatSpec {
  id: string;
  format: string;
  version: number;
  label: string;
  syntax: string;
  sourceTable: SourceTable;
  writeSource: SourceTable;
  csvSignature: string[];
  prefer: PreferTable;
}

function cellFromText(text: string, scale: number): TelemetryCell {
  const trimmed = text.trim();
  if (trimmed === '') return '';
  const value = Number(trimmed);
  if (Number.isFinite(value)) return scale === 1 ? value : value * scale;
  return trimmed === 'true' ? 1 : trimmed === 'false' ? 0 : text;
}

export class CsvTelemetryPipeline extends TelemetryPipeline {
  readonly descriptor: PipelineDescriptor;
  private readonly container = new CsvContainer();
  private readonly writeByInternal = new Map<string, [string, number]>();

  constructor(readonly format: CsvFormatSpec) {
    super();
    this.descriptor = {
      id: format.id + '-csv',
      format: format.format,
      version: format.version,
      container: 'csv',
      syntax: format.syntax,
      label: format.label,
      binary: false,
    };
    for (const [external, [internal, scale]] of Object.entries(format.writeSource)) {
      const previous = this.writeByInternal.get(internal);
      if (!previous || (previous[1] !== 1 && scale === 1)) this.writeByInternal.set(internal, [external, scale]);
    }
  }

  detect(input: PipelineInput): boolean {
    if (typeof input !== 'string' || !this.format.csvSignature.length) return false;
    const first = input.split(/\r?\n/, 1)[0] ?? '';
    const header = this.container.parse(first).header;
    return this.format.csvSignature.every((name) => header.includes(name));
  }

  read(input: PipelineInput, sourceName?: string): TelemetryTake {
    if (typeof input !== 'string') throw new Error((sourceName || 'take') + ' is not a text CSV');
    const table = this.container.parse(input);
    if (table.rows.length === 0) throw new Error((sourceName || 'take') + ' has no driving data');
    const resolved = resolveCsvColumns(table.header, READ_CSV_SOURCE, this.format.prefer ?? READ_PREFER);
    const columns = [...resolved.columns];
    for (let index = 0; index < table.header.length; index++) {
      const canonical = canonicalInfoColumn(table.header[index]);
      if (!canonical || columns.some((column) => column.name === canonical)) continue;
      columns.push({ name: canonical, index, scale: 1 });
      resolved.source[canonical] = table.header[index];
    }
    const missing = REQUIRED_COLUMNS.filter((name) => !resolved.source[name]);
    if (missing.length) {
      throw new Error((sourceName || 'take') + ' is not a telemetry CSV (missing ' + missing.join(', ') + ')');
    }
    const result: TelemetryColumns = {};
    for (const column of columns) result[column.name] = new Array<TelemetryCell>(table.rows.length).fill('');
    for (let rowIndex = 0; rowIndex < table.rows.length; rowIndex++) {
      const cells = table.rows[rowIndex];
      for (const column of columns) {
        result[column.name][rowIndex] = cellFromText(cells[column.index] ?? '', column.scale);
      }
    }
    return { columns: result, n: table.rows.length, sourceName };
  }

  write(take: TelemetryTake): string {
    const names = this.columnNames(take);
    const header = names.map((name) => this.writeByInternal.get(name)?.[0] ?? name);
    const rows: string[][] = [];
    for (let rowIndex = 0; rowIndex < take.n; rowIndex++) {
      rows.push(names.map((name) => {
        const scale = this.writeByInternal.get(name)?.[1] ?? 1;
        const value = take.columns[name]?.[rowIndex];
        const out = typeof value === 'number' && scale !== 1 ? value / scale : value;
        return typeof out === 'number' ? numberText(out) : String(out ?? '');
      }));
    }
    return this.container.serialize({ header, rows });
  }

  private columnNames(take: TelemetryTake): string[] {
    const names: string[] = TELEMETRY_COLUMNS.filter((name) => take.columns[name]);
    for (const name of Object.keys(take.columns)) if (!names.includes(name)) names.push(name);
    return names;
  }
}
