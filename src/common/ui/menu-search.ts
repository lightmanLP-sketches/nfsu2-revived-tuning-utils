// Filters settings menu sections by a search query. Matches are shown and their
// section opens; everything else gets [data-search-hidden] so state-owned hidden
// attributes (free-layout notes, add-on rows) stay untouched.
interface SearchGroup {
  restore: boolean;
}

function filterChild(child: Element, needle: string): boolean {
  if (child.hasAttribute('data-search-group')) {
    let any = false;
    for (const leaf of Array.from(child.children)) {
      const match = (leaf.textContent || '').toLowerCase().includes(needle);
      leaf.toggleAttribute('data-search-hidden', !match);
      if (match) any = true;
    }
    child.toggleAttribute('data-search-hidden', !any);
    return any;
  }
  const match = !needle || (child.textContent || '').toLowerCase().includes(needle);
  child.toggleAttribute('data-search-hidden', !match);
  return match;
}

export function bindMenuSearch(menu: HTMLElement, input: HTMLInputElement, sectionSelector: string, onFiltered?: () => void): void {
  const opened = new Map<HTMLDetailsElement, SearchGroup>();
  const run = (): void => {
    const needle = input.value.trim().toLowerCase();
    for (const section of Array.from(menu.querySelectorAll<HTMLElement>(sectionSelector))) {
      let any = false;
      for (const child of Array.from(section.children)) {
        if (child.tagName === 'SUMMARY') continue;
        if (filterChild(child, needle)) any = true;
      }
      const visible = !needle || any;
      section.toggleAttribute('data-search-hidden', !visible);
      if (section instanceof HTMLDetailsElement) {
        if (needle && any) {
          if (!opened.has(section)) opened.set(section, { restore: section.open });
          section.open = true;
        } else if (!needle && opened.has(section)) {
          section.open = opened.get(section)!.restore;
          opened.delete(section);
        }
      }
    }
    for (const child of Array.from(menu.children)) {
      if (child.matches('summary, .bxm-title, .bxm-search, .bxl-search, .bxm-top, .bxl-top') || child.matches(sectionSelector)) continue;
      const nested = Array.from(child.querySelectorAll(sectionSelector));
      if (nested.length) {
        const anyVisible = nested.some((section) => !section.hasAttribute('data-search-hidden'));
        child.toggleAttribute('data-search-hidden', Boolean(needle) && !anyVisible);
      } else {
        filterChild(child, needle);
      }
    }
    onFiltered?.();
  };
  input.addEventListener('input', run);
  input.addEventListener('search', run);
  input.addEventListener('change', run);
}
