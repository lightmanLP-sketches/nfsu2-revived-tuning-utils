// Run the analyzer tests: bundle every test/*.test.ts with esbuild, then let
// node's own test runner execute the result. No test framework to install.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { build } from 'esbuild';

const out = '.tmp/test';
const files = readdirSync('test').filter((f) => f.endsWith('.test.ts'));
if (!files.length) {
  console.log('test: no test/*.test.ts files');
  process.exit(0);
}
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
await build({
  entryPoints: files.map((f) => 'test/' + f),
  outdir: out,
  bundle: true,
  platform: 'node',
  format: 'esm',
  outExtension: { '.js': '.mjs' },
  logLevel: 'warning',
});
const run = spawnSync(process.execPath, ['--test', ...files.map((f) => out + '/' + f.replace(/\.ts$/, '.mjs'))], { stdio: 'inherit' });
process.exit(run.status ?? 1);
