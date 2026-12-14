// Packaging step for the generated userscripts.
//
// 1. CSP-safe styles. nfsu2.xyz sends `style-src 'self'`, so a <style> element
//    added by a userscript is blocked. Constructable stylesheets are CSSOM
//    objects, not <style> elements, so every <style> the bundled code appends
//    is adopted into document.adoptedStyleSheets instead.
//
// 2. Blackbox "View" without an iframe. The site sends
//    `frame-src https://challenges.cloudflare.com`, so no frame can be shown.
//    The userscript build renders the analyzer into a Shadow DOM window with
//    the `shadow-html-renderer` package (bundled by esbuild), while the
//    extension build keeps its iframe.
//
// Both steps are added here, after to-userscript, so the extension sources stay
// untouched.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'build');
// `npm run build` converts into the staging directory; only a fully patched,
// fully validated set of files is ever promoted into build/.
const STAGE = path.join(OUT, '.staging');
const MARK = '// ==/UserScript==';
// Where the userscripts are hosted, so managers can check for updates.
const RAW_BASE =
  'https://github.com/lightmanLP-sketches/nfsu2-revived-tuning-utils/raw/refs/heads/master/build';

// The site hosts user-made mods ("widgets") in iframes that load
// https://nfsu2.xyz/widget-sandbox.html with sandbox="allow-scripts". That URL
// matches `*://nfsu2.xyz/*`, so a userscript manager injects these scripts into
// every widget frame too. The sandbox page deliberately rewrites
// Node.prototype.appendChild/insertBefore (and more) as non-writable,
// non-configurable functions so widget code cannot tamper with them, and it
// reports the resulting error as a widget crash. Both scripts only belong in
// the game page, so the sandbox is excluded from injection.
const SANDBOX_EXCLUDES = [
  '*://nfsu2.xyz/widget-sandbox.html*',
  '*://*.nfsu2.xyz/widget-sandbox.html*',
];

const STYLE_SHIM = `// --- CSP: adopt <style> elements as constructable stylesheets ---------------
// nfsu2.xyz's style-src does not allow inline styles, which blocks <style>
// elements. Constructable stylesheets are not affected by CSP, so they are used
// instead. This is added by the packaging step, not by the extension sources.
(() => {
  'use strict';
  // Only the game page needs this. The widget sandbox frames live on the same
  // origin but lock down the DOM prototypes (see SANDBOX_EXCLUDES above); a
  // write there throws and surfaces as a widget error, so stay out.
  if (window !== window.top) return;
  if (typeof CSSStyleSheet !== 'function') return;
  const proto = Node.prototype;
  const appendChild = proto.appendChild;
  const insertBefore = proto.insertBefore;

  // The site appends <style> elements as it renders, often with the same CSS
  // again. Adopting on every append would grow adoptedStyleSheets (and copy the
  // array) without bound over a long session, so each text is adopted once per
  // document and later duplicates are dropped like the first one was.
  const adopted = new WeakMap();

  function adopt(node) {
    if (!node || node.tagName !== 'STYLE' || typeof node.textContent !== 'string') {
      return false;
    }
    const doc = node.ownerDocument;
    if (!doc || !('adoptedStyleSheets' in doc)) return false;
    const css = node.textContent;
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
  function patch(name, original, wrapper) {
    const desc = Object.getOwnPropertyDescriptor(proto, name);
    if (!desc || desc.writable === false || desc.configurable === false) return;
    try {
      Object.defineProperty(proto, name, { ...desc, value: wrapper });
    } catch (_) {
      // Read-only prototypes only cost the styling, so this is not fatal.
    }
  }

  patch('appendChild', appendChild, function (node) {
    return adopt(node) ? node : appendChild.call(this, node);
  });
  patch('insertBefore', insertBefore, function (node, reference) {
    return adopt(node) ? node : insertBefore.call(this, node, reference);
  });
})();
// --- end CSP shim -----------------------------------------------------------

`;

function readText(file) {
  // Normalised to LF so a rebuild is byte-identical no matter how git checked
  // the file out (core.autocrlf=true writes CRLF) and so the content written
  // back is stable.
  return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
}

