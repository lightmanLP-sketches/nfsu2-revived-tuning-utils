// Package boundaries and central identity: every workspace package owns its
// version and dependency set, but all share the project's major version and the
// author names stored only in project.json.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { CREDITS, CREDITS_HTML, PROJECT, PROJECT_AUTHORS } from '@nfsu2/common/metadata/project';

interface PackageInfo {
  name: string;
  version: string;
  dependencies?: Record<string, string>;
}

const project = JSON.parse(readFileSync('project.json', 'utf8')) as {
  majorVersion: number;
  authors: Array<{ name: string; role: string }>;
};
const rootPackage = JSON.parse(readFileSync('package.json', 'utf8')) as { workspaces?: string[] };
const packageDirs = (rootPackage.workspaces ?? []).filter((dir) => existsSync(join(dir, 'package.json')));
const packages = new Map(packageDirs.map((dir) => {
  const info = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as PackageInfo;
  return [info.name, info] as const;
}));

test('workspace packages have independent versions sharing one major number', () => {
  assert.ok(packages.size >= 6);
  for (const info of packages.values()) {
    assert.match(info.name, /^@nfsu2\//);
    assert.match(info.version, /^\d+\.\d+\.\d+$/);
    assert.equal(info.version.split('.')[0], String(project.majorVersion), info.name);
  }
  assert.equal(new Set([...packages.values()].map((info) => info.version)).size > 1, true, 'versions are independent');
});

test('workspace dependency sets point only at valid shared-major workspace packages', () => {
  for (const info of packages.values()) {
    for (const [dep, range] of Object.entries(info.dependencies ?? {})) {
      if (!packages.has(dep)) continue;
      assert.equal(range.split('.')[0].replace(/^[^\d]*/, ''), String(project.majorVersion), `${info.name} -> ${dep}`);
    }
  }
  const deps = (name: string): string[] => Object.keys(packages.get(name)?.dependencies ?? {}).sort();
  assert.deepEqual(deps('@nfsu2/common'), ['fflate', 'hyparquet', 'hyparquet-writer']);
  assert.deepEqual(deps('@nfsu2/analyzer'), ['@nfsu2/common', 'fflate']);
  assert.deepEqual(deps('@nfsu2/live'), ['@nfsu2/common', '@nfsu2/delta']);
  assert.deepEqual(deps('@nfsu2/blackbox'), ['@nfsu2/analyzer', '@nfsu2/common', '@nfsu2/delta', '@nfsu2/lib']);
});

test('project metadata is the single source of author names', () => {
  assert.deepEqual(PROJECT, project as typeof PROJECT);
  assert.deepEqual(PROJECT_AUTHORS, project.authors);
  const expected = project.authors.length <= 2
    ? project.authors.map((author) => author.name).join(' & ')
    : project.authors.slice(0, -1).map((author) => author.name).join(', ') + ' & ' + project.authors.at(-1)!.name;
  assert.equal(CREDITS, expected);
  assert.equal(CREDITS_HTML, expected.replace(/&/g, '&amp;'));
  assert.ok(existsSync('src/common/metadata/project.ts'));
  // Author literals belong only in project.json; UI, docs, manifests and build
  // derive them from it.
  const files = [
    'src/meta/scripts/build.mjs',
    'src/user_manual/build.py',
    'src/landing/index.html',
    ...packageDirs.map((dir) => join(dir, 'manifest.json')).filter((file) => existsSync(file)),
    'resources/user_manual/chapters/00-cover.html',
    'resources/user_manual/chapters/14-credits.html',
  ];
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    for (const author of project.authors) {
      assert.equal(text.includes(author.name), false, `${file} repeats ${author.name}`);
    }
  }
});

