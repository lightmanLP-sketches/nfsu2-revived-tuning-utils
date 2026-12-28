// Universal telemetry SoA: columns are compact typed arrays when dense numeric,
// otherwise column arrays; row builders grow columns and finalize them once.
import type { TelemetryCell, TelemetryColumnData } from '../compat/format/schema/TelemetrySchema';
import { CooperativeWork } from '../../async/CooperativeWork';

export type DenseNumericColumn = Float64Array;
export type TelemetryColumn = TelemetryColumnData;
export type TelemetryColumnRecord = Record<string, TelemetryColumn>;

const INITIAL_CAPACITY = 256;

function grownCapacity(needed: number): number {
  let capacity = INITIAL_CAPACITY;
  while (capacity < needed) capacity *= 2;
  return capacity;
}

export type ColumnKind = 'number' | 'flag' | 'text';

interface ColumnStorage {
  name: string;
  kind: ColumnKind | null;
  capacity: number;
  missing: boolean;
  numbers: Float64Array | null;
  flags: Uint8Array | null;
  texts: Array<string | null> | null;
}

/** One growable SoA column: numeric/flag typed arrays, strings only for text. */
export class TelemetryColumnBuilder {
  private storage: ColumnStorage;
  private rows = 0;

  /** `expectedRows`: room made at once for a take whose length is about known, instead of growing over and over */
  constructor(name: string, private readonly expectedRows = 0) {
    this.storage = { name, kind: null, capacity: 0, missing: false, numbers: null, flags: null, texts: null };
  }

  get length(): number {
    return this.rows;
  }

  get name(): string {
    return this.storage.name;
  }

  get kind(): ColumnKind | null {
    return this.storage.kind;
  }

  /** Account for rows that already existed before this column was added. */
  advance(rows: number): void {
    if (rows > this.rows) this.rows = rows;
  }

  reset(): void {
    this.rows = 0;
    this.storage = { name: this.storage.name, kind: null, capacity: 0, missing: false, numbers: null, flags: null, texts: null };
  }

  private ensureCapacity(needed: number): void {
    const column = this.storage;
    if (column.kind === null || column.capacity >= needed) return;
    const next = grownCapacity(needed);
    if (column.kind === 'number') {
      const numbers = new Float64Array(next).fill(Number.NaN);
      if (column.numbers) numbers.set(column.numbers.subarray(0, Math.min(this.rows, column.numbers.length)));
      column.numbers = numbers;
    } else if (column.kind === 'flag') {
      const flags = new Uint8Array(next);
      if (column.flags) flags.set(column.flags.subarray(0, Math.min(this.rows, column.flags.length)));
      column.flags = flags;
    } else {
      const texts = new Array<string | null>(next).fill(null);
      if (column.texts) {
        const copy = Math.min(this.rows, column.texts.length);
        for (let index = 0; index < copy; index++) texts[index] = column.texts[index];
      }
      column.texts = texts;
    }
    column.capacity = next;
  }

  private allocate(kind: ColumnKind, extraRows: number): void {
    const column = this.storage;
    const capacity = Math.max(this.expectedRows, grownCapacity(this.rows + extraRows + 1));
    column.kind = kind;
    column.capacity = capacity;
    column.missing = false;
    column.numbers = kind === 'number' ? new Float64Array(capacity).fill(Number.NaN) : null;
    column.flags = kind === 'flag' ? new Uint8Array(capacity) : null;
    column.texts = kind === 'text' ? new Array<string | null>(capacity).fill(null) : null;
    if (kind !== 'text') column.missing = extraRows > 0;
  }

  private promoteToText(): void {
    const column = this.storage;
    const oldKind = column.kind;
    const capacity = Math.max(this.expectedRows, grownCapacity(this.rows + 1));
    const texts = new Array<string | null>(capacity).fill(null);
    for (let index = 0; index < this.rows; index++) {
      if (oldKind === 'number') {
        const value = column.numbers?.[index];
        texts[index] = value === undefined || Number.isNaN(value) ? null : String(value);
      } else if (oldKind === 'flag') {
        const value = column.flags?.[index] ?? 0;
        texts[index] = value === 2 ? 'true' : value === 1 ? 'false' : null;
      } else if (oldKind === 'text') {
        texts[index] = column.texts?.[index] ?? null;
      }
    }
    column.kind = 'text';
    column.capacity = capacity;
    column.missing = false;
    column.numbers = null;
    column.flags = null;
    column.texts = texts;
  }

  ensureRow(): void {
    const column = this.storage;
    if (column.kind === null) return;
    if (column.capacity <= this.rows) this.ensureCapacity(this.rows + 1);
  }