// The interactive report a take exports carries the analyzer's own source in
// analyzer.html's inert <script id="app"> block. It is a copy of the app plus
// the two compat files, so a report opens both formats on its own. It drifts
// the moment the app changes, so it is rebuilt here, and only written when it
// really differs.
function syncAnalyzerHtml() {
  const htmlFile = path.join(ROOT, 'src', 'blackbox', 'analyzer.html');
  const html = readText(htmlFile);
  const block = /(<script id="app" type="text\/plain">)([\s\S]*?)(<\/script>)/i;
  const found = html.match(block);
  if (!found) throw new Error('postbuild: analyzer.html has no <script id="app"> block');

  const parts = ['compat-in.js', 'compat-out.js', 'analyzer.js']
    .map((file) => readText(path.join(ROOT, 'src', 'blackbox', file)).trimEnd())
    .join('\n');
  if (found[2].trim() === parts.trim()) return;

  fs.writeFileSync(htmlFile, html.replace(block, '$1\n' + parts + '\n$3'));
  console.log('postbuild: synced the report source in analyzer.html');
}

// The standalone copy under src/analyzer/ is analyzer.html with the three
// scripts inlined, so the page works on its own with no folder beside it. It is
// generated here for the same reason the report source is: a copy that is not
// checked drifts, and a drifted analyzer reads the wrong CSV.
function syncStandaloneAnalyzer() {
  const html = readText(path.join(ROOT, 'src', 'blackbox', 'analyzer.html'));
  const sources = ['compat-in.js', 'compat-out.js', 'analyzer.js'];
  let text = html;
  for (const file of sources) {
    const tag = `<script src="${file}" defer></script>`;
    if (!text.includes(tag)) throw new Error(`postbuild: analyzer.html no longer loads ${file}`);
    const code = readText(path.join(ROOT, 'src', 'blackbox', file));
    text = text.replace(tag, `<script>\n${code}\n</script>`);
  }
  const target = path.join(ROOT, 'src', 'analyzer', 'index.html');
  if (fs.existsSync(target) && fs.readFileSync(target, 'utf8') === text) return;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, text);
  console.log('postbuild: wrote src/analyzer/index.html');
}

function analyzerParts() {
  const html = readText(path.join(ROOT, 'src', 'blackbox', 'analyzer.html'));
  const js = readText(path.join(ROOT, 'src', 'blackbox', 'analyzer.js'));

  const style = html.match(/<style id="css">([\s\S]*?)<\/style>/i);
  if (!style) throw new Error('postbuild: analyzer.html has no <style id="css"> block');
  // The renderer keeps the analyzer's own <html>/<body> in the shadow root, so
  // body styles still apply. Only :root cannot match inside a shadow tree.
  let css = style[1].replace(/:root/g, ':host');
  css += '\n:host{display:block;height:100%;overflow:auto;box-sizing:border-box}\n';

  // The analyzer reads #css and #app back as text to build the HTML report it
  // exports. Both are kept out of the markup (a shadow <style> is still an
  // inline stylesheet for CSP, and the renderer executes every <script> it
  // finds) and handed back as inert script carriers instead.
  const app = html.match(/<script id="app"[^>]*>([\s\S]*?)<\/script>/i);
  if (!app) throw new Error('postbuild: analyzer.html has no <script id="app"> block');

  const markup = html
    .replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '');

  // Everything the analyzer reaches on `document` is redirected through the
  // shadowDocument() proxy below, so no source rewriting is needed for it.
  // Scrolling is the exception: scrollTo/scrollY are window globals, and in the
  // shadow window they have to move the host element instead of the site.
  let analyzer = js;
  const rewrites = [
    { from: 'scrollY', to: 'scrollHost.scrollTop', least: 3 },
    { from: 'scrollTo(', to: 'scrollHost.scrollTo(', least: 3 },
  ];
  for (const { from, to, least } of rewrites) {
    const hits = analyzer.split(from).length - 1;
    if (hits < least) {
      throw new Error(
        `postbuild: analyzer.js no longer contains "${from}" (${hits} hits, expected ${least}+)`
      );
    }
    analyzer = analyzer.split(from).join(to);
  }
  analyzer += '\nreturn load;\n';

  // The compat layer is two files of its own in the extension build; here they
  // are prepended to the app source so the readers exist before the analyzer
  // parses anything (the start block runs the moment the source is evaluated).
  const compat = ['compat-in.js', 'compat-out.js']
    .map((file) => readText(path.join(ROOT, 'src', 'blackbox', file)))
    .join('\n');
  analyzer = compat + '\n' + analyzer;

  return { css, markup, analyzer, app: app[1] };
}

