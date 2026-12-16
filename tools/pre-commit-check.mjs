#!/usr/bin/env node
/**
 * Repository pre-commit safety guardrail (zero external dependencies).
 *
 * Blocks accidental commits of:
 *  1. Private/untracked operational directories (republish/, .env.secrets, .marscode/, tmp/)
 *  2. Hardcoded API tokens, PATs, or private key blocks in added diff lines
 *  3. Posts currently locked under an active SEO cooldown in tools/optimization-experiments.json
 *     (override intentionally via ALLOW_COOLDOWN_EDIT=1)
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

const FORBIDDEN_PATH_PATTERNS = [
  { name: 'private republish directory', re: /^republish\// },
  { name: 'secrets file', re: /(^|\/)\.env\.secrets$/ },
  { name: 'local IDE scratch (.marscode)', re: /^\.marscode\// },
  { name: 'temporary directory (tmp/)', re: /^tmp\// },
];

const SECRET_PATTERNS = [
  { name: 'OpenAI/Anthropic style key', re: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
  { name: 'GitHub classic PAT', re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/ },
  { name: 'GitHub fine-grained PAT', re: /\bgithub_pat_[A-Za-z0-9_]{30,}\b/ },
  { name: 'Google API key', re: /\bAIza[0-9A-Za-z_-]{20,}\b/ },
  { name: 'AWS access key', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'Yandex OAuth token', re: /\by0__[A-Za-z0-9_-]{20,}\b/ },
  { name: 'Feishu Bot Webhook URL', re: /https:\/\/open\.feishu\.cn\/open-apis\/bot\/v2\/hook\/[0-9a-f-]{20,}/i },
  { name: 'Base64 Google Service Account JSON', re: /\beyJ0eXBlIjoi[A-Za-z0-9+/=]{40,}\b/ },
  { name: 'Private key block', re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  {
    name: 'Hardcoded platform/Feishu secret assignment',
    re: /\b(?:FEISHU_WEBHOOK_SECRET|FEISHU_BLOG_APP_SECRET|QIITA_TOKEN|DEVTO_API_KEY|CNBLOGS_TOKEN|BING_WEBMASTER_API_KEY|BAIDU_PUSH_TOKEN|GH_BLOG_DISPATCH_TOKEN|GH_STATS_TOKEN)\s*[:=]\s*['"]?[A-Za-z0-9_+/=-]{16,}['"]?/,
    ignoreRe: /(?:YOUR_|EXAMPLE|PLACEHOLDER|DUMMY|REDACTED|TEST_TOKEN|xxxx|\$\{\{|<[A-Za-z0-9_-]+>)/i,
  },
];

export function getCstDateStr(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return fmt.format(date);
}

export function checkForbiddenPaths(stagedFiles) {
  const errors = [];
  for (const file of stagedFiles) {
    const norm = String(file || '').replace(/\\/g, '/');
    for (const rule of FORBIDDEN_PATH_PATTERNS) {
      if (rule.re.test(norm)) {
        errors.push(`Forbidden path staged (${rule.name}): ${norm}`);
      }
    }
  }
  return errors;
}

export function checkCooldownLocks(stagedFiles, experimentsDoc, todayStr = getCstDateStr(), allowOverride = false) {
  if (allowOverride) return [];
  const exps = Array.isArray(experimentsDoc?.experiments) ? experimentsDoc.experiments : [];
  const lockedByPath = new Map();
  for (const exp of exps) {
    if (exp?.status === 'observing' && exp.filePath && exp.cooldownUntil && todayStr < exp.cooldownUntil) {
      lockedByPath.set(String(exp.filePath).replace(/\\/g, '/'), exp);
    }
  }
  const errors = [];
  for (const file of stagedFiles) {
    const norm = String(file || '').replace(/\\/g, '/');
    const exp = lockedByPath.get(norm);
    if (exp) {
      errors.push(
        `SEO cooldown lock active until ${exp.cooldownUntil} for ${norm} (${exp.id}). Set ALLOW_COOLDOWN_EDIT=1 to override intentionally.`
      );
    }
  }
  return errors;
}

export function checkAddedLinesForSecrets(addedLinesByFile) {
  const errors = [];
  for (const [file, lines] of Object.entries(addedLinesByFile)) {
    const norm = String(file || '').replace(/\\/g, '/');
    if (norm.startsWith('tests/')) continue;
    for (const line of lines) {
      for (const pat of SECRET_PATTERNS) {
        if (pat.re.test(line) && (!pat.ignoreRe || !pat.ignoreRe.test(line))) {
          errors.push(`Possible secret leak (${pat.name}) in staged file: ${norm}`);
        }
      }
    }
  }
  return errors;
}

function getStagedFiles() {
  const out = execFileSync('git', ['diff', '--cached', '--name-only', '--diff-filter=ACMR'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  }).trim();
  return out ? out.split(/\r?\n/).filter(Boolean) : [];
}

function getStagedAddedLines(stagedFiles) {
  const result = {};
  for (const file of stagedFiles) {
    let diff = '';
    try {
      diff = execFileSync('git', ['diff', '--cached', '-U0', '--', file], {
        cwd: REPO_ROOT,
        encoding: 'utf8',
        maxBuffer: 10 * 1024 * 1024,
      });
    } catch {
      continue;
    }
    const added = [];
    for (const line of diff.split(/\r?\n/)) {
      if (line.startsWith('+') && !line.startsWith('+++')) {
        added.push(line.slice(1));
      }
    }
    if (added.length) result[file] = added;
  }
  return result;
}

function main() {
  const stagedFiles = getStagedFiles();
  if (stagedFiles.length === 0) return;

  const errors = [...checkForbiddenPaths(stagedFiles)];

  const expPath = path.join(REPO_ROOT, 'tools', 'optimization-experiments.json');
  if (fs.existsSync(expPath)) {
    const expDoc = JSON.parse(fs.readFileSync(expPath, 'utf8'));
    errors.push(
      ...checkCooldownLocks(stagedFiles, expDoc, getCstDateStr(), process.env.ALLOW_COOLDOWN_EDIT === '1')
    );
  }

  const addedByFile = getStagedAddedLines(stagedFiles);
  errors.push(...checkAddedLinesForSecrets(addedByFile));

  if (errors.length > 0) {
    console.error('[pre-commit] Commit blocked by safety guardrail:');
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }
}

const IS_MAIN = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (IS_MAIN) {
  main();
}
