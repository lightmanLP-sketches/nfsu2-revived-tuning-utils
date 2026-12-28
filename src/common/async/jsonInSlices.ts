// JSON.stringify for a record with a very long text in it (a recording's CSV): the text goes in
// pieces, with room for the page between them. The result is the same JSON.
import type { CooperativeWork } from './CooperativeWork';

const PIECE = 1 << 18;

export async function jsonInSlices(record: object, work: Pick<CooperativeWork, 'checkpoint'>): Promise<string> {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(record)) {
    const name = (parts.length ? ',' : '') + JSON.stringify(key) + ':';
    if (typeof value !== 'string' || value.length <= PIECE) {
      const json: string | undefined = JSON.stringify(value);
      if (json !== undefined) parts.push(name + json);
      continue;
    }
    parts.push(name + '"');
    for (let at = 0; at < value.length; at += PIECE) {
      parts.push(JSON.stringify(value.slice(at, at + PIECE)).slice(1, -1));
      await work.checkpoint();
    }
    parts.push('"');
  }
  return '{' + parts.join('') + '}';
}
