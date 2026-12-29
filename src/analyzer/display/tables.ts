// Table display helpers: column sorting remembered per table, long-list caps
// and foldable lists. The DOM event handlers are called from ui/listeners.ts so
// the app keeps one listener set per document; this controller owns only the
// remembered open lists and the drag state.
import { sourceText } from '@nfsu2/common/i18n/PageTranslator';
import type { Action, EscapeHtml, LabelText, Sel, View } from '../contracts';
import type { Run, Segment } from '../model';

type TablesDeps = {
  view: () => HTMLElement;
  sel: Sel;
  viewState: View;
  esc: EscapeHtml;
  keep: Action;
  label: LabelText;
};

export interface FoldOptions {
  open?: boolean;
  count?: number | string;
  find?: string;
  cls?: string;
}
interface SortState {
  c: number;
  dir: number;
}
interface DragState {
  w: HTMLElement;
  x: number;
  y: number;
  l: number;
  t: number;
  moved: boolean;
}

const TALL_ROWS = 14;

/** What a cell is worth for sorting: times, signed gaps, unit numbers, else words. */
export function cellValue(td: { textContent: string | null }): number | string | null {
  const text = (td.textContent || '').replace(/[★▲▼]/g, '').trim();
  if (!text || text === '–' || text === '-') return null;
  if (/^(best|same)$/i.test(text)) return 0;
  const m = text.match(/^([+−-]?)(\d+):(\d+(?:\.\d+)?)/);
  if (m) return (m[1] && m[1] !== '+' ? -1 : 1) * (+m[2] * 60 + +m[3]);
  const n = text.replace('−', '-').match(/^([+-]?\d+(?:\.\d+)?)\s*([a-z%×°/²]{0,6}|[a-z]+ ?[a-z]*)$/i);
  if (n) return +n[1];
  return text.toLowerCase();
}

/** A long list (recordings, groups): one line until opened, then a scrolling box. */
export function foldList(
  esc: EscapeHtml,
  id: string,
  title: string,
  items: string[],
  opt: FoldOptions = {},
  openSet?: Set<string>,
): string {
  const open = openSet ? openSet.has(id) : !!opt.open;
  return (
    '<details class="fold" data-fold="' +
    esc(id) +
    '"' +
    (open ? ' open' : '') +
    '><summary>' +
    title +
    (opt.count != null ? '<i>' + opt.count + '</i>' : '') +
    '</summary><div class="foldlist">' +
    (items.length > 8 ? '<input class="foldfind" placeholder="' + esc(opt.find || 'Find…') + '" aria-label="Find">' : '') +
    '<div class="' +
    (opt.cls || '') +
    '">' +
    items.join('') +
    '</div></div></details>'
  );
}

/** Owns table sorting memory, row caps, foldable lists and drag-scroll state. */
export class TablesDisplay {
  private tsort: Record<string, SortState>;
  private readonly tallOpen = new Set<string>();
  private readonly foldOpen = new Set<string>();
  /** every other folded part of a screen, by screen and title: open or shut as it was left */
  private readonly detailsOpen = new Map<string, boolean>();
  private drag: DragState | null = null;
  private dragged = false;
  private readonly view: () => HTMLElement;
  private readonly sel: Sel;
  private readonly viewState: View;
  private readonly esc: EscapeHtml;
  private readonly keep: Action;
  private readonly label: LabelText;

  constructor(deps: TablesDeps) {
    this.view = deps.view;
    this.sel = deps.sel;
    this.viewState = deps.viewState;
    this.esc = deps.esc;
    this.keep = deps.keep;
    this.label = deps.label;
    try {
      this.tsort = this.sel.S.tsort && typeof this.sel.S.tsort === 'object' ? { ...this.sel.S.tsort } : {};
    } catch {
      this.tsort = {};
    }
  }

  private tableKey(tb: HTMLTableElement): string {
    return (
      this.viewState.tab +
      '|' +
      [...(tb.rows[0].cells as unknown as HTMLTableCellElement[])]
        .map((c) => sourceText(c).replace(/[▲▼?]/g, '').trim())
        .join('|')
    );
  }

