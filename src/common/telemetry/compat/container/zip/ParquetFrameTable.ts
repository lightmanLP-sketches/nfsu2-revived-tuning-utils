// Parquet frame table inside the compressed telemetry container. Only frame
// columns live here; metadata columns stay in meta.json.
import { parquetMetadataAsync, parquetRead, parquetSchema } from 'hyparquet';
import { ByteWriter, parquetWrite, type ColumnSource } from 'hyparquet-writer';
import type { TelemetryCell, TelemetryColumnData, TelemetryColumns } from '../../format/schema/TelemetrySchema';
import { compactColumn } from '../../../soa/TelemetryTable';
import { isMetaColumn } from './ContainerMetadata';
import { CooperativeWork } from '../../../../async/CooperativeWork';
import { profiler } from '../../../../diag/Profiler';

function toParquetCell(value: TelemetryCell | null | undefined): number | string | null {
  if (value === undefined || value === null || value === '') return null;
  return value;
}

function fromParquetCell(value: unknown): TelemetryCell {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' || typeof value === 'string') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'bigint') return Number(value);
  return String(value);
}

function columnType(data: (TelemetryCell | null)[]): 'DOUBLE' | 'STRING' {
  let sawNumber = false;
  for (const value of data) {
    if (value === null || value === '') continue;
    if (typeof value === 'number' && Number.isFinite(value)) {
      sawNumber = true;
      continue;
    }
    return 'STRING';
  }
  return sawNumber ? 'DOUBLE' : 'STRING';
}

const COLUMN_CHUNK = 1024;
const COLUMNS_AT_ONCE = 8;

class YieldingByteWriter extends ByteWriter {
  constructor(private readonly work: CooperativeWork) {
    super();
  }

  flush(): void | Promise<void> {
    return this.work.flush();
  }
}

export class ParquetFrameTable {
  constructor(
    private readonly format: string,
    private readonly version: number,
  ) {}

  private frameNames(columns: TelemetryColumns, names?: string[]): string[] {
    return (names ?? Object.keys(columns)).filter((name) => columns[name] && !isMetaColumn(name));
  }

  private columnSource(name: string, data: (number | string | null)[], type: 'DOUBLE' | 'STRING'): ColumnSource {
    return {
      name,
      data: type === 'DOUBLE'
        ? data.map((value) => (value === null ? null : Number(value)))
        : data.map((value) => (value === null ? null : String(value))),
      type,
    };
  }

  private columnSourceSync(name: string, values: TelemetryColumnData): ColumnSource {
    if (values instanceof Float64Array) return { name, data: values, type: 'DOUBLE' };
    const data = Array.from(values, toParquetCell);
    return this.columnSource(name, data, columnType(data));
  }

  write(columns: TelemetryColumns, names?: string[]): ArrayBuffer {
    const cols = this.frameNames(columns, names);
    const columnData = cols.map((name) => this.columnSourceSync(name, columns[name]));
    if (!columnData.length) throw new Error('compressed take has no frame columns');
    const writer = new ByteWriter();
    const written = this.writeParquet(writer, columnData);
    if (written) throw new Error('sync parquet write unexpectedly yielded');
    return writer.getBuffer() as ArrayBuffer;
  }

  private writeParquet(writer: ByteWriter, columnData: ColumnSource[]): void | Promise<void> {
    return parquetWrite({
      writer,
      columnData,
      // The frame table is kept uncompressed: the outer ZIP deflates it (method 8),
      // and Parquet's built-in SNAPPY codec is pure JS here, slower than the deflate
      // it would be wrapped in. See the ZIP/Parquet compression audit.
      codec: 'UNCOMPRESSED',
      kvMetadata: [
        { key: 'nfsu2.format', value: this.format },
        { key: 'nfsu2.version', value: String(this.version) },
      ],
      // Smaller row groups repeat dictionary sampling, statistics and metadata
      // for every column chunk; 4096 keeps those bounded while cutting their
      // count. Encoding still yields inside a column between 8 KiB pages, so a
      // save keeps handing the thread back at roughly the old row granularity
      // without spending seconds on per-chunk overhead.
      rowGroupSize: 4096,
      pageSize: 8192,
    });
  }

