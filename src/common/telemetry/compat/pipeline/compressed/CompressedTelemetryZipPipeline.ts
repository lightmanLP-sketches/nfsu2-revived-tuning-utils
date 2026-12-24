// Base pipeline for compressed telemetry ZIP (meta.json + telemetry.parquet + optional track.json).
import { TelemetryPipeline, type PipelineDescriptor, type PipelineInput } from '../TelemetryPipeline';
import { TelemetryZipContainer, isZip } from '../../container/zip/TelemetryZipContainer';
import {
  META_ENTRY,
  PARQUET_ENTRY,
  isMetaColumn,
  parseContainerMetadata,
  serializeContainerMetadata,
  type CompressedMeta,
} from '../../container/zip/ContainerMetadata';
import { ParquetFrameTable } from '../../container/zip/ParquetFrameTable';
import { TRACK_ENTRY, isTrackColumn, parseTrackFile, serializeTrackFile, trackColumnsFromFile, trackFileFromColumns } from '../../container/zip/TrackFile';
import { canonicalInfoColumn } from '../../format/blackbox/InfoColumns';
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
  /** Keep the game's track outline in track.json instead of meta.json (v4 temporary). */
  separateTrackFile?: boolean;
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
      const files = this.container.parse(input).files;
      if (!files[META_ENTRY] || !files[PARQUET_ENTRY]) return false;
      const meta = parseContainerMetadata(new TextDecoder().decode(files[META_ENTRY]));
      return meta.format === this.format.format && meta.version === this.format.version;
    } catch {
      return false;
    }
  }

  async read(input: PipelineInput, sourceName?: string): Promise<TelemetryTake> {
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
    const frames = await this.table.read(buffer);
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
      if (!columns[canonical]) columns[canonical] = values;
    }
    const rowCount = typeof meta.rows === 'number' ? meta.rows : columns.time_s.length;
    const trackBytes = this.format.separateTrackFile ? files[TRACK_ENTRY] : undefined;
    if (trackBytes) {
      const track = parseTrackFile(new TextDecoder().decode(trackBytes));
      for (const [name, values] of Object.entries(trackColumnsFromFile(track, rowCount))) columns[name] = values;
    }
    const missing = REQUIRED_COLUMNS.filter((name) => !columns[name]);
    if (missing.length) throw new Error('compressed telemetry is missing ' + missing.join(', '));
    return { columns, n: rowCount, sourceName };
  }

  write(take: TelemetryTake): Uint8Array {
    const metaColumns: Record<string, TelemetryCell[]> = {};
    for (const name of Object.keys(take.columns)) {
      if (!isMetaColumn(name)) continue;
      if (this.format.separateTrackFile && isTrackColumn(name)) continue;
      metaColumns[name] = take.columns[name].slice();
    }
    const meta: CompressedMeta = {
      format: this.format.format,
      version: this.format.version,
      syntax: this.format.syntax,
      rows: take.n,
      meta_columns: metaColumns,
    };
    const parquet = new Uint8Array(this.table.write(take.columns));
    const files: Record<string, Uint8Array> = {
      [META_ENTRY]: new TextEncoder().encode(serializeContainerMetadata(meta)),
      [PARQUET_ENTRY]: parquet,
    };
    const track = this.format.separateTrackFile ? trackFileFromColumns(take.columns) : null;
    if (track) files[TRACK_ENTRY] = new TextEncoder().encode(serializeTrackFile(track));
    return this.container.serialize({ files });
  }
}
