// Base pipeline for compressed telemetry ZIP (meta.json + telemetry.parquet + optional track.json).
import { TelemetryPipeline, type PipelineDescriptor, type PipelineInput } from '../TelemetryPipeline';
import { TelemetryZipContainer, isZip } from '../../container/zip/TelemetryZipContainer';
import {
  META_ENTRY,
  PARQUET_ENTRY,
  isMetaColumn,
  parseContainerMetadata,
  serializeContainerMetadata,
  serializeContainerMetadataAsync,
  type CompressedMeta,
} from '../../container/zip/ContainerMetadata';
import { ParquetFrameTable } from '../../container/zip/ParquetFrameTable';
import { canonicalInfoColumn } from '../../format/blackbox/InfoColumns';
import { CooperativeWork, encodeUtf8Async } from '../../../../async/CooperativeWork';
import { profiler } from '../../../../diag/Profiler';
import { compactColumn, TelemetryTable } from '../../../soa/TelemetryTable';
import {
  REQUIRED_COLUMNS,
  TELEMETRY_COLUMNS,
  type TelemetryCell,
  type TelemetryColumns,
  type TelemetryTake,
} from '../../format/schema/TelemetrySchema';

export interface CompressedFormatSpec {
  id: string;
  format: string;
  version: number;
  syntax: string;
  label: string;
}

export class CompressedTelemetryZipPipeline extends TelemetryPipeline {
  readonly descriptor: PipelineDescriptor;
  private readonly container = new TelemetryZipContainer();
  private readonly table: ParquetFrameTable;

  constructor(readonly format: CompressedFormatSpec) {
    super();
    this.descriptor = {
      id: format.id,
      format: format.format,
      version: format.version,
      container: 'zip',
      syntax: format.syntax,
      label: format.label,
      binary: true,
    };
    this.table = new ParquetFrameTable(format.format, format.version);
  }

  detect(input: PipelineInput): boolean {
    if (typeof input === 'string' || !isZip(input)) return false;
    try {
      const { files, names } = this.container.peek(input, META_ENTRY);
      if (!files[META_ENTRY] || !names.includes(PARQUET_ENTRY)) return false;
      const meta = parseContainerMetadata(new TextDecoder().decode(files[META_ENTRY]));
      return meta.format === this.format.format && meta.version === this.format.version;
    } catch {
      return false;
    }
  }

  async read(input: PipelineInput, sourceName?: string, work: CooperativeWork = new CooperativeWork()): Promise<TelemetryTake> {
    if (typeof input === 'string') throw new Error((sourceName || 'take') + ' is not a compressed ZIP');
    const files = this.container.parse(input).files;
    const metaBytes = files[META_ENTRY];
    const parquetBytes = files[PARQUET_ENTRY];
    if (!metaBytes || !parquetBytes) throw new Error('compressed take is missing meta.json or telemetry.parquet');
    const meta = parseContainerMetadata(new TextDecoder().decode(metaBytes));
    if (meta.version !== this.format.version) {
      throw new Error('compressed telemetry version ' + meta.version + ' is not handled by ' + this.descriptor.id);
    }
    const buffer = parquetBytes.buffer.slice(
      parquetBytes.byteOffset,
      parquetBytes.byteOffset + parquetBytes.byteLength,
    ) as ArrayBuffer;
    const frames = await this.table.read(buffer, work);
    const columns: TelemetryColumns = {};
    for (const name of TELEMETRY_COLUMNS) {
      if (isMetaColumn(name)) continue;
      if (frames[name]) columns[name] = frames[name];
    }
    for (const name of Object.keys(frames)) {
      if (!columns[name] && !isMetaColumn(name)) columns[name] = frames[name];
    }
    for (const [name, values] of Object.entries(meta.meta_columns ?? {})) {
      const canonical = canonicalInfoColumn(name) ?? name;
      if (!columns[canonical]) columns[canonical] = compactColumn(values);
    }
    const rowCount = typeof meta.rows === 'number' ? meta.rows : columns.time_s.length;
    this.readExtraEntries(files, columns, rowCount);
    const missing = REQUIRED_COLUMNS.filter((name) => !columns[name]);
    if (missing.length) throw new Error('compressed telemetry is missing ' + missing.join(', '));
    return new TelemetryTable(columns, rowCount, sourceName);
  }

