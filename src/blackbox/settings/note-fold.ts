// Long settings notes get a short preview and a Show more / Show less control.
// It works for notes rendered by shared settings and for the recorder/live menus'
// own explanatory text, without touching the analyzer.
const NOTE_SELECTOR = '.bxm-note, .bxl-note, .bxc-note';
const COLLAPSED_CLASS = 'bxf-note-collapsed';
const SHORT_ENOUGH = 140;
const TOGGLE_ATTR = 'data-bxf-toggle';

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
    const onToggle = (toggle as any).__bxfOnToggle as (() => void) | undefined;
    if (onToggle) onToggle();
  });
  note.after(toggle);
  return toggle;
}

/** Folds long notes under root, keeping already-expanded notes open. */
export function foldNotes(root: ParentNode, onToggle?: () => void): void {
  root.querySelectorAll<HTMLElement>(NOTE_SELECTOR).forEach((note) => {
    const next = note.nextElementSibling;
    let toggle = next && next.matches(`button[${TOGGLE_ATTR}]`) ? next as HTMLButtonElement : null;
    if (noteText(note).length < SHORT_ENOUGH) {
      note.classList.remove(COLLAPSED_CLASS);
      delete note.dataset.bxfOpen;
      if (toggle) toggle.remove();
      return;
    }
    if (!toggle) toggle = makeToggle(note);
    (toggle as any).__bxfOnToggle = onToggle;
    const open = note.dataset.bxfOpen === '1';
    note.classList.toggle(COLLAPSED_CLASS, !open);
    toggle.textContent = open ? 'Show less' : 'Show more';
    toggle.setAttribute('aria-expanded', String(open));
  });
}
