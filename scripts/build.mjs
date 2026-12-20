// One build stage for every host: extension folders and their release zips, the
// two legacy userscript stubs, the published userscripts, the in-app widget zips,
// the standalone analyzer page and the Pages landing page. esbuild does all bundling and
// minification; this file only wires targets to outputs.
//
// `build/` is a CI artifact, not a source tree. The only files committed from it
// are the two legacy stubs (`build/nfsu2-*.user.js`): their raw URL is what older
// installs still check, so they have to stay put and keep steering those installs
// at the release assets.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { zipSync } from 'fflate';

// A fixed timestamp keeps rebuilds byte-identical.
const ZIP_DATE = new Date(Date.UTC(1980, 0, 1, 0, 0, 0));

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const RESOURCES = path.join(ROOT, 'resources', 'blackbox');
const OUT = path.join(ROOT, 'build');
const NEXT = path.join(ROOT, 'build.next');
const REPO = 'lightmanLP-sketches/nfsu2-revived-tuning-utils';
const REPO_URL = `https://github.com/${REPO}`;
const PAGES_URL = 'https://lightmanlp-sketches.github.io/nfsu2-revived-tuning-utils';

// The published userscripts are assets of a rolling release, not files in the
// repo. `latest/download` always follows the newest release, so the update URLs
// stay valid without pinning a version in the built header.
// Stable installs point at GitHub's rolling `latest` release; experimental
// builds are served from the Pages site under /experimental, so they must not
// overwrite or auto-update from the stable release.
const EXPERIMENTAL = process.argv.includes('--experimental');
const EXTENSION_BASE = EXPERIMENTAL
  ? `${PAGES_URL}/experimental/extensions`
  : `${REPO_URL}/releases/latest/download`;
const USERSCRIPT_BASE = EXPERIMENTAL
  ? `${PAGES_URL}/experimental/scripts`
  : `${REPO_URL}/releases/latest/download`;

// Written by the build, committed to the repo, never fetched from the artifacts.
const CHECK = process.argv.includes('--check');

// The site hosts widgets in iframes of widget-sandbox.html, which matches
// `*://nfsu2.xyz/*`; userscripts must not be injected there (the sandbox locks
// down the DOM prototypes and reports the resulting error as a widget crash).
const SANDBOX_EXCLUDES = [
  '*://nfsu2.xyz/widget-sandbox.html*',
  '*://*.nfsu2.xyz/widget-sandbox.html*',
];

// Grants are kept identical to the previous to-userscript build. Dropping them
// changes the sandbox mode some managers use, which is not part of this refactor.
const GRANTS = [
  'GM_setValue',
  'GM_getValue',
  'GM_listValues',
  'GM_deleteValue',
  'GM_xmlhttpRequest',
  'GM_registerMenuCommand',
  'GM_openInTab',
];

const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_TOTAL_BYTES = 8 * 1024 * 1024;
const ID_PATTERN = /^[a-z0-9][a-z0-9._-]{1,63}$/;
const BANNED = new Set([
  '.exe', '.dll', '.bin', '.bun', '.lzc', '.viv', '.mus', '.asf',
  '.vp6', '.abk', '.gin', '.csi', '.mpf', '.aud', '.lzw', '.wasm',
]);

const TOOLS = [
  {
    dir: 'accel-graph',
    source: 'archived/accel-graph',
    userScript: 'nfsu2-accel-meter.user.js',
    namespace: 'nfsu2-accel-meter',
    legacyVersion: '1.1.2',
    analyzer: false,
    listed: false,
  },
  {
    dir: 'blackbox',
    userScript: 'nfsu2-blackbox.user.js',
    namespace: 'nfsu2-blackbox',
    legacyVersion: '2.1.2',
    analyzer: true,
    shared: true,
  },
  {
    dir: 'live',
    source: 'live',
    userScript: 'nfsu2-live-telemetry.user.js',
    namespace: 'nfsu2-live-telemetry',
    analyzer: false,
    listed: true,
    shared: true,
    widget: false,
  },
];

