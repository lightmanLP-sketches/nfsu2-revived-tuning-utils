// Target/manifest alignment: the extension keeps one fixed identity and ships
// its fonts/icons, and the analyzer handoff only trusts its own frame.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { widgetLanguage } from '@nfsu2/common/i18n/widget-language';

const read = (file: string) => readFileSync(file, 'utf8');
const readPipeline = () => {
  if (existsSync('.github/workflows/build-pages.yml')) return read('.github/workflows/build-pages.yml');
  for (const ref of ['master', 'origin/master']) {
    try {
      return execFileSync('git', ['show', `${ref}:.github/workflows/build-pages.yml`], { encoding: 'utf8' });
    } catch {}
  }
  throw new Error('master pipeline workflow is missing');
};
const manifest = JSON.parse(read('src/blackbox/manifest.json'));
const blackboxPackage = JSON.parse(read('src/blackbox/package.json'));
const project = JSON.parse(read('project.json'));

test('manifest carries fixed identity, permissions and icons', () => {
  assert.match(blackboxPackage.version, new RegExp(`^${project.majorVersion}\\.\\d+\\.\\d+$`));
  assert.equal(manifest.version, undefined);
  assert.equal(manifest.author, undefined);
  assert.ok(project.authors.some((author: { name: string }) => author.name === 'Claude'));
  assert.ok(manifest.key && manifest.key.length > 100);
  assert.deepEqual(manifest.permissions, ['storage', 'unlimitedStorage']);
  for (const size of ['16', '32', '48', '128']) {
    assert.equal(manifest.icons[size], `icons/${size}.png`);
    assert.ok(existsSync(`resources/blackbox/icons/${size}.png`));
  }
  assert.deepEqual(manifest.matches, ['https://nfsu2.xyz/*', 'https://*.nfsu2.xyz/*']);
  const gecko = manifest.browser_specific_settings.gecko;
  assert.ok(gecko.id && gecko.id.includes('@'));
  assert.ok(parseFloat(gecko.strict_min_version) >= 140);
  assert.deepEqual(gecko.data_collection_permissions, { required: ['none'] });
});

test('live manifest carries Firefox identity, minimum version and no data collection', () => {
  const live = JSON.parse(read('src/live/manifest.json'));
  const gecko = live.browser_specific_settings.gecko;
  assert.ok(gecko.id && gecko.id.includes('@'));
  assert.notEqual(gecko.id, manifest.browser_specific_settings.gecko.id);
  assert.ok(parseFloat(gecko.strict_min_version) >= 140);
  assert.deepEqual(gecko.data_collection_permissions, { required: ['none'] });
  // its settings are in its own storage, which a fixed identity keeps through updates
  assert.deepEqual(live.permissions, ['storage']);
  assert.ok(live.key.length > 100);
  assert.notEqual(live.key, manifest.key);
});

test('published userscripts carry the shared icon in their metadata', () => {
  const build = read('src/meta/scripts/build.mjs');
  assert.match(build, /const USERSCRIPT_ICON = 'data:image\/png;base64,' \+\s*fs\.readFileSync\(path\.join\(RESOURCES, 'icons', '128\.png'\)\)\.toString\('base64'\)/);
  assert.match(build, /\/\/ @icon        \$\{USERSCRIPT_ICON\}/);
});

test('landing links to the other channel from its navigation', () => {
  assert.match(read('src/landing/index.html'), /<!-- build:channel -->/);
  const project = JSON.parse(read('project.json'));
  const build = read('src/meta/scripts/build.mjs');
  assert.ok(project.channel.switch.label);
  assert.ok(project.channel.switch.href);
  assert.match(build, /const CHANNEL = PROJECT\.channel;/);
  assert.match(build, /<a class="channel" href="\$\{escapeAttr\(CHANNEL\.switch\.href\)\}">\$\{escapeHtml\(CHANNEL\.switch\.label\)\}<\/a>/);
  assert.doesNotMatch(build, /experimental/i);
});

