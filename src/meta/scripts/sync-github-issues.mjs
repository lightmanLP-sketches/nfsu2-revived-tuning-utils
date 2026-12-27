// Mirror context/issues/NNNN-*.md from experimental/main to GitHub Issues.
//
// Local issue files remain the source of truth. The GitHub issue body mirrors
// the full local file. When a later sync appends new content, the appended part
// is posted as a comment exactly once. The managed issue is closed when its
// local status is fixed/wontfix.
// Labels come only from context/issues/labels.json; issue open/closed state
// replaces the old status:* labels, and each issue gets one top-level area label.
//
// Environment (set by .github/workflows/sync-issues.yml):
//   GH_TOKEN            PAT or GitHub token with Issues write
//   GITHUB_REPOSITORY   owner/repo
//   SYNC_BRANCH         branch used for source links (default experimental/main)
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const REPOSITORY_ROOT = process.env.GITHUB_WORKSPACE || process.cwd();
const ISSUES_DIR = path.join(REPOSITORY_ROOT, 'context', 'issues');
const LABEL_CATALOG_FILE = path.join(ISSUES_DIR, 'labels.json');
const ISSUE_FILE = /^(\d{4})-(.+)\.md$/;
const SOURCE_MARKER = /^<!--\s*nfsu2-local-issue:\s*(ISSUE-\d{4})\s*-->$/;
const END_MARKER = /^<!--\s*nfsu2-local-issue-end\s*-->$/;
// status: is legacy managed prefix, kept here so old status labels are removed.
const MANAGED_LABEL = /^(?:status|source|kind|area):/;
const VALID_STATUSES = new Set(['open', 'fixed', 'wontfix']);
const LABEL_GROUPS = new Set(['kind', 'source', 'area']);

