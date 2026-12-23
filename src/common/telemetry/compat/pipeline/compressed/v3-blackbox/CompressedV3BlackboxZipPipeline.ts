import { CompressedTelemetryZipPipeline } from '../CompressedTelemetryZipPipeline';
import { COMPRESSED_FORMAT, COMPRESSED_V3_SYNTAX, COMPRESSED_V3_VERSION } from '../../../container/zip/ContainerMetadata';
export class CompressedV3BlackboxZipPipeline extends CompressedTelemetryZipPipeline {
  constructor() {
    super({
      id: 'compressed-v3-blackbox-zip',
      format: COMPRESSED_FORMAT,
      version: COMPRESSED_V3_VERSION,
      syntax: COMPRESSED_V3_SYNTAX,
      label: 'Compressed telemetry v3 (ZIP: meta.json + telemetry.parquet)',
    });
  }
}
export const compressedV3BlackboxZipPipeline = new CompressedV3BlackboxZipPipeline();
