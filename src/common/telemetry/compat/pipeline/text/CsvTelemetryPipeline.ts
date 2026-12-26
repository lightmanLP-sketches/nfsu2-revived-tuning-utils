// Base CSV pipeline: container parsing plus generic field mapping. Concrete
// pipelines only supply their format version descriptor.
import { TelemetryPipeline, type PipelineDescriptor, type PipelineInput } from '../TelemetryPipeline';
import { CsvContainer, numberText, quoteCsvCell, type CsvTable } from '../../container/csv/CsvContainer';
import { READ_PREFER } from '../../format/ReadFieldSets';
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
import { cellFromText } from '../../format/FieldMapping';
import { resolveTelemetryColumns } from '../../format/ColumnPlan';
import { CooperativeWork } from '../../../../async/CooperativeWork';
import { SoaTableBuilder } from '../../../soa/TelemetryTable';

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

interface CsvReadPlan {
  columns: Column[];
  rowCount: number;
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

  private planRead(table: CsvTable, sourceName?: string): CsvReadPlan {
    if (table.rows.length === 0) throw new Error((sourceName || 'take') + ' has no driving data');
    const resolved = resolveTelemetryColumns(table.header, this.format.prefer ?? READ_PREFER);
    const columns = resolved.columns;
    const missing = REQUIRED_COLUMNS.filter((name) => !resolved.source[name]);
    if (missing.length) {
      throw new Error((sourceName || 'take') + ' is not a telemetry CSV (missing ' + missing.join(', ') + ')');
    }
    return { columns, rowCount: table.rows.length };
  }

  private makeBuilder(plan: CsvReadPlan): SoaTableBuilder {
    const builder = new SoaTableBuilder();
    for (const column of plan.columns) builder.addColumn(column.name);
    return builder;
  }

  private fillRow(builder: SoaTableBuilder, columns: Column[], cells: string[]): void {
    builder.beginRow();
    for (let index = 0; index < columns.length; index++) {
      const column = columns[index];
      builder.setValue(index, cellFromText(cells[column.index] ?? '', column.scale));
    }
    builder.endRow();
  }

  read(input: PipelineInput, sourceName?: string): TelemetryTake {
    if (typeof input !== 'string') throw new Error((sourceName || 'take') + ' is not a text CSV');
    const table = this.container.parse(input);
    const plan = this.planRead(table, sourceName);
    const builder = this.makeBuilder(plan);
    for (let rowIndex = 0; rowIndex < plan.rowCount; rowIndex++) {
      this.fillRow(builder, plan.columns, table.rows[rowIndex]);
    }
    return builder.build(sourceName);
  }

  async readAsync(input: PipelineInput, sourceName?: string, work: CooperativeWork = new CooperativeWork()): Promise<TelemetryTake> {
    if (typeof input !== 'string') throw new Error((sourceName || 'take') + ' is not a text CSV');
    const table = await this.container.parseAsync(input, work);
    const plan = this.planRead(table, sourceName);
    const builder = this.makeBuilder(plan);
    for (let rowIndex = 0; rowIndex < plan.rowCount; rowIndex++) {
      this.fillRow(builder, plan.columns, table.rows[rowIndex]);
      if ((rowIndex & 0x3F) === 0) await work.checkpoint();
    }
    await work.checkpoint(true);
    return builder.build(sourceName);
  }

  write(take: TelemetryTake): string {
    const names = this.columnNames(take);
    const header = names.map((name) => this.writeByInternal.get(name)?.[0] ?? name);
    const rows: string[][] = [];
    for (let rowIndex = 0; rowIndex < take.n; rowIndex++) {
      rows.push(this.rowCells(take, names, rowIndex));
    }
    return this.container.serialize({ header, rows });
  }

  async writeAsync(take: TelemetryTake, work: CooperativeWork = new CooperativeWork()): Promise<string> {
    const names = this.columnNames(take);
    const header = names.map((name) => this.writeByInternal.get(name)?.[0] ?? name);
    const lines: string[] = [header.map(quoteCsvCell).join(',')];
    for (let rowIndex = 0; rowIndex < take.n; rowIndex++) {
      const cells = this.rowCells(take, names, rowIndex);
      lines.push(cells.map(quoteCsvCell).join(','));
      if ((rowIndex & 0xFF) === 0) await work.checkpoint();
    }
    await work.checkpoint(true);
    return lines.join('\r\n') + '\r\n';
  }

  private rowCells(take: TelemetryTake, names: string[], rowIndex: number): string[] {
    return names.map((name) => {
      const scale = this.writeByInternal.get(name)?.[1] ?? 1;
      const value = take.columns[name]?.[rowIndex];
      const out = typeof value === 'number' && scale !== 1 ? value / scale : value;
      return typeof out === 'number' ? (Number.isNaN(out) ? '' : numberText(out)) : String(out ?? '');
    });
  }

  private columnNames(take: TelemetryTake): string[] {
    const names: string[] = TELEMETRY_COLUMNS.filter((name) => take.columns[name]);
    for (const name of Object.keys(take.columns)) if (!names.includes(name)) names.push(name);
    return names;
  }
}
