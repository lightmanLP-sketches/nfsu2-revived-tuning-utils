// One build stage for every host: extension folders, the two legacy userscript
// URLs, the in-app widget zips and the standalone analyzer page. esbuild does
// all bundling and minification; this file only wires targets to outputs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { zipSync } from 'fflate';

// A fixed timestamp keeps rebuilds byte-identical.
const ZIP_DATE = new Date(Date.UTC(1980, 0, 1, 0, 0, 0));

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'build');
const NEXT = path.join(ROOT, 'build.next');
const RAW_BASE =
  'https://github.com/lightmanLP-sketches/nfsu2-revived-tuning-utils/raw/refs/heads/master/build';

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
    userScript: 'nfsu2-accel-meter.user.js',
    namespace: 'nfsu2-accel-meter',
    legacyVersion: '1.1.1',
    analyzer: false,
  },
  {
    dir: 'blackbox',
    userScript: 'nfsu2-blackbox.user.js',
    namespace: 'nfsu2-blackbox',
    legacyVersion: '2.1.1',
    analyzer: true,
  },
];

// The new scripts live in their tool's build folder. The legacy userscript URLs
// stay where they are and point their update URLs here, so managers that already
// have the old script installed follow the two-stage migration: legacy patch
// version first, then the new major version.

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
  return `// ==UserScript==
// @name        ${manifest.name}
// @version     ${version}
// @description ${manifest.description}
// @namespace   ${tool.namespace}
// @author      lightmanLP & SCANDALOUZ
// @match       *://nfsu2.xyz/*
// @match       *://*.nfsu2.xyz/*
${grants}// @run-at      document-idle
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
    author: 'lightmanLP & SCANDALOUZ',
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

// --- host builds -----------------------------------------------------------

async function buildExtension(tool, manifest, appBundle) {
  const dir = path.join(NEXT, tool.dir, 'extension');
  const content = await bundleText({
    entryPoints: [src(tool.dir, 'targets', 'extension', 'index.ts')],
  });
  writeText(path.join(dir, 'content.js'), content);
  writeText(path.join(dir, 'app.css'), readText(src(tool.dir, 'ui', 'panel.css')));

  const resources = tool.analyzer ? ['analyzer.html', 'analyzer.js'] : [];
  writeText(
    path.join(dir, 'manifest.json'),
    JSON.stringify(extensionManifest(manifest, resources), null, 2) + '\n'
  );

  if (tool.analyzer) {
    writeText(path.join(dir, 'analyzer.js'), appBundle);
    writeText(path.join(dir, 'analyzer.html'), analyzerPage(appBundle, { inline: false }));
  }
}

function newScriptRel(tool) {
  return `${tool.dir}/userscript/${tool.userScript}`;
}

async function buildUserScript(tool, manifest, appBundle) {
  const plugins = tool.analyzer
    ? [analyzerAssetsPlugin(appBundle, shadowCss)]
    : [];
  const code = await bundleText({
    entryPoints: [src(tool.dir, 'targets', 'script', 'index.ts')],
    target: ['chrome100'],
    loader: { '.css': 'text' },
    plugins,
  });
  const url = `${RAW_BASE}/${newScriptRel(tool)}`;
  const legacy = path.join(NEXT, tool.userScript);
  const current = path.join(NEXT, newScriptRel(tool));
  writeText(legacy, userScriptHeader(tool, manifest, tool.legacyVersion, url) + code);
  writeText(current, userScriptHeader(tool, manifest, manifest.version, url) + code);
  return { legacy, current };
}

async function buildWidget(tool, manifest, appBundle) {
  const widgetDir = src(tool.dir, 'targets', 'widget');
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
    readText(src(tool.dir, 'ui', 'panel.css')) +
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

  for (const tool of TOOLS) {
    const manifest = JSON.parse(readText(src(tool.dir, 'manifest.json')));
    await buildExtension(tool, manifest, appBundle);
    const scripts = await buildUserScript(tool, manifest, appBundle);
    const widget = await buildWidget(tool, manifest, appBundle);
    console.log(
      `build: ${path.relative(NEXT, scripts.legacy)} (proxy ${tool.legacyVersion}), ` +
        `${path.relative(NEXT, scripts.current)} (${manifest.version}), ` +
        `${tool.dir}/extension/, ${path.relative(NEXT, widget.target)} ` +
        `(${(widget.total / 1024).toFixed(1)} kB)`
    );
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
