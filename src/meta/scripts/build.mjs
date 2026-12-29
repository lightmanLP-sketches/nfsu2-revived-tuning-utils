// One build stage for every host: extension folders and their release zips,
// published userscripts, in-app widget zips, the standalone analyzer page and the
// landing page. esbuild does all bundling and minification; this file only wires
// targets to outputs.
//
// `build/` is a CI artifact, not a source tree. Nothing under it is committed.
// Locally `npm run build` writes the current tree straight into build/: landing/,
// analyzer/ and <tool>/{script,extension,widget}/. CI builds branch worktrees
// separately and lays their outputs out under the site's paths.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { deflateRawSync } from 'node:zlib';
import { zipSync } from 'fflate';
import { messagesOfFolders } from './messages.mjs';

// A fixed timestamp keeps rebuilds byte-identical.
const ZIP_DATE = new Date(Date.UTC(1980, 0, 1, 0, 0, 0));

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const SRC = path.join(ROOT, 'src');
const RESOURCES = path.join(ROOT, 'resources', 'blackbox');
const PROJECT = JSON.parse(fs.readFileSync(path.join(ROOT, 'project.json'), 'utf8'));
const AUTHOR_NAMES = PROJECT.authors.map((author) => author.name);
const CREDITS = AUTHOR_NAMES.length <= 2
  ? AUTHOR_NAMES.join(' & ')
  : `${AUTHOR_NAMES.slice(0, -1).join(', ')} & ${AUTHOR_NAMES[AUTHOR_NAMES.length - 1]}`;
const NEXT = path.join(ROOT, 'build.next');
const REPO_URL = PROJECT.repository;
// The icon travels inside the userscript metadata so managers show it without
// depending on a release asset or the site being reachable.
const USERSCRIPT_ICON = 'data:image/png;base64,' +
  fs.readFileSync(path.join(RESOURCES, 'icons', '128.png')).toString('base64');

// Published userscripts, extension zips and widget bundles are assets of a
// rolling release, not files in the repo. The checkout's project metadata picks
// the release and the landing page's link to the other site.
const RELEASE = PROJECT.release;
const CHANNEL = PROJECT.channel;
const OUT = path.join(ROOT, 'build');

