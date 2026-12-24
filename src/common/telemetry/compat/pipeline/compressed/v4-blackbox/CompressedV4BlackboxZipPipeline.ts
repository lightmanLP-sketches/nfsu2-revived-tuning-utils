import { CompressedTelemetryZipPipeline } from '../CompressedTelemetryZipPipeline';
import { TRACK_ENTRY, isTrackColumn, parseTrackFile, serializeTrackFile, trackColumnsFromFile, trackFileFromColumns } from '../../../container/zip/TrackFile';
import type { TelemetryCell, TelemetryColumns, TelemetryTake } from '../../../format/schema/TelemetrySchema';
import { COMPRESSED_FORMAT, COMPRESSED_V4_SYNTAX, COMPRESSED_V4_VERSION } from '../../../container/zip/ContainerMetadata';
export class CompressedV4BlackboxZipPipeline extends CompressedTelemetryZipPipeline {
  constructor() {
    super({
      id: 'compressed-v4-blackbox-zip',
      format: COMPRESSED_FORMAT,
      version: COMPRESSED_V4_VERSION,
      syntax: COMPRESSED_V4_SYNTAX,
      label: 'Compressed telemetry v4 temporary (ZIP: meta.json + telemetry.parquet + track.json)',
    });
  }

  protected override metaColumnsFor(take: TelemetryTake): Record<string, TelemetryCell[]> {
    const metaColumns = super.metaColumnsFor(take);
    for (const name of Object.keys(metaColumns)) if (isTrackColumn(name)) delete metaColumns[name];
    return metaColumns;
  }

  protected override extraEntriesFor(take: TelemetryTake): Record<string, Uint8Array> {
    const track = trackFileFromColumns(take.columns);
    if (!track) return {};
    return { [TRACK_ENTRY]: new TextEncoder().encode(serializeTrackFile(track)) };
  }

  protected override readExtraEntries(
    files: Record<string, Uint8Array>,
    columns: TelemetryColumns,
    rowCount: number,
  ): void {
    const trackBytes = files[TRACK_ENTRY];
    if (!trackBytes) return;
    const track = parseTrackFile(new TextDecoder().decode(trackBytes));
    for (const [name, values] of Object.entries(trackColumnsFromFile(track, rowCount))) columns[name] = values;
  }
}
export const compressedV4BlackboxZipPipeline = new CompressedV4BlackboxZipPipeline();
