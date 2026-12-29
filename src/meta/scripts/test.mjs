// Run the tests: bundle every src/meta/tests/*.test.ts with esbuild, then let
// node's own test runner execute the result. No test framework to install.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { build } from 'esbuild';

const out = '.tmp/test';
const targets = ['extension', 'userscript'];
const files = readdirSync('src/meta/tests').filter((f) => f.endsWith('.test.ts'));
if (!files.length) {
  console.log('test: no src/meta/tests/*.test.ts files');
  process.exit(0);
}
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const target of targets) {
  const targetOut = `${out}/${target}`;
  mkdirSync(targetOut, { recursive: true });
  await build({
    entryPoints: files.map((f) => 'src/meta/tests/' + f),
    outdir: targetOut,
    bundle: true,
    platform: 'node',
    format: 'esm',
    define: { __PROFILE__: 'false', __TARGET__: JSON.stringify(target) },
    outExtension: { '.js': '.mjs' },
    logLevel: 'warning',
  });
  console.log(`test target: ${target}`);
  const run = spawnSync(process.execPath, ['--test', ...files.map((f) => `${targetOut}/${f.replace(/\.ts$/, '.mjs')}`)], { stdio: 'inherit' });
  if (run.status !== 0) process.exit(run.status ?? 1);
}
