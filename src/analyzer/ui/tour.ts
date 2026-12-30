// The guide overlay: one card that goes from control to control with a frame around
// the one it is about. It covers nothing and stops nothing: the page stays usable,
// Esc or Skip ends it, and the answer is remembered. The global tour is offered
// once to newcomers; local page guides are offered once when their data is ready
// and wait on each page's Guide button, or in the Start & finish dialog.
import type { Action, ElementLookup, Sel } from '../contracts';
import type { GuideAction, GuideContext, TourStep } from '../help/tour-steps';
import { TOUR_STEPS } from '../help/tour-steps';
import { localGuideFor, offersForTab, pageGuideFor, type GuideId, type GuideScenario } from '../help/local-guides';

type TourDeps = {
  document: Document;
  $: ElementLookup;
  sel: Sel;
  keep: Action;
  showTab: (tab: string) => void;
  currentTab: () => string;
  visibleTabs: () => import('../screens/nav').TabSpec[];
  jumpTo: (element: HTMLElement) => void;
  routeRuns: () => readonly import('../model').Run[];
  hasSave: () => boolean;
};

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

type GuideKey = 'tour' | GuideId;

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
  private guideKey: GuideKey | null = null;
  private waitingAction: GuideAction | null = null;
  private currentTarget: HTMLElement | null = null;
  private home: Node | null = null;

  constructor(private readonly deps: TourDeps) {
    this.home = this.card?.parentElement ?? null;
    const again = (): void => this.placeSoon();
    deps.document.addEventListener('scroll', again, { passive: true, capture: true });
    deps.document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !this.isOpen || deps.document.querySelector('dialog[open]')) return;
      this.end(false);
    });
    for (const type of ['click', 'change', 'input'] as const) {
      deps.document.addEventListener(type, (event) => this.onActionEvent(event), true);
    }
    // menus in the dock open and close on click without a render: keep the frame behind them
    deps.document.addEventListener('click', () => this.placeSoon(), true);
    deps.document.addEventListener('close', again, true);
  }

  private get card(): HTMLElement | null {
    return this.deps.$('tour');
  }

  private get isOpen(): boolean {
    return this.card !== null && !this.card.hidden;
  }

  private get isLocal(): boolean {
    return this.guideKey !== null && this.guideKey !== 'tour';
  }

  private context(): GuideContext {
    const sel = this.deps.sel;
    return {
      tab: this.deps.currentTab(),
      segments: sel.SEGS,
      valid: sel.VALID,
      runs: this.deps.routeRuns(),
      hasSave: this.deps.hasSave(),
    };
  }

  /** After a render: keep the page Guide button right, offer a guide if one is due. */
  consider(): void {
    this.syncPageButton();
    if (!this.card || this.isOpen) return;
    const S = this.deps.sel.S;
    if (S.guidesOff || this.deps.document.querySelector('dialog[open]')) return;
    if (S.tour === 'new' && this.deps.sel.SEGS.length) {
      this.offer();
      return;
    }
    this.offerLocal();
  }

  /** Asks someone who has just loaded their first recording; whatever the answer, only once. */
  private offer(): void {
    const { S } = this.deps.sel;
    if (S.tour !== 'new' || !this.card || this.isOpen || !this.deps.sel.SEGS.length) return;
    this.guideKey = 'tour';
    this.isOffer = true;
    this.waitingAction = null;
    this.show('New here?', 'A short tour shows where things are. You can leave it at any point.', '');
    this.button('tour-back').hidden = true;
    this.button('tour-next').hidden = false;
    this.button('tour-next').textContent = 'Show me around';
    this.button('tour-end').textContent = 'No, thanks';
    this.place();
  }

  private offerLocal(): void {
    if (this.isOffer || this.isOpen) return;
    const context = this.context();
    const guide = offersForTab(context.tab).find((candidate) => candidate.ready(context) && !this.deps.sel.S.guides[candidate.id]);
    if (!guide) return;
    this.begin(guide.id, guide.steps);
  }

  start(): void {
    this.begin('tour', TOUR_STEPS);
  }

  /** A local guide by id, from its page button or the Start & finish dialog. */
  startGuide(id: GuideId): void {
    const guide = localGuideFor(id);
    if (!guide) return;
    let steps = guide.steps;
    if (id === 'start-finish' && this.deps.document.querySelector('#cropper[open]')) steps = steps.slice(1);
    this.begin(id, steps);
  }

  /** The Guide button on the current screen. */
  startCurrent(): void {
    const guide = pageGuideFor(this.deps.currentTab());
    if (guide) this.startGuide(guide.id);
  }

  private begin(key: GuideKey, steps: readonly TourStep[]): void {
    if (!this.card) return;
    if (this.isOpen) this.end(false);
    this.guideKey = key;
    this.isOffer = false;
    this.waitingAction = null;
    this.opener = this.deps.document.activeElement as HTMLElement | null;
    const context = this.context();
    const tabs = this.deps.visibleTabs().map(([id]) => id);
    const isEmpty = this.deps.$('layout').hidden;
    this.steps = steps.filter((step) => {
      if (step.tab && (isEmpty || !tabs.includes(step.tab))) return false;
      return !step.when || step.when(context);
    });
    this.at = -1;
    if (!this.steps.length) {
      this.guideKey = null;
      return;
    }
    this.stepFrom(0, 1);
  }

  next(): void {
    if (this.isOffer) return this.start();
    if (!this.isOpen || this.waitingAction) return;
    this.stepFrom(this.at + 1, 1);
  }

  back(): void {
    if (!this.isOpen || this.at <= 0) return;
    this.stepFrom(this.at - 1, -1);
  }

  /** Ends the guide; `completed` remembers whether it reached the end. */
  end(completed = false): void {
    if (!this.card) return;
    const wasOffer = this.isOffer;
    const key = this.guideKey;
    this.card.hidden = true;
    this.deps.$('tourframe').hidden = true;
    this.currentTarget = null;
    this.restoreOverlay();
    this.isOffer = false;
    this.waitingAction = null;
    this.guideKey = null;
    this.steps = [];
    this.at = 0;
    const S = this.deps.sel.S;
    if (key === 'tour' || wasOffer) S.tour = 'seen';
    else if (key) S.guides = { ...S.guides, [key]: completed ? 'done' : 'skipped' };
    this.deps.keep();
    if (this.opener?.isConnected) this.opener.focus({ preventScroll: true });
    this.opener = null;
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

  private onActionEvent(event: Event): void {
    if (!this.isOpen || !this.waitingAction || event.type !== this.waitingAction.event) return;
    const action = this.waitingAction;
    const raw = event.target as Element | null;
    if (!raw || typeof raw.closest !== 'function') return;
    const element = raw.closest<HTMLElement>(action.selector);
    if (!element) return;
    if (action.value !== undefined && (element as HTMLSelectElement).value !== action.value) return;
    this.waitingAction = null;
    const at = this.at;
    // let the page's own handler finish its render before looking for the next step
    setTimeout(() => {
      if (!this.isOpen || this.at !== at || this.waitingAction) return;
      this.stepFrom(at + 1, 1);
    }, 0);
  }

  /** Shows the next/previous step that actually has its control on the page. */
  private stepFrom(start: number, direction: 1 | -1): void {
    let index = start;
    const openCropper = this.deps.document.querySelector<HTMLDialogElement>('#cropper[open]');
    const leavingDialog = direction > 0 && openCropper && this.currentTarget && openCropper.contains(this.currentTarget);
    for (let guard = 0; index >= 0 && index < this.steps.length && guard <= this.steps.length; guard++, index += direction) {
      const step = this.steps[index];
      if (step.tab && this.deps.currentTab() !== step.tab) this.deps.showTab(step.tab);
      const element = this.find(step.target);
      if (!element) continue;
      if (leavingDialog && !openCropper.contains(element)) {
        openCropper.close();
        this.restoreOverlay();
      }
      this.at = index;
      this.currentTarget = element;
      this.renderStep(step);
      return;
    }
    if (direction > 0) this.end(true);
  }

  private renderStep(step: TourStep): void {
    const title = step.title;
    const text = step.text;
    this.show(title, text, `${this.at + 1} of ${this.steps.length}`);
    this.waitingAction = step.action ?? null;
    this.button('tour-back').hidden = this.at === 0;
    this.button('tour-next').hidden = !!step.action;
    this.button('tour-next').textContent = this.at + 1 === this.steps.length ? 'Done' : 'Next';
    this.button('tour-end').textContent = step.action ? 'Skip' : this.isLocal ? 'End guide' : 'End tour';
    const element = this.currentTarget ?? this.find(step.target);
    this.currentTarget = element;
    if (element && !this.isInView(element)) this.deps.jumpTo(element);
    this.place();
    if (!step.action) this.button('tour-next').focus({ preventScroll: true });
  }

  private show(title: string, text: string, count: string): void {
    const card = this.card!;
    card.querySelector('b')!.textContent = title;
    card.querySelector('p')!.textContent = text;
    card.querySelector('small')!.textContent = count;
    card.hidden = false;
  }

  /** The Guide button at the top of a screen that has a local guide. */
  syncPageButton(): void {
    const view = this.deps.$('view');
    if (!view) return;
    const existing = [...view.children].find((child) => child.classList?.contains('guidebar')) as HTMLElement | undefined;
    const guide = pageGuideFor(this.deps.currentTab());
    if (!guide) existing?.remove();
    const topGuide = this.deps.$('guidecrop');
    if (topGuide) topGuide.hidden = !this.deps.sel.SEGS.length;
    if (!guide) return;
    if (existing) return;
    const bar = this.deps.document.createElement('div');
    bar.className = 'guidebar';
    bar.innerHTML = '<button data-act="guide-local">Guide</button>';
    view.insertBefore(bar, view.firstChild);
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

  /** A guide inside a modal dialog has to live in that dialog's top layer to be seen. */
  private moveOverlay(host: Node | null): void {
    const target = host && host.isConnected ? host : this.home && this.home.isConnected ? this.home : null;
    if (!target) return;
    const card = this.card;
    const frame = this.deps.$('tourframe');
    if (card && card.parentElement !== target) target.appendChild(card);
    if (frame && frame.parentElement !== target) target.appendChild(frame);
  }

  private restoreOverlay(): void {
    this.moveOverlay(this.home);
  }

  private place(): void {
    const card = this.card;
    if (!card || card.hidden) return;
    const dialog = this.deps.document.querySelector('dialog[open]');
    this.moveOverlay(dialog);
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
      spot = this.beside(around, room, width, height, !!step?.side) ?? corner;
    }
    card.style.left = spot.left - room.left + 'px';
    card.style.top = spot.top - room.top + 'px';
    const popupOpen = [...this.deps.document.querySelectorAll<HTMLElement>('.pop')].some((pop) => !pop.hidden && pop.offsetWidth > 0);
    frame.style.zIndex = popupOpen ? '7' : '';
  }

  /** Under the control, over it, or to a side of it: the first place with room (side first for dock menus). */
  private beside(box: Box, room: DOMRect, width: number, height: number, preferSide = false): { left: number; top: number } | null {
    const within = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));
    const left = within(box.left, room.left + GAP_PX, room.right - width - GAP_PX);
    const top = within(box.top, room.top + GAP_PX, room.bottom - height - GAP_PX);
    if (preferSide) {
      if (box.left - GAP_PX - width >= room.left) return { left: box.left - GAP_PX - width, top };
      const farRight = room.right - GAP_PX - width;
      if (farRight >= box.right + GAP_PX) return { left: farRight, top };
      if (box.top - GAP_PX - height >= room.top) return { left, top: box.top - GAP_PX - height };
    }
    if (box.bottom + GAP_PX + height <= room.bottom) return { left, top: box.bottom + GAP_PX };
    if (box.top - GAP_PX - height >= room.top) return { left, top: box.top - GAP_PX - height };
    if (box.right + GAP_PX + width <= room.right) return { left: box.right + GAP_PX, top };
    if (box.left - GAP_PX - width >= room.left) return { left: box.left - GAP_PX - width, top };
    return null;
  }
}
