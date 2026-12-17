#!/usr/bin/env node
/**
 * GEO (Generative Engine Optimization) monthly citation audit validator & reporter.
 *
 * Usage:
 *   node tools/geo-audit-report.mjs [--validate] [--json] [--ledger=<path>]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const DEFAULT_LEDGER = path.join(REPO_ROOT, 'tools/geo-audit-ledger.json');
const DEFAULT_PUBLIC = path.join(REPO_ROOT, 'public');
const VALID_SCORES = new Set([0, 1, 2]);
const VALID_ENGINE_STATUS = new Set(['audited', 'auth_required', 'captcha_blocked', 'skipped']);

export function urlToPublicFile(targetUrl, publicDir = DEFAULT_PUBLIC) {
  const parsed = new URL(targetUrl);
  const rel = parsed.pathname.replace(/^\/+/, '').replace(/\/+$/, '');
  return path.join(publicDir, rel, 'index.html');
}

export function validateGeoLedger(ledger, { publicDir = '' } = {}) {
  const errors = [];
  if (!ledger || typeof ledger !== 'object') {
    return ['Ledger root must be a JSON object'];
  }
  const questions = Array.isArray(ledger.questions) ? ledger.questions : [];
  if (questions.length < 10) {
    errors.push(`Expected at least 10 audit questions, found ${questions.length}`);
  }
  const qIds = new Set();
  for (const q of questions) {
    if (!q.id || !q.query || !q.targetUrl || !q.pillar || !q.lang) {
      errors.push(`Question missing required fields: ${JSON.stringify(q)}`);
      continue;
    }
    if (qIds.has(q.id)) errors.push(`Duplicate question id: ${q.id}`);
    qIds.add(q.id);
    if (!String(q.targetUrl).startsWith('https://hippo0913.com/')) {
      errors.push(`${q.id}: targetUrl must point to https://hippo0913.com/`);
    } else if (publicDir && fs.existsSync(publicDir)) {
      const builtPath = urlToPublicFile(q.targetUrl, publicDir);
      if (!fs.existsSync(builtPath)) {
        errors.push(`${q.id}: targetUrl missing in built public/: ${builtPath}`);
      }
    }
  }

  const runs = Array.isArray(ledger.runs) ? ledger.runs : [];
  if (runs.length === 0) {
    errors.push('Ledger must contain at least 1 baseline run');
  }
  for (const run of runs) {
    if (!run.runId || !run.date || !run.results || typeof run.results !== 'object') {
      errors.push(`Run missing required fields: ${run?.runId || 'unknown'}`);
      continue;
    }
    const statusMap = run.engineStatus || {};
    for (const [eng, st] of Object.entries(statusMap)) {
      if (!VALID_ENGINE_STATUS.has(st)) {
        errors.push(`${run.runId}: invalid status "${st}" for engine "${eng}"`);
      }
    }
    const auditedEngines = Object.entries(statusMap)
      .filter(([, st]) => st === 'audited')
      .map(([eng]) => eng);
    if (auditedEngines.length === 0) {
      errors.push(`${run.runId}: at least one engine must have status "audited"`);
    }
    for (const qId of qIds) {
      const qRes = run.results[qId];
      if (!qRes || typeof qRes !== 'object') {
        errors.push(`${run.runId}: missing results for ${qId}`);
        continue;
      }
      for (const eng of auditedEngines) {
        const entry = qRes[eng];
        if (!entry || !VALID_SCORES.has(entry.score)) {
          errors.push(`${run.runId}/${qId}/${eng}: invalid or missing score (must be 0, 1, or 2)`);
        } else if (entry.score > 0 && !entry.citedUrl) {
          errors.push(`${run.runId}/${qId}/${eng}: score=${entry.score} requires citedUrl`);
        }
      }
    }
  }
  return errors;
}

export function summarizeGeoRun(ledger, runIndex = -1) {
  const runs = ledger.runs || [];
  const idx = runIndex < 0 ? runs.length + runIndex : runIndex;
  const run = runs[idx];
  if (!run) throw new Error(`Run index out of range: ${runIndex}`);

  const questions = ledger.questions || [];
  const byEngine = {};
  for (const [eng, status] of Object.entries(run.engineStatus || {})) {
    if (status !== 'audited') {
      byEngine[eng] = { status, total: questions.length, audited: 0, citedAny: 0, directCanonical: 0, syndicatedOnly: 0, missed: 0, scoreSum: 0, maxScore: questions.length * 2, hitRatePct: null, directRatePct: null };
      continue;
    }
    let directCanonical = 0;
    let syndicatedOnly = 0;
    let missed = 0;
    let scoreSum = 0;
    const byPillar = {};
    for (const q of questions) {
      const entry = run.results?.[q.id]?.[eng];
      const sc = entry?.score ?? 0;
      scoreSum += sc;
      if (!byPillar[q.pillar]) byPillar[q.pillar] = { total: 0, citedAny: 0, direct: 0 };
      byPillar[q.pillar].total += 1;
      if (sc === 2) {
        directCanonical += 1;
        byPillar[q.pillar].citedAny += 1;
        byPillar[q.pillar].direct += 1;
      } else if (sc === 1) {
        syndicatedOnly += 1;
        byPillar[q.pillar].citedAny += 1;
      } else {
        missed += 1;
      }
    }
    const citedAny = directCanonical + syndicatedOnly;
    const total = questions.length;
    byEngine[eng] = {
      status,
      total,
      audited: total,
      citedAny,
      directCanonical,
      syndicatedOnly,
      missed,
      scoreSum,
      maxScore: total * 2,
      hitRatePct: Number(((citedAny / total) * 100).toFixed(1)),
      directRatePct: Number(((directCanonical / total) * 100).toFixed(1)),
      byPillar,
    };
  }

  let delta = null;
  if (idx > 0) {
    const prev = summarizeGeoRun(ledger, idx - 1);
    delta = {};
    for (const [eng, cur] of Object.entries(byEngine)) {
      const p = prev.byEngine[eng];
      if (cur.status === 'audited' && p?.status === 'audited') {
        delta[eng] = {
          citedAnyDelta: cur.citedAny - p.citedAny,
          directDelta: cur.directCanonical - p.directCanonical,
          scoreDelta: cur.scoreSum - p.scoreSum,
        };
      }
    }
  }

  return {
    runId: run.runId,
    date: run.date,
    label: run.label || run.runId,
    questionCount: questions.length,
    byEngine,
    delta,
  };
}

export function formatGeoMarkdownReport(ledger) {
  const summary = summarizeGeoRun(ledger, -1);
  const run = ledger.runs[ledger.runs.length - 1];
  const lines = [
    `# GEO 月度引用率审计报告 — ${summary.label} (${summary.date})`,
    '',
    `- 审计题集：${summary.questionCount} 题（中/英双语，覆盖 4 大支柱 + 3 个开源 Kit）`,
    `- 计分口径：\`2\` = 主站或 GitHub 仓直引，\`1\` = 仅外站分发页被引用，\`0\` = 未命中`,
    '',
    '## 引擎汇总',
    '',
    '| 引擎 | 状态 | 总命中率（1+2 分） | 主站/仓直引（2 分） | 仅外站引用（1 分） | 综合得分 |',
    '| :--- | :--- | :---: | :---: | :---: | :---: |',
  ];
  for (const [eng, st] of Object.entries(summary.byEngine)) {
    if (st.status !== 'audited') {
      lines.push(`| \`${eng}\` | \`${st.status}\` | — | — | — | — |`);
    } else {
      lines.push(`| \`${eng}\` | audited | **${st.citedAny}/${st.total} (${st.hitRatePct}%)** | ${st.directCanonical}/${st.total} (${st.directRatePct}%) | ${st.syndicatedOnly}/${st.total} | ${st.scoreSum}/${st.maxScore} |`);
    }
  }

  const primaryEng = Object.keys(summary.byEngine).find((e) => summary.byEngine[e].status === 'audited');
  if (primaryEng) {
    lines.push('', `## 10 题明细（\`${primaryEng}\`）`, '');
    lines.push('| ID | 语种 | 支柱 | 得分 | 引用位次 | 实际命中来源 |');
    lines.push('| :---: | :---: | :--- | :---: | :---: | :--- |');
    for (const q of ledger.questions) {
      const r = run.results?.[q.id]?.[primaryEng] || { score: 0 };
      const rank = r.rank ? `#${r.rank}` : '—';
      const src = r.citedUrl || '—';
      lines.push(`| ${q.id} | ${q.lang} | ${q.pillar} | **${r.score}** | ${rank} | ${src} |`);
    }
  }
  return lines.join('\n');
}

function main() {
  const argv = process.argv.slice(2);
  const doValidate = argv.includes('--validate');
  const asJson = argv.includes('--json');
  const ledgerArg = argv.find((a) => a.startsWith('--ledger='));
  const ledgerPath = ledgerArg ? path.resolve(ledgerArg.slice('--ledger='.length)) : DEFAULT_LEDGER;

  const ledger = JSON.parse(fs.readFileSync(ledgerPath, 'utf8'));
  if (doValidate) {
    const errors = validateGeoLedger(ledger, { publicDir: DEFAULT_PUBLIC });
    if (errors.length > 0) {
      console.error('[geo-audit] Validation failed:');
      for (const e of errors) console.error(' -', e);
      process.exit(1);
    }
  }
  if (asJson) {
    console.log(JSON.stringify(summarizeGeoRun(ledger, -1), null, 2));
  } else {
    console.log(formatGeoMarkdownReport(ledger));
  }
}

const IS_MAIN = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (IS_MAIN) {
  main();
}