  private keepSorts(): void {
    const keys = Object.keys(this.tsort);
    if (keys.length > 80) for (const x of keys.slice(0, keys.length - 80)) delete this.tsort[x];
    this.sel.S.tsort = this.tsort;
    this.keep();
  }

  sortNote(tb: HTMLTableElement, st: SortState | null): void {
  const wrap = (tb.closest('.tw') as HTMLElement | null) || tb;
  let n: HTMLElement | null = wrap.nextElementSibling as HTMLElement | null;
  if (!n || !n.classList.contains('sortnote')) {
    if (!st) return;
    n = tb.ownerDocument.createElement('div');
    n.className = 'sortnote';
    wrap.after(n);
  }
  if (!st) {
    n.remove();
    return;
  }
  const th = tb.rows[0].cells[st.c] as HTMLTableCellElement | undefined;
  const name = th ? sourceText(th).replace(/[▲▼?]/g, '').trim() : '';
  const ex = [...tb.rows]
    .slice(1)
    .map((r) => r.cells[st.c])
    .find((td) => td && cellValue({ textContent: sourceText(td) }) != null);
  const num = ex && typeof cellValue({ textContent: sourceText(ex) }) === 'number';
  const how = num ? (st.dir > 0 ? 'lowest first' : 'highest first') : st.dir > 0 ? 'A to Z' : 'Z to A';
  (n as HTMLElement).innerHTML =
    'Sorted by <b>' +
    this.esc(name) +
    '</b>, ' +
    how +
    '. <button class="link" data-unsort>Original order</button>';
  }

  sortTableBy(tb: HTMLTableElement, c: number, dir: number): void {
  const head = tb.rows[0];
  const body = [...tb.rows].slice(1);
  if (!body.length) return;
  body.forEach((r, i) => {
    if (r.dataset.o == null) r.dataset.o = String(i);
  });
  if (!dir) {
    body.sort((a, b) => +a.dataset.o! - +b.dataset.o!).forEach((r) => r.parentNode!.appendChild(r));
    [...(head.cells as unknown as HTMLTableCellElement[])].forEach((th) => {
      th.classList.remove('sorted');
      th.dataset.dir = '';
    });
    this.sortNote(tb, null);
    return;
  }
  const vals: [HTMLTableRowElement, number | string | null][] = body.map((r) => [
    r,
    r.cells[c] ? cellValue({ textContent: sourceText(r.cells[c]) }) : null,
  ]);
  vals.sort((a, b) => {
    const x = a[1];
    const y = b[1];
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    const cmp =
      typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
    return cmp * dir;
  });
  const parent = body[0].parentNode!;
  vals.forEach(([r]) => parent.appendChild(r));
  [...(head.cells as unknown as HTMLTableCellElement[])].forEach((th, j) => {
    th.classList.toggle('sorted', j === c);
    th.dataset.dir = j === c ? (dir > 0 ? 'up' : 'down') : '';
  });
  this.sortNote(tb, { c, dir });
  }

  /** Make every table sortable and restore remembered sorts. */
  apply(): void {
  for (const tb of this.view().querySelectorAll<HTMLTableElement>('table')) {
    if (!tb.rows.length || tb.closest('.nosort')) continue;
    const head = tb.rows[0];
    if ([...head.cells].some((c) => c.dataset.sort != null || c.dataset.mx != null)) continue;
    [...(head.cells as unknown as HTMLTableCellElement[])].forEach((th) => {
      th.classList.add('sortable');
      if (!th.title && !th.querySelector('.qi'))
        th.title = 'Sort by this column. Click again to reverse, a third time for the original order.';
    });
    const s = this.tsort[this.tableKey(tb)];
    if (s) this.sortTableBy(tb, s.c, s.dir);
  }
  }

