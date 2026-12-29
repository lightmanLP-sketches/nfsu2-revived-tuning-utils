// Adds a clickable/hoverable (?) beside headings and table columns and shows the
// floating explanation. DOM-only; the copy lives in content.ts.
import { sourceText } from '@nfsu2/common/i18n/PageTranslator';
import type { EscapeHtml } from '../contracts';
import { COLHELP, HELP, PARTHELP, TABHELP, tipFor } from './content';

export interface HelpDeps {
  document: Document;
  esc: EscapeHtml;
  view: () => HTMLElement;
  getTab: () => string;
  tabs: [string, string, string?][];
  /** the Declutter setting: no (?) marks */
  isDecluttered: () => boolean;
}

export function createHelp(deps: HelpDeps) {
  const { document, esc, view, getTab, tabs, isDecluttered } = deps;
  let tip: HTMLElement | null = null;
  let quiet: [HTMLElement, string][] = [];
  const qiHtml = (v: string | string[]): string => {
    const [what, how, why] = Array.isArray(v) ? v : [v];
    return (
      '<b>' + esc(what) + '</b>' +
      (how && how !== '—' ? '<br><span class="tk">Change it</span> ' + esc(how) : '') +
      (why ? '<br><span class="tk">Why it helps</span> ' + esc(why) : '')
    );
  };
  const tipBox = () => {
    if (tip && tip.isConnected) return tip;
    tip = document.createElement('div');
    tip.id = 'tip';
    tip.setAttribute('role', 'tooltip');
    tip.hidden = true;
    // beside the page's other pop-ups: in the game the page is not the whole document
    (document.getElementById('toast')?.parentNode ?? document.body).appendChild(tip);
    return tip;
  };
  function showTip(q: HTMLElement): void {
    const t = tipBox();
    t.innerHTML = q.dataset.tip || '';
    t.hidden = false;
    t.style.left = t.style.top = '0';
    const from = t.getBoundingClientRect(); // the corner it is placed from: the window's, or the analyzer's own in the game
    const b = q.getBoundingClientRect(),
      w = t.offsetWidth,
      h = t.offsetHeight,
      left = Math.max(8, Math.min(b.left + b.width / 2 - w / 2, innerWidth - w - 8)),
      top = b.bottom + 8 + h < innerHeight ? b.bottom + 8 : Math.max(8, b.top - h - 8);
    t.style.left = left - from.left + 'px';
    t.style.top = top - from.top + 'px';
  }
  const hideTip = () => {
    if (tip) tip.hidden = true;
  };

  const mark = (el: Element, v: string | string[]): void => {
    if (!v || el.querySelector(':scope>.qi')) return;
    const q = document.createElement('span');
    q.className = 'qi';
    q.tabIndex = 0;
    q.textContent = '?';
    q.dataset.tip = qiHtml(v);
    q.setAttribute('aria-label', 'What is this?');
    el.appendChild(q);
  };

  function addHelp() {
    const root = view();
    if (!root || isDecluttered()) return;
    const tab = getTab();
    const h2 = root.querySelector('h2');
    if (h2) {
      const t = tabs.find((x) => x[0] === tab);
      if (t && TABHELP[tab]) mark(h2, TABHELP[tab]);
    }
    for (const p of root.querySelectorAll('h2.part')) mark(p, PARTHELP[sourceText(p).replace(/\?$/, '').trim()]);
    if (tab === 'guide') {
      hideTip();
      return;
    }
    for (const el of root.querySelectorAll('h3,.card>b:first-child,details>summary,.tiles .card>span.dim:first-child'))
      mark(el, tipFor(HELP, sourceText(el)));
    for (const th of root.querySelectorAll('th')) mark(th, tipFor(COLHELP, sourceText(th)));
  }

  document.addEventListener('mouseover', (e) => {
    const q = (e.target as Element | null)?.closest?.('.qi') as HTMLElement | null;
    if (q) {
      for (let el = q.parentElement; el && el !== document.body; el = el.parentElement)
        if (el.title) {
          quiet.push([el, el.title]);
          el.removeAttribute('title');
        }
      showTip(q);
    } else if (quiet.length) {
      for (const [el, t] of quiet) if (!el.title) el.title = t;
      quiet = [];
    }
  });
  document.addEventListener('mouseout', (e) => {
    if ((e.target as Element | null)?.closest?.('.qi')) hideTip();
  });
  document.addEventListener('focusin', (e) => {
    const target = e.target as HTMLElement | null;
    if (target?.classList?.contains('qi')) showTip(target);
  });
  document.addEventListener('focusout', (e) => {
    const target = e.target as HTMLElement | null;
    if (target?.classList?.contains('qi')) hideTip();
  });
  document.addEventListener(
    'click',
    (e) => {
      const q = (e.target as Element | null)?.closest?.('.qi') as HTMLElement | null;
      if (q) {
        e.stopPropagation();
        e.preventDefault();
        const t = tipBox();
        if (!t.hidden && t.dataset.for === q.dataset.tip) hideTip();
        else {
          showTip(q);
          t.dataset.for = q.dataset.tip || '';
        }
      } else hideTip();
    },
    true,
  );
  document.addEventListener('scroll', hideTip, { passive: true, capture: true });

  return { addHelp, hideTip };
}
