// JSON.stringify for a record with a very long text or a long array in it (a recording's CSV,
// or the points of a delta lap/stretch): the text/items go in pieces, with room for the page
// between them. The result is the same JSON.
import type { CooperativeWork } from './CooperativeWork';

const PIECE = 1 << 18;
const ITEMS_PER_SLICE = 16;

async function stringInSlices(value: string, work: Pick<CooperativeWork, 'checkpoint'>): Promise<string> {
  if (value.length <= PIECE) return JSON.stringify(value);
  const parts: string[] = ['"'];
  for (let at = 0; at < value.length; at += PIECE) {
    parts.push(JSON.stringify(value.slice(at, at + PIECE)).slice(1, -1));
    await work.checkpoint();
  }
  parts.push('"');
  return parts.join('');
}

async function valueInSlices(value: unknown, work: Pick<CooperativeWork, 'checkpoint'>): Promise<string | undefined> {
  if (typeof value === 'string') return stringInSlices(value, work);
  if (Array.isArray(value)) {
    if (value.length <= ITEMS_PER_SLICE) return JSON.stringify(value);
    const parts: string[] = ['['];
    for (let index = 0; index < value.length; index++) {
      const item = value[index];
      const json = item === null || typeof item !== 'object' ? JSON.stringify(item) : await valueInSlices(item, work);
      parts.push((index ? ',' : '') + (json === undefined ? 'null' : json));
      if ((index + 1) % ITEMS_PER_SLICE === 0) await work.checkpoint();
    }
    parts.push(']');
    return parts.join('');
  }
  if (value !== null && typeof value === 'object') {
    if (typeof (value as { toJSON?: unknown }).toJSON === 'function') return JSON.stringify(value);
    const parts: string[] = ['{'];
    let first = true;
    for (const [key, item] of Object.entries(value)) {
      const json = await valueInSlices(item, work);
      if (json === undefined) continue;
      parts.push((first ? '' : ',') + JSON.stringify(key) + ':' + json);
      first = false;
      await work.checkpoint();
    }
    parts.push('}');
    return parts.join('');
  }
  return JSON.stringify(value);
}

export async function jsonInSlices(record: object, work: Pick<CooperativeWork, 'checkpoint'>): Promise<string> {
  return (await valueInSlices(record, work)) as string;
}
