// The paginated report: one page size, one cursor and a small surface that the
// builders in parts.ts and docs.ts paint through. A PDF page is a PdfCtx, a PNG
// page is a canvas; both are painted with the same calls from draw.ts.
import { PdfCtx, createPdf } from '../pdf';

export function createLayout(deps) {
  const { canvas, text, wrapText, drawTable, drawLines, theme, accent, routeLine, label, len } = deps;

  const PW = 1123,
    PH = 794,
    M = 40;
  function document_(kind) {
      const pdf = kind === 'pdf' ? createPdf() : null,
        pages = [],
        anchors: Record<string, { page: number; y: number; title?: string }> = {},
        outline = [];
      let g, y;
      const page = () => {
        if (pdf) {
          g = new PdfCtx(pdf);
          pdf.pages.push(g);
          pages.push(g);
          g.fillStyle = theme().bg;
          g.fillRect(0, 0, PW, PH);
        } else {
          const [cv, ctx] = canvas(PW, PH, 1.4, theme().bg);
          pages.push(cv);
          g = ctx;
        }
        g.fillStyle = accent();
        g.fillRect(0, 0, PW, 5);
        text(g, 'Blackbox Analyzer · ' + routeLine(), M, PH - 16, 10, theme().dim);
        text(g, 'Page ' + pages.length, PW - M, PH - 16, 10, theme().dim, 400, 'right');
        if (pdf && pages.length > 1) {
          text(g, 'Back to contents', PW / 2, PH - 16, 10, accent(), 600, 'center');
          g.link(PW / 2 - 60, PH - 30, 120, 20, 'contents');
        }
        y = M;
      };
      const room = (h) => {
        if (!g || y + h > PH - 34) page();
      };
      const mark = (key, title) => {
        const a = { page: pages.length - 1, y: y, title };
        anchors[key] = a;
        if (title) outline.push(a);
      };
      const heading = (t, sub, need = 120, quiet) => {
        room(need);
        if (!quiet) mark('h:' + t, t);
        text(g, t, M, y + 20, 20, theme().fg, 700);
        y += 30;
        if (sub) {
          g.font = '400 12px system-ui,sans-serif';
          for (const l of wrapText(g, sub, PW - 2 * M)) {
            text(g, l, M, y + 10, 12, theme().dim);
            y += 17;
          }
        }
        y += 6;
      };
      const table = (t, title, sub, size = 12, part) => {
        if (!t.rows.length) return;
        /* very wide tables are split into several narrower ones */
        const max = 11;
        if (t.cols.length > max + 1) {
          for (let s = 1; s < t.cols.length; s += max) {
            const pick = (r) => [r[0], ...r.slice(s, s + max)];
            table(
              { cols: pick(t.cols), rows: t.rows.map((r) => ({ data: r.data, cells: pick(r.cells) })) },
              s === 1 ? title : title && title + ' (continued)',
              s === 1 ? sub : '',
              size,
              s > 1,
            );
          }
          return;
        }
        if (title) heading(title, sub, 110, part);
        let from = 0;
        while (from != null) {
          room(60);
          const r = drawTable(g, t, M, y, PW - 2 * M, {
            size,
            from,
            maxY: PH - 34,
            onRow: (i, x, ry, w, h) => {
              const corner = t.rows[i].data?.corner;
              if (corner !== undefined && g.link) g.link(x, ry, w, h, 'corner:' + corner);
            },
          });
          y += r.h + 14;
          from = r.next;
          if (from != null) {
            page();
            if (title) heading(title + ' (continued)', '', 0, true);
          }
        }
      };
      const block = (h, draw) => {
        room(h);
        draw(g, M, y, PW - 2 * M, h);
        y += h + 12;
      };
      const lines = (list) => {
        for (const s of list) {
          g.font = '400 13px system-ui,sans-serif';
          for (const l of wrapText(g, '• ' + s, PW - 2 * M)) {
            room(19);
            g.font = '400 13px system-ui,sans-serif';
            text(g, l, M, y + 13, 13);
            y += 19;
          }
        }
        y += 8;
      };
      const legendRow = (list) => {
        room(22);
        let x = M;
        for (const s of list) {
          g.font = '400 12px system-ui,sans-serif';
          const w = g.measureText(label(s)).width + 30;
          if (x + w > PW - M) {
            x = M;
            y += 18;
            room(22);
          }
          g.fillStyle = s.color;
          g.beginPath();
          g.arc(x + 5, y + 9, 5, 0, 7);
          g.fill();
          text(g, label(s), x + 15, y + 13, 12);
          x += w;
        }
        y += 24;
      };
      const chart = (title, series, h = 150, zero) => {
        if (!series.length) return;
        room(h + 20);
        text(g, title, M, y + 13, 13, theme().fg, 600);
        drawLines(g, M, y + 18, PW - 2 * M, h, series, 0, len(), zero);
        y += h + 30;
      };
      /* page 2 of a PDF is a clickable list of everything in it */
      const contents = () => {
        if (!pdf) return;
        page();
        anchors.contents = { page: pages.length - 1, y: 0 };
        const at = pages.length - 1;
        return () => {
          const c = pages[at];
          text(c, 'Contents', M, M + 26, 26, theme().fg, 700);
          text(
            c,
            'Click a line to jump there. The bookmarks panel of your PDF reader lists the same.',
            M,
            M + 48,
            12,
            theme().dim,
          );
          outline.forEach((o, i) => {
            const col = Math.floor(i / 26),
              x = M + col * 360,
              ly = M + 80 + (i % 26) * 24;
            text(c, o.title.slice(0, 44), x, ly, 13, theme().fg);
            text(c, String(o.page + 1), x + 320, ly, 13, theme().dim, 400, 'right');
            c.link(x, ly - 15, 320, 21, 'h:' + o.title);
          });
        };
      };
      return {
        pdf,
        pages,
        anchors,
        outline,
        page,
        room,
        mark,
        heading,
        table,
        block,
        lines,
        legendRow,
        chart,
        contents,
        g: () => g,
        get y() {
          return y;
        },
        set y(v) {
          y = v;
        },
      };
    }

  return { PW, PH, M, document_ };
}