test('manual shows the major version, records the commit in its footer and loads the manual fonts', () => {
  const build = read('src/user_manual/build.py');
  assert.match(build, /def manual_version\(\) -> str:/);
  assert.match(build, /PROJECT\.get\("majorVersion"\)/);
  assert.match(build, /def render_commit\(\)/);
  assert.match(build, /GITHUB_SHA/);
  assert.match(build, /commit_note/);
  assert.match(build, /build\/user_manual\/BLACKBOX-/);
  const css = read('resources/user_manual/style.css');
  assert.match(css, /url\(\.\.\/blackbox\/fonts\//);
  assert.doesNotMatch(css, /\.\.\/resources\/blackbox\/fonts/);
});

test('python tools keep their dependencies in the root project groups', () => {
  const pyproject = read('pyproject.toml');
  assert.match(pyproject, /name = "nfsu2-tuning-tools"/);
  assert.match(pyproject, /requires-python = ">=3\.14,<4"/);
  assert.match(pyproject, /^user-manual = \["playwright", "pypdf", "pillow"\]$/m);
  assert.match(pyproject, /^widget-preview = \["playwright"\]$/m);
  assert.match(pyproject, /^game-tuning = \["pefile", "unicorn"\]$/m);
  assert.match(pyproject, /^extract-maps = \["pillow", "numpy"\]$/m);
  assert.match(pyproject, /^road-pipeline = \["numpy", "opencv-python", "scipy", "scikit-image", "shapely"\]$/m);
  assert.match(pyproject, /^all = \[/m);
  for (const group of ['user-manual', 'widget-preview', 'game-tuning', 'extract-maps', 'road-pipeline']) {
    assert.match(pyproject, new RegExp(`\\{ include-group = "${group}" \\}`));
  }
  assert.doesNotMatch(pyproject, /chromium/i);
});

test('extension build packages fonts and icons and keeps the manifest fields', () => {
  const build = read('src/meta/scripts/build.mjs');
  assert.match(build, /manifest\.key/);
  assert.match(build, /manifest\.browser_specific_settings/);
  assert.match(build, /manifest\.permissions/);
  assert.match(build, /manifest\.icons/);
  assert.match(build, /const iconDir = path\.join\(RESOURCES, 'icons'\)/);
  assert.match(build, /for \(const \[from, name\] of \[\[fontDir, 'fonts'\], \[iconDir, 'icons'\]\]\)/);
});

test('archived tools are not built and shared assets stay on shared tools', () => {
  const build = read('src/meta/scripts/build.mjs');
  assert.match(build, /function panelCss\(tool\)/);
  assert.match(build, /tool\.shared \? packageSrc\('common', 'ui', 'panel\.css'\) : toolSrc\(tool, 'ui', 'panel\.css'\)/);
  assert.match(build, /if \(tool\.shared\) \{/);
  assert.ok(build.indexOf('shared: true') > build.indexOf("dir: 'blackbox'"));
  assert.doesNotMatch(build, /dir: 'accel-graph'/);
});

test('analyzer viewer sends takes only to the extension frame origin', () => {
  const viewer = read('src/blackbox/targets/extension/viewer.ts');
  assert.doesNotMatch(viewer, /postMessage\([\s\S]*?,\s*'\*'\s*\)/);
  assert.match(viewer, /frameOrigin/);
  assert.match(viewer, /event\.origin !== frameOrigin/);
  const host = read('src/blackbox/targets/widget/analyzer-host.ts');
  assert.match(host, /if \(!prepare\) \{/);
  const script = read('src/blackbox/targets/script/viewer.ts');
  assert.match(script, /if \(!prepare\)/);
});

test('script analyzer modal contains busy overlays inside its own window', () => {
  const css = read('src/common/ui/panel.css');
  const frame = css.slice(css.indexOf('#nfsu2-blackbox-view .bxv-hold {'));
  assert.match(frame, /contain:\s*layout paint/);
  assert.match(read('src/analyzer/ui/busy.ts'), /\$\('veil'\)\.hidden/);
});

test('script analyzer close clears its teardown hook without deleting from window', () => {
  const script = read('src/blackbox/targets/script/viewer.ts');
  assert.doesNotMatch(script, /delete\(?\s*window/);
  assert.doesNotMatch(script, /delete\s+\(window as any\)\.__nfsu2AnalyzerTeardown/);
  assert.match(script, /__nfsu2AnalyzerTeardown = undefined/);
});

test('background loops pause while hidden across analyzer, recorder and accel meter', () => {
  const host = read('src/blackbox/targets/widget/analyzer-host.ts');
  assert.match(host, /if \(typeof this\.view\.load\.pause === 'function'\) this\.view\.load\.pause\(\);/);
  assert.match(read('src/analyzer/app/index.ts'), /\(load as any\)\.pause = \(\) => \{ stop\(\); screens\.pause\(\); \};/);
  assert.match(read('src/analyzer/screens/corners.ts'), /pause: \(\) => \{ stage\.state\.playing = false; stage\.state\.autoplay = false; \}/);
  assert.match(read('src/analyzer/screens/index.ts'), /pause: cornersModule\.pause/);
  assert.match(read('src/analyzer/ui/listeners.ts'), /this\.deps\.screens\.pause\(\);/);
  const control = read('src/blackbox/ui/control.ts');
  assert.match(control, /if \(document\.hidden\) return;\s+const mode = this\.activeAutoMode\(\);/);
  assert.match(control, /setInterval\(\(\) => \{ if \(!document\.hidden\) this\.updatePanel\(\); \}, 500\);/);
  assert.match(read('src/archived/accel-graph/ui/start.ts'), /if \(!document\.hidden\) renderAccel\(parts\.panel, meter, parts\)/);
});

test('build channels, release assets and the Pages site keep their fixed layout', () => {
  const build = read('src/meta/scripts/build.mjs');
  const ci = readPipeline();
  const caller = read('.github/workflows/ci.yml');
  assert.match(build, /const RELEASE = PROJECT\.release;/);
  assert.match(build, /const OUT = path\.join\(ROOT, 'build'\);/);
  assert.match(build, /const PROFILE_BUILD = process\.argv\.includes\('--profile'\);/);
  assert.doesNotMatch(build, /--experimental/);
  assert.doesNotMatch(build, /EXPERIMENTAL/);
  assert.doesNotMatch(build, /build', CHANNEL/);
  assert.match(build, /const RELEASE_BASE = RELEASE\.latest\s*\? `\$\{REPO_URL\}\/releases\/latest\/download`\s*: `\$\{REPO_URL\}\/releases\/download\/\$\{RELEASE\.tag\}`;/);
  assert.match(build, /function publishedRel\(tool\) \{\s*return path\.join\(tool\.dir, 'script', tool\.userScript\);\s*\}/);
  assert.match(build, /zipDirectory\(dir, path\.join\(dir, extensionAsset\(tool\)\)\)/);
  assert.doesNotMatch(build, /path\.join\('scripts'/);
  assert.doesNotMatch(build, /path\.join\(NEXT, 'extensions'/);
  assert.doesNotMatch(build, /legacyVersion|legacyUrl|legacy\b/);
  assert.equal(existsSync('build/nfsu2-blackbox.user.js'), false);
  assert.equal(existsSync('build/nfsu2-accel-meter.user.js'), false);
  assert.doesNotMatch(read('.gitignore'), /!\/build\/nfsu2-/);
  assert.match(caller, /branches: \[master, experimental\/main\]/);
  assert.match(caller, /repos\/\$\{\{ github\.repository \}\}\/dispatches/);
  assert.match(caller, /"event_type":"rebuild"/);
  assert.match(
    caller,
    /uses: lightmanLP-sketches\/nfsu2-revived-tuning-utils\/\.github\/workflows\/build-pages\.yml@master/,
  );
  assert.match(ci, /workflow_call/);
  assert.match(ci, /repository_dispatch/);
  assert.match(ci, /cancel-in-progress: true/);
  assert.match(ci, /python-version: '3\.14'/);
  assert.match(ci, /\(cd "\$dir" && npm ci\)/);
  assert.doesNotMatch(ci, /ln -s "\$GITHUB_WORKSPACE\/node_modules"/);
  assert.equal((ci.match(/npm run build/g) || []).length, 2);
  assert.doesNotMatch(ci, /build\.mjs --experimental/);
  assert.match(read('src/landing/index.html'), /<!-- build:user_manual -->/);
  assert.match(build, /user_manual\/BLACKBOX-\$\{escapeAttr\(main\.version\)\}-feature-documentation\.pdf/);
  assert.match(build, /user_manual\/BLACKBOX-\$\{escapeAttr\(main\.version\)\}-feature-documentation\.html/);
  assert.match(ci, /if \[ -f src\/user_manual\/build\.py \]; then python3 src\/user_manual\/build\.py; fi/);
  assert.match(read('src/user_manual/build.py'), /build\/user_manual\/BLACKBOX-/);
  assert.doesNotMatch(ci, /playwright install/);
  assert.match(ci, /cp -R "\$RUNNER_TEMP\/site-stable\/build\/\." build\/main\//);
  assert.match(ci, /cp -R "\$RUNNER_TEMP\/site-experimental\/build\/\." build\/experimental\//);
  assert.match(ci, /cp -R build\/main\/landing\/\. site\//);
  assert.match(ci, /if \[ -d build\/main\/user_manual \]; then mkdir -p site\/user_manual; cp -R build\/main\/user_manual\/\. site\/user_manual\/; fi/);
  assert.match(ci, /if \[ ! -d site\/experimental\/user_manual \] && \[ -d build\/main\/user_manual \]; then mkdir -p site\/experimental\/user_manual;/);
  assert.match(ci, /cp -R build\/main\/analyzer site\/analyzer/);
  assert.match(ci, /gh release upload preview "\$experimental"\/\*\/script\/\*\.user\.js/);
  assert.match(ci, /gh release upload latest "\$stable"\/\*\/script\/\*\.user\.js/);
  assert.match(build, /writeText\(path\.join\(NEXT, 'landing', 'index\.html'\)/);
  assert.match(build, /writeText\(path\.join\(NEXT, 'landing', 'landing\.css'\)/);
  assert.match(build, /const base = path\.join\(NEXT, 'landing'\)/);
  assert.match(build, /copyFile\(path\.join\(RESOURCES, 'icons', '128\.png'\), path\.join\(base, 'img', 'icon\.png'\)\)/);
  assert.doesNotMatch(build, /writeText\(path\.join\(NEXT, 'index\.html'\)/);
  assert.match(build, /writeText\(path\.join\(NEXT, 'converter', 'index\.html'\)/);
  assert.match(ci, /if \[ -d build\/main\/converter \]; then cp -R build\/main\/converter site\/converter; fi/);
  assert.match(ci, /if \[ ! -d site\/experimental\/converter \] && \[ -d build\/main\/converter \]/);
});


test('every tool keeps explicit per-backend target folders and the build consumes them', () => {
  const expected: Record<string, string[]> = {
    'src/blackbox/targets': ['script', 'extension', 'widget'],
    'src/live/targets': ['script', 'extension', 'widget'],
  };
  for (const [base, backends] of Object.entries(expected)) {
    for (const backend of backends) {
      assert.ok(existsSync(`${base}/${backend}/index.ts`), `${base}/${backend}/index.ts`);
    }
  }
  const build = read('src/meta/scripts/build.mjs');
  assert.match(build, /toolSrc\(tool, 'targets', 'extension', 'index\.ts'\)/);
  assert.match(build, /toolSrc\(tool, 'targets', 'script', 'index\.ts'\)/);
  assert.match(build, /toolSrc\(tool, 'targets', 'widget'\)/);
});


test('Blackbox widget is a small interactive overlay that opens the session analyzer in a host modal', () => {
  const manifest = JSON.parse(read('src/blackbox/targets/widget/widget.json'));
  assert.equal(manifest.layer, 'overlay');
  assert.deepEqual(manifest.capabilities, ['interactive', 'modal', 'download']);
  assert.ok(manifest.settings.some((setting: any) => setting.key === 'save_format'));
  assert.ok(manifest.settings.some((setting: any) => setting.key === 'auto_start'));
  const showLapTimes = manifest.settings.find((setting: any) => setting.key === 'show_lap_times');
  assert.equal(showLapTimes?.type, 'bool');
  assert.equal(showLapTimes?.default, true);
  const deltaEnabled = manifest.settings.find((setting: any) => setting.key === 'delta_enabled');
  assert.equal(deltaEnabled?.group, 'Lap times and delta');
  assert.equal(showLapTimes?.group, deltaEnabled?.group);
  const forceEnglish = manifest.settings.find((setting: any) => setting.key === 'force_english');
  assert.equal(forceEnglish?.type, 'bool');
  assert.equal(forceEnglish?.default, false);
  assert.equal(forceEnglish?.group, 'Language');
  const theme = manifest.settings.find((setting: any) => setting.key === 'theme');
  assert.ok(theme && theme.group === 'Look');
  assert.deepEqual(theme.options.map((option: any) => option.value), ['ug', 'map', 'min', 'retro', 'digi', 'claude']);
  const index = read('src/blackbox/targets/widget/index.ts');
  assert.match(index, /data-widget-interactive/);
  // the site measures the panel again when it grows, not only when its style changes (REG-90008)
  assert.match(index, /observeInteractive\(ui\.panel\)/);
  assert.match(index, /installLapDeltaView\(ui\.panel\)/);
  assert.match(index, /installWidgetSettings\(ui, language, \(\) => lapDeltaView\.refresh\(\)\)/);
  assert.match(read('src/blackbox/targets/widget/lap-delta-view.ts'), /WidgetLapDeltaView/);
  assert.match(read('src/blackbox/targets/widget/settings.ts'), /options\.showLapTimes = settings\.show_lap_times !== false/);
  assert.match(index, /\{ live: false, drag: false, optionsMenu: false \}/);
  assert.match(read('src/blackbox/ui/start.ts'), /optionsMenu !== false\) installOptions\(\)/);
  const host = read('src/blackbox/targets/widget/analyzer-host.ts');
  assert.match(host, /openModal\(\{ title: 'Analyzer' \}\)/);
  assert.match(host, /closeModal\(\)/);
  assert.match(host, /api\.on\('modal'/);
  assert.match(host, /!state\.open/);
  const css = read('src/blackbox/targets/widget/page.css');
  assert.match(css, /\.bx-no-autos \.bx-auto \{ display: flex !important; \}/);
  // The host positions overlay iframes by its Arrange overlays anchors; the widget
  // must strip the panel's own corner pinning from the shared panel.css, while
  // matching the Arrange stage's 16px top-left inset.
  assert.doesNotMatch(css, /#nfsu2-blackbox\s*\{[^}]*position:\s*fixed/);
  assert.doesNotMatch(css, /#nfsu2-blackbox\s*\{[^}]*(top|right):/);
  assert.match(css, /#nfsu2-blackbox\s*\{[^}]*position:\s*static\s*!important/);
  assert.match(css, /#nfsu2-blackbox\s*\{[^}]*inset:\s*auto\s*!important/);
  assert.match(css, /#nfsu2-blackbox\s*\{[^}]*margin:\s*16px\s*!important/);
  assert.match(index, /releaseFocus/);
  assert.match(index, /\.bx-auto input/);
  const settings = read('src/blackbox/targets/widget/settings.ts');
  assert.match(settings, /common\.set\('themeRec'/);
  assert.match(settings, /nfsu2-blackbox-set-theme/);
  assert.match(settings, /language\?\.forceEnglish\(settings\.force_english === true\)/);
});

test('a widget Force English setting overrides the site language', () => {
  assert.equal(widgetLanguage({ lang: 'de' } as any, false), 'de');
  assert.equal(widgetLanguage({ lang: 'de-AT' } as any, false), 'de');
  assert.equal(widgetLanguage({ lang: 'de' } as any, true), 'en');
  assert.equal(widgetLanguage({ lang: 'pt' } as any, false), 'pt-BR');
});

test('live widgets are independent overlay builds: one full and one per individual part', () => {
  const catalog = JSON.parse(read('src/live/targets/widget/widgets.json'));
  assert.equal(catalog.layer, 'overlay');
  assert.equal(catalog.parts.length, 8);
  assert.deepEqual(catalog.parts.map((part: any) => part.id), ['dial', 'speed', 'rpm', 'pedals', 'boost', 'tyres', 'g', 'graph']);
  assert.ok(!catalog.defaultShow.includes('delta'));
  const build = read('src/meta/scripts/build.mjs');
  assert.match(build, /function liveWidgetSpecs\(/);
  assert.match(build, /__LIVE_FULL__/);
  assert.match(build, /__LIVE_PARTS__/);
  assert.match(build, /'lightmanlp\.nfsu2-live-' \+ part\.id/);
  const index = read('src/live/targets/widget/index.ts');
  assert.match(index, /installLiveWidget\(language\)/);
  const host = read('src/live/targets/widget/host.ts');
  assert.match(host, /attachLiveContent\(root,/);
  assert.doesNotMatch(host, /from ['"][^'"]*blackbox/);
  assert.doesNotMatch(host, /DeltaService|deltaHost|delta_enabled|delta_target/);
  assert.match(read('src/live/index.ts'), /if \(__TARGET__ !== 'widget' && !embedded\) installBrakingPoint\(addonApi, options\.braking\)/);
  assert.doesNotMatch(host, /SLPTuningUtils_NFSU2(Common|Theme|BrakingOpts)/);
  assert.doesNotMatch(host, /id\s*=\s*['"]nfsu2-blackbox['"]/);
  assert.doesNotMatch(host, /nfsu2-blackbox-live/);
  assert.doesNotMatch(host, /bx-livebtn/);
  assert.match(host, /api\.on\('settings'/);
  assert.match(host, /language\?\.forceEnglish\(settings\.force_english === true\)/);
  assert.match(build, /key: 'force_english', label: 'Force English'/);
  assert.match(build, /key: 'rpm_complementary', label: 'Complementary zone to \(0 = off\)'/);
  assert.match(build, /key: 'rpm_yellow', label: 'Yellow zone from \(0 = auto\)'/);
  assert.match(build, /key: 'rpm_red', label: 'Red zone from \(0 = auto\)'/);
  assert.match(host, /state\.rpmComplementary = zoneRpm\(settings\.rpm_complementary\)/);
  assert.match(host, /state\.rpmYellow = zoneRpm\(settings\.rpm_yellow\)/);
  assert.match(host, /state\.rpmRed = zoneRpm\(settings\.rpm_red\)/);
  assert.match(host, /state\.show = /);
  assert.match(host, /state\.x = null;\s+state\.y = null;/);
  assert.doesNotMatch(host, /state\.x = 0;\s+state\.y = 0;/);
  assert.match(host, /root\.style\.setProperty\('width', state\.w \+ 'px', 'important'\)/);
  const content = read('src/live/content.ts');
  assert.match(content, /export function attachLiveContent/);
  assert.match(content, /embedded: true/);
  const css = read('src/live/targets/widget/page.css');
  assert.match(css, /\.bxl-widget/);
  assert.doesNotMatch(css, /#nfsu2-blackbox|bxl-menu|bxl-grip/);
  assert.match(read('src/landing/index.html'), /id="widgets"/);
  assert.match(read('src/meta/scripts/build.mjs'), /Download: \$\{w\.name\}/);
  assert.match(build, /individual widgets \(pack\)/);
  assert.match(build, /packId/);
  assert.match(build, /zipSync\(packed\)/);
});

test('blackbox widget lazy-loads the analyzer instead of bundling it into first paint', () => {
  const index = read('src/blackbox/targets/widget/index.ts');
  assert.doesNotMatch(index, /analyzer-host/);
  assert.match(index, /LazyWidgetAnalyzerHost/);
  const loader = read('src/blackbox/targets/widget/analyzer-loader.ts');
  assert.match(loader, /import\('\.\/analyzer-host'\)/);
  assert.doesNotMatch(loader, /createAnalyzer|ANALYZER_|shadow-document|ShadowDocument/);
  const host = read('src/blackbox/targets/widget/analyzer-host.ts');
  assert.doesNotMatch(host, /shadow-document|ShadowDocument/);
  assert.match(host, /createWidgetAnalyzerHost/);
  assert.match(read('src/blackbox/targets/widget/page.html'), /<script type="module" src="app\.js"><\/script>/);
  const build = read('src/meta/scripts/build.mjs');
  assert.match(build, /splitWidget: true/);
  assert.match(build, /splitting: true/);
  assert.match(build, /chunkNames: 'chunk-\[hash\]'/);
});

test('landing anchors stop below the sticky top bar', () => {
  const css = read('src/landing/landing.css');
  assert.match(css, /html\{scroll-behavior:smooth;scroll-padding-top:5rem\}/);
});

test('landing language picker keeps the dark palette for its native choices', () => {
  const css = read('src/landing/landing.css');
  assert.match(css, /:root\{[^}]*color-scheme:dark/);
  assert.match(css, /\.lang select\{[^}]*color-scheme:dark/);
  assert.match(css, /\.lang option\{background:var\(--panel\);color:var\(--text\)\}/);
});
