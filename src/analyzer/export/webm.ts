// A small WebM writer: one VP8 or VP9 video track, its frames as SimpleBlocks in clusters.
// Frames encoded one by one (WebCodecs) become a file here without a library.

export interface EncodedFrame {
  data: Uint8Array;
  /** milliseconds from the start */
  time: number;
  isKey: boolean;
}

const ID = {
  header: 0x1a45dfa3, version: 0x4286, readVersion: 0x42f7, maxIdLength: 0x42f2, maxSizeLength: 0x42f3, docType: 0x4282,
  docTypeVersion: 0x4287, docTypeReadVersion: 0x4285, segment: 0x18538067, info: 0x1549a966, timecodeScale: 0x2ad7b1,
  muxingApp: 0x4d80, writingApp: 0x5741, duration: 0x4489, tracks: 0x1654ae6b, track: 0xae, trackNumber: 0xd7, trackUid: 0x73c5,
  trackType: 0x83, codec: 0x86, video: 0xe0, width: 0xb0, height: 0xba, cluster: 0x1f43b675, timecode: 0xe7, simpleBlock: 0xa3,
};
const NANOSECONDS_PER_MS = 1e6;
/** a block's time is 16 bits from its cluster's */
const LONGEST_CLUSTER_MS = 30000;
const VIDEO_TRACK = 1;
const KEY_FRAME = 0x80;
const APP = 'BLACKBOX';

function join(parts: Uint8Array[]): Uint8Array {
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

function bytesOf(value: number): Uint8Array {
  const bytes: number[] = [];
  do {
    bytes.unshift(value % 256);
    value = Math.floor(value / 256);
  } while (value > 0);
  return new Uint8Array(bytes);
}

/** A length in the eight-byte form, so nothing has to be measured first. */
function sizeOf(value: number): Uint8Array {
  const bytes = new Uint8Array(8);
  bytes[0] = 1;
  for (let i = 7; i >= 1; i--) {
    bytes[i] = value % 256;
    value = Math.floor(value / 256);
  }
  return bytes;
}

function double(value: number): Uint8Array {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setFloat64(0, value);
  return bytes;
}

const words = (text: string): Uint8Array => new TextEncoder().encode(text);

function element(id: number, ...content: Uint8Array[]): Uint8Array {
  const data = join(content);
  return join([bytesOf(id), sizeOf(data.length), data]);
}
const number = (id: number, value: number): Uint8Array => element(id, bytesOf(value));

function block(frame: EncodedFrame, clusterTime: number): Uint8Array {
  const offset = frame.time - clusterTime;
  return element(ID.simpleBlock, new Uint8Array([0x80 | VIDEO_TRACK, offset >> 8, offset & 255, frame.isKey ? KEY_FRAME : 0]), frame.data);
}

function clustersOf(frames: EncodedFrame[]): Uint8Array[] {
  const clusters: { time: number; blocks: Uint8Array[] }[] = [];
  for (const frame of frames) {
    let cluster = clusters[clusters.length - 1];
    if (!cluster || frame.isKey || frame.time - cluster.time > LONGEST_CLUSTER_MS) clusters.push((cluster = { time: frame.time, blocks: [] }));
    cluster.blocks.push(block(frame, cluster.time));
  }
  return clusters.map(({ time, blocks }) => element(ID.cluster, number(ID.timecode, time), ...blocks));
}

export function webmFile(frames: EncodedFrame[], width: number, height: number, codec: 'vp8' | 'vp9', durationMs: number): Blob {
  const header = element(ID.header, number(ID.version, 1), number(ID.readVersion, 1), number(ID.maxIdLength, 4), number(ID.maxSizeLength, 8),
    element(ID.docType, words('webm')), number(ID.docTypeVersion, 4), number(ID.docTypeReadVersion, 2));
  const info = element(ID.info, number(ID.timecodeScale, NANOSECONDS_PER_MS), element(ID.muxingApp, words(APP)), element(ID.writingApp, words(APP + ' Analyzer')),
    element(ID.duration, double(durationMs)));
  const track = element(ID.track, number(ID.trackNumber, VIDEO_TRACK), number(ID.trackUid, 1), number(ID.trackType, 1),
    element(ID.codec, words(codec === 'vp8' ? 'V_VP8' : 'V_VP9')), element(ID.video, number(ID.width, width), number(ID.height, height)));
  const segment = element(ID.segment, info, element(ID.tracks, track), ...clustersOf(frames));
  return new Blob([header as BlobPart, segment as BlobPart], { type: 'video/webm' });
}
