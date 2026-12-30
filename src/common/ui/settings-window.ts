// The one settings window of BLACKBOX: a list of pages on the left, the page on the right, one
// search over all of them. Every tool that is installed adds pages of its own (<details> sections
// under a group); the window finds everything it shows in the document, so tools that run in
// separate script worlds share it, and it is whoever comes first that makes it.
import { sourceText } from '../i18n/PageTranslator';
import { bindMenuSearch } from './menu-search';
import { foldNotes } from './note-fold';

const WINDOW_ID = 'nfsu2-blackbox-menu';
const PAGE = 'details.bxm-sec';
/** the lists on the left in their order, and in each its pages in theirs, by `data-page` */
const LISTS: ReadonlyArray<readonly [title: string, pages: readonly string[]]> = [
  ['Recorder', ['rec-show', 'rec-look', 'rec-recording']],
  ['Live telemetry', ['live-parts', 'live-styles', 'live-look', 'live-zones', 'live-braking']],
  ['General', ['language', 'delta', 'keys', 'themes', 'file', 'more']],
];
const LIST_OF_THE_REST = 'Live telemetry';
/** told on the window itself as it opens and closes */
export const SETTINGS_TOGGLED = 'nfsu2-blackbox-settings-toggled';
/** what may be clicked without the window closing: it is there to place and size these */
const TOOLS = '#nfsu2-blackbox, #nfsu2-blackbox-live, #nfsu2-blackbox-live-free .bxl-piece, #nfsu2-live-host';
const EDGE_PX = 8;

const isTextBox = (element: Element | null): boolean => Boolean(element?.matches('input[type=text],input[type=number]'));

export class SettingsWindow {
  readonly element: HTMLElement;
  /** it was not there yet: nobody else opens it */
  readonly isOwn: boolean;

  constructor() {
    const existing = document.querySelector<HTMLElement>(`#${WINDOW_ID}[data-settings-window]`);
    this.isOwn = !existing;
    this.element = existing ?? this.create();
  }

  private part(name: string): HTMLElement {
    return this.element.querySelector<HTMLElement>(`[data-bxs="${name}"]`)!;
  }

  get isOpen(): boolean {
    return !this.element.hidden;
  }

  /** Adds a tool's pages; their element stays theirs, for listeners and controls. */
  addPages(html: string): HTMLElement {
    const pages = document.createElement('div');
    pages.innerHTML = html;
    this.part('pages').appendChild(pages);
    this.arrange();
    return pages;
  }

  /** After pages were added or changed: every page into the list, and none open but the one shown. */
  arrange(): void {
    const pages: HTMLDetailsElement[] = [];
    const seen = new Set<string>();
    for (const page of this.element.querySelectorAll<HTMLDetailsElement>(PAGE)) {
      const name = page.dataset.page ?? '';
      if (name && seen.has(name)) {
        page.remove();
        continue;
      }
      if (name) seen.add(name);
      pages.push(page);
    }
    const nameOf = (page: HTMLElement): string => page.dataset.page ?? '';
    const listed = new Set(LISTS.flatMap(([, names]) => names));
    const list = this.part('list');
    list.replaceChildren();
    for (const [title, names] of LISTS) {
      const own = names.flatMap((name) => pages.filter((page) => nameOf(page) === name));
      if (title === LIST_OF_THE_REST) own.push(...pages.filter((page) => !listed.has(nameOf(page))));
      if (!own.length) continue;
      const heading = document.createElement('div');
      heading.className = 'bxs-heading';
      heading.textContent = title;
      list.appendChild(heading);
      for (const page of own) {
        const button = document.createElement('button');
        button.type = 'button';
        button.tabIndex = -1;
        button.dataset.show = nameOf(page);
        button.textContent = sourceText(page.querySelector('summary')).trim();
        list.appendChild(button);
      }
    }
    for (const page of pages) page.open = true;
    this.element.querySelectorAll<HTMLElement>('button,input,summary').forEach((control) => {
      if (!isTextBox(control)) control.tabIndex = -1;
    });
    const first = list.querySelector<HTMLButtonElement>('[data-show]');
    if (first) this.showPage(this.element.dataset.shown || first.dataset.show!);
  }

  showPage(name: string): void {
    const pages = [...this.element.querySelectorAll<HTMLElement>(PAGE)];
    const isThere = pages.some((page) => page.dataset.page === name);
    if (!isThere) return;
    this.element.dataset.shown = name;
    for (const page of pages) page.toggleAttribute('data-shown', page.dataset.page === name);
    this.part('list').querySelectorAll<HTMLElement>('[data-show]').forEach((button) => {
      button.classList.toggle('on', button.dataset.show === name);
    });
    this.foldNotes();
  }

  /** Notes can only be measured, and folded, while they are on screen. */
  private foldNotes(): void {
    if (this.isOpen) foldNotes(this.element);
  }

  /** Shows the window over the page `host` is on, in the browser's top layer if `host` is. */
  open(host: HTMLElement, page?: string): void {
    const { element } = this;
    (host.parentElement ?? document.body).appendChild(element);
    element.hidden = false;
    if (host.hasAttribute('popover')) {
      element.setAttribute('popover', 'manual');
      try { element.showPopover(); } catch (_) { element.removeAttribute('popover'); }
    }
    if (page) this.showPage(page);
    this.keepOnScreen();
    element.dispatchEvent(new CustomEvent(SETTINGS_TOGGLED));
    this.foldNotes();
  }

