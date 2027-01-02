import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_FRESHNESS_SNAPSHOT_REL_PATH,
  validateLinkCheckSnapshot,
} from './content-freshness.mjs';

export const DEFAULT_STATS_BRANCH = 'stats-data';
export const DEFAULT_REMOTE = 'origin';
export const DEFAULT_PUSH_MAX_RETRIES = 2;

export const STATS_FILES = [
  { branchPath: 'data.json', localRelPath: 'source/stats/data.json', required: true },
  { branchPath: 'analytics-snapshot.json', localRelPath: 'tools/analytics-snapshot.json', required: true },
  { branchPath: 'analytics-history.json', localRelPath: 'tools/analytics-history.json', required: true },
  {
    branchPath: 'content-freshness-snapshot.json',
    localRelPath: DEFAULT_FRESHNESS_SNAPSHOT_REL_PATH,
    required: false,
  },
];

export const STATS_BRANCH_RAW_URL =
  'https://raw.githubusercontent.com/hippo0913/hippo0913.github.io/stats-data/data.json';
export const STATS_BRANCH_CDN_URL =
  'https://cdn.jsdelivr.net/gh/hippo0913/hippo0913.github.io@stats-data/data.json';

function git(repoRoot, args, { input, env, allowFailure = false } = {}) {
  try {
    return execFileSync('git', args, {
      cwd: repoRoot,
      input,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, LANGUAGE: 'C', LC_MESSAGES: 'C', ...env },
    });
  } catch (err) {
    if (allowFailure) return null;
    const stderr = (err.stderr || '').toString().trim();
    const stdout = (err.stdout || '').toString().trim();
    throw new Error(`git ${args.join(' ')} failed: ${stderr || stdout || err.message}`);
  }
}

export function isNonFastForwardPushError(err) {
  const msg = String(err?.message || err || '');
  if (
    /\[remote rejected\]/i.test(msg) &&
    !/non-fast-forward|fetch first|cannot lock ref|failed to update ref/i.test(msg)
  ) {
    return false;
  }
  return /non-fast-forward|fetch first|\[rejected\]|updates were rejected|cannot lock ref|failed to update ref/i.test(
    msg,
  );
}

export function validateStatsPayloads(repoRoot, files = STATS_FILES) {
  const checked = [];
  for (const entry of files) {
    const absPath = path.join(repoRoot, entry.localRelPath);
    if (!fs.existsSync(absPath)) {
      if (entry.required) {
        throw new Error(`Missing required stats file: ${entry.localRelPath}`);
      }
      continue;
    }
    const raw = fs.readFileSync(absPath, 'utf8');
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      throw new Error(`Invalid JSON in ${entry.localRelPath}: ${err.message}`);
    }
    if (entry.branchPath === 'data.json') {
      if (raw.includes('/spost/')) {
        throw new Error('Found unnormalized /spost/ URL in source/stats/data.json');
      }
      if (!parsed?.overview || typeof parsed.overview.totalViews !== 'number' || parsed.overview.totalViews <= 0) {
        throw new Error('Invalid overview.totalViews in source/stats/data.json');
      }
    }
    if (entry.branchPath === 'content-freshness-snapshot.json') {
      const check = validateLinkCheckSnapshot(parsed);
      if (!check.ok) {
        throw new Error(`Invalid content-freshness-snapshot.json in ${entry.localRelPath}: ${check.error}`);
      }
    }
    checked.push({ ...entry, absPath, raw, parsed });
  }
  return checked;
}

export function fetchRemoteStatsTip(repoRoot, { remote = DEFAULT_REMOTE, branch = DEFAULT_STATS_BRANCH } = {}) {
  const fetched = git(repoRoot, ['fetch', '--no-tags', remote, `refs/heads/${branch}:refs/remotes/${remote}/${branch}`], {
    allowFailure: true,
  });
  if (fetched === null) return null;
  const sha = git(repoRoot, ['rev-parse', '--verify', `refs/remotes/${remote}/${branch}`], { allowFailure: true });
  return sha ? sha.trim() : null;
}

