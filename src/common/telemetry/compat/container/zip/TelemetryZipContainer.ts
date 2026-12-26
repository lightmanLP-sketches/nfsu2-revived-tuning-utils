// ZIP container for compressed telemetry: an entry map parsed/serialized with
// fflate. It only handles ZIP framing, not telemetry semantics. The async
// writer deflates each entry through the native CompressionStream (method 8,
// raw deflate) so large saves compress fast and off the main thread, falling
// back to stored entries where the API is missing.
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { TelemetryContainer } from '../TelemetryContainer';
import { CooperativeWork } from '../../../../async/CooperativeWork';

export interface ZipEntries {
  files: Record<string, Uint8Array>;
}

export function isZip(bytes: Uint8Array | ArrayBuffer): boolean {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return view.length >= 4 && view[0] === 0x50 && view[1] === 0x4b && view[2] === 0x03 && view[3] === 0x04;
}

const ZIP_LEVEL = 6;
const ZIP_CHUNK_BYTES = 64 * 1024;

// Standard ZIP local/central/end records, written by hand so the entry bodies
// can come from CompressionStream instead of fflate's own deflate.
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = ~0;
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
  return ~crc >>> 0;
}

function littleEndian(fields: ReadonlyArray<readonly [number, number]>): Uint8Array {
  const size = fields.reduce((sum, [, bytes]) => sum + bytes, 0);
  const out = new Uint8Array(size);
  let at = 0;
  for (const [value, bytes] of fields) {
    for (let i = 0; i < bytes; i++) out[at++] = (value >>> (8 * i)) & 0xff;
  }
  return out;
}

async function deflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export class TelemetryZipContainer extends TelemetryContainer<ZipEntries, Uint8Array | ArrayBuffer> {
  readonly id = 'zip';

  parse(input: Uint8Array | ArrayBuffer): ZipEntries {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    return { files: unzipSync(bytes) };
  }

  serialize(payload: ZipEntries): Uint8Array {
    return zipSync(payload.files, { level: ZIP_LEVEL });
  }

  async serializeAsync(payload: ZipEntries, work: CooperativeWork = new CooperativeWork()): Promise<Uint8Array> {
    const encoder = new TextEncoder();
    const names = Object.keys(payload.files);
    const parts: Uint8Array[] = [];
    const central: Uint8Array[] = [];
    let offset = 0;

    for (const name of names) {
      work.throwIfCancelled();
      const bytes = payload.files[name];
      const nameBytes = encoder.encode(name);
      const checksum = crc32(bytes);
      const size = bytes.length;
      // Native deflate where available; stored (method 0) as a safe fallback.
      const compressed = typeof CompressionStream === 'function' && bytes.length ? await deflateRaw(bytes) : bytes;
      const method = compressed === bytes ? 0 : 8;
      work.throwIfCancelled();
      const compressedSize = compressed.length;
      const local = littleEndian([
        [0x04034b50, 4], [20, 2], [0, 2], [method, 2], [0, 4],
        [checksum, 4], [compressedSize, 4], [size, 4], [nameBytes.length, 2], [0, 2],
      ]);
      parts.push(local, nameBytes, compressed);
      central.push(littleEndian([
        [0x02014b50, 4], [20, 2], [20, 2], [0, 2], [method, 2], [0, 4],
        [checksum, 4], [compressedSize, 4], [size, 4], [nameBytes.length, 2],
        [0, 2], [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4],
      ]), nameBytes);
      offset += local.length + nameBytes.length + compressedSize;
      await work.checkpoint();
    }

    const centralSize = central.reduce((sum, part) => sum + part.length, 0);
    const end = littleEndian([
      [0x06054b50, 4], [0, 2], [0, 2], [names.length, 2], [names.length, 2],
      [centralSize, 4], [offset, 4], [0, 2],
    ]);
    const total = parts.reduce((sum, part) => sum + part.length, 0) + centralSize + end.length;
    const output = new Uint8Array(total);
    let writeAt = 0;
    for (const part of parts) {
      output.set(part, writeAt);
      writeAt += part.length;
      await work.checkpoint();
    }
    for (const part of central) {
      output.set(part, writeAt);
      writeAt += part.length;
    }
    output.set(end, writeAt);
    return output;
  }
}

export const telemetryZipContainer = new TelemetryZipContainer();
export { strFromU8, strToU8 };