  close(): void {
    const { element } = this;
    if (element.hidden) return;
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && element.contains(focused)) focused.blur();
    if (element.hasAttribute('popover')) {
      try { element.hidePopover(); } catch (_) { /* closed */ }
      element.removeAttribute('popover');
    }
    element.hidden = true;
    element.dispatchEvent(new CustomEvent(SETTINGS_TOGGLED));
  }

  private create(): HTMLElement {
    const element = document.createElement('div');
    element.id = WINDOW_ID;
    element.dataset.settingsWindow = '';
    element.hidden = true;
    element.innerHTML = `
      <div class="bxm-top" data-bxs="bar"><div class="bxm-title">BLACKBOX settings</div><input type="text" class="bxm-search" placeholder="Search all settings" aria-label="Search all settings" spellcheck="false"><button type="button" class="bxs-close" data-bxs="close" title="Close (Esc)" aria-label="Close">✕</button></div>
      <div class="bxs-body"><nav data-bxs="list" aria-label="Settings pages"></nav><div data-bxs="pages"><p class="bxs-nothing">No setting has that in its name or note.</p></div></div>`;
    (document.body ?? document.documentElement).appendChild(element);
    const find = (name: string): HTMLElement => element.querySelector<HTMLElement>(`[data-bxs="${name}"]`)!;

    find('list').addEventListener('click', (event) => {
      const button = (event.target as Element).closest<HTMLElement>('[data-show]');
      if (!button) return;
      const search = element.querySelector<HTMLInputElement>('.bxm-search')!;
      if (search.value) {
        search.value = '';
        search.dispatchEvent(new Event('input'));
      }
      this.showPage(button.dataset.show!);
      find('pages').scrollTop = 0;
    });
    find('close').addEventListener('click', () => this.close());
    const search = element.querySelector<HTMLInputElement>('.bxm-search')!;
    bindMenuSearch(find('pages'), search, PAGE, () => {
      element.toggleAttribute('data-searching', Boolean(search.value.trim()));
      element.toggleAttribute('data-nothing-found', !element.querySelector(`${PAGE}:not([data-search-hidden])`));
      this.foldNotes();
    });
    this.bindFocus(element);
    this.bindDragging(element, find('bar'));

    document.addEventListener('pointerdown', (event) => {
      const target = event.target as Element | null;
      if (element.hidden || !target || element.contains(target) || target.closest?.(TOOLS)) return;
      this.close();
    }, true);
    document.addEventListener('fullscreenchange', () => this.close());
    window.addEventListener('resize', () => { if (!element.hidden) this.keepOnScreen(); });
    return element;
  }

  /** The keys belong to the game: only a text box being typed in keeps the keyboard. */
  private bindFocus(element: HTMLElement): void {
    element.addEventListener('mousedown', (event) => {
      if (!(event.target as Element).closest('select,input[type=range],input[type=radio],input[type=text],input[type=number]')) event.preventDefault();
    });
    // a page's title is a heading here: it does not fold the page away
    element.addEventListener('click', (event) => { if ((event.target as Element).closest('.bxm-sec > summary')) event.preventDefault(); });
    element.addEventListener('focusin', ({ target }) => {
      if (target instanceof HTMLElement && !isTextBox(target) && target.tagName !== 'SELECT') target.blur();
    });
    element.addEventListener('change', (event) => {
      const target = event.target as HTMLElement;
      if (target.tagName === 'SELECT' || target.matches('input[type=number]')) target.blur();
    });
    window.addEventListener('keydown', (event) => {
      if (element.hidden || event.defaultPrevented) return;
      const focused = document.activeElement as HTMLElement | null;
      const isOurs = Boolean(focused && element.contains(focused));
      if (isOurs && (focused!.tagName === 'SELECT' || (isTextBox(focused) && (event.key === 'Enter' || event.key === 'Escape')))) {
        event.preventDefault();
        focused!.blur();
      } else if (event.key === 'Escape') {
        this.close();
      }
    }, true);
  }

  private bindDragging(element: HTMLElement, bar: HTMLElement): void {
    let from: { x: number; y: number; left: number; top: number } | null = null;
    bar.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || (event.target as Element).closest('button,input')) return;
      const { left, top } = element.getBoundingClientRect();
      from = { x: event.clientX, y: event.clientY, left, top };
      bar.setPointerCapture(event.pointerId);
    });
    bar.addEventListener('pointermove', (event) => {
      if (from) this.moveTo(from.left + event.clientX - from.x, from.top + event.clientY - from.y);
    });
    const end = (): void => { from = null; };
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
  }

  private moveTo(left: number, top: number): void {
    const { offsetWidth, offsetHeight, style } = this.element;
    const within = (value: number, room: number): number => Math.max(EDGE_PX, Math.min(value, room - EDGE_PX));
    style.setProperty('left', within(left, window.innerWidth - offsetWidth) + 'px', 'important');
    style.setProperty('top', within(top, window.innerHeight - offsetHeight) + 'px', 'important');
  }

  /** In the middle the first time, afterwards where it was put. */
  private keepOnScreen(): void {
    const { offsetWidth, offsetHeight, style } = this.element;
    const isPlaced = style.left !== '';
    const { left, top } = this.element.getBoundingClientRect();
    if (isPlaced) this.moveTo(left, top);
    else this.moveTo((window.innerWidth - offsetWidth) / 2, (window.innerHeight - offsetHeight) / 2);
  }
}
