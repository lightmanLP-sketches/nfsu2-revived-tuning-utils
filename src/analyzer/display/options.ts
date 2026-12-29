// What each screen shows: every screen is split into its sections (one per
// heading). Less-used sections start hidden; the Display menu and the more bar
// bring any of them back. The hidden state lives in S.disp, the open/closed menu
// and the last scanned sections in this controller.
import { sourceText } from '@nfsu2/common/i18n/PageTranslator';
import type { Action, EscapeHtml, HtmlBuilder, Sel, View } from '../contracts';

type OptionsDeps = {
  view: () => HTMLElement;
  sel: Sel;
  viewState: View;
  add: HtmlBuilder;
  esc: EscapeHtml;
  keep: Action;
  render: Action;
};

interface DisplaySection {
  key: string;
  title: string;
  els: HTMLElement[];
  on: boolean;
}

export const HIDE_DEF: Record<string, string[]> = {
  overview: ['Which lap supplies each piece'],
  laps: ['Time lost per section', 'Where the time goes'],
  corners: ['Average speed through each corner', 'Consistency', 'Pick your own stretch'],
  replay: ['Gap to the camera car'],
  driving: ['Grip circle', 'Events', 'Gearing'],
  groups: [
    'Setup differences',
    'Corners, average against average',
    'Steering',
    'RPM',
    'Gear',
    'Front tire side slip',
    'Rear tire side slip',
  ],
};

export const secKey = (text: unknown): string =>
  String(text)
    .replace(/[\d.,:+−-]+/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);

/** A heading without its help mark: the mark is there or not yet, depending on when the page is read. */
const named = (heading: Element | null): string => sourceText(heading, '.qi').trim();

export function sectionTitle(el: Element): string | null {
  const first = el.firstElementChild as HTMLElement | null;
  if (!first) return null;
  if (first.classList?.contains('lapbar')) return null;
  if (first.tagName === 'H3') return named(first);
  if (first.tagName === 'DETAILS') return named(first.querySelector('summary')) || null;
  if (first.matches?.('.card') && first.firstElementChild?.tagName === 'B' && first.querySelector('canvas'))
    return named(first.firstElementChild);
  // a map card is a section of its own: its title sits in the map's header
  if (first.matches?.('.mapcard')) return named(first.querySelector('.maphead b')) || null;
  return null;
}

export class DisplayOptions {
  private secs: DisplaySection[] = [];
  private dispOpen = false;

  constructor(private readonly deps: OptionsDeps) {}

  private stateFor(tab: string, key: string): boolean {
    const { sel } = this.deps;
    const mine = sel.S.disp?.[tab] || {};
    // up to 5.11 the help mark could end up in the kept name
    const kept = mine[key] ?? mine[key + '?'];
    if (kept != null) return !!kept;
    return !(HIDE_DEF[tab] || []).some((p) => key.startsWith(secKey(p)));
  }

  apply(): void {
    const { view, sel, viewState, add, esc } = this.deps;
    this.secs = [];
    let cur: DisplaySection | null = null;
    const root = view();
    // a kept screen is applied again: its old bar goes, with the element add() put around it
    root.querySelectorAll<HTMLElement>('.morebar').forEach((bar) => (bar.parentElement === root ? bar : bar.parentElement ?? bar).remove());
    for (const el of [...root.children] as HTMLElement[]) {
      const cls = el.classList;
      if (cls?.contains('morebar') || cls?.contains('sortnote') || cls?.contains('tallbar')) continue;
      const first = el.firstElementChild as HTMLElement | null;
      if (first && first.matches?.('.parthead,h2')) {
        cur = null;
        continue;
      }
      const head = sectionTitle(el);
      if (head) {
        cur = { key: secKey(head), title: head.replace(/\s*\(.*$/, '').slice(0, 46), els: [el], on: false };
        this.secs.push(cur);
      } else if (cur) cur.els.push(el);
    }
    for (const s of this.secs) {
      s.on = this.stateFor(viewState.tab, s.key);
      s.els.forEach((e) => (e.hidden = !s.on));
    }
    const off = this.secs.filter((s) => !s.on);
    if (off.length) {
      add(
        '<div class="morebar"><span class="dim">Also on this screen</span>' +
          off.map((s) => '<button data-showsec="' + esc(s.key) + '">+ ' + esc(s.title) + '</button>').join('') +
          '</div>',
      );
    }
  }

  setSection(key: string, on: boolean): void {
    const { sel, viewState, keep, render } = this.deps;
    sel.S.disp = { ...sel.S.disp, [viewState.tab]: { ...(sel.S.disp?.[viewState.tab] || {}), [key]: on } };
    keep();
    render();
  }

  menuHtml(): string {
    const { esc } = this.deps;
    if (this.secs.length < 2) return '';
    return (
      '<div class="lapsbox dispbox"><button data-act="disp" aria-expanded="' +
      this.dispOpen +
      '" title="Choose what this screen shows">Display: ' +
      this.secs.filter((s) => s.on).length +
      ' of ' +
      this.secs.length +
      ' ▾</button><div class="pop"' +
      (this.dispOpen ? '' : ' hidden') +
      '><div class="row"><button data-act="dispall">Show everything</button><button data-act="dispdef">Back to the default</button></div>' +
      this.secs
        .map(
          (s) =>
            '<label class="chip" style="display:flex;margin:4px 0"><input type="checkbox" data-sec="' +
            esc(s.key) +
            '"' +
            (s.on ? ' checked' : '') +
            '> ' +
            esc(s.title) +
            '</label>',
        )
        .join('') +
      '</div></div>'
    );
  }

  toggle(open?: boolean): void {
    this.dispOpen = open == null ? !this.dispOpen : open;
  }

  get open(): boolean {
    return this.dispOpen;
  }

  get sections(): DisplaySection[] {
    return this.secs;
  }

  all(): void {
    const { sel, viewState, keep, render } = this.deps;
    sel.S.disp = {
      ...sel.S.disp,
      [viewState.tab]: Object.fromEntries(this.secs.map((s) => [s.key, true])),
    };
    keep();
    render();
  }

  defaults(): void {
    const { sel, viewState, keep, render } = this.deps;
    const d = { ...sel.S.disp };
    delete d[viewState.tab];
    sel.S.disp = d;
    keep();
    render();
  }

  /** Handle clicks on the display controls; true when consumed. */
  click(e: Event): boolean {
    const show = (e.target as HTMLElement).closest<HTMLElement>('[data-showsec]');
    if (show) {
      this.setSection(show.dataset.showsec!, true);
      return true;
    }
    return false;
  }

  change(target: HTMLElement & { checked?: boolean }): boolean {
    if (target?.dataset?.sec) {
      this.setSection(target.dataset.sec, !!target.checked);
      this.dispOpen = true;
      return true;
    }
    return false;
  }
}