// The analyzer was written to own its own page, so it talks to `document`. The
// shadow window is not a document, and the page it lives on belongs to the
// site. This proxy is injected as a parameter that shadows the global, giving
// the analyzer the parts it needs from inside the shadow root, while leaving
// the few things that must stay real (downloads, adopted stylesheets) alone.
//
// Its event listeners are the exception. A listener on the real document only
// ever sees the shadow host as the event target (the browser retargets events
// leaving a shadow tree), so every delegated handler - tabs, selects,
// checkboxes, keys - saw the host div instead of the element that was clicked.
// Listening on the shadow root instead keeps the real target. `listeners` is
// the session's cleanup list.
function shadowDocument(root, listeners) {
  const real = document;
  const host = root.host;
  const local = {
    getElementById: (id) => root.getElementById(id),
    querySelector: (selector) => root.querySelector(selector),
    querySelectorAll: (selector) => root.querySelectorAll(selector),
    addEventListener(type, fn, opts) {
      root.addEventListener(type, fn, opts);
      listeners.push([root, type, fn, opts]);
    },
    removeEventListener(type, fn, opts) {
      root.removeEventListener(type, fn, opts);
    },
    get activeElement() {
      return root.activeElement || real.activeElement;
    },
    // :root became :host in the stylesheet, so theme variables belong on the host.
    get documentElement() {
      return host;
    },
  };
  // Everything not listed above (cookies, fonts, head, body, createElement and
  // friends) still behaves like the real document, so a new analyzer feature
  // reaches the site document instead of failing with "not a function".
  return new Proxy(local, {
    get(target, prop) {
      if (prop in target) return Reflect.get(target, prop);
      const value = Reflect.get(real, prop, real);
      return typeof value === 'function' ? value.bind(real) : value;
    },
    has: (target, prop) => prop in target || prop in real,
  });
}