  set(value: unknown, scale = 1): void {
    const column = this.storage;
    if (value === undefined || value === null || value === '') {
      this.setMissing();
      return;
    }
    if (typeof value === 'number') {
      const scaled = scale === 1 ? value : value * scale;
      if (column.kind === null) this.allocate('number', this.rows);
      else if (column.kind !== 'number') this.promoteToText();
      if (column.kind === 'number') {
        this.ensureCapacity(this.rows + 1);
        column.numbers![this.rows] = scaled;
      } else column.texts![this.rows] = String(scaled);
      return;
    }
    if (typeof value === 'boolean') {
      if (column.kind === null) this.allocate('flag', this.rows);
      else if (column.kind !== 'flag') this.promoteToText();
      if (column.kind === 'flag') {
        this.ensureCapacity(this.rows + 1);
        column.flags![this.rows] = value ? 2 : 1;
      } else column.texts![this.rows] = value ? 'true' : 'false';
      return;
    }
    const text = typeof value === 'string' ? value : String(value);
    if (column.kind === null) this.allocate('text', this.rows);
    else if (column.kind !== 'text') this.promoteToText();
    this.ensureCapacity(this.rows + 1);
    column.texts![this.rows] = text;
  }

  private setMissing(): void {
    const column = this.storage;
    if (column.kind === null) {
      // A column whose first cell is blank stays text/blank until a real value arrives.
      return;
    }
    column.missing = true;
    this.ensureCapacity(this.rows + 1);
    if (column.kind === 'number') column.numbers![this.rows] = Number.NaN;
    else if (column.kind === 'flag') column.flags![this.rows] = 0;
    else column.texts![this.rows] = null;
  }

  clearCurrent(): void {
    const column = this.storage;
    if (column.kind === 'number') column.numbers![this.rows] = Number.NaN;
    else if (column.kind === 'flag') column.flags![this.rows] = 0;
    else if (column.kind === 'text') column.texts![this.rows] = null;
  }

  endRow(): void {
    this.rows++;
  }

  /** A blank actually written into this column (not just a never-set slot). */
  hasMissing(): boolean {
    if (this.storage.missing) return true;
    if (this.storage.kind === 'number') {
      for (let index = 0; index < this.rows; index++) if (Number.isNaN(this.storage.numbers![index])) return true;
    } else if (this.storage.kind === 'flag') {
      for (let index = 0; index < this.rows; index++) if (this.storage.flags![index] === 0) return true;
    } else if (this.storage.kind === 'text') {
      for (let index = 0; index < this.rows; index++) if (this.storage.texts![index] === null) return true;
    }
    return false;
  }

  renderText(row: number): string {
    const column = this.storage;
    if (column.kind === null) return '';
    if (column.kind === 'number') {
      const value = column.numbers![row];
      return Number.isNaN(value) ? '' : String(value);
    }
    if (column.kind === 'flag') {
      const value = column.flags![row];
      return value === 2 ? 'true' : value === 1 ? 'false' : '';
    }
    return column.texts![row] ?? '';
  }

  /** Canonical cell: flags become 1/0 and numeric-looking text parses like CSV. */
  canonicalCell(row: number): TelemetryCell {
    const column = this.storage;
    if (column.kind === null) return '';
    if (column.kind === 'number') {
      const value = column.numbers![row];
      return Number.isNaN(value) ? '' : value;
    }
    if (column.kind === 'flag') {
      const value = column.flags![row];
      return value === 2 ? 1 : value === 1 ? 0 : '';
    }
    return column.texts![row] ?? '';
  }

  finalize(): TelemetryColumn {
    const column = this.storage;
    if (column.kind === 'number' && !this.hasMissing()) {
      return column.numbers!.subarray(0, this.rows);
    }
    if (column.kind === 'flag' && !this.hasMissing()) {
      const values = new Float64Array(this.rows);
      for (let index = 0; index < this.rows; index++) values[index] = column.flags![index] === 2 ? 1 : 0;
      return values;
    }
    const values = new Array<TelemetryCell>(this.rows);
    for (let index = 0; index < this.rows; index++) values[index] = this.canonicalCell(index);
    return values;
  }
}

/** Dynamic row-by-row SoA table builder shared by recorder and file readers. */
export class SoaTableBuilder {
  private columns: TelemetryColumnBuilder[] = [];
  private rowCount = 0;

  constructor(private readonly expectedRows = 0) {}

  get length(): number {
    return this.rowCount;
  }

  columnNames(): string[] {
    return this.columns.map((column) => column.name);
  }