  private async columnTypeAsync(values: TelemetryCell[], work: CooperativeWork): Promise<'DOUBLE' | 'STRING'> {
    let sawNumber = false;
    for (let index = 0; index < values.length; index++) {
      const value = toParquetCell(values[index]);
      if (value !== null && value !== '') {
        if (typeof value === 'number' && Number.isFinite(value)) {
          sawNumber = true;
        } else {
          return 'STRING';
        }
      }
      if ((index & (COLUMN_CHUNK - 1)) === 0) await work.checkpoint();
    }
    return sawNumber ? 'DOUBLE' : 'STRING';
  }

  private async columnSourceAsync(name: string, values: TelemetryColumnData, work: CooperativeWork): Promise<ColumnSource> {
    // Dense numeric columns are already Float64Array and go straight to the writer.
    if (values instanceof Float64Array) return { name, data: values, type: 'DOUBLE' };
    const list = values as TelemetryCell[];
    const type = await this.columnTypeAsync(list, work);
    const data = new Array<number | string | null>(list.length);
    for (let index = 0; index < list.length; index++) {
      const cell = toParquetCell(list[index]);
      data[index] = cell === null ? null : type === 'DOUBLE' ? Number(cell) : String(cell);
      if ((index & (COLUMN_CHUNK - 1)) === 0) await work.checkpoint();
    }
    await work.checkpoint();
    return { name, data, type };
  }

  async writeAsync(columns: TelemetryColumns, names?: string[], work: CooperativeWork = new CooperativeWork()): Promise<ArrayBuffer> {
    const cols = this.frameNames(columns, names);
    if (!cols.length) throw new Error('compressed take has no frame columns');
    const columnData: ColumnSource[] = [];
    const collectColumns = async (): Promise<void> => {
      for (const name of cols) {
        columnData.push(await this.columnSourceAsync(name, columns[name], work));
      }
    };
    if (__PROFILE__) await profiler.timeAsync('parquet.columns', collectColumns);
    else await collectColumns();
    await work.checkpoint();
    const writer = new YieldingByteWriter(work);
    const encode = (): Promise<void> => Promise.resolve(this.writeParquet(writer, columnData));
    if (__PROFILE__) await profiler.timeAsync('parquet.encode', encode);
    else await encode();
    return writer.getBuffer() as ArrayBuffer;
  }

  /** Reads a few columns of one row group at a time, so that a long take leaves room for the page between them. */
  async read(bytes: ArrayBuffer, work: CooperativeWork = new CooperativeWork()): Promise<TelemetryColumns> {
    const metadata = await parquetMetadataAsync({ byteLength: bytes.byteLength, slice: (start, end) => bytes.slice(start, end) });
    const names = parquetSchema(metadata).children.map((child) => child.element.name);
    const rowCount = Number(metadata.num_rows);
    const raw = new Map(names.map((name) => [name, new Array<TelemetryCell>(rowCount).fill('')]));
    let rowStart = 0;
    for (const group of metadata.row_groups) {
      const rowEnd = rowStart + Number(group.num_rows);
      for (let first = 0; first < names.length; first += COLUMNS_AT_ONCE) {
        await parquetRead({
          file: bytes,
          metadata,
          columns: names.slice(first, first + COLUMNS_AT_ONCE),
          rowStart,
          rowEnd,
          onChunk: ({ columnName, columnData, rowStart: at }) => {
            const cells = raw.get(columnName);
            for (let row = 0; cells && row < columnData.length; row++) cells[at + row] = fromParquetCell(columnData[row]);
          },
        });
        await work.checkpoint();
      }
      rowStart = rowEnd;
    }
    const out: TelemetryColumns = {};
    for (const [name, cells] of raw) {
      out[name] = compactColumn(cells);
      await work.checkpoint();
    }
    return out;
  }
}