  /** Long tables of laps/recordings show 14 rows and scroll inside until opened. */
  cap(): void {
  const names = new Set(
    [...this.sel.SEGS.map((s) => this.label(s)), ...this.sel.ALL.map((r) => r.name)].map((t) => t.trim().toLowerCase()),
  );
  const listsLaps = (tb: HTMLTableElement): boolean => {
    const rows = [...tb.rows].slice(1);
    const hit = rows.filter((r) => {
      const t = sourceText(r.cells[0]).replace(/[★▲▼]/g, '').trim().toLowerCase();
      return names.has(t) || [...names].some((nm) => nm && t.startsWith(nm));
    }).length;
    return hit >= rows.length / 2;
  };
  for (const tb of this.view().querySelectorAll<HTMLTableElement>('table')) {
    const w = tb.closest('.tw') as HTMLElement | null;
    if (!w || w.nextElementSibling?.querySelector?.('[data-act=boardall]')) continue;
    const n = tb.tBodies[0] ? tb.tBodies[0].rows.length : tb.rows.length - 1;
    if (n <= TALL_ROWS || !listsLaps(tb)) continue;
    const k = this.tableKey(tb);
    const open = this.tallOpen.has(k);
    w.classList.add('tall', 'capped');
    w.classList.toggle('open', open);
    if (!open) {
      const r = tb.rows[Math.min(TALL_ROWS, tb.rows.length - 1)];
      if (r) w.style.maxHeight = r.offsetTop + r.offsetHeight + 6 + 'px';
    } else w.style.maxHeight = '';
    let bar = w.nextElementSibling as HTMLElement | null;
    if (bar && bar.classList.contains('sortnote')) bar = bar.nextElementSibling as HTMLElement | null;
    if (!bar || !bar.classList.contains('tallbar')) {
      bar = tb.ownerDocument.createElement('div');
      bar.className = 'tallbar';
      ((w.nextElementSibling && w.nextElementSibling.classList.contains('sortnote') ? w.nextElementSibling : w) as HTMLElement).after(bar);
    }
    bar.innerHTML =
      '<button class="link" data-tall="' +
      this.esc(k) +
      '">' +
      (open ? 'Show fewer rows ▴' : 'Show all ' + n + ' rows ▾') +
      '</button> <span class="dim">' +
      (open ? '' : '(scroll inside for the rest)') +
      '</span>';
  }
  }

  fold(id: string, title: string, items: string[], opt: FoldOptions = {}): string {
    return foldList(this.esc, id, title, items, opt, this.foldOpen);
  }