export function parseIssueFile(filePath, text) {
  const fileName = filePath.split(/[\\/]/).pop();
  const match = fileName.match(ISSUE_FILE);
  if (!match) throw new Error(`${filePath}: not an issue file`);
  const number = match[1];
  const id = `ISSUE-${number}`;
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const heading = lines[0]?.match(/^#\s+(ISSUE-\d{4})\s+[—-]\s+(.+?)\s*$/);
  const title = heading ? heading[2] : match[2].replace(/-/g, ' ');
  const metadata = {};
  for (const line of lines) {
    const found = line.match(/^- \*\*(Source|Kind|Status|Area):\*\*\s*(.*)$/);
    if (found) metadata[found[1].toLowerCase()] = found[2].trim();
  }
  const rawStatus = metadata.status || 'open';
  const status = rawStatus.split(/\s+/)[0].toLowerCase();
  if (!VALID_STATUSES.has(status)) {
    throw new Error(`${filePath}: unsupported status "${rawStatus}"`);
  }
  const relativePath = `context/issues/${fileName}`;
  return {
    id,
    number,
    fileName,
    relativePath,
    title,
    titleWithId: `${id} — ${title}`,
    kind: (metadata.kind || 'issue').toLowerCase(),
    source: metadata.source || 'developer',
    status,
    rawStatus,
    area: metadata.area || '',
    body: normalized.trim(),
  };
}

export function loadLocalIssues(directory = ISSUES_DIR) {
  return readdirSync(directory)
    .filter((name) => ISSUE_FILE.test(name))
    .sort()
    .map((name) => parseIssueFile(path.join(directory, name), readFileSync(path.join(directory, name), 'utf8')));
}

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function loadLabelCatalog(file = LABEL_CATALOG_FILE) {
  const parsed = JSON.parse(readFileSync(file, 'utf8'));
  if (!parsed || !Array.isArray(parsed.labels)) {
    throw new Error(`${file}: expected { "labels": [...] }`);
  }
  const labels = [];
  const byName = new Map();
  const lookup = new Map();
  for (const entry of parsed.labels) {
    if (!entry || typeof entry.name !== 'string') throw new Error(`${file}: label without a name`);
    const separator = entry.name.indexOf(':');
    const group = separator > 0 ? entry.name.slice(0, separator) : '';
    if (!LABEL_GROUPS.has(group) || entry.group !== group) {
      throw new Error(`${file}: ${entry.name}: invalid group`);
    }
    if (entry.name.length > 50) throw new Error(`${file}: ${entry.name}: label name is longer than 50 characters`);
    if (!/^[0-9a-f]{6}$/i.test(entry.color || '')) {
      throw new Error(`${file}: ${entry.name}: color must be 6 hex digits`);
    }
    if (!entry.description || !String(entry.description).trim()) {
      throw new Error(`${file}: ${entry.name}: description is required`);
    }
    if (byName.has(entry.name)) throw new Error(`${file}: duplicate label ${entry.name}`);
    labels.push(entry);
    byName.set(entry.name, entry);
    const canonical = entry.name.slice(group.length + 1);
    const aliases = new Set([canonical, ...(entry.aliases || [])]);
    for (const alias of aliases) {
      const key = `${group}:${slugify(alias)}`;
      if (!key || key.endsWith(':')) throw new Error(`${file}: ${entry.name}: empty alias`);
      if (lookup.has(key) && lookup.get(key) !== entry.name) {
        throw new Error(`${file}: ${entry.name}: alias collides with ${lookup.get(key)}`);
      }
      lookup.set(key, entry.name);
    }
  }
  return { labels, byName, lookup };
}

export function labelsForIssue(issue, catalog = loadLabelCatalog()) {
  const resolve = (group, value) => {
    const key = `${group}:${slugify(value)}`;
    const label = catalog.lookup.get(key);
    if (!label) {
      throw new Error(
        `${issue.id}: ${group} "${value}" is not defined in context/issues/labels.json; reuse an existing label instead of adding a new one`,
      );
    }
    return label;
  };
  const areaPart = (issue.area || '').split('/')[0].trim();
  if (!areaPart) throw new Error(`${issue.id}: an Area from context/issues/labels.json is required`);
  return [
    resolve('kind', issue.kind),
    resolve('source', issue.source),
    resolve('area', areaPart),
  ];
}

export function rewriteRelativeLinks(markdown, filePath, repository, branch) {
  const directory = path.posix.dirname(filePath);
  return markdown.replace(/(!?\[[^\]]*\]\()([^)]+)(\))/g, (match, prefix, target, suffix) => {
    const trimmed = target.trim();
    if (/^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(trimmed)) return match;
    const hashIndex = trimmed.indexOf('#');
    const linkPath = hashIndex >= 0 ? trimmed.slice(0, hashIndex) : trimmed;
    const anchor = hashIndex >= 0 ? trimmed.slice(hashIndex) : '';
    if (!linkPath) return match;
    const resolved = path.posix.normalize(path.posix.join(directory, linkPath));
    if (resolved.startsWith('..')) return match;
    const encoded = resolved.split('/').map(encodeURIComponent).join('/');
    const url = `https://github.com/${repository}/blob/${branch}/${encoded}${anchor}`;
    return `${prefix}${url}${suffix}`;
  });
}

export function renderIssueContent(issue, { repository, branch = 'experimental/main' }) {
  return rewriteRelativeLinks(issue.body, issue.relativePath, repository, branch);
}

export function renderIssueBody(issue, { repository, branch = 'experimental/main', content }) {
  const mirrored = content ?? renderIssueContent(issue, { repository, branch });
  const sourceUrl = `https://github.com/${repository}/blob/${branch}/${issue.relativePath}`;
  const lines = [
    `<!-- nfsu2-local-issue: ${issue.id} -->`,
    mirrored,
    '<!-- nfsu2-local-issue-end -->',
    '',
    '---',
    `_Mirrored from [\`${issue.relativePath}\`](${sourceUrl}) on \`${branch}\`._`,
  ];
  return lines.join('\n');
}

