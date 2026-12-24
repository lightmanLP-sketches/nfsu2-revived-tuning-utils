// Shared detection/index registry used by telemetry and race-sheet pipelines.
import type { PipelineDescriptor } from './TelemetryPipeline';

export interface DetectablePipeline<TInput> {
  readonly descriptor: PipelineDescriptor;
  detect(input: TInput): boolean;
}

export class PipelineRegistry<TInput, TPipeline extends DetectablePipeline<TInput>> {
  private readonly byId = new Map<string, TPipeline>();

  constructor(readonly pipelines: TPipeline[]) {
    for (const pipeline of pipelines) this.byId.set(pipeline.descriptor.id, pipeline);
  }

  register(pipeline: TPipeline): void {
    this.pipelines.push(pipeline);
    this.byId.set(pipeline.descriptor.id, pipeline);
  }

  get(id: string): TPipeline | undefined {
    return this.byId.get(id);
  }

  detect(input: TInput): TPipeline | null {
    for (const pipeline of this.pipelines) {
      if (pipeline.detect(input)) return pipeline;
    }
    return null;
  }
}