// `legacyVersion` is the header version of the committed stub in `build/`. Older
// installs still poll that raw URL, so the stub keeps its place and simply points
// its update URL at the release asset; bumping its patch version is what makes a
// poll pick the stub up and finish the migration. `manifest.version` is the
// version of the published script, which is what the stub then installs.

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

// A tool kept under src/archived still builds to its existing build/<dir> paths.
function toolSrc(tool, ...parts) {
  return src(tool.source || tool.dir, ...parts);
}

// Blackbox and live telemetry share the page stylesheet; an archived tool keeps
// its own stylesheet and does not inherit the shared fonts or icons.
function panelCss(tool) {
  return readText(tool.shared ? src('common', 'ui', 'panel.css') : toolSrc(tool, 'ui', 'panel.css'));
}

// Build output paths are printed as /-separated paths, so the log reads the same
// on every platform.
function rel(file) {
  return path.relative(NEXT, file).split(path.sep).join('/');
}

// esbuild's text loader keeps the source file's line endings. Git checks out
// CRLF on Windows, which would make the committed stubs differ by platform;
// read CSS through the same LF normalizer as the other source reads.
const cssTextLfPlugin = {
  name: 'css-text-lf',
  setup(build) {
    build.onLoad({ filter: /\.css$/ }, (args) => ({
      contents: readText(args.path),
      loader: 'text',
    }));
  },
};

async function bundleText(options) {
  const result = await esbuild.build({
    bundle: true,
    format: 'iife',
    target: ['chrome100', 'firefox115', 'safari16'],
    minify: true,
    write: false,
    logLevel: 'silent',
    legalComments: 'none',
    ...options,
    plugins: [...(options.plugins || []), cssTextLfPlugin],
    loader: { '.woff2': 'binary', ...(options.loader || {}) },
  });
  return result.outputFiles[0].text;
}

// --- analyzer assets -------------------------------------------------------

const shell = readText(src('analyzer', 'index.html'));
const analyzerCss = readText(src('analyzer', 'app.css'));
const bodyMatch = shell.match(/<body>([\s\S]*?)<script src="app\.js" defer><\/script>/);
if (!bodyMatch) throw new Error('src/analyzer/index.html: expected <body> … <script src="app.js">');
const analyzerMarkup = bodyMatch[1].trim();

const shadowCss =
  analyzerCss.replace(/:root/g, ':host') +
  '\n:host{display:block;height:100%;overflow:auto;box-sizing:border-box}\n';