export function extractMirrorContent(body) {
  const normalized = (body || '').replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const start = lines.findIndex((line) => SOURCE_MARKER.test(line.trim()));
  if (start < 0) return null;
  const end = lines.findIndex((line, index) => index > start && END_MARKER.test(line.trim()));
  if (end < 0) return null;
  return lines.slice(start + 1, end).join('\n').trim();
}

export function withoutStatusLine(markdown) {
  return (markdown || '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => !line.startsWith('- **Status:**'))
    .join('\n')
    .trim();
}

export function computeAppendedUpdate(previousContent, nextContent) {
  const previous = withoutStatusLine(previousContent);
  const next = withoutStatusLine(nextContent);
  if (!previous || !next.startsWith(previous)) return '';
  return next.slice(previous.length).trim();
}

export function syncUpdateMarker(issueId, appended) {
  const digest = createHash('sha256').update(appended).digest('hex').slice(0, 16);
  return `<!-- nfsu2-sync-update: ${issueId}:${digest} -->`;
}

export function renderUpdateComment(issue, appended) {
  const marker = syncUpdateMarker(issue.id, appended);
  return [
    `Update synced from \`${issue.relativePath}\` on \`experimental/main\`:`,
    '',
    appended,
    '',
    marker,
  ].join('\n');
}

function remoteIssueId(body) {
  const match = (body || '').match(/<!--\s*nfsu2-local-issue:\s*(ISSUE-\d{4})\s*-->/);
  return match ? match[1] : null;
}

function expectedIssueState(issue) {
  if (issue.status === 'open') return { state: 'open', stateReason: null };
  if (issue.status === 'fixed') return { state: 'closed', stateReason: 'completed' };
  return { state: 'closed', stateReason: 'not_planned' };
}

class GitHubRestClient {
  constructor({ token, repository, apiUrl = process.env.GITHUB_API_URL || 'https://api.github.com' }) {
    this.token = token;
    this.repository = repository;
    this.apiUrl = apiUrl;
    this.ensuredLabels = new Set();
  }

  async request(method, apiPath, body, { allowNotFound = false } = {}) {
    const headers = {
      Authorization: `Bearer ${this.token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'nfsu2-tuning-issue-sync',
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${this.apiUrl}${apiPath}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    if (response.status === 404 && allowNotFound) return null;
    if (!response.ok) {
      throw new Error(`${method} ${apiPath} failed with ${response.status}: ${text}`);
    }
    return text ? JSON.parse(text) : null;
  }

  async paginate(apiPath) {
    const items = [];
    for (let page = 1; ; page++) {
      const separator = apiPath.includes('?') ? '&' : '?';
      const batch = await this.request('GET', `${apiPath}${separator}per_page=100&page=${page}`);
      items.push(...batch);
      if (batch.length < 100) return items;
    }
  }

  async listIssues() {
    const issues = await this.paginate(`/repos/${this.repository}/issues?state=all`);
    return issues.filter((issue) => !issue.pull_request);
  }

  async listComments(issueNumber) {
    return this.paginate(`/repos/${this.repository}/issues/${issueNumber}/comments`);
  }

  async ensureLabel(spec) {
    const { name, color, description } = spec;
    if (this.ensuredLabels.has(name)) return;
    const encoded = encodeURIComponent(name);
    const existing = await this.request('GET', `/repos/${this.repository}/labels/${encoded}`, undefined, {
      allowNotFound: true,
    });
    if (!existing) {
      await this.request('POST', `/repos/${this.repository}/labels`, { name, color, description });
    } else if (
      existing.color?.toLowerCase() !== color.toLowerCase() ||
      existing.description !== description
    ) {
      await this.request('PATCH', `/repos/${this.repository}/labels/${encoded}`, { color, description });
    }
    this.ensuredLabels.add(name);
  }

  async createIssue(issue, body, labels) {
    return this.request('POST', `/repos/${this.repository}/issues`, {
      title: issue.titleWithId,
      body,
      labels,
    });
  }

  async updateIssue(number, payload) {
    return this.request('PATCH', `/repos/${this.repository}/issues/${number}`, payload);
  }

  async createComment(number, body) {
    return this.request('POST', `/repos/${this.repository}/issues/${number}/comments`, { body });
  }
}

function sameLabelSet(left, right) {
  const first = [...new Set(left)].sort();
  const second = [...new Set(right)].sort();
  return first.length === second.length && first.every((value, index) => value === second[index]);
}

class IssueSynchronizer {
  constructor({ client, repository, branch, catalog = loadLabelCatalog() }) {
    this.client = client;
    this.repository = repository;
    this.branch = branch;
    this.catalog = catalog;
  }

  async sync(issue, existing) {
    const content = renderIssueContent(issue, { repository: this.repository, branch: this.branch });
    const body = renderIssueBody(issue, { repository: this.repository, branch: this.branch, content });
    const managedLabels = labelsForIssue(issue, this.catalog);
    for (const label of managedLabels) {
      const spec = this.catalog.byName.get(label);
      await this.client.ensureLabel(spec);
    }

    if (!existing) {
      const created = await this.client.createIssue(issue, body, managedLabels);
      return { issue, number: created.number, action: 'created' };
    }

    const existingLabels = (existing.labels || []).map((label) => label.name);
    const labels = [
      ...new Set([...existingLabels.filter((name) => !MANAGED_LABEL.test(name)), ...managedLabels]),
    ];
    const expected = expectedIssueState(issue);
    const payload = {};
    if (existing.title !== issue.titleWithId) payload.title = issue.titleWithId;
    if ((existing.body || '').trim() !== body.trim()) payload.body = body;
    if (!sameLabelSet(existingLabels, labels)) payload.labels = labels;
    if (existing.state !== expected.state) payload.state = expected.state;
    if (expected.stateReason && existing.state_reason !== expected.stateReason) {
      payload.state_reason = expected.stateReason;
    }
    let action = 'unchanged';
    if (Object.keys(payload).length > 0) {
      await this.client.updateIssue(existing.number, payload);
      action = 'updated';
    }

    const previousContent = extractMirrorContent(existing.body);
    if (previousContent !== null) {
      const appended = computeAppendedUpdate(previousContent, content);
      if (appended) {
        const marker = syncUpdateMarker(issue.id, appended);
        const comments = await this.client.listComments(existing.number);
        if (!comments.some((comment) => (comment.body || '').includes(marker))) {
          await this.client.createComment(existing.number, renderUpdateComment(issue, appended));
          action = action === 'unchanged' ? 'commented' : 'updated+commented';
        }
      }
    }

    return { issue, number: existing.number, action };
  }
}

export async function main() {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  const repository = process.env.GITHUB_REPOSITORY;
  if (!token) throw new Error('GH_TOKEN or GITHUB_TOKEN is required');
  if (!repository || !repository.includes('/')) throw new Error('GITHUB_REPOSITORY must be owner/repo');
  const branch = process.env.SYNC_BRANCH || 'experimental/main';

  const rest = new GitHubRestClient({ token, repository });
  const localIssues = loadLocalIssues();
  const remoteIssues = await rest.listIssues();
  const remoteById = new Map();
  for (const remote of remoteIssues) {
    const id = remoteIssueId(remote.body);
    if (id && !remoteById.has(id)) remoteById.set(id, remote);
  }

  const synchronizer = new IssueSynchronizer({ client: rest, repository, branch });
  for (const issue of localIssues) {
    const result = await synchronizer.sync(issue, remoteById.get(issue.id) ?? null);
    console.log(`${issue.id}: ${result.action} (#${result.number})`);
  }
}

const invokedDirectly = path.basename(process.argv[1] || '') === 'sync-github-issues.mjs';
if (invokedDirectly) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
