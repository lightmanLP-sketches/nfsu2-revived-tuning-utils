// Turning canvases into PNG blobs and many pictures into one store-only zip.
export const toBlob = (cv, type = 'image/png', q) => new Promise((ok) => cv.toBlob(ok, type, q));

/* store-only zip, for reports too tall for one picture */
export async function makeZip(files, compress) {
    const table = Array.from({ length: 256 }, (_, n) => {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      return c >>> 0;
    });
    const crc = (b) => {
      let c = ~0;
      for (let i = 0; i < b.length; i++) c = table[(c ^ b[i]) & 255] ^ (c >>> 8);
      return ~c >>> 0;
    };
    const enc = new TextEncoder(),
      parts = [],
      central = [];
    let off = 0;
    const rec = (list) => {
      const out = [];
      for (const [v, n] of list) for (let i = 0; i < n; i++) out.push((v >>> (8 * i)) & 255);
      return new Uint8Array(out);
    };
    const method = compress && window.CompressionStream ? 8 : 0;
    for (const f of files) {
      const name = enc.encode(f.name),
        c = crc(f.data),
        n = f.data.length,
        body = method
          ? new Uint8Array(
              await new Response(
                new Blob([f.data]).stream().pipeThrough(new CompressionStream('deflate-raw')),
              ).arrayBuffer(),
            )
          : f.data,
        z = body.length;
      const head = rec([
        [0x04034b50, 4],
        [20, 2],
        [0, 2],
        [method, 2],
        [0, 4],
        [c, 4],
        [z, 4],
        [n, 4],
        [name.length, 2],
        [0, 2],
      ]);
      parts.push(head, name, body);
      central.push(
        rec([
          [0x02014b50, 4],
          [20, 2],
          [20, 2],
          [0, 2],
          [method, 2],
          [0, 4],
          [c, 4],
          [z, 4],
          [n, 4],
          [name.length, 2],
          [0, 2],
          [0, 2],
          [0, 2],
          [0, 2],
          [0, 4],
          [off, 4],
        ]),
        name,
      );
      off += head.length + name.length + z;
    }
    const size = central.reduce((s, b) => s + b.length, 0);
    return new Blob(
      [
        ...parts,
        ...central,
        rec([
          [0x06054b50, 4],
          [0, 2],
          [0, 2],
          [files.length, 2],
          [files.length, 2],
          [size, 4],
          [off, 4],
          [0, 2],
        ]),
      ],
      { type: 'application/zip' },
    );
  }