  addColumn(name: string): number {
    const column = new TelemetryColumnBuilder(name, this.expectedRows);
    column.advance(this.rowCount);
    this.columns.push(column);
    return this.columns.length - 1;
  }

  beginRow(): void {
    for (const column of this.columns) column.ensureRow();
  }

  setValue(index: number, value: unknown, scale = 1): void {
    const column = this.columns[index];
    if (column) column.set(value, scale);
  }

  endRow(): void {
    for (const column of this.columns) column.endRow();
    this.rowCount++;
  }

  abortRow(): void {
    for (const column of this.columns) column.clearCurrent();
  }

  reset(): void {
    this.columns = [];
    this.rowCount = 0;
  }

  clear(): void {
    this.reset();
  }

  renderCell(columnIndex: number, rowIndex: number): string {
    return this.columns[columnIndex]?.renderText(rowIndex) ?? '';
  }

  renderRow(rowIndex: number): string[] {
    const row = new Array<string>(this.columns.length);
    for (let index = 0; index < this.columns.length; index++) row[index] = this.renderCell(index, rowIndex);
    return row;
  }

  columnKind(index: number): ColumnKind | null {
    return this.columns[index]?.kind ?? null;
  }

  /** Finalize into the universal table; dense numeric columns become Float64Array views. */
  build(sourceName?: string): TelemetryTable {
    const columns: TelemetryColumnRecord = {};
    for (const column of this.columns) columns[column.name] = column.finalize();
    return new TelemetryTable(columns, this.rowCount, sourceName);
  }

  /** Cooperative finalize: yields between columns so a long take does not block the game. */
  async buildAsync(sourceName?: string, work: Pick<CooperativeWork, 'checkpoint'> = new CooperativeWork()): Promise<TelemetryTable> {
    const columns: TelemetryColumnRecord = {};
    for (const column of this.columns) {
      columns[column.name] = column.finalize();
      await work.checkpoint();
    }
    await work.checkpoint(true);
    return new TelemetryTable(columns, this.rowCount, sourceName);
  }
}

export function isDenseNumericColumn(column: TelemetryColumn | undefined): column is DenseNumericColumn {
  return column instanceof Float64Array;
}

export function columnLength(column: TelemetryColumn | undefined): number {
  return column ? column.length : 0;
}

export function columnCell(column: TelemetryColumn | undefined, row: number): TelemetryCell {
  if (!column) return '';
  const value = column[row];
  return value === undefined || value === null ? '' : value;
}

/** Turn a plain canonical column array into compact typed storage when possible. */
export function compactColumn(values: TelemetryCell[]): TelemetryColumn {
  if (!values.length) return values;
  const numbers = new Float64Array(values.length);
  for (let index = 0; index < values.length; index++) {
    const value = values[index];
    if (typeof value !== 'number' || !Number.isFinite(value)) return values;
    numbers[index] = value;
  }
  return numbers;
}

/** Universal telemetry table: SoA columns plus the task-level operations readers/writers need. */
export class TelemetryTable {
  readonly columns: TelemetryColumnRecord;
  readonly n: number;
  readonly sourceName?: string;

  constructor(columns: TelemetryColumnRecord, n: number, sourceName?: string) {
    this.columns = columns;
    this.n = n;
    this.sourceName = sourceName;
  }

  static fromColumns(columns: TelemetryColumnRecord, sourceName?: string): TelemetryTable {
    let n = 0;
    for (const name of Object.keys(columns)) n = Math.max(n, columns[name].length);
    return new TelemetryTable(columns, n, sourceName);
  }

  get length(): number {
    return this.n;
  }

  names(): string[] {
    return Object.keys(this.columns);
  }

  has(name: string): boolean {
    return this.columns[name] !== undefined;
  }

  column(name: string): TelemetryColumn | undefined {
    return this.columns[name];
  }

  cell(name: string, row: number): TelemetryCell {
    return columnCell(this.columns[name], row);
  }

  setColumn(name: string, values: TelemetryColumn): void {
    this.columns[name] = values;
  }

  dropColumn(name: string): void {
    delete this.columns[name];
  }

  /** Iterate one column without materializing a copy. */
  *columnValues(name: string): IterableIterator<TelemetryCell> {
    const column = this.columns[name];
    if (!column) return;
    for (let index = 0; index < column.length; index++) yield columnCell(column, index);
  }

  forEachColumn(visit: (name: string, column: TelemetryColumn) => void): void {
    for (const name of Object.keys(this.columns)) visit(name, this.columns[name]);
  }

  forEachRow(visit: (row: number, cell: (name: string) => TelemetryCell) => void): void {
    for (let row = 0; row < this.n; row++) visit(row, (name: string) => columnCell(this.columns[name], row));
  }
}
