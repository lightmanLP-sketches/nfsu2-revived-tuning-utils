// JSON document container: one complete JSON value (not JSONL). It knows nothing
// about the format or its fields.
import { TelemetryContainer } from '../TelemetryContainer';

export class JsonDocumentContainer extends TelemetryContainer<unknown, string> {
  readonly id = 'json';

  parse(input: string): unknown {
    return JSON.parse(input.replace(/^\uFEFF/, ''));
  }

  serialize(payload: unknown): string {
    return JSON.stringify(payload);
  }
}

export const jsonDocumentContainer = new JsonDocumentContainer();
