// Filters the pages of the settings window by a search query. What does not match gets
// [data-search-hidden], so hidden attributes the pages set themselves (free-layout notes,
// add-on rows) stay untouched.
const textOf = (element: Element | null): string => (element?.textContent ?? '').toLowerCase();

function filterChild(child: Element, needle: string): boolean {
  const parts = child.hasAttribute('data-search-group') ? [...child.children] : [];
  for (const part of parts) part.toggleAttribute('data-search-hidden', !textOf(part).includes(needle));
  const isFound = parts.length ? parts.some((part) => !part.hasAttribute('data-search-hidden')) : textOf(child).includes(needle);
  child.toggleAttribute('data-search-hidden', !isFound);
  return isFound;
}

export function bindMenuSearch(pages: HTMLElement, input: HTMLInputElement, pageSelector: string, onFiltered: () => void): void {
  input.addEventListener('input', () => {
    const needle = input.value.trim().toLowerCase();
    for (const page of pages.querySelectorAll(pageSelector)) {
      const title = page.querySelector(':scope > summary');
      // a page found by its title is shown whole
      const wanted = textOf(title).includes(needle) ? '' : needle;
      const found = [...page.children].filter((child) => child !== title && filterChild(child, wanted));
      page.toggleAttribute('data-search-hidden', !found.length);
    }
    onFiltered();
  });
}
