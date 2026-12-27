// Guards for the GitHub issue sync script: parsing, labels, link rewriting,
// body mirroring and append-only update comments.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  computeAppendedUpdate,
  extractMirrorContent,
  labelsForIssue,
  loadLabelCatalog,
  loadLocalIssues,
  parseIssueFile,
  renderIssueBody,
  renderIssueContent,
  rewriteRelativeLinks,
  syncUpdateMarker,
} from '../scripts/sync-github-issues.mjs';

const SAMPLE = `# ISSUE-0003 — Analyzer displays invented calculations

- **Source:** developer
- **Status:** open (all items answered below; waiting for review)
- **Area:** analyzer / game verification / heuristics

## Complaint

See [REG-0060](../regressions/0060-shared-storage-split.md) and [site](https://nfsu2.xyz).

## Conclusion

Fixed in the analyzer.
`;

test('parseIssueFile reads metadata, status prefix and title', () => {
  const issue = parseIssueFile('context/issues/0003-invented.md', SAMPLE);
  assert.equal(issue.id, 'ISSUE-0003');
  assert.equal(issue.title, 'Analyzer displays invented calculations');
  assert.equal(issue.titleWithId, 'ISSUE-0003 — Analyzer displays invented calculations');
  assert.equal(issue.kind, 'issue');
  assert.equal(issue.source, 'developer');
  assert.equal(issue.status, 'open');
  assert.equal(issue.rawStatus, 'open (all items answered below; waiting for review)');
  assert.equal(issue.area, 'analyzer / game verification / heuristics');
});

test('parseIssueFile reads task kind and terminal statuses', () => {
  const task = parseIssueFile(
    'context/issues/0013-start-profiling.md',
    '# ISSUE-0013 — Profile race starts\n\n- **Source:** developer\n- **Kind:** task\n- **Status:** fixed\n- **Area:** analyzer / race starts\n',
  );
  assert.equal(task.kind, 'task');
  assert.equal(task.status, 'fixed');

  assert.throws(() =>
    parseIssueFile('context/issues/0014-bad.md', '# ISSUE-0014 — Bad\n\n- **Status:** pending\n'),
  );
});

test('labelsForIssue uses only catalog labels and has no status label', () => {
  const catalog = loadLabelCatalog();
  const issue = parseIssueFile('context/issues/0006-dyno.md', SAMPLE.replace('developer', 'agent-sourced by dev'));
  const labels = labelsForIssue(issue, catalog);
  assert.deepEqual(labels, ['kind:issue', 'source:agent-sourced-by-dev', 'area:analyzer']);
  assert.ok(!labels.some((label) => label.startsWith('status:')));
  for (const label of labels) {
    assert.ok(catalog.byName.has(label), `${label} is not in labels.json`);
    assert.ok(label.length <= 50, `${label} is longer than 50 characters`);
  }
});

test('label catalog is valid, minimal and every label is used by a local issue', () => {
  const catalog = loadLabelCatalog();
  assert.ok(catalog.labels.length > 0);
  for (const entry of catalog.labels) {
    assert.ok(entry.name.startsWith(`${entry.group}:`), entry.name);
    assert.match(entry.color, /^[0-9a-f]{6}$/i);
    assert.ok(entry.description.trim().length > 0, entry.name);
    assert.ok(entry.name.length <= 50, entry.name);
    assert.doesNotMatch(entry.name, /^status:/);
  }
  const used = new Set();
  for (const issue of loadLocalIssues()) {
    for (const label of labelsForIssue(issue, catalog)) {
      assert.ok(catalog.byName.has(label), `${issue.id}: ${label} is not in labels.json`);
      used.add(label);
    }
  }
  const unused = catalog.labels.map((entry) => entry.name).filter((name) => !used.has(name));
  assert.deepEqual(unused, [], 'labels.json has unused labels; reuse existing labels instead of adding new ones');
});

test('label colors are assigned by category and differ between categories', () => {
  const catalog = loadLabelCatalog();
  const colorByGroup = new Map<string, string>();
  for (const entry of catalog.labels) {
    const expected = colorByGroup.get(entry.group);
    if (expected) {
      assert.equal(entry.color, expected, `${entry.name}: all ${entry.group} labels must share one color`);
    } else {
      colorByGroup.set(entry.group, entry.color);
    }
  }
  assert.equal(new Set(colorByGroup.values()).size, colorByGroup.size, 'each label category needs its own color');
});

