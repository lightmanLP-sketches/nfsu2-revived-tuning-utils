// A pipeline closes one format-version + container pair: it detects its own
// files, reads them into the shared schema and writes the shared schema back.
import type { TelemetryTake } from '../format/schema/TelemetrySchema';
import { CooperativeWork } from '../../../async/CooperativeWork';

export type PipelineInput = string | Uint8Array | ArrayBuffer;
export type PipelineOutput = string | Uint8Array;

export interface PipelineDescriptor {
  id: string;
  format: string;
  version: number;
  container: string;
  syntax: string;
  label: string;
  /** encoded as text (CSV/JSONL) or binary (ZIP) */
  binary: boolean;
}

export abstract class TelemetryPipeline {
  abstract readonly descriptor: PipelineDescriptor;

  abstract detect(input: PipelineInput): boolean;

  abstract read(input: PipelineInput, sourceName?: string): Promise<TelemetryTake> | TelemetryTake;

  abstract write(take: TelemetryTake): Promise<PipelineOutput> | PipelineOutput;

  /** Cooperative variants used by page-side saves so the game keeps running. */
  readAsync(input: PipelineInput, sourceName?: string, _work?: CooperativeWork): Promise<TelemetryTake> {
    return Promise.resolve(this.read(input, sourceName));
  }

  writeAsync(take: TelemetryTake, _work?: CooperativeWork): Promise<PipelineOutput> {
    return Promise.resolve(this.write(take));
  }
}
