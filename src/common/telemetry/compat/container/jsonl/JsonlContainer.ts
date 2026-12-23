// JSONL container: optional JSON header line followed by JSON object samples.
// Format-specific field mapping happens in the format/pipeline layer.
import { TelemetryContainer } from '../TelemetryContainer';
import { JSONL_TRACE, toJsonlHeader, type JsonlHeader } from '../../format/FieldMapping';

export interface JsonlDocument {
  header: JsonlHeader | null;
  samples: Record<string, unknown>[];
}

export function jsonlHeader(text: string): JsonlHeader | null {
  const end = text.indexOf('\n');
  const line = (end < 0 ? text : text.slice(0, end)).replace(/\r$/, '').trim();
  if (!line.startsWith('{')) return null;
  try {
    return toJsonlHeader(JSON.parse(line));
  } catch {
    return null;
  }
}

export function isJsonl(text: string): boolean {
  return jsonlHeader(text) !== null;
}

export class JsonlContainer extends TelemetryContainer<JsonlDocument, string> {
  readonly id = 'jsonl';

  parse(input: string): JsonlDocument {
    const lines = String(input).split(/\r?\n/).filter((line) => line.trim() !== '');
    if (!lines.length) return { header: null, samples: [] };
    const header = jsonlHeader(input);
    const start = header ? 1 : 0;
    const samples: Record<string, unknown>[] = [];
    for (let i = start; i < lines.length; i++) {
      try {
        const parsed: unknown = JSON.parse(lines[i]);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          samples.push(parsed as Record<string, unknown>);
        }
      } catch {
        // malformed sample skipped
      }
    }
    return { header, samples };
  }

  serialize(payload: JsonlDocument): string {
    const lines: string[] = [];
    if (payload.header) lines.push(JSON.stringify({ trace: JSONL_TRACE, ...payload.header }));
    for (const sample of payload.samples) lines.push(JSON.stringify(sample));
    return lines.join('\n') + '\n';
  }
}

export const jsonlContainer = new JsonlContainer();
