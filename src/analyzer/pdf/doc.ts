// The document around the pages: one ExtGState per opacity, one image XObject
// pair (colour + SMask) per fallback text run, one OCG per named chart series,
// and the final serializer that builds the object table, the outline, the link
// annotations and the xref by hand.
import { CREDITS } from '../credits';
import { n2 } from './num';

export function createPdf() {
  const alphas = new Map(),
    layers = new Map(),
    images = [];
  return {
    pages: [],
    alpha(a) {
      a = n2(Math.max(0, Math.min(1, a)));
      if (!alphas.has(a)) alphas.set(a, 'G' + alphas.size);
      return '/' + alphas.get(a) + ' gs';
    },
    layer(name) {
      if (!layers.has(name)) layers.set(name, 'L' + layers.size);
      return layers.get(name);
    },
    /* text the built-in PDF fonts cannot write (Cyrillic and so on) goes in as a picture */
    textImage(t, font, size, color, w) {
      const k = 3,
        H = size * 1.4,
        cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.ceil((w + 2) * k));
      cv.height = Math.ceil(H * k);
      const g = cv.getContext('2d');
      g.scale(k, k);
      g.font = font;
      g.fillStyle = color;
      g.fillText(t, 0, size);
      const d = g.getImageData(0, 0, cv.width, cv.height).data,
        n = cv.width * cv.height,
        col = new Uint8Array(n * 3),
        a = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        col[i * 3] = d[i * 4];
        col[i * 3 + 1] = d[i * 4 + 1];
        col[i * 3 + 2] = d[i * 4 + 2];
        a[i] = d[i * 4 + 3];
      }
      const im = {
        name: 'I' + images.length,
        px: cv.width,
        py: cv.height,
        col,
        a,
        w: cv.width / k,
        h: cv.height / k,
      };
      images.push(im);
      return im;
    },
    async blob(anchors, outline, title) {
      const enc = new TextEncoder(),
        objs = [],
        res = () => objs.push(null),
        set = (id, dict, stream?) => (objs[id - 1] = { dict, stream });
      const zip = async (data) =>
        window.CompressionStream
          ? [
              new Uint8Array(
                await new Response(
                  new Blob([data]).stream().pipeThrough(new CompressionStream('deflate')),
                ).arrayBuffer(),
              ),
              ' /Filter /FlateDecode',
            ]
          : [data, ''];
      const stream = async (id, dict, data) => {
        const [b, f] = await zip(data);
        set(id, '<< ' + dict + f + ' /Length ' + b.length + ' >>', b);
      };
      const catalog = res(),
        root = res(),
        f1 = res(),
        f2 = res(),
        SC = 842 / 1123;
      set(f1, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
      set(f2, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
      const imRef = [];
      for (const im of images) {
        const m = res(),
          i = res();
        await stream(
          m,
          '/Type /XObject /Subtype /Image /Width ' +
            im.px +
            ' /Height ' +
            im.py +
            ' /ColorSpace /DeviceGray /BitsPerComponent 8',
          im.a,
        );
        await stream(
          i,
          '/Type /XObject /Subtype /Image /Width ' +
            im.px +
            ' /Height ' +
            im.py +
            ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /SMask ' +
            m +
            ' 0 R',
          im.col,
        );
        imRef.push('/' + im.name + ' ' + i + ' 0 R');
      }
      const oc = [...layers].map(([name, key]) => {
        const id = res(),
          hex =
            '<FEFF' +
            [...Array(name.length)].map((_, i) => name.charCodeAt(i).toString(16).padStart(4, '0')).join('') +
            '>';
        set(id, '<< /Type /OCG /Name ' + hex + ' >>');
        return { key, id };
      });
      const ids = this.pages.map(() => res());
      const resources =
        '<< /Font << /F1 ' +
        f1 +
        ' 0 R /F2 ' +
        f2 +
        ' 0 R >> /ExtGState << ' +
        [...alphas].map(([a, k]) => '/' + k + ' << /ca ' + a + ' /CA ' + a + ' >>').join(' ') +
        ' >> /XObject << ' +
        imRef.join(' ') +
        ' >> /Properties << ' +
        oc.map((o) => '/' + o.key + ' ' + o.id + ' 0 R').join(' ') +
        ' >> >>';
      const dest = (a) => '[' + ids[a.page] + ' 0 R /XYZ 0 ' + n2(Math.min(595, 595 - a.y * SC + 10)) + ' null]';
      for (let p = 0; p < this.pages.length; p++) {
        const g = this.pages[p],
          content = res();
        await stream(content, '', enc.encode('q ' + SC + ' 0 0 ' + -SC + ' 0 595 cm\n' + g.ops.join('\n') + '\nQ'));
        const annots = g.links
          .filter((l) => anchors[l.key])
          .map((l) => {
            const id = res();
            set(
              id,
              '<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [' +
                [l.x * SC, 595 - (l.y + l.h) * SC, (l.x + l.w) * SC, 595 - l.y * SC].map(n2).join(' ') +
                '] /Dest ' +
                dest(anchors[l.key]) +
                ' >>',
            );
            return id + ' 0 R';
          });
        set(
          ids[p],
          '<< /Type /Page /Parent ' +
            root +
            ' 0 R /MediaBox [0 0 842 595] /Resources ' +
            resources +
            ' /Contents ' +
            content +
            ' 0 R /Annots [' +
            annots.join(' ') +
            '] >>',
        );
      }
      set(root, '<< /Type /Pages /Count ' + ids.length + ' /Kids [' + ids.map((i) => i + ' 0 R').join(' ') + '] >>');
      const ustr = (t) =>
        '<FEFF' + [...Array(t.length)].map((_, i) => t.charCodeAt(i).toString(16).padStart(4, '0')).join('') + '>';
      const outRoot = res(),
        items = outline.map(() => res());
      outline.forEach((o, i) =>
        set(
          items[i],
          '<< /Title ' +
            ustr(o.title) +
            ' /Parent ' +
            outRoot +
            ' 0 R' +
            (i ? ' /Prev ' + items[i - 1] + ' 0 R' : '') +
            (i < items.length - 1 ? ' /Next ' + items[i + 1] + ' 0 R' : '') +
            ' /Dest ' +
            dest(o) +
            ' >>',
        ),
      );
      set(
        outRoot,
        '<< /Type /Outlines' +
          (items.length
            ? ' /First ' + items[0] + ' 0 R /Last ' + items[items.length - 1] + ' 0 R /Count ' + items.length
            : '') +
          ' >>',
      );
      const ocList = oc.map((o) => o.id + ' 0 R').join(' ');
      set(
        catalog,
        '<< /Type /Catalog /Pages ' +
          root +
          ' 0 R /Outlines ' +
          outRoot +
          ' 0 R /PageMode /UseOutlines' +
          (oc.length ? ' /OCProperties << /OCGs [' + ocList + '] /D << /Order [' + ocList + '] >> >>' : '') +
          ' >>',
      );
      const info = res();
      set(info, '<< /Title ' + ustr(title) + ' /Producer (BLACKBOX Analyzer by ' + CREDITS + ') >>');
      const parts = [],
        off = [];
      let len = 0;
      const push = (d) => {
        const b = typeof d === 'string' ? enc.encode(d) : d;
        parts.push(b);
        len += b.length;
      };
      push('%PDF-1.6\n');
      push(new Uint8Array([37, 226, 227, 207, 211, 10]));
      objs.forEach((o, i) => {
        off[i] = len;
        push(i + 1 + ' 0 obj\n' + o.dict);
        if (o.stream) {
          push('\nstream\n');
          push(o.stream);
          push('\nendstream');
        }
        push('\nendobj\n');
      });
      const xref = len;
      push(
        'xref\n0 ' +
          (objs.length + 1) +
          '\n0000000000 65535 f \n' +
          off.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join(''),
      );
      push(
        'trailer\n<< /Size ' +
          (objs.length + 1) +
          ' /Root ' +
          catalog +
          ' 0 R /Info ' +
          info +
          ' 0 R >>\nstartxref\n' +
          xref +
          '\n%%EOF',
      );
      return new Blob(parts, { type: 'application/pdf' });
    },
  };
}
