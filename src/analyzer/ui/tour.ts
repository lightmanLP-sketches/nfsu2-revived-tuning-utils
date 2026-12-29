// The guided tour: a small card that goes from control to control, with a frame around the one it is about.
// It covers nothing and stops nothing: the page can be used all along, and Esc or × ends it. Offered once to
// people who are new here; afterwards it waits in Help & guide.
import type { Action, ElementLookup, Sel } from '../contracts';
import { TOUR_STEPS, type TourStep } from '../help/tour-steps';

type TourDeps = {
  document: Document;
  $: ElementLookup;
  sel: Sel;
  keep: Action;
  showTab: (tab: string) => void;
  currentTab: () => string;
  visibleTabs: () => import('../screens/nav').TabSpec[];
  jumpTo: (element: HTMLElement) => void;
};

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const GAP_PX = 14;
const FRAME_PX = 5;
/** a control taller than this share of the window is shown from its top, with the card on it */
const TALL = 0.6;

export class GuidedTour {
  private steps: TourStep[] = [];
  private at = 0;
  private isOffer = false;
  private isWaiting = false;
  private opener: HTMLElement | null = null;

  constructor(private readonly deps: TourDeps) {
    const again = (): void => this.placeSoon();
    deps.document.addEventListener('scroll', again, { passive: true, capture: true });
    deps.document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !this.isOpen || deps.document.querySelector('dialog[open]')) return;
      this.end();
    });
  }

  private get card(): HTMLElement | null {
    return this.deps.$('tour');
  }

  private get isOpen(): boolean {
    return this.card !== null && !this.card.hidden;
  }

  /** Asks someone who has just loaded their first recording; whatever the answer, only once. */
  offer(): void {
    const { S } = this.deps.sel;
    if (S.tour !== 'new' || !this.card || this.isOpen || !this.deps.sel.SEGS.length) return;
    this.isOffer = true;
    this.show('New here?', 'A short tour shows where things are. You can leave it at any point.', '');
    this.button('tour-back').hidden = true;
    this.button('tour-next').textContent = 'Show me around';
    this.button('tour-end').textContent = 'No, thanks';
    this.place();
  }

  start(): void {
    if (!this.card) return;
    this.opener = this.deps.document.activeElement as HTMLElement | null;
    const tabs = this.deps.visibleTabs().map(([id]) => id);
    const isEmpty = this.deps.$('layout').hidden;
    this.steps = TOUR_STEPS.filter(({ tab, target }) => (tab ? !isEmpty && tabs.includes(tab) : this.find(target) !== null));
    this.at = 0;
    this.isOffer = false;
    this.answered();
    this.step();
    this.button('tour-next').focus({ preventScroll: true });
  }

  next(): void {
    if (this.isOffer) return this.start();
    if (this.at + 1 >= this.steps.length) return this.end();
    this.at++;
    this.step();
  }

  back(): void {
    if (!this.at) return;
    this.at--;
    this.step();
  }

  end(): void {
    if (!this.card) return;
    this.card.hidden = true;
    this.deps.$('tourframe').hidden = true;
    this.answered();
    if (this.opener?.isConnected) this.opener.focus({ preventScroll: true });
    this.opener = null;
  }

  private answered(): void {
    this.deps.sel.S.tour = 'seen';
    this.deps.keep();
  }

  /** The screen was drawn again: what the card points at may have moved, or be gone. */
  placeSoon(): void {
    if (this.isWaiting || !this.isOpen) return;
    this.isWaiting = true;
    requestAnimationFrame(() => {
      this.isWaiting = false;
      if (this.isOpen) this.place();
    });
  }

  private button(action: string): HTMLButtonElement {
    return this.card!.querySelector<HTMLButtonElement>(`[data-act=${action}]`)!;
  }

  private find(selector: string): HTMLElement | null {
    return [...this.deps.document.querySelectorAll<HTMLElement>(selector)].find((element) => element.offsetWidth > 0) ?? null;
  }

  private step(): void {
    const { tab, title, text, target } = this.steps[this.at];
    if (tab && this.deps.currentTab() !== tab) this.deps.showTab(tab);
    this.show(title, text, `${this.at + 1} of ${this.steps.length}`);
    this.button('tour-back').hidden = this.at === 0;
    this.button('tour-next').textContent = this.at + 1 === this.steps.length ? 'Done' : 'Next';
    this.button('tour-end').textContent = 'End tour';
    const element = this.find(target);
    if (element && !this.isInView(element)) this.deps.jumpTo(element);
    this.place();
  }

  private show(title: string, text: string, count: string): void {
    const card = this.card!;
    card.querySelector('b')!.textContent = title;
    card.querySelector('p')!.textContent = text;
    card.querySelector('small')!.textContent = count;
    card.hidden = false;
  }

  /** The window the analyzer has: the browser's, or its own one in the game. */
  private bounds(): DOMRect {
    const frame = this.deps.$('tourframe');
    frame.hidden = false;
    frame.style.cssText = 'inset:0;visibility:hidden';
    return frame.getBoundingClientRect();
  }

  private isInView(element: HTMLElement): boolean {
    const [box, room] = [element.getBoundingClientRect(), this.bounds()];
    const seen = Math.min(box.bottom, room.bottom) - Math.max(box.top, room.top);
    return seen >= Math.min(box.height, room.height * TALL);
  }

  private place(): void {
    const card = this.card!;
    const frame = this.deps.$('tourframe');
    const room = this.bounds();
    const step = this.isOffer ? null : this.steps[this.at];
    const isOnScreen = step && (!step.tab || step.tab === this.deps.currentTab());
    const element = isOnScreen ? this.find(step.target) : null;
    const box = element?.getBoundingClientRect();
    const [width, height] = [card.offsetWidth, card.offsetHeight];
    const corner = { left: room.right - width - GAP_PX, top: room.bottom - height - GAP_PX };
    let spot = corner;
    if (!box) frame.hidden = true;
    else {
      const around: Box = {
        left: Math.max(box.left - FRAME_PX, room.left + 1),
        top: Math.max(box.top - FRAME_PX, room.top + 1),
        right: Math.min(box.right + FRAME_PX, room.right - 1),
        bottom: Math.min(box.bottom + FRAME_PX, room.bottom - 1),
      };
      frame.style.cssText = `left:${around.left - room.left}px;top:${around.top - room.top}px;width:${Math.max(0, around.right - around.left)}px;height:${Math.max(0, around.bottom - around.top)}px`;
      frame.hidden = around.bottom <= around.top;
      spot = this.beside(around, room, width, height) ?? corner;
    }
    card.style.left = spot.left - room.left + 'px';
    card.style.top = spot.top - room.top + 'px';
  }

  /** Under the control, over it, or to a side of it: the first place with room. */
  private beside(box: Box, room: DOMRect, width: number, height: number): { left: number; top: number } | null {
    const within = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));
    const left = within(box.left, room.left + GAP_PX, room.right - width - GAP_PX);
    const top = within(box.top, room.top + GAP_PX, room.bottom - height - GAP_PX);
    if (box.bottom + GAP_PX + height <= room.bottom) return { left, top: box.bottom + GAP_PX };
    if (box.top - GAP_PX - height >= room.top) return { left, top: box.top - GAP_PX - height };
    if (box.right + GAP_PX + width <= room.right) return { left: box.right + GAP_PX, top };
    if (box.left - GAP_PX - width >= room.left) return { left: box.left - GAP_PX - width, top };
    return null;
  }
}