test('unknown area, source or kind is rejected instead of creating a new label', () => {
  const catalog = loadLabelCatalog();
  const unknownArea = parseIssueFile(
    'context/issues/0017-new-area.md',
    SAMPLE.replace('analyzer / game verification / heuristics', 'brand new area / extra'),
  );
  assert.throws(() => labelsForIssue(unknownArea, catalog), /labels\.json/);
  const unknownSource = parseIssueFile(
    'context/issues/0017-new-source.md',
    SAMPLE.replace('- **Source:** developer', '- **Source:** community'),
  );
  assert.throws(() => labelsForIssue(unknownSource, catalog), /labels\.json/);
});

test('relative markdown links are rewritten to the experimental branch', () => {
  const content = rewriteRelativeLinks(
    SAMPLE,
    'context/issues/0003-invented.md',
    'owner/repo',
    'experimental/main',
  );
  assert.ok(
    content.includes(
      'https://github.com/owner/repo/blob/experimental/main/context/regressions/0060-shared-storage-split.md',
    ),
  );
  assert.ok(content.includes('https://nfsu2.xyz'));
});

test('issue body mirrors content and round-trips through extractMirrorContent', () => {
  const issue = parseIssueFile('context/issues/0003-invented.md', SAMPLE);
  const content = renderIssueContent(issue, { repository: 'owner/repo', branch: 'experimental/main' });
  const body = renderIssueBody(issue, {
    repository: 'owner/repo',
    branch: 'experimental/main',
    content,
  });
  assert.match(body, /^<!-- nfsu2-local-issue: ISSUE-0003 -->/);
  assert.equal(extractMirrorContent(body), content.trim());
});

test('appended conclusions produce an update while status-only edits do not', () => {
  const issue = parseIssueFile('context/issues/0003-invented.md', SAMPLE);
  const content = renderIssueContent(issue, { repository: 'owner/repo', branch: 'experimental/main' });
  const statusEdited = issue.status === 'open'
    ? SAMPLE.replace('- **Status:** open (all items answered below; waiting for review)', '- **Status:** fixed')
    : SAMPLE;
  const statusEditedContent = renderIssueContent(
    parseIssueFile('context/issues/0003-invented.md', statusEdited),
    { repository: 'owner/repo', branch: 'experimental/main' },
  );
  assert.equal(computeAppendedUpdate(content, statusEditedContent), '');

  const withConclusion = `${SAMPLE}\n## Next conclusion\n\nMore evidence appended.\n`;
  const nextContent = renderIssueContent(
    parseIssueFile('context/issues/0003-invented.md', withConclusion),
    { repository: 'owner/repo', branch: 'experimental/main' },
  );
  assert.equal(
    computeAppendedUpdate(content, nextContent),
    '## Next conclusion\n\nMore evidence appended.',
  );
});

test('rewriting earlier history produces no update comment', () => {
  const previous = '## Complaint\n\nOriginal wording.';
  const rewritten = '## Complaint\n\nDifferent wording.';
  assert.equal(computeAppendedUpdate(previous, rewritten), '');
});

test('update comment markers are stable for the same appended text', () => {
  assert.equal(
    syncUpdateMarker('ISSUE-0003', '## Next conclusion\n\nMore evidence.'),
    syncUpdateMarker('ISSUE-0003', '## Next conclusion\n\nMore evidence.'),
  );
  assert.notEqual(
    syncUpdateMarker('ISSUE-0003', '## Next conclusion\n\nMore evidence.'),
    syncUpdateMarker('ISSUE-0003', '## Next conclusion\n\nOther evidence.'),
  );
});

test('sync workflow runs on experimental/main issue changes without Projects access', () => {
  const workflow = readFileSync('.github/workflows/sync-issues.yml', 'utf8');
  const script = readFileSync('src/meta/scripts/sync-github-issues.mjs', 'utf8');
  assert.match(workflow, /branches: \[experimental\/main\]/);
  assert.match(workflow, /context\/issues\/\*\*/);
  assert.match(workflow, /secrets\.PROJECT_TOKEN \|\| github\.token/);
  assert.match(workflow, /node src\/meta\/scripts\/sync-github-issues\.mjs/);
  assert.doesNotMatch(workflow, /PROJECT_NUMBER|PROJECT_TITLE|PROJECT_OWNER/);
  assert.doesNotMatch(script, /GraphQLClient|addProjectV2ItemById|updateProjectV2ItemFieldValue|createProjectV2/);
});
