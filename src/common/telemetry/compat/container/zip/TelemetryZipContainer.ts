// ZIP container for compressed telemetry: an entry map parsed/serialized with
// fflate. It only handles ZIP framing, not telemetry semantics.
import { strFromU8, strToU8, unzipSync, zipSync, Zip, ZipDeflate } from 'fflate';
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
    const chunks: Uint8Array[] = [];
    let failure: Error | null = null;
    const archive = new Zip((error, data) => {
      if (error) {
        failure = error as Error;
        return;
      }
      if (data && data.length) chunks.push(data);
    });
    for (const [name, bytes] of Object.entries(payload.files)) {
      work.throwIfCancelled();
      const entry = new ZipDeflate(name, { level: ZIP_LEVEL });
      archive.add(entry);
      if (failure) throw failure;
      if (!bytes.length) {
        entry.push(new Uint8Array(0), true);
      } else {
        for (let offset = 0; offset < bytes.length; offset += ZIP_CHUNK_BYTES) {
          work.throwIfCancelled();
          const end = Math.min(bytes.length, offset + ZIP_CHUNK_BYTES);
          entry.push(bytes.subarray(offset, end), end === bytes.length);
          if (failure) throw failure;
          await work.checkpoint();
        }
      }
      await work.checkpoint();
      if (failure) throw failure;
    }
    archive.end();
    if (failure) throw failure;
    let total = 0;
    for (const chunk of chunks) total += chunk.length;
    const output = new Uint8Array(total);
    let writeAt = 0;
    for (const chunk of chunks) {
      output.set(chunk, writeAt);
      writeAt += chunk.length;
      await work.checkpoint();
    }
    return output;
  }
}

export const telemetryZipContainer = new TelemetryZipContainer();
export { strFromU8, strToU8 };