async function buildAnalyzer(minify) {
  return bundleText({
    entryPoints: [src('analyzer', 'standalone.ts')],
    target: ['chrome100'],
    minify,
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
      () => `<script id="app" type="text/plain">\n${appText}</script>\n${run}`
    );

  // the payload has to reach the page byte for byte
  const open = '<script id="app" type="text/plain">\n';
  const from = page.indexOf(open);
  const to = page.lastIndexOf('</script>\n' + run);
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
// @author      ${manifest.author || 'lightmanLP & SCANDALOUZ'}
${matches}${grants}// @run-at      document-idle
${excludes}// @downloadURL ${url}
// @updateURL   ${url}
// ==/UserScript==
`;
}

function extensionManifest(manifest, resources) {
  const out = {
    manifest_version: 3,
    name: manifest.name,
    version: manifest.version,
    description: manifest.description,
    // fixed identity (public half of a key): same extension and saved data
    // whichever folder it is loaded from
    ...(manifest.key ? { key: manifest.key } : {}),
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
    name: manifest.name,
    version: manifest.version,
    author: manifest.author || 'lightmanLP & SCANDALOUZ',
    description: manifest.description,
    games: ['ug2'],
    layer: source.layer,
    entry: 'index.html',
    feeds: source.feeds,
    rateHz: source.rateHz,
  };
  if (source.capabilities) out.capabilities = source.capabilities;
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
function button(href, text, version, ghost) {
  return (
    `<a class="btn${ghost ? ' ghost' : ''}" href="${escapeAttr(href)}">${escapeHtml(text)}</a>` +
    `<span class="ver">Version ${escapeHtml(version)}</span>`
  );
}

// The Pages site is the build output itself: analyzer page, widget bundles and
// extension folders, behind a page that says where each one goes. The page lives
// in src/landing/index.html, its stylesheet in src/landing/landing.css and its
// pictures in src/landing/img; the build fills the version, the hero button and the
// download buttons, and emits them next to each other (with the fonts and the icon).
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
    version: main ? [`${escapeHtml(main.name.replace(/^NFSU2\s+/i, ''))} ${escapeHtml(short(main.version))} ${EXPERIMENTAL ? 'experimental' : 'stable'}`] : [],
    hero: main ? [`<a class="btn" href="#get">Get it</a>`] : [],
    extensions: shown.map((e) => button(`${EXTENSION_BASE}/${e.extension}`, named(e, 'Download the zip'), e.version)),
    userscripts: shown.map((e) => button(`${USERSCRIPT_BASE}/${e.userScript}`, named(e, 'Install the userscript'), e.version)),
    widgets: shown.filter((e) => e.widget).map((e) => button(`./${e.dir}/widget/${e.id}.zip`, named(e, 'Download the widget'), e.version, true)),
  };

  return Object.entries(slots).reduce((page, [name, rows]) => {
    const marker = `<!-- build:${name} -->`;
    if (!page.includes(marker)) throw new Error(`src/landing/index.html: missing ${marker}`);
    // Replace with a function: the manifest text may contain `$` sequences.
    return page.replace(marker, () => rows.join('\n      '));
  }, shell);
}

// The landing page's pictures, its two fonts (the same Saira Semi Condensed as the
// panel) and the icon, copied next to it.
function landingFiles() {
  const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
  const img = src('landing', 'img');
  for (const name of fs.readdirSync(img)) copy(path.join(img, name), path.join(NEXT, 'img', name));
  for (const weight of ['500', '800']) {
    const name = `saira-semi-condensed-latin-${weight}-normal.woff2`;
    copy(path.join(RESOURCES, 'fonts', name), path.join(NEXT, 'fonts', name));
  }
  copy(path.join(RESOURCES, 'fonts', 'LICENSE.txt'), path.join(NEXT, 'fonts', 'LICENSE.txt'));
  copy(path.join(RESOURCES, 'icons', '128.png'), path.join(NEXT, 'img', 'icon.png'));
}

async function landingCss() {
  const result = await esbuild.transform(readText(src('landing', 'landing.css')), {
    loader: 'css',
    minify: true,
    legalComments: 'none',
  });
  return result.code;
}

function sameFile(a, b) {
  try {
    return fs.readFileSync(a).equals(fs.readFileSync(b));
  } catch {
    return false;
  }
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
      if (item.isDirectory()) {
        walk(full);
        continue;
      }
      const name = path.relative(dir, full).split(path.sep).join('/');
      const data = fs.readFileSync(full);
      entries[name] = [
        new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
        { level: 9, mtime: ZIP_DATE },
      ];
    }
  };
  walk(dir);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, zipSync(entries));
  return target;
}

// --- host builds -----------------------------------------------------------

async function buildExtension(tool, manifest, appBundle) {
  const dir = path.join(NEXT, tool.dir, 'extension');
  const content = await bundleText({
    entryPoints: [toolSrc(tool, 'targets', 'extension', 'index.ts')],
  });
  writeText(path.join(dir, 'content.js'), content);
  writeText(path.join(dir, 'app.css'), panelCss(tool));

  const resources = [...(tool.analyzer ? ['analyzer.html', 'analyzer.js'] : [])];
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
  const target = zipDirectory(dir, path.join(NEXT, 'extensions', extensionAsset(tool)));
  return { dir, target };
}

// Published scripts are staged flat so that a plain
// `gh release upload … build/scripts/*.user.js` keeps the asset names the update
// URLs expect.
function publishedRel(tool) {
  return path.join('scripts', tool.userScript);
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
  });
  // The committed legacy stub always steers old installs at the stable rolling
  // release; an experimental build only changes the published script's URL.
  const url = `${USERSCRIPT_BASE}/${tool.userScript}`;
  const legacyUrl = `${REPO_URL}/releases/latest/download/${tool.userScript}`;
  const legacy = tool.legacyVersion ? path.join(NEXT, tool.userScript) : null;
  const current = path.join(NEXT, publishedRel(tool));
  if (legacy) writeText(legacy, userScriptHeader(tool, manifest, tool.legacyVersion, legacyUrl) + code);
  writeText(current, userScriptHeader(tool, manifest, manifest.version, url) + code);
  return { legacy, current };
}

async function buildWidget(tool, manifest, appBundle) {
  const widgetDir = toolSrc(tool, 'targets', 'widget');
  const source = JSON.parse(readText(path.join(widgetDir, 'widget.json')));
  const plugins = tool.analyzer
    ? [analyzerAssetsPlugin(appBundle, analyzerCss)]
    : [];
  const app = await bundleText({
    entryPoints: [path.join(widgetDir, 'index.ts')],
    plugins,
  });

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
    { name: 'app.js', data: Buffer.from(app) },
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
  fs.mkdirSync(path.dirname(target), { recursive: true });
  // Store-only entries with a fixed time, so a rebuild is byte-identical.
  const entries = {};
  for (const { name, data } of files) {
    entries[name] = [new Uint8Array(data.buffer, data.byteOffset, data.byteLength), { level: 0, mtime: ZIP_DATE }];
  }
  fs.writeFileSync(target, zipSync(entries));
  return { manifest: merged, target, total };
}

async function run() {
  fs.rmSync(NEXT, { recursive: true, force: true });
  fs.mkdirSync(NEXT, { recursive: true });

  // The source is formatted for reading; minification belongs to the build, so
  // every output (the report payload included) carries the minified bundle.
  const appBundle = await buildAnalyzer(true);
  assertEmbeddable(appBundle, 'the analyzer bundle');

  writeText(path.join(NEXT, 'analyzer', 'index.html'), analyzerPage(appBundle, { inline: true }));

  const entries = [];
  for (const tool of TOOLS) {
    const manifest = JSON.parse(readText(toolSrc(tool, 'manifest.json')));
    const extension = await buildExtension(tool, manifest, appBundle);
    const scripts = await buildUserScript(tool, manifest, appBundle);
    const widget = tool.widget === false ? null : await buildWidget(tool, manifest, appBundle);
    entries.push({
      dir: tool.dir,
      name: manifest.name,
      description: manifest.description,
      version: manifest.version,
      listed: tool.listed,
      userScript: tool.userScript,
      extension: extensionAsset(tool),
      id: widget ? widget.manifest.id : null,
      widget: Boolean(widget),
    });
    console.log(
      (scripts.legacy ? `${rel(scripts.legacy)} (stub ${tool.legacyVersion}), ` : '') +
        `${rel(scripts.current)} (${manifest.version}), ` +
        `${rel(extension.target)}` +
        (widget ? `, ${rel(widget.target)} (${(widget.total / 1024).toFixed(1)} kB)` : '')
    );
  }
  writeText(path.join(NEXT, 'index.html'), landingPage(entries));
  writeText(path.join(NEXT, 'landing.css'), await landingCss());
  landingFiles();

  // `--check` proves the committed stubs still match the sources, which is what
  // CI runs on pull requests. Every other output is a throwaway artifact, so it
  // is dropped instead of compared.
  if (CHECK) {
    const stale = TOOLS.filter(
      (tool) => tool.legacyVersion && !sameFile(path.join(OUT, tool.userScript), path.join(NEXT, tool.userScript))
    ).map((tool) => `build/${tool.userScript}`);
    fs.rmSync(NEXT, { recursive: true, force: true });
    if (stale.length) {
      console.error(`build: ${stale.join(', ')} out of date; run npm run build and commit it`);
      process.exit(1);
    }
    console.log('build: committed userscripts are up to date');
    return;
  }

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
