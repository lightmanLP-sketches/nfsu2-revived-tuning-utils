// The table descriptor is the single definition every renderer consumes: the
// screen (htmlTable), the canvas (drawTable, used for PNG and PDF pages) and the
// CSV writer all read the same cells. Only the HTML side lives here so far.
import { esc } from './format';

/** A cell is either plain text or a decorated one. `t` must always be set: the
 *  canvas and CSV paths ignore `html` and fall back to it. */
export type Cell = {
  t?: string;
  best?: boolean;
  dim?: boolean;
  bg?: string;
  sw?: string;
  color?: string;
  html?: string;
  wrap?: boolean;
};

export type Column = string | { t: string; s?: string };
export type Row = { attr?: string; cells: (Cell | string)[] };
export type Table = { cols: Column[]; rows: Row[] };

export const cell = (c) => (typeof c === 'object' && c ? c : { t: c == null ? '–' : String(c) });
/* columns holding names or words read better left-aligned */
export const textCols = (t) =>
  t.cols.map(
    (c, j) =>
      j === 0 ||
      t.rows.some((r) => r.cells[j] != null && cell(r.cells[j]).sw) ||
      t.rows.every((r) => {
        const v = cell(r.cells[j]).t;
        return v == null || v === '–' || (/^[A-Za-z]{2}/.test(v) && !/^(best|level|part|incomplete)/.test(v));
      }),
  );
export function htmlTable(t) {
  const L = textCols(t);
  return (
    '<div class="card tw"><table><tr>' +
    t.cols
      .map((c, j) => {
        const o = typeof c === 'object' ? c : { t: c };
        return (
          '<th' +
          (L[j] ? ' class="l"' : '') +
          (o.s ? ' data-sort="' + o.s + '" title="Sort"' : '') +
          '>' +
          esc(o.t) +
          '</th>'
        );
      })
      .join('') +
    '</tr>' +
    t.rows
      .map(
        (r) =>
          '<tr ' +
          (r.attr || '') +
          '>' +
          r.cells
            .map((c, j) => {
              c = cell(c);
              const cls = [c.best ? 'best' : '', c.dim ? 'dim' : '', c.wrap ? 'wrap' : '', L[j] ? 'l' : '']
                  .join(' ')
                  .trim(),
                st = (c.bg ? 'background:' + c.bg + ';' : '') + (c.color ? 'color:' + c.color : '');
              return (
                '<td' +
                (cls ? ' class="' + cls + '"' : '') +
                (st ? ' style="' + st + '"' : '') +
                '>' +
                (c.sw ? '<span class="sw" style="background:' + c.sw + '"></span>' : '') +
                (c.html ?? esc(c.t)) +
                '</td>'
              );
            })
            .join('') +
          '</tr>',
      )
      .join('') +
    '</table></div>'
  );
}

// The producers live in data.ts; re-exported so callers keep one import.
export * from './tables/data';
