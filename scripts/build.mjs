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
const OUT = path.join(ROOT, 'build');
const NEXT = path.join(ROOT, 'build.next');
const REPO = 'lightmanLP-sketches/nfsu2-revived-tuning-utils';
const REPO_URL = `https://github.com/${REPO}`;
const PAGES_URL = 'https://lightmanlp-sketches.github.io/nfsu2-revived-tuning-utils';

// The published userscripts are assets of a rolling release, not files in the
// repo. `latest/download` always follows the newest release, so the update URLs
// stay valid without pinning a version in the built header.
const RELEASE_BASE = `${REPO_URL}/releases/latest/download`;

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
    userScript: 'nfsu2-accel-meter.user.js',
    namespace: 'nfsu2-accel-meter',
    legacyVersion: '1.1.2',
    analyzer: false,
  },
  {
    dir: 'blackbox',
    userScript: 'nfsu2-blackbox.user.js',
    namespace: 'nfsu2-blackbox',
    legacyVersion: '2.1.2',
    analyzer: true,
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

// Build output paths are printed as /-separated paths, so the log reads the same
// on every platform.
function rel(file) {
  return path.relative(NEXT, file).split(path.sep).join('/');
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

// --- Pages landing page ----------------------------------------------------

function escapeHtml(text) {
  return text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
}

function row(href, label, note) {
  return `<tr><td><a href="${href}">${escapeHtml(label)}</a></td><td>${escapeHtml(note)}</td></tr>`;
}

// The Pages site is the build output itself: analyzer page, widget bundles and
// extension folders, behind a page that says where each one goes.
function landingPage(entries) {
  const scripts = entries.map((e) => row(`${RELEASE_BASE}/${e.userScript}`, e.name, e.description));
  const widgets = entries.map((e) =>
    row(`./${e.dir}/widget/${e.id}.zip`, `${e.name} widget`, 'In-app widget bundle for nfsu2.xyz.')
  );
  const extensions = entries.map((e) =>
    row(
      `${RELEASE_BASE}/${e.extension}`,
      `${e.name} extension`,
      'Manifest V3 zip; unzip it and load the folder unpacked.'
    )
  );
  const table = (rows) => `<table>\n      ${rows.join('\n      ')}\n</table>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>NFSU2 tuning utils</title>
<style>
body{font:16px/1.5 system-ui,sans-serif;margin:0 auto;max-width:52rem;padding:2rem 1.25rem;color:#e8e8ea;background:#101014}
h1{font-size:1.5rem;margin:0 0 .5rem}
h2{font-size:1.1rem;margin:2rem 0 .5rem}
a{color:#7cc4ff}
table{border-collapse:collapse;width:100%}
td{border-top:1px solid #26262e;padding:.5rem .5rem .5rem 0;vertical-align:top}
td:first-child{white-space:nowrap}
p.lead{color:#9a9aa4}
</style>
</head>
<body>
<h1>NFSU2 tuning utils</h1>
<p class="lead">Everything here is built from
<a href="${REPO_URL}">the repository</a> by CI.</p>
<h2>Analyzer</h2>
${table([
    row('./analyzer/index.html', 'Analyzer page', 'Drop CSVs or telemetry JSONL and compare runs. Runs entirely in the browser.'),
  ])}
<h2>Userscripts</h2>
<p class="lead">The userscripts run inside the game page. To install one, first add a
userscript manager to your browser:
<a href="https://www.tampermonkey.net/index.php?browser=chrome">Tampermonkey for Chrome</a>,
<a href="https://www.tampermonkey.net/index.php?browser=edge">Edge</a>,
<a href="https://www.tampermonkey.net/index.php?browser=firefox">Firefox</a> or
<a href="https://www.tampermonkey.net/index.php?browser=safari">Safari</a>.
Then open an install link below in that browser and accept the prompt.
Violentmonkey and Greasemonkey work too.</p>
${table(scripts)}
<p class="lead">The install links point at the newest
<a href="${REPO_URL}/releases">release</a>; userscript managers update
themselves from the same URL.</p>
<h2>Extensions</h2>
${table(extensions)}
<h2>Widgets (experimental)</h2>
<p class="lead">In-app widget bundles. Experimental.</p>
${table(widgets)}
</body>
</html>
`;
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
    entryPoints: [src(tool.dir, 'targets', 'script', 'index.ts')],
    target: ['chrome100'],
    loader: { '.css': 'text' },
    plugins,
  });
  // The stub and the published script advertise the same URL: whatever an install
  // currently runs, its next update lands on the release asset.
  const url = `${RELEASE_BASE}/${tool.userScript}`;
  const legacy = path.join(NEXT, tool.userScript);
  const current = path.join(NEXT, publishedRel(tool));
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

  const entries = [];
  for (const tool of TOOLS) {
    const manifest = JSON.parse(readText(src(tool.dir, 'manifest.json')));
    const extension = await buildExtension(tool, manifest, appBundle);
    const scripts = await buildUserScript(tool, manifest, appBundle);
    const widget = await buildWidget(tool, manifest, appBundle);
    entries.push({
      dir: tool.dir,
      name: manifest.name,
      description: manifest.description,
      userScript: tool.userScript,
      extension: extensionAsset(tool),
      id: widget.manifest.id,
    });
    console.log(
      `build: ${rel(scripts.legacy)} (stub ${tool.legacyVersion}), ` +
        `${rel(scripts.current)} (${manifest.version}), ` +
        `${rel(extension.target)}, ${rel(widget.target)} ` +
        `(${(widget.total / 1024).toFixed(1)} kB)`
    );
  }
  writeText(path.join(NEXT, 'index.html'), landingPage(entries));

  // `--check` proves the committed stubs still match the sources, which is what
  // CI runs on pull requests. Every other output is a throwaway artifact, so it
  // is dropped instead of compared.
  if (CHECK) {
    const stale = TOOLS.filter(
      (tool) => !sameFile(path.join(OUT, tool.userScript), path.join(NEXT, tool.userScript))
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
