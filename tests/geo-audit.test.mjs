import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  validateGeoLedger,
  summarizeGeoRun,
  formatGeoMarkdownReport,
} from '../tools/geo-audit-report.mjs';

const LEDGER_PATH = path.resolve('tools/geo-audit-ledger.json');

test('geo-audit-ledger.json passes schema validation and summarizes 2026-12-17 baseline accurately', () => {
  const ledger = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
  const errors = validateGeoLedger(ledger);
  assert.deepEqual(errors, []);
  assert.equal(ledger.questions.length, 10);

  const summary = summarizeGeoRun(ledger, -1);
  assert.equal(summary.runId, 'geo-2026-12-17');
  assert.equal(summary.byEngine.google_ai_grounding.status, 'audited');
  assert.equal(summary.byEngine.google_ai_grounding.citedAny, 4);
  assert.equal(summary.byEngine.google_ai_grounding.directCanonical, 1);
  assert.equal(summary.byEngine.google_ai_grounding.syndicatedOnly, 3);
  assert.equal(summary.byEngine.google_ai_grounding.scoreSum, 5);
  assert.equal(summary.byEngine.perplexity.status, 'auth_required');
  assert.equal(summary.byEngine.chatgpt_search.status, 'auth_required');

  const md = formatGeoMarkdownReport(ledger);
  assert.match(md, /4\/10 \(40%\)/);
  assert.match(md, /Q10/);
});

test('validateGeoLedger rejects missing scores and computes month-over-month deltas', () => {
  const base = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
  const bad = structuredClone(base);
  bad.runs[0].results.Q01.google_ai_grounding.score = 9;
  const errs = validateGeoLedger(bad);
  assert.ok(errs.some((e) => e.includes('Q01/google_ai_grounding')));

  const twoRuns = structuredClone(base);
  const nextRun = structuredClone(base.runs[0]);
  nextRun.runId = 'geo-2027-01-17';
  nextRun.date = '2027-01-17';
  nextRun.results.Q01.google_ai_grounding = {
    score: 2,
    rank: 2,
    citedUrl: 'https://hippo0913.com/en/2026/12/08/antigravity/antigravity-vs-claude-code-selection-and-coexistence/',
    note: 'Promoted to direct citation',
  };
  twoRuns.runs.push(nextRun);
  const s2 = summarizeGeoRun(twoRuns, -1);
  assert.equal(s2.delta.google_ai_grounding.citedAnyDelta, 1);
  assert.equal(s2.delta.google_ai_grounding.directDelta, 1);
  assert.equal(s2.delta.google_ai_grounding.scoreDelta, 2);
});
