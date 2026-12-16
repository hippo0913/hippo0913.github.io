#!/usr/bin/env node
'use strict';

/**
 * 24x7 Cloud Scheduler for hippo0913.github.io GitHub Actions workflows.
 *
 * Designed to run on a dedicated cloud server (e.g. hippo-stock) via systemd
 * timer or cron using zero third-party npm packages (Node.js 22 built-in fetch).
 *
 * Dispatches GitHub `workflow_dispatch` events at exact Asia/Shanghai (CST)
 * slots (bypassing GitHub public-repo `schedule` queue lag & silent drops),
 * idempotently checking today's runs before firing so hourly safety-net checks
 * never double-publish.
 *
 * Auth:
 *   Reads `GH_BLOG_DISPATCH_TOKEN` (least-privilege Fine-grained PAT scoped to
 *   hippo0913/hippo0913.github.io `Actions: Read and write`) from env or
 *   `~/.env.secrets`.
 *
 * Usage:
 *   node tools/cloud-scheduler.mjs [--dry-run] [--status] [--sync-repo]
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const REPO = 'hippo0913/hippo0913.github.io';
const TZ = 'Asia/Shanghai';
const SECRETS_FILE = path.join(os.homedir(), '.env.secrets');
const LOG_DIR = path.join(os.homedir(), '.local', 'state', 'hippo-blog', 'logs');
const LOCK_PATH = path.join(os.tmpdir(), `hippo-blog-scheduler-${process.getuid?.() ?? 'user'}.lock`);
const REPO_LOCK_PATH =
  process.env.HIPPO_BLOG_REPO_LOCK || path.join(os.tmpdir(), `hippo-blog-repo-${process.getuid?.() ?? 'user'}.lock`);
const ACTIVE_STATUSES = new Set(['in_progress', 'queued', 'waiting', 'pending', 'requested']);
const MAX_DAILY_FAILURES_BEFORE_TRIP = 2;
const EARLY_TOLERANCE_HOURS = 2 / 60; // 2-minute early tolerance for timer jitter

const DRY_RUN = process.argv.includes('--dry-run');
const STATUS_ONLY = process.argv.includes('--status');
const SYNC_REPO = process.argv.includes('--sync-repo');

// Primary CST slots (GitHub native `schedule` crons are staggered +30m later as backup)
export const WORKFLOWS = [
  {
    file: 'sync-qiita.yml',
    label: 'Qiita (JA)',
    slots: [
      { triggerCst: 8 + 17 / 60 },
      { triggerCst: 19 + 17 / 60 },
    ],
  },
  {
    file: 'sync-zenn.yml',
    label: 'Zenn (JA)',
    slots: [{ triggerCst: 10 + 43 / 60 }],
  },
  {
    file: 'sync-cnblogs.yml',
    label: 'CNBlogs (CN)',
    slots: [
      { triggerCst: 10 + 17 / 60 },
      { triggerCst: 20 + 43 / 60 },
    ],
  },
  {
    file: 'sync-devto.yml',
    label: 'Dev.to (EN/FR/ES)',
    perLangMatch: true,
    slots: [
      { triggerCst: 15 + 19 / 60, lang: 'en', inputs: { lang: 'en' } },
      { triggerCst: 19 + 49 / 60, lang: 'fr', inputs: { lang: 'fr' } },
      { triggerCst: 21 + 19 / 60, lang: 'en', inputs: { lang: 'en' } },
      { triggerCst: 22 + 49 / 60, lang: 'es', inputs: { lang: 'es' } },
    ],
  },
  {
    file: 'sync-stats.yml',
    label: 'Stats & Feishu Digest',
    minStartCst: 22.5, // Only evening runs (>= 22:30 CST) satisfy the 23:13 daily digest
    slots: [{ triggerCst: 23 + 13 / 60 }],
  },
];

function loadSecretsEnv() {
  const env = {};
  if (!fs.existsSync(SECRETS_FILE)) return env;
  const raw = fs.readFileSync(SECRETS_FILE, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim().replace(/^export\s+/, '');
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    env[key] = val;
  }
  return env;
}

function getDispatchToken() {
  const fileEnv = loadSecretsEnv();
  return (
    process.env.GH_BLOG_DISPATCH_TOKEN ||
    fileEnv.GH_BLOG_DISPATCH_TOKEN ||
    ''
  ).trim();
}

export function getCstParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const map = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  const hour = Number(map.hour === '24' ? '0' : map.hour);
  const minute = Number(map.minute);
  return {
    dateStr: `${map.year}-${map.month}-${map.day}`,
    hourFloat: hour + minute / 60,
    isoLike: `${map.year}-${map.month}-${map.day} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} CST`,
  };
}

function acquireLock() {
  try {
    const fd = fs.openSync(LOCK_PATH, 'wx');
    fs.writeSync(fd, `${process.pid}\n`);
    fs.closeSync(fd);
    return true;
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
    try {
      const stat = fs.statSync(LOCK_PATH);
      if (Date.now() - stat.mtimeMs > 15 * 60 * 1000) {
        fs.unlinkSync(LOCK_PATH);
        const fd = fs.openSync(LOCK_PATH, 'wx');
        fs.writeSync(fd, `${process.pid}\n`);
        fs.closeSync(fd);
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }
}

function releaseLock() {
  try {
    fs.unlinkSync(LOCK_PATH);
  } catch {
    // ignore
  }
}

export function isIgnoredTitle(run) {
  return /\b(dry[_\s-]?run|skip[_\s-]?notify)\b/i.test(String(run.display_title || run.name || ''));
}

export function detectDevtoRunLang(run) {
  const title = String(run.display_title || run.name || '');
  const m = title.match(/\blang=(en|es|fr)\b/i) || title.match(/\((en|es|fr)\)/i);
  return m ? m[1].toLowerCase() : null;
}

export function pickMissingDevtoSlot(dueSlots, todayActive) {
  const activeByLang = {};
  let unknownLangRuns = 0;
  for (const r of todayActive) {
    const lg = detectDevtoRunLang(r);
    if (lg) activeByLang[lg] = (activeByLang[lg] || 0) + 1;
    else unknownLangRuns += 1;
  }

  if (unknownLangRuns === 0) {
    const seen = {};
    for (const s of dueSlots) {
      seen[s.lang] = (seen[s.lang] || 0) + 1;
      if ((activeByLang[s.lang] || 0) < seen[s.lang]) return s;
    }
    return null;
  }

  if (todayActive.length >= dueSlots.length) return null;
  return dueSlots[todayActive.length] || dueSlots[dueSlots.length - 1] || null;
}

async function ghApi(endpoint, token, { method = 'GET', body = null } = {}) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'hippo0913-cloud-scheduler',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';

  const res = await fetch(`https://api.github.com${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });

  if (res.status === 204) return null;
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`GitHub API ${method} ${endpoint} -> HTTP ${res.status}: ${text.slice(0, 240)}`);
  }
  return text ? JSON.parse(text) : null;
}

function syncRepoFastForward(log) {
  try {
    const out = execFileSync(
      'flock',
      [
        '-n',
        REPO_LOCK_PATH,
        'bash',
        '-lc',
        'if [ -n "$(git status --porcelain)" ]; then echo "SKIP_DIRTY"; exit 0; fi; git pull --ff-only origin master',
      ],
      {
        cwd: REPO_ROOT,
        encoding: 'utf8',
        timeout: 30_000,
      }
    ).trim();
    if (out === 'SKIP_DIRTY') {
      log('SKIP git pull: working tree has local modifications.');
    } else {
      log(`REPO sync: ${out.split('\n').pop()}`);
    }
  } catch (err) {
    if (err?.status === 1 && !err?.stderr) {
      log('SKIP git pull: repo lock busy with translate/optimize/feishu-bot.');
    } else {
      log(`WARN git pull failed: ${err?.message || err}`);
    }
  }
}

export async function collectWorkflowStatus(token = getDispatchToken()) {
  const now = getCstParts();
  const rows = [];
  for (const wf of WORKFLOWS) {
    const dueSlots = wf.slots.filter((s) => now.hourFloat + EARLY_TOLERANCE_HOURS >= s.triggerCst);
    const data = await ghApi(
      `/repos/${REPO}/actions/workflows/${encodeURIComponent(wf.file)}/runs?per_page=30`,
      token
    );
    const runs = Array.isArray(data?.workflow_runs) ? data.workflow_runs : [];
    const todayRuns = runs.filter((r) => {
      const createdCst = getCstParts(new Date(r.created_at));
      if (createdCst.dateStr !== now.dateStr) return false;
      if (isIgnoredTitle(r)) return false;
      if (typeof wf.minStartCst === 'number' && createdCst.hourFloat < wf.minStartCst) return false;
      return true;
    });
    const todayActive = todayRuns.filter(
      (r) => (r.status === 'completed' && r.conclusion === 'success') || ACTIVE_STATUSES.has(r.status)
    );
    const todayFailures = todayRuns.filter((r) => r.status === 'completed' && r.conclusion === 'failure');
    rows.push({
      wf,
      dueSlots,
      todayActive,
      todayFailures,
    });
  }
  return { now, rows };
}

async function main() {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  const now = getCstParts();
  const logFile = path.join(LOG_DIR, `cloud-scheduler-${now.dateStr}.log`);
  const log = (msg) => {
    const line = `[${now.isoLike}] ${msg}`;
    console.log(line);
    if (!STATUS_ONLY) {
      fs.appendFileSync(logFile, line + '\n', 'utf8');
    }
  };

  const token = getDispatchToken();
  if (!STATUS_ONLY && !DRY_RUN && !token) {
    log('FATAL: Missing GH_BLOG_DISPATCH_TOKEN in env or ~/.env.secrets');
    process.exitCode = 1;
    return;
  }

  if (STATUS_ONLY) {
    const { rows } = await collectWorkflowStatus(token);
    for (const { wf, dueSlots, todayActive, todayFailures } of rows) {
      const failNote = todayFailures.length ? ` (failures=${todayFailures.length})` : '';
      console.log(`${wf.label}: ${todayActive.length}/${dueSlots.length} due (${wf.slots.length}/day)${failNote}`);
    }
    return;
  }

  if (!acquireLock()) {
    log('Another cloud-scheduler instance is running, skipping.');
    return;
  }

  try {
    log(`Checking ${WORKFLOWS.length} cloud workflows (dryRun=${DRY_RUN}, tokenConfigured=${Boolean(token)})...`);
    let dispatched = 0;
    let errors = 0;

    for (const wf of WORKFLOWS) {
      const dueSlots = wf.slots.filter((s) => now.hourFloat + EARLY_TOLERANCE_HOURS >= s.triggerCst);
      const expected = dueSlots.length;
      try {
        const data = await ghApi(
          `/repos/${REPO}/actions/workflows/${encodeURIComponent(wf.file)}/runs?per_page=30`,
          token
        );
        const runs = Array.isArray(data?.workflow_runs) ? data.workflow_runs : [];
        const todayRuns = runs.filter((r) => {
          const createdCst = getCstParts(new Date(r.created_at));
          if (createdCst.dateStr !== now.dateStr) return false;
          if (isIgnoredTitle(r)) return false;
          if (typeof wf.minStartCst === 'number' && createdCst.hourFloat < wf.minStartCst) {
            return false;
          }
          return true;
        });

        const todayActive = todayRuns.filter(
          (r) => (r.status === 'completed' && r.conclusion === 'success') || ACTIVE_STATUSES.has(r.status)
        );
        const todayFailures = todayRuns.filter((r) => r.status === 'completed' && r.conclusion === 'failure');

        if (todayFailures.length >= MAX_DAILY_FAILURES_BEFORE_TRIP) {
          log(
            `CIRCUIT-BREAKER ${wf.label} (${wf.file}): ${todayFailures.length} failures today; skipping dispatch.`
          );
          continue;
        }

        let missingSlot = null;
        if (wf.perLangMatch) {
          missingSlot = pickMissingDevtoSlot(dueSlots, todayActive);
        } else if (todayActive.length < expected) {
          missingSlot = dueSlots[todayActive.length] || dueSlots[dueSlots.length - 1] || {};
        }

        if (!missingSlot) {
          log(`OK ${wf.label} (${wf.file}): ${todayActive.length}/${expected} due today`);
          continue;
        }

        const inputs = missingSlot.inputs || {};
        const inputNote = Object.keys(inputs).length ? ` [${JSON.stringify(inputs)}]` : '';

        if (DRY_RUN) {
          log(`[DRY-RUN] Would dispatch ${wf.label} (${wf.file})${inputNote}: ${todayActive.length}/${expected} due`);
          continue;
        }

        await ghApi(
          `/repos/${REPO}/actions/workflows/${encodeURIComponent(wf.file)}/dispatches`,
          token,
          {
            method: 'POST',
            body: { ref: 'master', inputs },
          }
        );
        dispatched += 1;
        log(`DISPATCHED ${wf.label} (${wf.file})${inputNote}: had ${todayActive.length}/${expected} due`);
      } catch (err) {
        errors += 1;
        log(`ERROR ${wf.label} (${wf.file}): ${err?.message || err}`);
      }
    }

    if (SYNC_REPO && !DRY_RUN) {
      syncRepoFastForward(log);
    }

    log(`Done: dispatched=${dispatched}, errors=${errors}`);
    if (errors > 0) process.exitCode = 1;
  } finally {
    releaseLock();
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error(`[cloud-scheduler] Fatal: ${err?.message || err}`);
    process.exit(1);
  });
}
