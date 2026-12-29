// The table descriptor is the single definition every renderer consumes: the
// screen (htmlTable), the canvas (drawTable, used for PNG and PDF pages) and the
// CSV writer all read the same cells. Only the HTML side lives here so far.
import { esc } from './format';
import type { TableCell, TableColumn, TableHeader, TableModel } from './model';

/** A cell is either plain text or a decorated one. `t` is always set: the canvas
 *  and CSV paths ignore `html` and fall back to it. */
export type Cell = TableCell;
export type Column = TableHeader;

/** Normalize any table cell input to a decorated cell with text. */
export const cell = (input: TableCell | string | number | null | undefined): TableCell => {
  if (typeof input === 'object' && input) return { ...input, t: input.t ?? '–' };
  return { t: input == null ? '–' : String(input) };
};

/** Columns holding names or words read better left-aligned. */
export const textCols = (table: TableModel): boolean[] =>
  table.cols.map(
    (_column, j) =>
      j === 0 ||
      table.rows.some((row) => row.cells[j] != null && cell(row.cells[j]).sw) ||
      table.rows.every((row) => {
        const value = cell(row.cells[j]).t;
        return value == null || value === '–' || (/^[A-Za-z]{2}/.test(String(value)) && !/^(best|level|part|incomplete)/.test(String(value)));
      }),
  );

export function htmlTable(table: TableModel): string {
  const left = textCols(table);
  return (
    '<div class="card tw"><table><tr>' +
    table.cols
      .map((column, j) => {
        const col: TableColumn = typeof column === 'object' ? column : { t: column };
        return (
          '<th' +
          (left[j] ? ' class="l"' : '') +
          (col.s ? ' data-sort="' + col.s + '" title="Sort"' : '') +
          '>' +
          esc(col.t) +
          '</th>'
        );
      })
      .join('') +
    '</tr>' +
    table.rows
      .map(
        (row) =>
          '<tr' +
          Object.entries(row.data ?? {})
            .map(([name, value]) => ' data-' + name + '="' + esc(value) + '"')
            .join('') +
          '>' +
          row.cells
            .map((input, j) => {
              const c = cell(input);
              const cls = [c.best ? 'best' : '', c.dim ? 'dim' : '', c.wrap ? 'wrap' : '', c.warn ? 'warn' : '', left[j] ? 'l' : '']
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
