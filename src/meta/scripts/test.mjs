// Run the tests: bundle every src/meta/tests/*.test.ts with esbuild, then let
// node's own test runner execute the result. No test framework to install.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { build } from 'esbuild';

const out = '.tmp/test';
const files = readdirSync('src/meta/tests').filter((f) => f.endsWith('.test.ts'));
if (!files.length) {
  console.log('test: no src/meta/tests/*.test.ts files');
  process.exit(0);
}
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
await build({
  entryPoints: files.map((f) => 'src/meta/tests/' + f),
  outdir: out,
  bundle: true,
  platform: 'node',
  format: 'esm',
  define: { __PROFILE__: 'false', __TARGET__: JSON.stringify('extension') },
  outExtension: { '.js': '.mjs' },
  logLevel: 'warning',
});
const run = spawnSync(process.execPath, ['--test', ...files.map((f) => out + '/' + f.replace(/\.ts$/, '.mjs'))], { stdio: 'inherit' });
process.exit(run.status ?? 1);