function viewEntry({ css, markup, analyzer, app }) {
  return [
    "import { renderIntoShadowRoot } from 'shadow-html-renderer';",
    '',
    'const ANALYZER_HTML = ' + JSON.stringify(markup) + ';',
    'const ANALYZER_CSS = ' + JSON.stringify(css) + ';',
    'const ANALYZER_APP = ' + JSON.stringify(app) + ';',
    'const shadowDocument = ' + shadowDocument.toString() + ';',
    "const GEOMETRY_KEY = 'nfsu2-blackbox-view';",
    'let session = null;',
    '',
    'function geometry() {',
    '  try { return JSON.parse(localStorage.getItem(GEOMETRY_KEY)) || {}; }',
    '  catch (_) { return {}; }',
    '}',
    'function saveGeometry(patch) {',
    '  const saved = geometry();',
    '  Object.assign(saved, patch);',
    '  try { localStorage.setItem(GEOMETRY_KEY, JSON.stringify(saved)); } catch (_) {}',
    '}',
    'function setImportant(element, key, value) {',
    "  element.style.setProperty(key, value, 'important');",
    '}',
    'function place(element, left, top, width, height) {',
    "  if (typeof width === 'number' && width > 0) {",
    "    setImportant(element, 'width', Math.min(width, window.innerWidth - 24) + 'px');",
    '  }',
    "  if (typeof height === 'number' && height > 0) {",
    "    setImportant(element, 'height', Math.min(height, window.innerHeight - 24) + 'px');",
    '  }',
    '  const maxLeft = Math.max(0, window.innerWidth - element.offsetWidth);',
    '  const maxTop = Math.max(0, window.innerHeight - element.offsetHeight);',
    "  setImportant(element, 'left', Math.min(Math.max(0, left), maxLeft) + 'px');",
    "  setImportant(element, 'top', Math.min(Math.max(0, top), maxTop) + 'px');",
    "  setImportant(element, 'right', 'auto');",
    "  setImportant(element, 'bottom', 'auto');",
    '}',
    'function close() {',
    '  if (!session) return;',
    '  const current = session;',
    '  session = null;',
    '  // The analyzer runs in this page, so its replay loop and timers have to be',
    '  // stopped before the window they draw into is removed.',
    '  if (typeof window.__nfsu2AnalyzerTeardown === "function") {',
    '    try { window.__nfsu2AnalyzerTeardown(); } catch (_) {}',
    '    delete window.__nfsu2AnalyzerTeardown;',
    '  }',
    '  for (const [target, type, fn, opts] of current.listeners) {',
    '    target.removeEventListener(type, fn, opts);',
    '  }',
    "  document.removeEventListener('keydown', onKey);",
    '  current.element.remove();',
    '}',
    'function onKey(event) {',
    "  if (event.key === 'Escape') close();",
    '}',
    'function bindDrag(bar, element) {',
    '  let grab = null;',
    "  bar.addEventListener('pointerdown', (event) => {",
    "    if (event.button !== 0 || event.target.closest('button')) return;",
    '    const bounds = element.getBoundingClientRect();',
    '    grab = { dx: event.clientX - bounds.left, dy: event.clientY - bounds.top };',
    '    bar.setPointerCapture(event.pointerId);',
    '    event.preventDefault();',
    '  });',
    "  bar.addEventListener('pointermove', (event) => {",
    '    if (grab) place(element, event.clientX - grab.dx, event.clientY - grab.dy);',
    '  });',
    '  const drop = () => {',
    '    if (!grab) return;',
    '    grab = null;',
    '    const bounds = element.getBoundingClientRect();',
    '    saveGeometry({ x: bounds.left, y: bounds.top });',
    '  };',
    "  bar.addEventListener('pointerup', drop);",
    "  bar.addEventListener('pointercancel', drop);",
    '}',
    'function bindResize(grip, element) {',
    '  let start = null;',
    "  grip.addEventListener('pointerdown', (event) => {",
    '    if (event.button !== 0) return;',
    '    const bounds = element.getBoundingClientRect();',
    '    start = { x: event.clientX, y: event.clientY, w: bounds.width, h: bounds.height, left: bounds.left, top: bounds.top };',
    '    grip.setPointerCapture(event.pointerId);',
    '    event.preventDefault();',
    '    event.stopPropagation();',
    '  });',
    "  grip.addEventListener('pointermove', (event) => {",
    '    if (!start) return;',
    '    place(element, start.left, start.top, start.w + event.clientX - start.x, start.h + event.clientY - start.y);',
    '  });',
    '  const drop = () => {',
    '    if (!start) return;',
    '    start = null;',
    '    const bounds = element.getBoundingClientRect();',
    '    saveGeometry({ x: bounds.left, y: bounds.top, w: bounds.width, h: bounds.height });',
    '  };',
    "  grip.addEventListener('pointerup', drop);",
    "  grip.addEventListener('pointercancel', drop);",
    '}',
    'function runAnalyzer(shadow, listeners) {',
    '  const document = shadowDocument(shadow, listeners);',
    '  const scrollHost = shadow.host;',
    '  // Window-level listeners are fine as they are, except scroll: it does not',
    '  // bubble, and inside the shadow window the host element is what scrolls.',
    '  const addEventListener = (type, fn, opts) => {',
    '    const target = type === "scroll" ? scrollHost : window;',
    '    target.addEventListener(type, fn, opts);',
    '    listeners.push([target, type, fn, opts]);',
    '  };',
    analyzer,
    '}',
    'async function open(csv, name) {',
    '  close();',
    '  const saved = geometry();',
    "  const element = document.createElement('div');",
    "  element.id = 'nfsu2-blackbox-view';",
    '  element.innerHTML =',
    "    '<div class=\"bxv-bar\">' +",
    "      '<span class=\"bxv-title\">ANALYZER</span>' +",
    "      '<span class=\"bxv-file\"></span>' +",
    "      '<span class=\"bxv-note\"></span>' +",
    "      '<button type=\"button\" class=\"bxv-close\" tabindex=\"-1\">Close</button>' +",
    "    '</div>' +",
    "    '<div class=\"bxv-frame\"></div>' +",
    "    '<div class=\"bxv-grip\" title=\"Resize\"></div>';",
    "  const bar = element.querySelector('.bxv-bar');",
    "  const fileLabel = element.querySelector('.bxv-file');",
    "  const note = element.querySelector('.bxv-note');",
    "  const host = element.querySelector('.bxv-frame');",
    "  const grip = element.querySelector('.bxv-grip');",
    "  const closeButton = element.querySelector('.bxv-close');",
    "  fileLabel.textContent = name || '';",
    "  closeButton.addEventListener('click', close);",
    '  (document.body || document.documentElement).appendChild(element);',
    '  const width = Math.min(1100, Math.round(window.innerWidth * 0.8));',
    '  const height = Math.min(780, Math.round(window.innerHeight * 0.82));',
    '  place(element,',
    "    typeof saved.x === 'number' ? saved.x : Math.round((window.innerWidth - width) / 2),",
    "    typeof saved.y === 'number' ? saved.y : Math.round((window.innerHeight - height) / 2),",
    '    saved.w || width, saved.h || height);',
    '',
    "  const shadow = host.attachShadow({ mode: 'open' });",
    '  try {',
    '    await renderIntoShadowRoot(shadow, ANALYZER_HTML);',
    '  } catch (error) {',
    "    note.textContent = 'analyzer page did not load: ' + (error && error.message ? error.message : error);",
    '    console.error(error);',
    '    return;',
    '  }',
    "  if (typeof CSSStyleSheet === 'function') {",
    '    const sheet = new CSSStyleSheet();',
    '    sheet.replaceSync(ANALYZER_CSS);',
    '    shadow.adoptedStyleSheets = [sheet];',
    '  }',
    '',
    '  // The analyzer reads these back as text when it exports a report. They',
    '  // are inert carriers: a script element with an unknown type never runs.',
    "  for (const [id, text] of [['css', ANALYZER_CSS], ['app', ANALYZER_APP]]) {",
    "    const carrier = document.createElement('script');",
    "    carrier.type = 'text/plain';",
    '    carrier.id = id;',
    '    carrier.textContent = text;',
    '    shadow.appendChild(carrier);',
    '  }',
    '',
    '  const listeners = [];',
    '  let load;',
    '  // A failure inside the analyzer is invisible otherwise: the window would',
    '  // just sit there, so both sync and async errors are shown in its header.',
    '  const report = (error) => {',
    '    const detail = error && error.message ? error.message : String(error);',
    "    note.textContent = 'analyzer error: ' + detail;",
    "    console.error('[nfsu2-blackbox] analyzer:', error);",
    '  };',
    '  const onError = (event) => report(event.error || event.reason || event.message);',
    '  for (const type of [\'error\', \'unhandledrejection\']) {',
    '    window.addEventListener(type, onError);',
    '    listeners.push([window, type, onError]);',
    '  }',
    '  try {',
    '    load = runAnalyzer(shadow, listeners);',
    '  } catch (error) {',
    '    report(error);',
    '    return;',
    '  }',
    '',
    '  session = { element, listeners };',
    '  bindDrag(bar, element);',
    '  bindResize(grip, element);',
    "  document.addEventListener('keydown', onKey);",
    "  note.textContent = 'loading\\u2026';",
    "  load([{ name: name || 'blackbox.csv', text: async () => csv }])",
    '    .then(() => {',
    "      note.textContent = 'loaded';",
    '      for (const type of [\'error\', \'unhandledrejection\']) {',
    '        window.removeEventListener(type, onError);',
    '      }',
    '    })',
    '    .catch((error) => {',
    '      report(error);',
    '    });',
    '}',
    '',
    'window.__nfsu2AnalyzerOpen = open;',
    '',
  ].join('\n');
}