export function pullStatsFromBranch(
  repoRoot,
  { remote = DEFAULT_REMOTE, branch = DEFAULT_STATS_BRANCH, optional = false, files = STATS_FILES } = {},
) {
  const tip = fetchRemoteStatsTip(repoRoot, { remote, branch });
  if (!tip) {
    if (optional) {
      return { pulled: false, tip: null, files: [] };
    }
    throw new Error(`Remote stats branch ${remote}/${branch} not found.`);
  }

  const written = [];
  for (const entry of files) {
    const content = git(repoRoot, ['show', `${tip}:${entry.branchPath}`], { allowFailure: true });
    if (content === null) {
      if (entry.required && !optional) {
        throw new Error(`Missing ${entry.branchPath} in ${remote}/${branch} (${tip})`);
      }
      continue;
    }
    JSON.parse(content);
    const absPath = path.join(repoRoot, entry.localRelPath);
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, content, 'utf8');
    written.push(entry.localRelPath);
  }
  return { pulled: true, tip, files: written };
}

export function pushStatsToBranch(
  repoRoot,
  {
    remote = DEFAULT_REMOTE,
    branch = DEFAULT_STATS_BRANCH,
    message = 'chore(stats): refresh dashboard stats data',
    dryRun = false,
    authorName = process.env.GIT_AUTHOR_NAME || 'hippo0913',
    authorEmail = process.env.GIT_AUTHOR_EMAIL || 'hippo0913@users.noreply.github.com',
    files = STATS_FILES,
    maxRetries = DEFAULT_PUSH_MAX_RETRIES,
  } = {},
) {
  const checked = validateStatsPayloads(repoRoot, files);
  const retries = Number.isInteger(maxRetries) && maxRetries >= 0 ? maxRetries : DEFAULT_PUSH_MAX_RETRIES;

  const treeLines = [];
  for (const entry of checked) {
    const blobSha = git(repoRoot, ['hash-object', '-w', '--stdin'], { input: entry.raw }).trim();
    treeLines.push(`100644 blob ${blobSha}\t${entry.branchPath}`);
  }
  const treeSha = git(repoRoot, ['mktree'], { input: `${treeLines.join('\n')}\n` }).trim();

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const parentTip = fetchRemoteStatsTip(repoRoot, { remote, branch });

    if (parentTip) {
      const parentTree = git(repoRoot, ['rev-parse', `${parentTip}^{tree}`], { allowFailure: true })?.trim();
      if (parentTree && parentTree === treeSha) {
        return {
          committed: false,
          pushed: false,
          skipped: true,
          reason: 'no-changes',
          tip: parentTip,
          treeSha,
          ...(attempt > 0 ? { retries: attempt } : {}),
        };
      }
    }

    if (dryRun) {
      return {
        committed: false,
        pushed: false,
        dryRun: true,
        parentTip,
        treeSha,
        files: checked.map((c) => c.branchPath),
      };
    }

    const commitArgs = ['commit-tree', treeSha, '-m', message];
    if (parentTip) {
      commitArgs.splice(2, 0, '-p', parentTip);
    }
    const commitSha = git(repoRoot, commitArgs, {
      env: {
        GIT_AUTHOR_NAME: authorName,
        GIT_AUTHOR_EMAIL: authorEmail,
        GIT_COMMITTER_NAME: authorName,
        GIT_COMMITTER_EMAIL: authorEmail,
      },
    }).trim();

    try {
      git(repoRoot, ['push', remote, `${commitSha}:refs/heads/${branch}`]);
    } catch (err) {
      if (attempt < retries && isNonFastForwardPushError(err)) {
        continue;
      }
      throw err;
    }

    git(repoRoot, ['update-ref', `refs/remotes/${remote}/${branch}`, commitSha], { allowFailure: true });

    return {
      committed: true,
      pushed: true,
      commitSha,
      parentTip,
      treeSha,
      retries: attempt,
      files: checked.map((c) => c.branchPath),
    };
  }
}