  write(take: TelemetryTake): Uint8Array {
    const meta: CompressedMeta = {
      format: this.format.format,
      version: this.format.version,
      syntax: this.format.syntax,
      rows: take.n,
      meta_columns: this.metaColumnsFor(take),
    };
    const files: Record<string, Uint8Array> = {
      [META_ENTRY]: new TextEncoder().encode(serializeContainerMetadata(meta)),
      [PARQUET_ENTRY]: new Uint8Array(this.table.write(take.columns)),
      ...this.extraEntriesFor(take),
    };
    return this.container.serialize({ files });
  }

  async writeAsync(take: TelemetryTake, work: CooperativeWork = new CooperativeWork()): Promise<Uint8Array> {
    const collectMeta = (): Record<string, TelemetryCell[]> => this.metaColumnsFor(take);
    const metaColumns = __PROFILE__ ? profiler.time('write.meta.columns', collectMeta) : collectMeta();
    const meta: CompressedMeta = {
      format: this.format.format,
      version: this.format.version,
      syntax: this.format.syntax,
      rows: take.n,
      meta_columns: metaColumns,
    };
    const serializeMeta = (): Promise<string> => serializeContainerMetadataAsync(meta, work);
    const metaText = await (__PROFILE__ ? profiler.timeAsync('write.meta.serialize', serializeMeta) : serializeMeta());
    const encodeMeta = (): Promise<Uint8Array> => encodeUtf8Async(metaText, work);
    const metaBytes = await (__PROFILE__ ? profiler.timeAsync('write.meta.encode', encodeMeta) : encodeMeta());
    const writeTable = (): Promise<ArrayBuffer> => this.table.writeAsync(take.columns, undefined, work);
    const parquetBytes = new Uint8Array(await (__PROFILE__ ? profiler.timeAsync('write.parquet', writeTable) : writeTable()));
    await work.checkpoint();
    const collectExtra = (): Record<string, Uint8Array> => this.extraEntriesFor(take);
    const extra = __PROFILE__ ? profiler.time('write.extra', collectExtra) : collectExtra();
    const files: Record<string, Uint8Array> = {
      [META_ENTRY]: metaBytes,
      [PARQUET_ENTRY]: parquetBytes,
      ...extra,
    };
    const serializeZip = (): Promise<Uint8Array> => this.container.serializeAsync({ files }, work);
    return __PROFILE__ ? profiler.timeAsync('write.zip', serializeZip) : serializeZip();
  }

  /** Columns this version's pipeline keeps in meta.json rather than the frame table. */
  protected metaColumnsFor(take: TelemetryTake): Record<string, TelemetryCell[]> {
    const metaColumns: Record<string, TelemetryCell[]> = {};
    for (const name of Object.keys(take.columns)) {
      if (!isMetaColumn(name)) continue;
      const column = take.columns[name];
      metaColumns[name] = Array.from(column, (value) => (typeof value === 'number' && !Number.isFinite(value) ? '' : value));
    }
    return metaColumns;
  }

  /** Additional ZIP entries this version's pipeline lays out beside meta.json and telemetry.parquet. */
  protected extraEntriesFor(_take: TelemetryTake): Record<string, Uint8Array> {
    return {};
  }

  /** Read additional ZIP entries defined by this version's pipeline back into columns. */
  protected readExtraEntries(
    _files: Record<string, Uint8Array>,
    _columns: TelemetryColumns,
    _rowCount: number,
  ): void {}
}
