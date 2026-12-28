// ZIP container for compressed telemetry: an entry map parsed/serialized with
// fflate. It only handles ZIP framing, not telemetry semantics. The async
// writer deflates each entry through the native CompressionStream (method 8,
// raw deflate) so large saves compress fast and off the main thread, falling
// back to stored entries where the API is missing.
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { TelemetryContainer } from '../TelemetryContainer';
import { CooperativeWork } from '../../../../async/CooperativeWork';
import { profiler } from '../../../../diag/Profiler';

export interface ZipEntries {
  files: Record<string, Uint8Array>;
}

export function isZip(bytes: Uint8Array | ArrayBuffer): boolean {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return view.length >= 4 && view[0] === 0x50 && view[1] === 0x4b && view[2] === 0x03 && view[3] === 0x04;
}

const ZIP_LEVEL = 6;
const ZIP_METHOD_STORED = 0;
const ZIP_METHOD_DEFLATE = 8;
const GZIP_HEADER_BYTES = 10;
const GZIP_FOOTER_BYTES = 8;

function littleEndian(fields: ReadonlyArray<readonly [number, number]>): Uint8Array {
  const size = fields.reduce((sum, [, bytes]) => sum + bytes, 0);
  const out = new Uint8Array(size);
  let at = 0;
  for (const [value, bytes] of fields) {
    for (let i = 0; i < bytes; i++) out[at++] = (value >>> (8 * i)) & 0xff;
  }
  return out;
}

function gzipBodyOffset(gzip: Uint8Array): number {
  let offset = GZIP_HEADER_BYTES;
  const flags = gzip[3];
  if (flags & 0x04) offset += 2 + (gzip[offset] | (gzip[offset + 1] << 8));
  if (flags & 0x08) while (gzip[offset++] !== 0);
  if (flags & 0x10) while (gzip[offset++] !== 0);
  if (flags & 0x02) offset += 2;
  return offset;
}

/** Native gzip gives raw deflate body plus CRC32/ISIZE footer without JS checksum code. */
async function deflateZipEntry(bytes: Uint8Array): Promise<{ body: Uint8Array; checksum: number; size: number }> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('gzip'));
  const gzip = new Uint8Array(await new Response(stream).arrayBuffer());
  const footer = gzip.length - GZIP_FOOTER_BYTES;
  const view = new DataView(gzip.buffer, gzip.byteOffset, gzip.byteLength);
  const checksum = view.getUint32(footer, true);
  const size = view.getUint32(footer + 4, true);
  const body = gzip.slice(gzipBodyOffset(gzip), footer);
  return { body, checksum, size };
}

export class TelemetryZipContainer extends TelemetryContainer<ZipEntries, Uint8Array | ArrayBuffer> {
  readonly id = 'zip';

  parse(input: Uint8Array | ArrayBuffer): ZipEntries {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    return { files: unzipSync(bytes) };
  }

  /** One entry unpacked and the names of all: enough to tell whose file it is without unpacking a long take. */
  peek(input: Uint8Array | ArrayBuffer, wanted: string): ZipEntries & { names: string[] } {
    const names: string[] = [];
    const files = unzipSync(input instanceof Uint8Array ? input : new Uint8Array(input), {
      filter: ({ name }) => {
        names.push(name);
        return name === wanted;
      },
    });
    return { files, names };
  }

  serialize(payload: ZipEntries): Uint8Array {
    return zipSync(payload.files, { level: ZIP_LEVEL });
  }

  async serializeAsync(payload: ZipEntries, work: CooperativeWork = new CooperativeWork()): Promise<Uint8Array> {
    if (typeof CompressionStream !== 'function') return this.serialize(payload);
    const encoder = new TextEncoder();
    const names = Object.keys(payload.files);
    const parts: Uint8Array[] = [];
    const central: Uint8Array[] = [];
    let offset = 0;

    for (const name of names) {
      work.throwIfCancelled();
      const bytes = payload.files[name];
      const nameBytes = encoder.encode(name);
      const deflate = (): ReturnType<typeof deflateZipEntry> => deflateZipEntry(bytes);
      const deflated = await (__PROFILE__ ? profiler.timeAsync('zip.deflate', deflate) : deflate());
      const stored = deflated.body.length >= bytes.length;
      const compressed = stored ? bytes : deflated.body;
      const method = stored ? ZIP_METHOD_STORED : ZIP_METHOD_DEFLATE;
      work.throwIfCancelled();
      const compressedSize = compressed.length;
      const local = littleEndian([
        [0x04034b50, 4], [20, 2], [0, 2], [method, 2], [0, 4],
        [deflated.checksum, 4], [compressedSize, 4], [deflated.size, 4], [nameBytes.length, 2], [0, 2],
      ]);
      parts.push(local, nameBytes, compressed);
      central.push(littleEndian([
        [0x02014b50, 4], [20, 2], [20, 2], [0, 2], [method, 2], [0, 4],
        [deflated.checksum, 4], [compressedSize, 4], [deflated.size, 4], [nameBytes.length, 2],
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
    const assemble = async (): Promise<Uint8Array> => {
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
    };
    return __PROFILE__ ? profiler.timeAsync('zip.assemble', assemble) : assemble();
  }
}

export const telemetryZipContainer = new TelemetryZipContainer();
export { strFromU8, strToU8 };
