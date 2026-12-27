// REG-90014: issue files are append-only history (issue -> conclusion -> next conclusion).
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const ISSUE_FILE = /^context\/issues\/\d{4}-[^/]+\.md$/;

function withoutStatus(text: string): string {
  return text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    // HISTORY numbering renames are not content changes (history/NNNN-slug.md).
    .replace(/\b\d{4}-(?=[a-z])/g, '')
    .split('\n')
    .filter((line) => !line.startsWith('- **Status:**'))
    .join('\n')
    .trimEnd();
}

function isAppendOnly(previous: string, next: string): boolean {
  const oldBody = withoutStatus(previous);
  const newBody = withoutStatus(next);
  if (!oldBody) return true;
  return newBody === oldBody || newBody.startsWith(oldBody + '\n');
}

function readAt(ref: string, path: string): string | null {
  const result = spawnSync('git', ['show', `${ref}:${path}`], { encoding: 'utf8' });
  return result.status === 0 ? result.stdout : null;
}

function changedIssueFiles(args: string[]): string[] {
  const output = execFileSync('git', ['diff', '--name-only', ...args, '--', 'context/issues'], {
    encoding: 'utf8',
  });
  return output.split(/\r?\n/).filter((path) => ISSUE_FILE.test(path));
}

function assertAppendOnly(path: string, previous: string | null, next: string): void {
  if (previous === null) return;
  assert.ok(
    isAppendOnly(previous, next),
    `${path}: issue history was rewritten instead of appending new conclusions (REG-90014)`,
  );
}

test('issue history check allows appending a conclusion and a status update', () => {
  const previous = '# ISSUE-0001\n\n- **Status:** open\n\n## Complaint\n\nOld complaint.\n';
  const next = '# ISSUE-0001\n\n- **Status:** fixed\n\n## Complaint\n\nOld complaint.\n\n## Conclusion\n\nNew.\n';
  assert.equal(isAppendOnly(previous, next), true);
});

test('issue history check rejects rewriting an earlier conclusion', () => {
  const previous = '# ISSUE-0001\n\n## Complaint\n\nOld complaint.\n\n## Conclusion\n\nOld conclusion.\n';
  const next = '# ISSUE-0001\n\n## Complaint\n\nOld complaint.\n\n## Conclusion\n\nChanged conclusion.\n';
  assert.equal(isAppendOnly(previous, next), false);
});

test('issue history in the last commit is append-only (REG-90014)', () => {
  const pending = changedIssueFiles(['HEAD']);
  const useWorkingTree = pending.length > 0;
  const changed = useWorkingTree ? pending : changedIssueFiles(['HEAD^', 'HEAD']);
  const previousRef = useWorkingTree ? 'HEAD' : 'HEAD^';

  for (const path of changed) {
    assert.ok(existsSync(path), `${path}: issue file was deleted (REG-90014)`);
    assertAppendOnly(path, readAt(previousRef, path), readFileSync(path, 'utf8'));
  }
});
