// Pipeline registry and dispatcher: selects a pipeline by content signature
// and delegates read/write to the matching format-version + container pair.
import type { TelemetryPipeline, PipelineInput, PipelineOutput } from './TelemetryPipeline';
import type { TelemetryTake } from '../format/schema/TelemetrySchema';
import { blackboxV1CsvPipeline } from './blackbox/v1/BlackboxV1CsvPipeline';
import { blackboxV1JsonlPipeline } from './blackbox/v1/BlackboxV1JsonlPipeline';
import { blackboxV2CsvPipeline } from './blackbox/v2/BlackboxV2CsvPipeline';
import { blackboxV2JsonlPipeline } from './blackbox/v2/BlackboxV2JsonlPipeline';
import { blackboxV3CsvPipeline } from './blackbox/v3/BlackboxV3CsvPipeline';
import { blackboxV3JsonlPipeline } from './blackbox/v3/BlackboxV3JsonlPipeline';
import { blackboxV4JsonlPipeline } from './blackbox/v4/BlackboxV4JsonlPipeline';
import { siteTelemetryCsvV1Pipeline } from './site/telemetry/csv/v1/SiteTelemetryCsvV1Pipeline';
import { siteTelemetryJsonlV7Pipeline } from './site/telemetry/jsonl/v7/SiteTelemetryJsonlV7Pipeline';
import { siteTelemetryJsonlV8Pipeline } from './site/telemetry/jsonl/v8/SiteTelemetryJsonlV8Pipeline';
import { siteTelemetryJsonlV9Pipeline } from './site/telemetry/jsonl/v9/SiteTelemetryJsonlV9Pipeline';
import { siteTelemetryJsonlV10Pipeline } from './site/telemetry/jsonl/v10/SiteTelemetryJsonlV10Pipeline';
import { siteTelemetryJsonlV11Pipeline } from './site/telemetry/jsonl/v11/SiteTelemetryJsonlV11Pipeline';
import { siteLapRecorderCsvV1Pipeline } from './site/lap-recorder/csv/v1/SiteLapRecorderCsvV1Pipeline';
import { compressedV3BlackboxZipPipeline } from './compressed/v3-blackbox/CompressedV3BlackboxZipPipeline';
import { compressedV4BlackboxZipPipeline } from './compressed/v4-blackbox/CompressedV4BlackboxZipPipeline';

export class TelemetryPipelineRegistry {
  private readonly byId = new Map<string, TelemetryPipeline>();

  constructor(readonly pipelines: TelemetryPipeline[]) {
    for (const pipeline of pipelines) this.byId.set(pipeline.descriptor.id, pipeline);
  }

  register(pipeline: TelemetryPipeline): void {
    this.pipelines.push(pipeline);
    this.byId.set(pipeline.descriptor.id, pipeline);
  }

  get(id: string): TelemetryPipeline | undefined {
    return this.byId.get(id);
  }

  detect(input: PipelineInput): TelemetryPipeline | null {
    for (const pipeline of this.pipelines) {
      if (pipeline.detect(input)) return pipeline;
    }
    return null;
  }

  async read(input: PipelineInput, sourceName?: string, pipelineId?: string): Promise<TelemetryTake> {
    const pipeline = pipelineId ? this.get(pipelineId) : this.detect(input);
    if (!pipeline) throw new Error((sourceName || 'take') + ' has no matching telemetry pipeline');
    return pipeline.read(input, sourceName);
  }

  async write(take: TelemetryTake, pipelineId: string): Promise<PipelineOutput> {
    const pipeline = this.get(pipelineId);
    if (!pipeline) throw new Error('unknown telemetry pipeline: ' + pipelineId);
    return pipeline.write(take);
  }
}

export const telemetryPipelines = new TelemetryPipelineRegistry([
  siteTelemetryJsonlV11Pipeline,
  siteTelemetryJsonlV10Pipeline,
  siteTelemetryJsonlV9Pipeline,
  siteTelemetryJsonlV8Pipeline,
  siteTelemetryJsonlV7Pipeline,
  siteTelemetryCsvV1Pipeline,
  siteLapRecorderCsvV1Pipeline,
  blackboxV4JsonlPipeline,
  blackboxV3JsonlPipeline,
  blackboxV2JsonlPipeline,
  blackboxV1JsonlPipeline,
  blackboxV3CsvPipeline,
  blackboxV2CsvPipeline,
  blackboxV1CsvPipeline,
  compressedV4BlackboxZipPipeline,
  compressedV3BlackboxZipPipeline,
]);

export {
  blackboxV1CsvPipeline, blackboxV1JsonlPipeline,
  blackboxV2CsvPipeline, blackboxV2JsonlPipeline,
  blackboxV3CsvPipeline, blackboxV3JsonlPipeline, blackboxV4JsonlPipeline,
  siteTelemetryCsvV1Pipeline, siteLapRecorderCsvV1Pipeline,
  siteTelemetryJsonlV7Pipeline, siteTelemetryJsonlV8Pipeline, siteTelemetryJsonlV9Pipeline,
  siteTelemetryJsonlV10Pipeline, siteTelemetryJsonlV11Pipeline,
  compressedV3BlackboxZipPipeline, compressedV4BlackboxZipPipeline,
};
