// ZIP container for compressed telemetry: an entry map parsed/serialized with
// fflate. It only handles ZIP framing, not telemetry semantics.
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { TelemetryContainer } from '../TelemetryContainer';

export interface ZipEntries {
  files: Record<string, Uint8Array>;
}

export function isZip(bytes: Uint8Array | ArrayBuffer): boolean {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return view.length >= 4 && view[0] === 0x50 && view[1] === 0x4b && view[2] === 0x03 && view[3] === 0x04;
}

export class TelemetryZipContainer extends TelemetryContainer<ZipEntries, Uint8Array | ArrayBuffer> {
  readonly id = 'zip';

  parse(input: Uint8Array | ArrayBuffer): ZipEntries {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    return { files: unzipSync(bytes) };
  }

  serialize(payload: ZipEntries): Uint8Array {
    return zipSync(payload.files, { level: 6 });
  }
}

export const telemetryZipContainer = new TelemetryZipContainer();
export { strFromU8, strToU8 };
