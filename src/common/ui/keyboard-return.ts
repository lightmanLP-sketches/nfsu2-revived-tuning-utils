// Hands the keyboard back to the game. A click on a checkbox or a list of ours takes the focus from
// what had it, and giving it up again leaves it with nobody: a game that listens on its own canvas
// hears no key after that, not even the one being let go.

/** the recorder, the overlay, their menus and pop-ups; the overlay's own small host without a recorder */
const OURS = '[id^="nfsu2-blackbox"], #nfsu2-live-host';

const isOurs = (target: EventTarget | null): boolean => target instanceof Element && target.closest(OURS) !== null;

export function returnKeyboardToGame(page: Document = document): void {
  let holder: HTMLElement | null = null;
  page.addEventListener('focusin', ({ target }) => {
    if (target instanceof HTMLElement && !isOurs(target)) holder = target;
  });
  page.addEventListener('focusout', ({ target, relatedTarget }) => {
    if (!isOurs(target)) {
      // given up by the game itself, not taken by us: nothing to hand back
      if (!isOurs(relatedTarget)) holder = null;
      return;
    }
    if (relatedTarget) return;
    queueMicrotask(() => {
      if (page.activeElement === page.body && holder?.isConnected) holder.focus({ preventScroll: true });
    });
  });
}
