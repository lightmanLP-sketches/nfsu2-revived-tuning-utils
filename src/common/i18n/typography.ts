// One rule for the panels: languages Saira cannot draw use one local face for all their text,
// set once on the root and applied by one stylesheet and one canvas hook.
import { translator } from './Translator';

const SCRIPT_FONT: Readonly<Record<string, string>> = {
  bg: '"Segoe UI", "Noto Sans", "Helvetica Neue", Arial, sans-serif',
  el: '"Segoe UI", "Noto Sans", "Helvetica Neue", Arial, sans-serif',
  ru: '"Segoe UI", "Noto Sans", "Helvetica Neue", Arial, sans-serif',
  uk: '"Segoe UI", "Noto Sans", "Helvetica Neue", Arial, sans-serif',
  th: '"Leelawadee UI", "Noto Sans Thai", "Tahoma", sans-serif',
  ja: '"Yu Gothic UI", "Noto Sans JP", "Hiragino Sans", "Meiryo", sans-serif',
  ko: '"Malgun Gothic", "Noto Sans KR", "Apple SD Gothic Neo", sans-serif',
  'zh-Hant': '"Microsoft JhengHei UI", "PingFang TC", "Noto Sans TC", sans-serif',
};

const PANEL_RULE =
  'html[data-bbx-script][data-bbx-font-page], html[data-bbx-script][data-bbx-font-page] *,' +
  ' html[data-bbx-script] [id^="nfsu2-blackbox"], html[data-bbx-script] [id^="nfsu2-blackbox"] *,' +
  ' html[data-bbx-script] #nfsu2-live-host, html[data-bbx-script] #nfsu2-live-host *' +
  '{font-family:var(--bbx-font)!important}';
const SHADOW_RULE = ':host,:host *{font-family:var(--bbx-font)!important}';

let currentFont: string | null = null;
const shadowSheets = new WeakMap<ShadowRoot, CSSStyleSheet>();

/** On the tools' own pages (landing, converter, standalone analyzer): the whole page follows the language. */
export function markPageFont(): void {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.dataset.bbxFontPage = '1';
  }
}

function installDocumentRule(): void {
  const doc = typeof document !== 'undefined' ? document : null;
  if (!doc || doc.getElementById('bbx-language-font')) return;
  const style = doc.createElement('style');
  style.id = 'bbx-language-font';
  style.textContent = PANEL_RULE;
  (doc.head || doc.documentElement).appendChild(style);
}

function shadowSheetFor(root: ShadowRoot): CSSStyleSheet | null {
  let sheet = shadowSheets.get(root);
  if (sheet) return sheet;
  if (typeof CSSStyleSheet !== 'function') return null;
  try {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(SHADOW_RULE);
    shadowSheets.set(root, sheet);
    return sheet;
  } catch {
    return null;
  }
}

function syncShadow(root: ShadowRoot): void {
  const host = root.host;
  if (!host || !/^nfsu2-(blackbox|live)/.test(host.id)) return;
  const sheet = shadowSheetFor(root);
  if (!sheet) return;
  const owned = currentFont !== null;
  const has = root.adoptedStyleSheets.includes(sheet);
  if (owned && !has) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
  if (!owned && has) root.adoptedStyleSheets = root.adoptedStyleSheets.filter((item) => item !== sheet);
}

function syncKnownShadows(): void {
  if (typeof document === 'undefined') return;
  for (const host of document.querySelectorAll<HTMLElement>('[id^="nfsu2-blackbox"], [id^="nfsu2-live"]')) {
    if (host.shadowRoot) syncShadow(host.shadowRoot);
  }
}

function installShadowHook(): void {
  if (typeof Element === 'undefined' || typeof ShadowRoot === 'undefined') return;
  const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'attachShadow');
  const original = descriptor?.value as ((this: Element, init: ShadowRootInit) => ShadowRoot) | undefined;
  if (!original || descriptor?.configurable === false) return;
  try {
    Object.defineProperty(Element.prototype, 'attachShadow', {
      ...descriptor,
      value(this: Element, init: ShadowRootInit): ShadowRoot {
        const root = original.call(this, init);
        setTimeout(() => syncShadow(root), 0);
        return root;
      },
    });
  } catch {
    // Locked prototypes only lose the embedded analyzer rule.
  }
}

function installCanvasRule(): void {
  if (typeof CanvasRenderingContext2D === 'undefined') return;
  const proto = CanvasRenderingContext2D.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'font');
  if (!descriptor?.get || !descriptor.set || descriptor.configurable === false) return;
  const get = descriptor.get;
  const set = descriptor.set;
  try {
    Object.defineProperty(proto, 'font', {
      configurable: true,
      enumerable: descriptor.enumerable,
      get() {
        return get.call(this);
      },
      set(this: CanvasRenderingContext2D, value: string) {
        let font = String(value);
        if (currentFont) {
          const family = font.match(/^(.*?\b\d+(?:\.\d+)?px(?:\/[^\s]+)?\s+)(.+)$/);
          if (family) font = family[1] + currentFont;
        }
        set.call(this, font);
      },
    });
  } catch {
    // Locked prototypes only lose the language face on canvases.
  }
}

function applyLanguageFont(): void {
  currentFont = SCRIPT_FONT[translator.language] ?? null;
  if (typeof document === 'undefined' || !document.documentElement) return;
  const root = document.documentElement;
  if (currentFont) {
    root.style.setProperty('--bbx-font', currentFont);
    root.dataset.bbxScript = translator.language;
  } else {
    root.style.removeProperty('--bbx-font');
    delete root.dataset.bbxScript;
  }
  syncKnownShadows();
}

installDocumentRule();
installShadowHook();
installCanvasRule();
translator.onChange(applyLanguageFont);
applyLanguageFont();
