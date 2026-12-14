// nfsu2.xyz's style-src does not allow inline styles, which blocks <style>
// elements a userscript adds. Constructable stylesheets are not affected by CSP,
// so every <style> the bundle appends is adopted into adoptedStyleSheets.
export function installStyleShim(): void {
  // Only the game page needs this. Widget sandbox frames live on the same origin
  // but lock down the DOM prototypes; a write there throws and surfaces as a
  // widget error, so stay out.
  if (window !== window.top) return;
  if (typeof CSSStyleSheet !== 'function') return;
  const proto = Node.prototype;
  const appendChild = proto.appendChild;
  const insertBefore = proto.insertBefore;

  // The site appends <style> elements as it renders, often with the same CSS
  // again. Adopting on every append would grow adoptedStyleSheets without bound
  // over a long session, so each text is adopted once per document and later
  // duplicates are dropped like the first one was.
  const adopted = new WeakMap<Document, Set<string>>();

  function adopt(node: Node): boolean {
    const style = node as HTMLStyleElement;
    if (!style || style.tagName !== 'STYLE' || typeof style.textContent !== 'string') {
      return false;
    }
    const doc = style.ownerDocument;
    if (!doc || !('adoptedStyleSheets' in doc)) return false;
    const css = style.textContent;
    if (!css.trim()) return false;
    let seen = adopted.get(doc);
    if (!seen) {
      seen = new Set();
      adopted.set(doc, seen);
    }
    if (seen.has(css)) return true;
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
      seen.add(css);
      return true;
    } catch (_) {
      return false;
    }
  }

  // Plain assignment throws wherever a page (or sandbox) made the property
  // read-only, so this never assumes the patch is allowed.
  function patch(name: 'appendChild' | 'insertBefore', original: any, wrapper: any): void {
    const desc = Object.getOwnPropertyDescriptor(proto, name);
    if (!desc || desc.writable === false || desc.configurable === false) return;
    try {
      Object.defineProperty(proto, name, { ...desc, value: wrapper });
    } catch (_) {
      // Read-only prototypes only cost the styling, so this is not fatal.
    }
  }

  patch('appendChild', appendChild, function (this: Node, node: Node) {
    return adopt(node) ? node : appendChild.call(this, node);
  });
  patch('insertBefore', insertBefore, function (this: Node, node: Node, reference: Node | null) {
    return adopt(node) ? node : insertBefore.call(this, node, reference);
  });
}
