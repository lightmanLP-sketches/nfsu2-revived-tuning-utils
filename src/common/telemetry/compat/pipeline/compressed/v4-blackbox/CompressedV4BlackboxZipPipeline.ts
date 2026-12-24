import { CompressedTelemetryZipPipeline } from '../CompressedTelemetryZipPipeline';
import { COMPRESSED_FORMAT, COMPRESSED_V4_SYNTAX, COMPRESSED_V4_VERSION } from '../../../container/zip/ContainerMetadata';
export class CompressedV4BlackboxZipPipeline extends CompressedTelemetryZipPipeline {
  constructor() {
    super({
      id: 'compressed-v4-blackbox-zip',
      format: COMPRESSED_FORMAT,
      version: COMPRESSED_V4_VERSION,
      syntax: COMPRESSED_V4_SYNTAX,
      label: 'Compressed telemetry v4 temporary (ZIP: meta.json + telemetry.parquet + track.json)',
      separateTrackFile: true,
    });
  }
}
export const compressedV4BlackboxZipPipeline = new CompressedV4BlackboxZipPipeline();