  click(e: Event): boolean {
  const target = e.target as HTMLElement;
  const un = target.closest?.('[data-unsort]');
  if (un) {
    const wrap = (un.parentNode as HTMLElement).previousElementSibling as HTMLElement | null;
    const tb = (wrap?.querySelector('table') || wrap) as HTMLTableElement | null;
    if (tb?.rows) {
      delete this.tsort[this.tableKey(tb)];
      this.keepSorts();
      this.sortTableBy(tb, 0, 0);
    }
    return true;
  }
  if (target.closest?.('.qi') || this.dragged) return false;
  const th = target.closest<HTMLTableCellElement>('#view th.sortable');
  if (th) {
    const tb = th.closest('table') as HTMLTableElement;
    const c = th.cellIndex;
    const k = this.tableKey(tb);
    const cur = this.tsort[k];
    const cells = [...tb.rows]
      .slice(1)
      .map((r) => r.cells[c])
      .filter((td): td is HTMLTableCellElement => !!td && cellValue({ textContent: sourceText(td) }) != null);
    const sample = cells[0] && cellValue({ textContent: sourceText(cells[0]) });
    const timeLike =
      (cells.length &&
        cells.every((td) =>
          /^\d+:\d|\d\s?s$|^[+−-]\d|^(best|same)$/i.test(sourceText(td).replace(/[★▲▼]/g, '').trim()),
        )) ||
      /time|gap|lost|behind|\bs\)?$/i.test(sourceText(th).trim());
    const first = typeof sample === 'number' && !timeLike ? -1 : 1;
    const dir = cur && cur.c === c ? (cur.dir === first ? -first : 0) : first;
    if (dir) this.tsort[k] = { c, dir };
    else delete this.tsort[k];
    this.keepSorts();
    this.sortTableBy(tb, c, dir);
    return true;
  }
  const tall = target.closest<HTMLElement>('[data-tall]');
  if (tall) {
    const k = tall.dataset.tall!;
    // the bar is drawn again below, without this button
    const bar = tall.parentElement;
    if (this.tallOpen.has(k)) this.tallOpen.delete(k);
    else this.tallOpen.add(k);
    this.cap();
    if (!this.tallOpen.has(k)) {
      const w = bar?.previousElementSibling;
      (w?.classList.contains('tw') ? w : w?.previousElementSibling)?.scrollIntoView({ block: 'nearest' });
    }
    return true;
  }
  return false;
  }

  input(target: HTMLElement): boolean {
  const f = target.closest<HTMLInputElement>('.foldfind');
  if (!f) return false;
  const t = f.value.trim().toLowerCase();
  (f.nextElementSibling as HTMLElement).querySelectorAll<HTMLElement>(':scope>*').forEach((x) => {
    x.hidden =
      !!t &&
      !x.textContent.toLowerCase().includes(t) &&
      !(x.querySelector('input') && [...x.querySelectorAll<HTMLInputElement>('input')].some((i) => i.value.toLowerCase().includes(t)));
  });
  return true;
  }

  private detailsKey(details: HTMLElement): string | null {
    const title = details.querySelector(':scope>summary');
    // the same part of two cards (Your own setup values) is told apart by its card
    const card = sourceText(details.parentElement?.closest('.card')?.querySelector('b'));
    const name = sourceText(title, '.qi,i,.dim').replace(/\s*(\(\d+\)|\?)\s*$/, '').trim();
    return name ? [this.viewState.tab, card, name].join('|') : null;
  }

  /** After a redraw: a part opened or shut by hand stays so. */
  keepDetails(): void {
    this.view().querySelectorAll<HTMLDetailsElement>('details:not(.fold)').forEach((details) => {
      const wasOpen = this.detailsOpen.get(this.detailsKey(details) ?? '');
      if (wasOpen !== undefined) details.open = wasOpen;
    });
  }

  onToggle(e: Event): void {
  const d = e.target as HTMLDetailsElement;
  if (!d.classList?.contains('fold')) {
    const key = d.closest?.('#view') ? this.detailsKey(d) : null;
    if (key) this.detailsOpen.set(key, d.open);
    return;
  }
  const id = d.dataset.fold!;
  if (d.open) this.foldOpen.add(id);
  else this.foldOpen.delete(id);
  }

  pointerDown(e: Event): boolean {
  const pe = e as PointerEvent;
  if (pe.pointerType !== 'mouse' || pe.button !== 0) return false;
  const target = e.target as HTMLElement;
  const w = target.closest<HTMLElement>('#view .tw');
  if (!w || target.closest('input,select,button,a,textarea,label,.qi')) return false;
  if (w.scrollWidth <= w.clientWidth + 2 && w.scrollHeight <= w.clientHeight + 2) return false;
  this.drag = { w, x: pe.clientX, y: pe.clientY, l: w.scrollLeft, t: w.scrollTop, moved: false };
  this.dragged = false;
  return false;
  }

  pointerMove(e: Event): void {
  if (!this.drag) return;
  const pe = e as PointerEvent;
  const dx = pe.clientX - this.drag.x;
  const dy = pe.clientY - this.drag.y;
  if (!this.drag.moved && Math.hypot(dx, dy) < 5) return;
  if (!this.drag.moved) {
    this.drag.moved = true;
    this.drag.w.classList.add('dragging');
    globalThis.getSelection?.()?.removeAllRanges();
  }
  this.drag.w.scrollLeft = this.drag.l - dx;
  this.drag.w.scrollTop = this.drag.t - dy;
  pe.preventDefault();
  }

  pointerUp(): void {
  if (!this.drag) return;
  if (this.drag.moved) {
    this.dragged = true;
    setTimeout(() => (this.dragged = false), 0);
  }
  this.drag.w.classList.remove('dragging');
  this.drag = null;
  }
}