// Preview channel builds show their git commit in the settings credit line;
// stable builds keep the plain version.
function readBuildCommit() {
  if (RELEASE.latest) return '';
  try {
    return execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch (_) {
    return '';
  }
}
const BUILD_COMMIT = readBuildCommit();
const RELEASE_BASE = RELEASE.latest
  ? `${REPO_URL}/releases/latest/download`
  : `${REPO_URL}/releases/download/${RELEASE.tag}`;

// The site hosts widgets in iframes of widget-sandbox.html, which matches
// `*://nfsu2.xyz/*`; userscripts must not be injected there (the sandbox locks
// down the DOM prototypes and reports the resulting error as a widget crash).
const SANDBOX_EXCLUDES = [
  '*://nfsu2.xyz/widget-sandbox.html*',
  '*://*.nfsu2.xyz/widget-sandbox.html*',
];

// Userscript storage is IndexedDB; GM_* is read only by the one-time settings
// migration. Keep the sandbox explicit so every manager uses the page window
// path for Save.
const GRANTS = [
  'unsafeWindow',
  'GM_setValue',
  'GM_getValue',
  'GM_deleteValue',
];

const PROFILE_BUILD = process.argv.includes('--profile');
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_TOTAL_BYTES = 8 * 1024 * 1024;
const ID_PATTERN = /^[a-z0-9][a-z0-9._-]{1,63}$/;
const BANNED = new Set([
  '.exe', '.dll', '.bin', '.bun', '.lzc', '.viv', '.mus', '.asf',
  '.vp6', '.abk', '.gin', '.csi', '.mpf', '.aud', '.lzw', '.wasm',
]);

const TOOLS = [
  {
    dir: 'blackbox',
    userScript: 'nfsu2-blackbox.user.js',
    namespace: 'nfsu2-blackbox',
    analyzer: true,
    shared: true,
    splitWidget: true,
  },
  {
    dir: 'live',
    source: 'live',
    userScript: 'nfsu2-live-telemetry.user.js',
    namespace: 'nfsu2-live-telemetry',
    analyzer: false,
    listed: true,
    shared: true,
    widgetVariants: true,
  },
];


function readText(file) {
  return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
}

function writeText(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

function src(...parts) {
  return path.join(SRC, ...parts);
}

function packageSrc(name, ...parts) {
  return path.join(SRC, name, ...parts);
}

function toolPackage(tool) {
  return path.join(SRC, tool.source || tool.dir);
}

// Every tool builds to its existing build/<dir> paths.
function toolSrc(tool, ...parts) {
  return path.join(toolPackage(tool), ...parts);
}

// Blackbox and live telemetry share the page stylesheet.
function panelCss(tool) {
  return readText(tool.shared ? packageSrc('common', 'ui', 'panel.css') : toolSrc(tool, 'ui', 'panel.css'));
}

// Build output paths are printed as /-separated paths, so the log reads the same
// on every platform.
function rel(file) {
  return path.relative(NEXT, file).split(path.sep).join('/');
}

// esbuild's text loader keeps the source file's line endings; normalize CSS
// reads to LF like every other source read so outputs are platform-independent.
const cssTextLfPlugin = {
  name: 'css-text-lf',
  setup(build) {
    build.onLoad({ filter: /\.css$/ }, (args) => ({
      contents: readText(args.path),
      loader: 'text',
    }));
  },
};

/** Build-time flags the sources read as bare names; one left in an output stops the tool on its first line. */
const BUILD_FLAGS = ['__PROFILE__', '__TARGET__', '__LIVE_FULL__', '__LIVE_PARTS__', '__BUILD_COMMIT__'];

function assertBuildFlagsReplaced(outputFiles) {
  for (const file of outputFiles) {
    const left = BUILD_FLAGS.filter((flag) => new RegExp(`(?<!typeof )\\b${flag}\\b`).test(file.text));
    if (left.length) throw new Error(`${path.basename(file.path)}: build flag not replaced: ${left.join(', ')}`);
  }
}

async function bundleOutputs({ define, packed = ALL_PACKED, ...options }) {
  const result = await esbuild.build({
    bundle: true,
    format: 'iife',
    target: ['chrome100', 'firefox115', 'safari16'],
    minify: true,
    write: false,
    logLevel: 'silent',
    legalComments: 'none',
    ...options,
    define: { __PROFILE__: PROFILE_BUILD ? 'true' : 'false', __BUILD_COMMIT__: JSON.stringify(BUILD_COMMIT), ...define },
    plugins: [...(options.plugins || []), localesPlugin(packed), cssTextLfPlugin],
    loader: { '.woff2': 'binary', ...(options.loader || {}) },
  });
  assertBuildFlagsReplaced(result.outputFiles);
  return result.outputFiles;
}

async function bundleText(options) {
  const outputs = await bundleOutputs(options);
  return outputs[0].text;
}

// --- languages ---------------------------------------------------------------
// src/locales has one file per language: the English message and its translation. Extensions
// and pages get them as files; what is a single file itself carries them packed.
const LOCALES = Object.fromEntries(fs.readdirSync(src('locales')).filter((name) => name.endsWith('.json')).sort()
  .map((name) => [name.replace(/\.json$/, ''), JSON.parse(readText(src('locales', name)))]));
const pack = (list) => deflateRawSync(Buffer.from(JSON.stringify(list)), { level: 9 }).toString('base64');

/** Every language, or only the messages of one part of the tools. */
function packedLocales(isWanted = () => true) {
  const english = [...new Set(Object.values(LOCALES).flatMap((locale) => Object.keys(locale)))].filter(isWanted);
  return Object.fromEntries([
    ['messages', pack(english)],
    ...Object.entries(LOCALES).map(([code, locale]) => [code, pack(english.map((message) => locale[message] || 0))]),
  ]);
}
const ALL_PACKED = packedLocales();
const liveMessages = messagesOfFolders(ROOT, ['live', 'delta']);
const LIVE_PACKED = packedLocales((message) => liveMessages.has(message));

function localesPlugin(packed) {
  return {
    name: 'locales',
    setup(build) {
      build.onResolve({ filter: /^virtual:locales$/ }, () => ({ path: 'locales', namespace: 'locales' }));
      build.onLoad({ filter: /.*/, namespace: 'locales' }, () => ({ contents: `export default ${JSON.stringify(packed)};`, loader: 'js' }));
    },
  };
}

function writeLocaleFiles(dir) {
  for (const [code, locale] of Object.entries(LOCALES)) writeText(path.join(dir, 'locales', `${code}.json`), JSON.stringify(locale));
}

// --- analyzer assets -------------------------------------------------------

const shell = readText(packageSrc('analyzer', 'index.html'));
// The typeface travels in the page: the analyzer is also a single file, and its pictures and
// PDFs are drawn with it. A shadow root ignores these rules; hosts that draw the analyzer in
// the game's page load the fonts themselves (src/common/ui/FontLoader.ts).
const fontFace = (weight, range) => {
  const file = path.join(RESOURCES, 'fonts', `saira-semi-condensed-latin-${weight}-normal.woff2`);
  const data = fs.readFileSync(file).toString('base64');
  return `@font-face{font-family:BBX;font-weight:${range};font-display:swap;src:url(data:font/woff2;base64,${data}) format('woff2')}\n`;
};
const analyzerStyles = readText(packageSrc('analyzer', 'app.css'));
const analyzerCss = fontFace('500', '100 650') + fontFace('800', '651 900') + analyzerStyles;
const bodyMatch = shell.match(/<body>([\s\S]*?)<script src="app\.js" defer><\/script>/);
if (!bodyMatch) throw new Error('src/analyzer/index.html: expected <body> … <script src="app.js">');
const analyzerMarkup = bodyMatch[1].trim();

const shadowCss =
  analyzerStyles.replace(/:root/g, ':host') +
  '\n:host{display:block;height:100%;overflow:auto;box-sizing:border-box}\n';

async function buildAnalyzer(target) {
  return bundleText({
    entryPoints: [packageSrc('analyzer', target === 'extension' ? 'extension.ts' : 'standalone.ts')],
    target: ['chrome100'],
    define: { __TARGET__: JSON.stringify(target) },
  });
}

function assertEmbeddable(text, name) {
  if (/<\/script/i.test(text)) {
    throw new Error(`${name} contains a literal </script> and cannot be embedded in a report`);
  }
}

// Virtual module for hosts that render the analyzer themselves. ANALYZER_APP is
// the minified standalone bundle the report carries; the host runs the
// imported createAnalyzer directly.
function analyzerAssetsPlugin(appText, css) {
  return {
    name: 'analyzer-assets',
    setup(build) {
      build.onResolve({ filter: /^virtual:analyzer-assets$/ }, () => ({
        path: 'analyzer-assets',
        namespace: 'analyzer',
      }));
      build.onLoad({ filter: /.*/, namespace: 'analyzer' }, () => ({
        contents:
          `export const ANALYZER_CSS = ${JSON.stringify(css)};\n` +
          `export const ANALYZER_REPORT_CSS = ${JSON.stringify(analyzerCss)};\n` +
          `export const ANALYZER_MARKUP = ${JSON.stringify(analyzerMarkup)};\n` +
          `export const ANALYZER_APP = ${JSON.stringify(appText)};\n`,
        loader: 'js',
      }));
    },
  };
}

function analyzerPage(appText, { inline }) {
  if (!shell.includes('<link rel="stylesheet" href="app.css">')) {
    throw new Error('src/analyzer/index.html: missing the app.css link');
  }
  const run = inline
    ? `<script>\n${appText}</script>`
    : '<script src="analyzer.js" defer></script>';
  // Replace with a function, never with a string: `$&`, `$'`, "$`" and `$$` are
  // special in a replacement string, and the minified bundle is full of `$&&`. A
  // string replacement spliced the matched text into the middle of the script and
  // dumped most of the bundle into the page as HTML.
  const page = shell
    .replace('<link rel="stylesheet" href="app.css">', () => `<style id="css">\n${analyzerCss}</style>`)
    .replace(
      '<script src="app.js" defer></script>',
      () => `<script id="app" type="text/plain">\n${appText}</script>\n${inline ? `<script id="locales" type="application/json">${JSON.stringify(ALL_PACKED)}</script>\n` : ''}${run}`
    );

  // the payload has to reach the page byte for byte
  const open = '<script id="app" type="text/plain">\n';
  const from = page.indexOf(open);
  const to = page.indexOf('</script>\n' + (inline ? '<script id="locales"' : run), from);
  const island = from < 0 || to < 0 ? null : page.slice(from + open.length, to);
  if (island !== appText) {
    throw new Error('analyzer page: the embedded bundle was altered by the template');
  }
  return page;
}

// --- metadata --------------------------------------------------------------

function userScriptHeader(tool, manifest, version, url) {
  const grants = GRANTS.map((grant) => `// @grant       ${grant}\n`).join('');
  const excludes = SANDBOX_EXCLUDES.map((pattern) => `// @exclude    ${pattern}\n`).join('');
  const matches = manifest.matches
    .map((pattern) => `// @match       ${pattern}\n`)
    .join('');
  return `// ==UserScript==
// @name        ${manifest.name}
// @version     ${version}
// @description ${manifest.description}
// @namespace   ${tool.namespace}
// @author      ${CREDITS}
// @icon        ${USERSCRIPT_ICON}
${matches}${grants}// @sandbox     raw
// @run-at      document-idle
${excludes}// @downloadURL ${url}
// @updateURL   ${url}
// ==/UserScript==
/* eslint-disable */
`;
}

function extensionManifest(manifest, resources) {
  const out = {
    manifest_version: 3,
    name: manifest.name,
    version: manifest.version,
    description: manifest.description,
    author: CREDITS,
    // fixed identity (public half of a key): same extension and saved data
    // whichever folder it is loaded from
    ...(manifest.key ? { key: manifest.key } : {}),
    // Firefox add-on identity, minimum version and data-collection declaration.
    ...(manifest.browser_specific_settings ? { browser_specific_settings: manifest.browser_specific_settings } : {}),
    ...(manifest.permissions ? { permissions: manifest.permissions } : {}),
    ...(manifest.icons ? { icons: manifest.icons } : {}),
    content_scripts: [
      {
        matches: manifest.matches,
        js: ['content.js'],
        css: ['app.css'],
        run_at: 'document_idle',
      },
    ],
  };
  if (resources.length) {
    out.web_accessible_resources = [
      { resources, matches: manifest.matches },
    ];
  }
  return out;
}

function widgetManifest(source, manifest) {
  const out = {
    manifestVersion: 1,
    id: source.id,
    name: source.name || manifest.name,
    version: manifest.version,
    author: CREDITS,
    description: source.description || manifest.description,
    games: ['ug2'],
    layer: source.layer,
    entry: 'index.html',
    feeds: source.feeds,
    rateHz: source.rateHz,
  };
  if (source.capabilities && source.capabilities.length) out.capabilities = source.capabilities;
  if (source.settings) out.settings = source.settings;
  if (source.hotkeys) out.hotkeys = source.hotkeys;
  if (source.showWhenHudHidden) out.showWhenHudHidden = true;

  if (!ID_PATTERN.test(out.id)) throw new Error(`invalid widget id "${out.id}"`);
  if (out.name.length > 64) throw new Error(`${out.name}: name over 64 chars`);
  if (out.description.length > 160) {
    throw new Error(`${out.name}: description over 160 chars`);
  }
  return out;
}

// --- Pages landing page ----------------------------------------------------

function escapeHtml(text) {
  return text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
}

function escapeAttr(text) {
  return escapeHtml(text).replace(/"/g, '&quot;');
}

// One download button on the landing page, with the version beside it.
function button(href, text, version) {
  return (
    `<a class="btn" href="${escapeAttr(href)}">${escapeHtml(text)}</a>` +
    `<span class="ver">Version ${escapeHtml(version)}</span>`
  );
}

// The landing page lives in src/landing/index.html, its stylesheet in
// src/landing/landing.css and its pictures in resources/landing/img; the build fills the
// version, hero and download buttons, and emits them together in build/landing/
// (with the fonts and the icon). It links releases for installs, never local files.
// Tools marked `listed: false` are built but not offered here.
function landingPage(entries) {
  const shell = readText(src('landing', 'index.html'));
  if (!shell.includes('<link rel="stylesheet" href="landing.css">')) {
    throw new Error('src/landing/index.html: missing the landing.css link');
  }
  const shown = entries.filter((e) => e.listed !== false);
  const main = shown.find((e) => e.dir === 'blackbox') || shown[0];
  const short = (v) => String(v).split('.').slice(0, 2).join('.');
  // with one tool the buttons need no name; with more, each says which tool it is
  const named = (e, text) => (shown.length > 1 ? `${text}: ${e.name}` : text);

  const slots = {
    version: main ? [`${escapeHtml(main.name.replace(/^NFSU2\s+/i, ''))} ${escapeHtml(short(main.version))} ${escapeHtml(CHANNEL.name)}`] : [],
    hero: main ? [`<a class="btn" href="#get">Get it</a>`] : [],
    'user_manual-nav': main ? [`<a href="user_manual/BLACKBOX-${escapeAttr(main.version)}-feature-documentation.html">User manual</a>`] : [],
    channel: [`<a class="channel" href="${escapeAttr(CHANNEL.switch.href)}">${escapeHtml(CHANNEL.switch.label)}</a>`],
    credits: [escapeHtml(CREDITS)],
    // the page has every language; the PDF is the English one, for printing
    user_manual: main ? [
      `<a class="btn ghost" href="user_manual/BLACKBOX-${escapeAttr(main.version)}-feature-documentation.html">Read the manual</a>`,
      `<a class="btn ghost" href="user_manual/BLACKBOX-${escapeAttr(main.version)}-feature-documentation.pdf">Manual as a PDF (English)</a>`,
    ] : [],
    extensions: shown.map((e) => button(`${RELEASE_BASE}/${e.extension}`, named(e, 'Download the zip'), e.version)),
    userscripts: shown.map((e) => button(`${RELEASE_BASE}/${e.userScript}`, named(e, 'Install the userscript'), e.version)),
    widgets: shown.flatMap((e) => (e.widgets || []).map((w) =>
      button(`${RELEASE_BASE}/${w.id}.zip`, `Download: ${w.name}`, w.version))),
  };

  const pageWithCredits = Object.entries(slots).reduce((page, [name, rows]) => {
    const marker = `<!-- build:${name} -->`;
    if (!page.includes(marker)) throw new Error(`src/landing/index.html: missing ${marker}`);
    // Replace with a function: the manifest text may contain `$` sequences.
    return page.replace(marker, () => rows.join('\n      '));
  }, shell);
  return pageWithCredits.replaceAll('{{repository}}', () => escapeAttr(PROJECT.repository));
}

// The landing page's pictures, its two fonts (the same Saira Semi Condensed as the
// panel) and the icon, copied into build/landing/ next to its html and css.
function copyFile(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

function landingFiles() {
  const base = path.join(NEXT, 'landing');
  const img = path.join(ROOT, 'resources', 'landing', 'img');
  for (const name of fs.readdirSync(img)) copyFile(path.join(img, name), path.join(base, 'img', name));
  for (const weight of ['500', '800']) {
    const name = `saira-semi-condensed-latin-${weight}-normal.woff2`;
    copyFile(path.join(RESOURCES, 'fonts', name), path.join(base, 'fonts', name));
  }
  copyFile(path.join(RESOURCES, 'fonts', 'LICENSE.txt'), path.join(base, 'fonts', 'LICENSE.txt'));
  copyFile(path.join(RESOURCES, 'icons', '128.png'), path.join(base, 'img', 'icon.png'));
}

// --- Converter page --------------------------------------------------------

async function buildConverterJs() {
  return bundleText({
    entryPoints: [packageSrc('converter', 'converter.ts')],
  });
}

async function minifyCss(file) {
  const result = await esbuild.transform(readText(file), {
    loader: 'css',
    minify: true,
    legalComments: 'none',
  });
  return result.code;
}

function zipEntry(data, level) {
  return [
    new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
    { level, mtime: ZIP_DATE },
  ];
}

function writeZip(target, entries) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, zipSync(entries));
  return target;
}

// Release asset name for the packed extension folder. A download has to unzip
// into the folder Chrome loads unpacked, so the archive keeps the files at its
// root and the name only says which tool it belongs to.
function extensionAsset(tool) {
  return tool.userScript.replace(/\.user\.js$/, '') + '-extension.zip';
}

// Sorted, deflated entries with a fixed timestamp, so a rebuild is
// byte-identical.
function zipDirectory(dir, target) {
  const entries = {};
  const walk = (current) => {
    const items = fs
      .readdirSync(current, { withFileTypes: true })
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const item of items) {
      const full = path.join(current, item.name);
      if (full === target) continue;
      if (item.isDirectory()) {
        walk(full);
        continue;
      }
      const name = path.relative(dir, full).split(path.sep).join('/');
      entries[name] = zipEntry(fs.readFileSync(full), 9);
    }
  };
  walk(dir);
  return writeZip(target, entries);
}

// --- host builds -----------------------------------------------------------

async function buildExtension(tool, manifest, appBundle) {
  const dir = path.join(NEXT, tool.dir, 'extension');
  const content = await bundleText({
    entryPoints: [toolSrc(tool, 'targets', 'extension', 'index.ts')],
    define: { __TARGET__: JSON.stringify('extension') },
  });
  writeText(path.join(dir, 'content.js'), content);
  writeText(path.join(dir, 'app.css'), panelCss(tool));

  const resources = [...(tool.analyzer ? ['analyzer.html', 'analyzer.js'] : []), 'locales/*.json'];
  writeLocaleFiles(dir);
  if (tool.shared) {
    const fontDir = path.join(RESOURCES, 'fonts');
    const iconDir = path.join(RESOURCES, 'icons');
    if (fs.existsSync(fontDir)) resources.push('fonts/*.woff2');
    for (const [from, name] of [[fontDir, 'fonts'], [iconDir, 'icons']]) {
      if (!fs.existsSync(from)) continue;
      fs.mkdirSync(path.join(dir, name), { recursive: true });
      for (const file of fs.readdirSync(from)) {
        fs.copyFileSync(path.join(from, file), path.join(dir, name, file));
      }
    }
  }
  writeText(
    path.join(dir, 'manifest.json'),
    JSON.stringify(extensionManifest(manifest, resources), null, 2) + '\n'
  );

  if (tool.analyzer) {
    writeText(path.join(dir, 'analyzer.js'), appBundle);
    writeText(path.join(dir, 'analyzer.html'), analyzerPage(appBundle, { inline: false }));
  }

  // The same folder is published as a release asset: CI never commits it, so
  // this zip is how someone installs the extension without a local build.
  return zipDirectory(dir, path.join(dir, extensionAsset(tool)));
}

// Every tool keeps its own outputs: build/<tool>/script/<name>.user.js sits next
// to build/<tool>/extension/ and build/<tool>/widget/.
function publishedRel(tool) {
  return path.join(tool.dir, 'script', tool.userScript);
}

async function buildUserScript(tool, manifest, appBundle) {
  const plugins = tool.analyzer
    ? [analyzerAssetsPlugin(appBundle, shadowCss)]
    : [];
  const code = await bundleText({
    entryPoints: [toolSrc(tool, 'targets', 'script', 'index.ts')],
    target: ['chrome100'],
    loader: { '.css': 'text' },
    plugins,
    define: { __TARGET__: JSON.stringify('userscript') },
  });
  const url = `${RELEASE_BASE}/${tool.userScript}`;
  const current = path.join(NEXT, publishedRel(tool));
  const banner = PROFILE_BUILD ? '// PROFILE BUILD: the in-page profiler is enabled automatically.\n' : '';
  writeText(current, userScriptHeader(tool, manifest, manifest.version, url) + banner + code);
  return current;
}

async function buildWidget(tool, manifest, appBundle, spec = {}) {
  const widgetDir = toolSrc(tool, 'targets', 'widget');
  const source = spec.source || JSON.parse(readText(path.join(widgetDir, 'widget.json')));
  const plugins = tool.analyzer
    ? [analyzerAssetsPlugin(appBundle, analyzerCss)]
    : [];
  const entry = spec.entry || path.join(widgetDir, 'index.ts');
  let appFiles;
  if (tool.splitWidget) {
    const outputs = await bundleOutputs({
      entryPoints: [entry],
      plugins,
      define: { __TARGET__: JSON.stringify('widget'), ...(spec.define || {}) },
      format: 'esm',
      splitting: true,
      outdir: path.join(NEXT, tool.dir, 'widget'),
      entryNames: 'app',
      chunkNames: 'chunk-[hash]',
    });
    appFiles = outputs.map((file) => ({
      name: path.basename(file.path),
      data: Buffer.from(file.text),
    }));
  } else {
    const app = await bundleText({
      entryPoints: [entry],
      plugins,
      packed: LIVE_PACKED,
      define: { __TARGET__: JSON.stringify('widget'), ...(spec.define || {}) },
    });
    appFiles = [{ name: 'app.js', data: Buffer.from(app) }];
  }

  const merged = widgetManifest(source, manifest);
  const page = readText(path.join(widgetDir, 'page.html')).replace(
    /<title>.*?<\/title>/,
    () => `<title>${manifest.name}</title>`
  );
  const css =
    panelCss(tool) +
    '\n' +
    readText(path.join(widgetDir, 'page.css'));

  const files = [
    { name: 'widget.json', data: Buffer.from(JSON.stringify(merged, null, 2) + '\n') },
    { name: 'index.html', data: Buffer.from(page) },
    ...appFiles,
    { name: 'app.css', data: Buffer.from(css) },
  ];
  if (!files.some((file) => file.name === merged.entry)) {
    throw new Error(`${merged.name}: entry ${merged.entry} is not in the bundle`);
  }

  let total = 0;
  for (const file of files) {
    total += file.data.length;
    if (file.data.length > MAX_FILE_BYTES) {
      throw new Error(`${merged.name}/${file.name} is over the 4 MB file limit`);
    }
    if (BANNED.has(path.extname(file.name).toLowerCase())) {
      throw new Error(`${merged.name}/${file.name} is a banned extension`);
    }
  }
  if (total > MAX_TOTAL_BYTES) {
    throw new Error(`${merged.name} is ${total} bytes, over the 8 MB bundle limit`);
  }

  const target = path.join(NEXT, tool.dir, 'widget', `${merged.id}.zip`);
  // Store-only entries with a fixed time, so a rebuild is byte-identical.
  const entries = {};
  for (const { name, data } of files) entries[name] = zipEntry(data, 0);
  writeZip(target, entries);
  return { manifest: merged, target, total };
}


const LIVE_THEMES = ['ug', 'map', 'min', 'retro', 'digi', 'claude'];

function liveWidgetSpecs(widgetDir) {
  const catalog = JSON.parse(readText(path.join(widgetDir, 'widgets.json')));
  const parts = catalog.parts;
  const base = {
    layer: catalog.layer,
    feeds: catalog.feeds,
    rateHz: catalog.rateHz,
    capabilities: catalog.capabilities || [],
  };
  const themeSetting = {
    key: 'theme', label: 'Theme', type: 'select', group: 'Look',
    options: LIVE_THEMES.map((value) => ({ value, label: value.toUpperCase() })),
    default: 'ug',
  };
  const lookSettings = [
    themeSetting,
    { key: 'bare', label: 'Values only', type: 'bool', default: false, group: 'Look' },
    {
      key: 'outline', label: 'Text edge', type: 'select', default: 'normal', group: 'Look',
      options: [
        { value: 'off', label: 'Off' },
        { value: 'normal', label: 'Normal' },
        { value: 'strong', label: 'Strong' },
      ],
    },
    { key: 'plate', label: 'Backing (dark background)', type: 'number', min: 0, max: 0.85, step: 0.05, default: 0.15, group: 'Look' },
    {
      key: 'force_english', label: 'Force English', type: 'bool', default: false, group: 'Language',
      help: 'Ignore the site language and keep this widget in English.',
    },
  ];
  const rpmZoneSettings = [
    {
      key: 'rpm_complementary', label: 'Complementary zone to (0 = off)', type: 'number', min: 0, max: 13000,
      step: 100, unit: 'rpm', display: 'input', default: 0, group: 'RPM zones',
      help: 'First zone on the dial, from 0 to this RPM, drawn light blue. 0 turns it off.',
    },
    {
      key: 'rpm_yellow', label: 'Yellow zone from (0 = auto)', type: 'number', min: 0, max: 13000,
      step: 100, unit: 'rpm', display: 'input', default: 0, group: 'RPM zones',
      help: '0 = automatic: yellow starts at the car\'s power band.',
    },
    {
      key: 'rpm_red', label: 'Red zone from (0 = auto)', type: 'number', min: 0, max: 13000,
      step: 100, unit: 'rpm', display: 'input', default: 0, group: 'RPM zones',
      help: '0 = automatic: red starts at the car\'s shift point.',
    },
  ];
  const cueSettings = [
    { key: 'cue_lead', label: 'Corner guide lead', type: 'number', min: 1, max: 6, step: 1, unit: 's', default: 3, group: 'Corner guide' },
    { key: 'cue_lift', label: 'Show LIFT cues', type: 'bool', default: true, group: 'Corner guide' },
    { key: 'cue_throttle', label: 'Show THROTTLE/NOS cues', type: 'bool', default: true, group: 'Corner guide' },
  ];
  const enabledSetting = {
    key: 'delta_enabled', label: 'Enable delta times', type: 'bool', default: true, group: 'Delta',
    help: 'Off stops all delta timing and recording: races, free roam, sector flashes and the braking point.',
  };
  const deltaSetting = {
    key: 'delta_target', label: 'Race against', type: 'select', group: 'Delta',
    options: [
      { value: 'best', label: 'Best lap' },
      { value: 'newest', label: 'Newest lap' },
      { value: 'ideal', label: 'Ideal lap' },
    ],
    default: 'best',
  };
  const roamSetting = {
    key: 'delta_roam', label: 'Delta in free roam too', type: 'bool', default: true, group: 'Delta',
    help: 'Times the cities\' streets from gate to gate. For this session only.',
  };
  const roamLapsSetting = {
    key: 'delta_roam_laps', label: 'Laps and canyons in free roam', type: 'bool', default: true, group: 'Delta',
    help: 'A loop driven back to where it began is a lap; a canyon is timed from end to end. For this session only.',
  };
  const specs = [];
  const fullParts = parts.map((p) => p.id);
  const fullSettings = [
    ...lookSettings,
    ...parts.map((p) => ({
      key: 'show_' + p.id, label: p.name, type: 'bool', group: 'Show',
      default: (catalog.defaultShow || []).includes(p.id),
    })),
    ...parts.filter((p) => p.styles && p.styles.length).map((p) => ({
      key: 'style_' + p.id, label: p.short + ' look', type: 'select', group: 'Looks',
      options: p.styles.map(([value, label]) => ({ value, label })),
      default: p.styles[0][0],
    })),
    ...rpmZoneSettings,
    ...cueSettings,
    enabledSetting,
    deltaSetting,
    roamSetting, roamLapsSetting,
  ];
  specs.push({
    source: Object.assign({}, base, {
      id: catalog.id,
      name: catalog.name,
      description: 'Live car telemetry from nfsu2.xyz as an in-app widget.',
      settings: fullSettings,
    }),
    define: {
      __LIVE_FULL__: JSON.stringify(true),
      __LIVE_PARTS__: JSON.stringify(fullParts),
    },
  });
  for (const part of parts) {
    const settings = [...lookSettings];
    if (part.styles && part.styles.length) {
      settings.push({
        key: 'style', label: 'Look', type: 'select', group: 'Look',
        options: part.styles.map(([value, label]) => ({ value, label })),
        default: part.styles[0][0],
      });
    }
    if (part.id === 'dial' || part.id === 'rpm' || part.id === 'speed') settings.push(...rpmZoneSettings);
    if (part.id === 'cue') settings.push(...cueSettings);
    if (part.id === 'delta') settings.push(enabledSetting, deltaSetting, roamSetting, roamLapsSetting);
    specs.push({
      source: Object.assign({}, base, {
        id: 'lightmanlp.nfsu2-live-' + part.id,
        name: 'NFSU2 Live: ' + part.short,
        description: 'Live ' + part.name + ' from nfsu2.xyz as an in-app widget.',
        settings,
      }),
      define: {
        __LIVE_FULL__: JSON.stringify(false),
        __LIVE_PARTS__: JSON.stringify([part.id]),
      },
    });
  }
  return specs;
}

async function run() {
  fs.rmSync(NEXT, { recursive: true, force: true });
  fs.mkdirSync(NEXT, { recursive: true });

  // The source is formatted for reading; minification belongs to the build, so
  // every output (the report payload included) carries the minified bundle.
  const appBundle = await buildAnalyzer('standalone');
  assertEmbeddable(appBundle, 'the analyzer bundle');
  const extensionAppBundle = await buildAnalyzer('extension');
  assertEmbeddable(extensionAppBundle, 'the extension analyzer bundle');

  writeText(path.join(NEXT, 'analyzer', 'index.html'), analyzerPage(appBundle, { inline: true }));

  const entries = [];
  for (const tool of TOOLS) {
    const manifest = JSON.parse(readText(path.join(toolPackage(tool), 'manifest.json')));
    const packageInfo = JSON.parse(readText(path.join(toolPackage(tool), 'package.json')));
    manifest.version = packageInfo.version;
    manifest.author = CREDITS;
    const extensionZip = await buildExtension(tool, manifest, extensionAppBundle);
    const userScript = await buildUserScript(tool, manifest, appBundle);
    const widgets = [];
    if (tool.widgetVariants) {
      const widgetDir = toolSrc(tool, 'targets', 'widget');
      for (const spec of liveWidgetSpecs(widgetDir)) {
        widgets.push(await buildWidget(tool, manifest, appBundle, spec));
      }
    } else if (tool.widget !== false) {
      widgets.push(await buildWidget(tool, manifest, appBundle));
    }
    // Live ships as two downloads on the landing page: the full widget and one
    // pack with every individual widget. The individual zips stay release assets
    // for direct links and for the pack itself.
    let downloads = widgets.map((w) => ({ id: w.manifest.id, name: w.manifest.name, version: w.manifest.version }));
    let packTarget = null;
    if (tool.widgetVariants && widgets.length > 1) {
      const full = widgets[0];
      const individual = widgets.slice(1);
      const packId = full.manifest.id.replace(/-telemetry$/, '-widgets');
      if (packId === full.manifest.id) throw new Error('live widget id must end in -telemetry');
      packTarget = path.join(NEXT, tool.dir, 'widget', `${packId}.zip`);
      const packed = {};
      for (const w of individual) {
        if (!fs.existsSync(w.target)) throw new Error(`missing live widget bundle ${w.target}`);
        packed[`${w.manifest.id}.zip`] = zipEntry(fs.readFileSync(w.target), 0);
      }
      fs.writeFileSync(packTarget, zipSync(packed));
      downloads = [
        { id: full.manifest.id, name: full.manifest.name, version: manifest.version },
        { id: packId, name: manifest.name + ': individual widgets (pack)', version: manifest.version },
      ];
    }
    entries.push({
      dir: tool.dir,
      name: manifest.name,
      version: manifest.version,
      listed: tool.listed,
      userScript: tool.userScript,
      extension: extensionAsset(tool),
      widgets: downloads,
    });
    console.log(
      `${rel(userScript)} (${manifest.version}), ` +
        `${rel(extensionZip)}` +
        widgets.map((w) => `, ${rel(w.target)} (${(w.total / 1024).toFixed(1)} kB)`).join('') +
        (packTarget ? `, ${rel(packTarget)} (${(fs.statSync(packTarget).size / 1024).toFixed(1)} kB)` : '')
    );
  }
  writeText(path.join(NEXT, 'landing', 'index.html'), landingPage(entries));
  writeText(path.join(NEXT, 'landing', 'landing.css'), await minifyCss(src('landing', 'landing.css')));
  landingFiles();

  writeText(path.join(NEXT, 'converter', 'index.html'), readText(packageSrc('converter', 'index.html')));
  writeText(path.join(NEXT, 'converter', 'converter.css'), await minifyCss(packageSrc('converter', 'converter.css')));
  writeText(path.join(NEXT, 'converter', 'converter.js'), await buildConverterJs());
  writeText(path.join(NEXT, 'landing', 'landing.js'), await bundleText({ entryPoints: [packageSrc('landing', 'landing.ts')] }));
  for (const page of ['landing', 'converter']) writeLocaleFiles(path.join(NEXT, page));

  fs.rmSync(OUT, { recursive: true, force: true });
  fs.renameSync(NEXT, OUT);
  console.log('build: done');
}

try {
  await run();
} catch (error) {
  fs.rmSync(NEXT, { recursive: true, force: true });
  console.error(`build: ${error instanceof Error ? error.message : error}`);
  console.error('build: build/ left untouched.');
  process.exit(1);
}
