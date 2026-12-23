// Long settings notes get a short preview and a Show more / Show less control.
// It works for notes rendered by shared settings and for the recorder/live menus'
// own explanatory text, without touching the analyzer.
const NOTE_SELECTOR = '.bxm-note, .bxl-note, .bxc-note';
const COLLAPSED_CLASS = 'bxf-note-collapsed';
const SHORT_ENOUGH = 140;
const TOGGLE_ATTR = 'data-bxf-toggle';
const toggleCallbacks = new WeakMap<HTMLButtonElement, () => void>();

function noteText(note: Element): string {
  return (note.textContent || '').replace(/\s+/g, ' ').trim();
}

function makeToggle(note: HTMLElement): HTMLButtonElement {
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'bxf-note-toggle';
  toggle.setAttribute(TOGGLE_ATTR, '1');
  toggle.tabIndex = -1;
  toggle.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    const open = note.dataset.bxfOpen !== '1';
    if (open) note.dataset.bxfOpen = '1';
    else delete note.dataset.bxfOpen;
    note.classList.toggle(COLLAPSED_CLASS, !open);
    toggle.textContent = open ? 'Show less' : 'Show more';
    toggle.setAttribute('aria-expanded', String(open));
    toggleCallbacks.get(toggle)?.();
  });
  note.after(toggle);
  return toggle;
}

/** Folds long notes under root, keeping already-expanded notes open. */
export function foldNotes(root: ParentNode, onToggle?: () => void): void {
  root.querySelectorAll<HTMLElement>(NOTE_SELECTOR).forEach((note) => {
    const next = note.nextElementSibling;
    let toggle = next && next.matches(`button[${TOGGLE_ATTR}]`) ? next as HTMLButtonElement : null;
    const lengthLong = noteText(note).length >= SHORT_ENOUGH;
    if (!lengthLong) {
      note.classList.remove(COLLAPSED_CLASS);
      delete note.dataset.bxfOpen;
      if (toggle) toggle.remove();
      return;
    }
    if (!toggle) toggle = makeToggle(note);
    if (onToggle) toggleCallbacks.set(toggle, onToggle);
    else toggleCallbacks.delete(toggle);
    // A note that is not laid out (a closed section, a hidden layout) cannot be
    // measured yet; keep the text-length guess until its section is opened.
    let long: boolean = lengthLong;
    if (note.hidden) long = false;
    else if (note.getClientRects().length > 0) {
      const open = note.dataset.bxfOpen === '1';
      note.classList.add(COLLAPSED_CLASS);
      const overflows = note.scrollHeight > note.clientHeight + 1;
      long = overflows || open;
      if (!long) delete note.dataset.bxfOpen;
    }
    toggle.hidden = !long;
    const open = long && note.dataset.bxfOpen === '1';
    note.classList.toggle(COLLAPSED_CLASS, long && !open);
    toggle.textContent = open ? 'Show less' : 'Show more';
    toggle.setAttribute('aria-expanded', String(open));
  });
}
