// Pipeline registry and dispatcher: selects a pipeline by content signature
// and delegates read/write to the matching format-version + container pair.
import { PipelineRegistry } from './PipelineRegistry';
import type { TelemetryPipeline, PipelineInput, PipelineOutput } from './TelemetryPipeline';
import type { TelemetryTake } from '../format/schema/TelemetrySchema';
import { blackboxV1CsvPipeline } from './blackbox/v1/BlackboxV1CsvPipeline';
import { blackboxV1JsonlPipeline } from './blackbox/v1/BlackboxV1JsonlPipeline';
import { blackboxV2CsvPipeline } from './blackbox/v2/BlackboxV2CsvPipeline';
import { blackboxV2JsonlPipeline } from './blackbox/v2/BlackboxV2JsonlPipeline';
import { blackboxV3CsvPipeline } from './blackbox/v3/BlackboxV3CsvPipeline';
import { blackboxV3JsonlPipeline } from './blackbox/v3/BlackboxV3JsonlPipeline';
import { blackboxV4CsvPipeline } from './blackbox/v4/BlackboxV4CsvPipeline';
import { blackboxV4JsonlPipeline } from './blackbox/v4/BlackboxV4JsonlPipeline';
import { telemetryRecorderCsvV1Pipeline } from './site/telemetry-recorder/csv/v1/TelemetryRecorderCsvV1Pipeline';
import { telemetryRecorderJsonlV7Pipeline } from './site/telemetry-recorder/jsonl/v7/TelemetryRecorderJsonlV7Pipeline';
import { telemetryRecorderJsonlV8Pipeline } from './site/telemetry-recorder/jsonl/v8/TelemetryRecorderJsonlV8Pipeline';
import { telemetryRecorderJsonlV9Pipeline } from './site/telemetry-recorder/jsonl/v9/TelemetryRecorderJsonlV9Pipeline';
import { telemetryRecorderJsonlV10Pipeline } from './site/telemetry-recorder/jsonl/v10/TelemetryRecorderJsonlV10Pipeline';
import { telemetryRecorderJsonlV11Pipeline } from './site/telemetry-recorder/jsonl/v11/TelemetryRecorderJsonlV11Pipeline';
import { lapRecorderCsvV1Pipeline } from './site/lap-recorder/csv/v1/LapRecorderCsvV1Pipeline';
import { compressedV3BlackboxZipPipeline } from './compressed/v3-blackbox/CompressedV3BlackboxZipPipeline';
import { compressedV4BlackboxZipPipeline } from './compressed/v4-blackbox/CompressedV4BlackboxZipPipeline';

export class TelemetryPipelineRegistry extends PipelineRegistry<PipelineInput, TelemetryPipeline> {
  constructor(pipelines: TelemetryPipeline[]) {
    super(pipelines);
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
  telemetryRecorderJsonlV11Pipeline,
  telemetryRecorderJsonlV10Pipeline,
  telemetryRecorderJsonlV9Pipeline,
  telemetryRecorderJsonlV8Pipeline,
  telemetryRecorderJsonlV7Pipeline,
  telemetryRecorderCsvV1Pipeline,
  lapRecorderCsvV1Pipeline,
  blackboxV4JsonlPipeline,
  blackboxV4CsvPipeline,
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
  blackboxV3CsvPipeline, blackboxV3JsonlPipeline, blackboxV4JsonlPipeline, blackboxV4CsvPipeline,
  telemetryRecorderCsvV1Pipeline, lapRecorderCsvV1Pipeline,
  telemetryRecorderJsonlV7Pipeline, telemetryRecorderJsonlV8Pipeline, telemetryRecorderJsonlV9Pipeline,
  telemetryRecorderJsonlV10Pipeline, telemetryRecorderJsonlV11Pipeline,
  compressedV3BlackboxZipPipeline, compressedV4BlackboxZipPipeline,
};