function buildViewBundle() {
  const { css, markup, analyzer, app } = analyzerParts();
  const result = esbuild.buildSync({
    stdin: {
      contents: viewEntry({ css, markup, analyzer, app }),
      resolveDir: ROOT,
      sourcefile: 'analyzer-view.js',
      loader: 'js',
    },
    bundle: true,
    format: 'iife',
    target: ['chrome100'],
    write: false,
    logLevel: 'silent',
  });
  return result.outputFiles[0].text;
}

const VIEW_CLICK = "elements.viewButton.addEventListener('click', openViewer);";
const VIEW_CLICK_PATCH =
  "elements.viewButton.addEventListener('click', () => { if (recorder.csv) window.__nfsu2AnalyzerOpen(recorder.csv, outputFileName()); });";
const VIEW_START = '// --- Blackbox View: analyzer in a Shadow DOM window ------------------------';
const VIEW_END = '// --- end Blackbox View -----------------------------------------------------';

// to-userscript probes for blob: script support by appending a script on every
// page load. nfsu2.xyz sends `script-src 'self'`, so the probe can only fail and
// log a CSP violation in the console; the answer is already known here.
const BLOB_PROBE =
  /waitForDOMEnd\(\)\.then\(\(\) => \{\s*_testBlobCSP\(\)\.then\(\(result\) => \{\s*CAN_USE_BLOB_CSP = result;\s*\}\);\s*\}\);/;
