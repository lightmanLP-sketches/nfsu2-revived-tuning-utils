// Packaging step for the generated userscripts.
//
// nfsu2.xyz sends `Content-Security-Policy: style-src 'self'`, so a <style>
// element added by a userscript is blocked ("Applying inline style violates
// ..."). Constructable stylesheets are CSSOM objects, not <style> elements, so
// they are not subject to style-src: every <style> the bundled code appends is
// adopted into document.adoptedStyleSheets instead.
//
// This keeps the extension sources untouched: the shim is inserted once into
// each build/*.user.js, right after the userscript metadata block, before any
// bundled code runs.
import fs from 'node:fs';
import path from 'node:path';

const SHIM = `// --- CSP: adopt <style> elements as constructable stylesheets ---------------
// nfsu2.xyz's style-src does not allow inline styles, which blocks <style>
// elements. Constructable stylesheets are not affected by CSP, so they are used
// instead. This is added by the packaging step, not by the extension sources.
(() => {
  'use strict';
  if (typeof CSSStyleSheet !== 'function') return;
  const appendChild = Node.prototype.appendChild;
  const insertBefore = Node.prototype.insertBefore;

  function adopt(node) {
    if (!node || node.tagName !== 'STYLE' || typeof node.textContent !== 'string') {
      return false;
    }
    const doc = node.ownerDocument;
    if (!doc || !('adoptedStyleSheets' in doc)) return false;
    const css = node.textContent;
    if (!css.trim()) return false;
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
      return true;
    } catch (_) {
      return false;
    }
  }

  Node.prototype.appendChild = function (node) {
    return adopt(node) ? node : appendChild.call(this, node);
  };
  Node.prototype.insertBefore = function (node, reference) {
    return adopt(node) ? node : insertBefore.call(this, node, reference);
  };
})();
// --- end CSP shim -----------------------------------------------------------

`;

const MARK = '// ==/UserScript==';
const OUT = path.resolve('build');

for (const name of fs.readdirSync(OUT)) {
  if (!name.endsWith('.user.js')) continue;
  const file = path.join(OUT, name);
  const text = fs.readFileSync(file, 'utf8');
  if (text.includes('end CSP shim')) continue; // already patched
  const at = text.indexOf(MARK);
  if (at === -1) {
    console.error(`postbuild: no userscript metadata in ${name}, skipped`);
    continue;
  }
  const cut = at + MARK.length;
  const patched = text.slice(0, cut) + '\n' + SHIM + text.slice(cut);
  fs.writeFileSync(file, patched);
  console.log(`postbuild: CSP shim added to ${name}`);
}
