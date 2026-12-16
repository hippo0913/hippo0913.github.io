#!/usr/bin/env node
'use strict';

/**
 * Shared GitHub Actions `schedule` deduplication helper.
 *
 * When a workflow is triggered by GitHub's native `schedule` (acting as a
 * secondary backup behind our 24x7 cloud scheduler on hippo-stock), this script
 * checks whether a non-dry-run / non-skip-notify run already succeeded or is
 * actively running within the last `--hours` window.
 *
 * Writes `skip=true|false` to `$GITHUB_OUTPUT` (when set) and always exits 0
 * (fail-open on transient GitHub API errors so backup runs are never swallowed).
 *
 * Usage:
 *   node tools/check-schedule-dedup.mjs --workflow sync-qiita.yml --hours 6 [--lang en]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function parseArgs(argv) {
  const opts = { workflow: '', hours: 6, lang: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--workflow' && argv[i + 1]) {
      opts.workflow = argv[++i];
    } else if (a === '--hours' && argv[i + 1]) {
      opts.hours = Number(argv[++i]);
    } else if (a === '--lang' && argv[i + 1]) {
      opts.lang = argv[++i].toLowerCase();
    }
  }
  return opts;
}

function writeOutput(skip, reason) {
  const outFile = process.env.GITHUB_OUTPUT;
  if (outFile) {
    fs.appendFileSync(outFile, `skip=${skip ? 'true' : 'false'}\n`, 'utf8');
  }
  console.log(`[schedule-dedup] skip=${skip ? 'true' : 'false'} (${reason})`);
}

export function isIgnoredTitle(title) {
  return /\b(dry[_\s-]?run|skip[_\s-]?notify)\b/i.test(String(title || ''));
}

export function matchesLang(title, lang) {
  if (!lang) return true;
  const text = String(title || '');
  const m = text.match(/\blang=(en|es|fr)\b/i) || text.match(/\((en|es|fr)\)/i);
  return m ? m[1].toLowerCase() === lang : false;
}

export function findCoveringRun(runs, { curRunId = 0, hours = 6, lang = '', nowMs = Date.now() } = {}) {
  const cutoffMs = nowMs - hours * 3600 * 1000;
  const activeStatuses = new Set(['in_progress', 'queued', 'waiting', 'pending', 'requested']);
  return (Array.isArray(runs) ? runs : []).find((r) => {
    if (Number(r.id) === curRunId) return false;
    const isCompletedSuccess = r.status === 'completed' && r.conclusion === 'success';
    const isActive = activeStatuses.has(r.status);
    if (!isCompletedSuccess && !isActive) return false;
    const title = r.display_title || r.name || '';
    if (isIgnoredTitle(title)) return false;
    if (!matchesLang(title, lang)) return false;
    const createdMs = Date.parse(r.created_at || '');
    return Number.isFinite(createdMs) && createdMs >= cutoffMs;
  }) || null;
}

async function main() {
  const { workflow, hours, lang } = parseArgs(process.argv.slice(2));
  const eventName = process.env.GITHUB_EVENT_NAME || '';

  if (eventName !== 'schedule') {
    writeOutput(false, `event=${eventName || 'local'} (not schedule)`);
    return;
  }
  if (!workflow || !Number.isFinite(hours) || hours <= 0) {
    writeOutput(false, 'invalid arguments; fail-open');
    return;
  }

  const repo = process.env.GITHUB_REPOSITORY || 'hippo0913/hippo0913.github.io';
  const curRunId = Number(process.env.GITHUB_RUN_ID || 0);
  const token = (process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '').trim();
  const url = `https://api.github.com/repos/${repo}/actions/workflows/${encodeURIComponent(workflow)}/runs?per_page=25`;

  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'hippo0913-schedule-dedup',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(url, { headers, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) {
    writeOutput(false, `GitHub API HTTP ${res.status}; fail-open`);
    return;
  }

  const payload = await res.json();
  const runs = Array.isArray(payload?.workflow_runs) ? payload.workflow_runs : [];
  const dup = findCoveringRun(runs, { curRunId, hours, lang });

  if (dup) {
    writeOutput(
      true,
      `already covered by run #${dup.id} (${dup.event}, ${dup.status}/${dup.conclusion || 'active'}, created=${dup.created_at}) within ${hours}h`
    );
  } else {
    writeOutput(false, `no covering run in last ${hours}h${lang ? ` for lang=${lang}` : ''}`);
  }
}

const IS_MAIN = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (IS_MAIN) {
  main().catch((err) => {
    writeOutput(false, `unexpected error: ${err?.message || err}; fail-open`);
  });
}