const BLOB_PROBE_PATCH =
  '// Blob URLs are blocked by the site CSP, so the bundled probe is removed\n' +
  '\t// here instead of logging a blocked script on every page load.';

function patch(name, text) {
  let changed = false;

  const missing = SANDBOX_EXCLUDES.filter((pattern) => !text.includes(`// @exclude    ${pattern}`));
  if (missing.length) {
    const at = text.indexOf(MARK);
    if (at === -1) throw new Error(`postbuild: no userscript metadata in ${name}`);
    const meta = missing.map((pattern) => `// @exclude    ${pattern}\n`).join('');
    text = text.slice(0, at) + meta + text.slice(at);
    changed = true;
  }

  if (!text.includes('// @downloadURL')) {
    const at = text.indexOf(MARK);
    if (at === -1) throw new Error(`postbuild: no userscript metadata in ${name}`);
    const url = `${RAW_BASE}/${name}`;
    const meta = `// @downloadURL ${url}\n// @updateURL   ${url}\n`;
    text = text.slice(0, at) + meta + text.slice(at);
    changed = true;
  }

  if (!text.includes('end CSP shim')) {
    const at = text.indexOf(MARK);
    if (at === -1) throw new Error(`postbuild: no userscript metadata in ${name}`);
    const cut = at + MARK.length;
    text = text.slice(0, cut) + '\n' + STYLE_SHIM + text.slice(cut);
    changed = true;
  }

  if (BLOB_PROBE.test(text)) {
    text = text.replace(BLOB_PROBE, BLOB_PROBE_PATCH);
    changed = true;
  }

  if (name.includes('blackbox')) {
    if (!text.includes('__nfsu2AnalyzerOpen')) {
      const bundle = buildViewBundle();
      const at = text.indexOf(MARK);
      const cut = at + MARK.length;
      text = text.slice(0, cut) + '\n' + VIEW_START + '\n' + bundle + '\n' + VIEW_END + '\n' + text.slice(cut);
      changed = true;
    }
    if (text.includes(VIEW_CLICK)) {
      text = text.replace(VIEW_CLICK, VIEW_CLICK_PATCH);
      changed = true;
    } else if (!text.includes(VIEW_CLICK_PATCH)) {
      throw new Error('postbuild: blackbox View click handler changed');
    }
  }

  return { text, changed };
}

function stageFiles() {
  if (!fs.existsSync(STAGE)) {
    throw new Error('build/.staging is missing; run `npm run build`');
  }
  const names = fs.readdirSync(STAGE).filter((name) => name.endsWith('.user.js'));
  if (!names.length) {
    throw new Error('build/.staging holds no .user.js files');
  }
  return names;
}

// Patch everything in memory first. A failing check therefore aborts before a
// single byte is written, and build/ keeps the last known-good userscripts.
function run() {
  syncAnalyzerHtml();
  syncStandaloneAnalyzer();
  const patched = stageFiles().map((name) => {
    const { text } = patch(name, readText(path.join(STAGE, name)));
    return { name, text };
  });

  fs.mkdirSync(OUT, { recursive: true });
  const writes = [];
  for (const { name, text } of patched) {
    const target = path.join(OUT, name);
    // Compare raw bytes: a checkout with CRLF line endings gets rewritten once
    // so the published file is plain LF, then stays identical on every rebuild.
    if (fs.existsSync(target) && fs.readFileSync(target, 'utf8') === text) {
      console.log(`postbuild: unchanged ${name}`);
      continue;
    }
    const temp = path.join(OUT, `.${name}.tmp`);
    fs.writeFileSync(temp, text);
    writes.push({ name, temp, target });
  }

  // Every file is complete on disk before any becomes the published one, and
  // each swap is a rename, so a reader never sees a half-written userscript.
  for (const { name, temp, target } of writes) {
    fs.renameSync(temp, target);
    console.log(`postbuild: wrote ${name}`);
  }

  fs.rmSync(STAGE, { recursive: true, force: true });
}

if (process.argv.includes('--clean')) {
  fs.rmSync(STAGE, { recursive: true, force: true });
} else {
  try {
    run();
  } catch (error) {
    fs.rmSync(STAGE, { recursive: true, force: true });
    console.error(`postbuild: ${String(error instanceof Error ? error.message : error).replace(/^postbuild:\s*/, '')}`);
    console.error('postbuild: build/ left untouched, so the previous userscripts are still published.');
    process.exit(1);
  }
}
