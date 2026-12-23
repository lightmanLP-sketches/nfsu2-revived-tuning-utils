// Parquet frame table inside the compressed telemetry container. Only frame
// columns live here; metadata columns stay in meta.json.
import { parquetReadObjects } from 'hyparquet';
import { parquetWriteBuffer } from 'hyparquet-writer';
import type { TelemetryCell, TelemetryColumns } from '../../format/schema/TelemetrySchema';
import { isMetaColumn } from './ContainerMetadata';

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

export class ParquetFrameTable {
  constructor(
    private readonly format: string,
    private readonly version: number,
  ) {}

  write(columns: TelemetryColumns, names?: string[]): ArrayBuffer {
    const cols = (names ?? Object.keys(columns)).filter((name) => columns[name] && !isMetaColumn(name));
    const columnData = cols.map((name) => {
      const data = columns[name].map(toParquetCell);
      const type = columnType(data);
      return {
        name,
        data: type === 'DOUBLE'
          ? data.map((value) => (value === null ? null : Number(value)))
          : data.map((value) => (value === null ? null : String(value))),
        type,
      };
    });
    if (!columnData.length) throw new Error('compressed take has no frame columns');
    return parquetWriteBuffer({
      columnData,
      kvMetadata: [
        { key: 'nfsu2.format', value: this.format },
        { key: 'nfsu2.version', value: String(this.version) },
      ],
      rowGroupSize: [1000, 100000],
    });
  }

  async read(bytes: ArrayBuffer): Promise<TelemetryColumns> {
    const rows = (await parquetReadObjects({ file: bytes })) as Record<string, unknown>[];
    const out: TelemetryColumns = {};
    for (const row of rows) {
      for (const name of Object.keys(row)) {
        if (!out[name]) out[name] = [];
        out[name].push(fromParquetCell(row[name]));
      }
    }
    return out;
  }
}
