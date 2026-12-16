/**
 * Shared Markdown parsing, series classification, image URL extraction,
 * live URL verification, and secret lookup utilities for 4-platform sync tools
 * (sync-devto.mjs, sync-qiita.mjs, sync-zenn.mjs, sync-cnblogs.mjs).
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function loadSecretFromEnvOrFile(key, fallback = '', secretsPath = path.join(os.homedir(), '.env.secrets')) {
  if (process.env[key] && process.env[key].trim()) {
    return process.env[key].trim();
  }
  if (fs.existsSync(secretsPath)) {
    const lines = fs.readFileSync(secretsPath, 'utf8').split(/\r?\n/);
    const re = new RegExp(`^(?:export\\s+)?${key}=(.*)$`);
    for (const line of lines) {
      const m = line.trim().match(re);
      if (m) {
        let val = m[1].trim();
        if (val.length >= 2 && val[0] === val[val.length - 1] && (val[0] === '"' || val[0] === "'")) {
          val = val.slice(1, -1);
        }
        if (val) return val;
      }
    }
  }
  return fallback;
}

export function walkMarkdown(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkMarkdown(full));
    else if (entry.isFile() && entry.name.endsWith('.md')) out.push(full);
  }
  return out.sort();
}

export function unquoteYaml(raw) {
  const s = String(raw ?? '').trim();
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
    try {
      return JSON.parse(s);
    } catch {
      return s.slice(1, -1);
    }
  }
  if (s.length >= 2 && s.startsWith("'") && s.endsWith("'")) {
    return s.slice(1, -1).replace(/''/g, "'");
  }
  return s;
}

export function parseFrontMatter(content, filePath = '<input>') {
  const m = String(content).match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!m) throw new Error(`Missing YAML front-matter in ${filePath}`);
  const fm = { tags: [], categories: [] };
  const lines = m[1].split(/\r?\n/);
  let currentListKey = null;

  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const listItem = line.match(/^\s+-\s+(.*)$/);
    if (listItem && currentListKey) {
      fm[currentListKey].push(unquoteYaml(listItem[1]));
      continue;
    }
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!kv) {
      currentListKey = null;
      continue;
    }
    const key = kv[1];
    const val = kv[2].trim();
    if (val === '') {
      if (!Array.isArray(fm[key])) fm[key] = [];
      currentListKey = key;
    } else if (val.startsWith('[') && val.endsWith(']')) {
      currentListKey = null;
      fm[key] = val
        .slice(1, -1)
        .split(',')
        .map((x) => unquoteYaml(x))
        .filter(Boolean);
    } else {
      currentListKey = null;
      fm[key] = unquoteYaml(val);
    }
  }
  return { fm, body: m[2] };
}

export function classifyPost(relPath) {
  const norm = String(relPath || '').replace(/\\/g, '/');
  const slug = path.basename(norm, '.md');
  if (norm.startsWith('linux-tools/')) {
    let order = 50;
    if (slug === 'ubuntu-gnome-series-index') order = 0;
    else if (slug.startsWith('01-')) order = 1;
    else if (slug.startsWith('02-')) order = 2;
    else if (slug.startsWith('03-')) order = 3;
    else if (slug.startsWith('04-')) order = 4;
    else if (slug.startsWith('05-')) order = 5;
    else if (slug.startsWith('06-')) order = 6;
    else if (slug === 'gnome-setup') order = 7;
    else if (slug === 'vimplus-setup') order = 8;
    return { seriesKey: 'ubuntu-gnome', order };
  }
  if (norm.startsWith('antigravity/')) {
    if (slug === 'antigravity-advanced-series-index') return { seriesKey: 'antigravity-advanced', order: 0 };
    const advM = slug.match(/^adv-(\d+)-/);
    if (advM) return { seriesKey: 'antigravity-advanced', order: parseInt(advM[1], 10) };
    if (slug === 'antigravity-series-index') return { seriesKey: 'antigravity', order: 0 };
    const agyM = slug.match(/^(\d+)-/);
    if (agyM) return { seriesKey: 'antigravity', order: parseInt(agyM[1], 10) };
    return { seriesKey: 'antigravity', order: 99 };
  }
  if (norm.startsWith('ai-tools/harness-engineering/')) {
    if (slug === 'harness-engineering-series-index') return { seriesKey: 'harness-engineering', order: 0 };
    const hm = slug.match(/^(\d+)-/);
    if (hm) return { seriesKey: 'harness-engineering', order: parseInt(hm[1], 10) };
    return { seriesKey: 'harness-engineering', order: 50 };
  }
  if (norm.startsWith('ai-tools/')) {
    const advOrder = {
      'claude-code-advanced-series-index': 0,
      'claude-code-pitfalls-common-mistakes': 1,
      'claude-code-pitfalls-context-management': 2,
      'claude-code-pitfalls-claude-md-antipatterns': 3,
      'claude-code-mindset-prompting': 4,
      'claude-code-mindset-trust': 5,
      'claude-code-mindset-daily-sop': 6,
      'claude-code-real-project-go-backend': 7,
      'claude-code-real-project-blog-workflow': 8,
      'claude-code-custom-statusline': 9,
      'claude-code-hooks-guard-workflow': 10,
      'what-is-rag': 11,
    };
    if (slug in advOrder) return { seriesKey: 'claude-code-advanced', order: advOrder[slug] };
    if (slug === 'claude-code-series-index') return { seriesKey: 'claude-code', order: 0 };
    if (slug === 'claude-code-best-practice') return { seriesKey: 'claude-code', order: 1 };
    if (norm.startsWith('ai-tools/official-docs/')) return { seriesKey: 'claude-code', order: 10 };
    return { seriesKey: 'claude-code', order: 50 };
  }
  return { seriesKey: 'other', order: 99 };
}

export function extractInlineImageUrls(markdown) {
  const urls = new Set();
  const parts = String(markdown || '').split(/(```[\s\S]*?```)/g);
  for (let i = 0; i < parts.length; i += 2) {
    for (const m of parts[i].matchAll(/!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/g)) {
      urls.add(m[1]);
    }
  }
  return [...urls];
}

export function normalizeUrl(u) {
  return String(u || '').trim().split(/[?#]/)[0].replace(/\/+$/, '').toLowerCase();
}

export async function checkUrl200(url, userAgent = 'hippo0913-blog-sync/1.0') {
  const tryReq = async (method) => {
    const res = await fetch(url, {
      method,
      redirect: 'follow',
      headers: { 'User-Agent': userAgent },
      signal: AbortSignal.timeout(20_000),
    });
    return res.status;
  };
  let status = await tryReq('HEAD');
  if (status === 405 || status === 403) status = await tryReq('GET');
  return status;
}

export async function verifyPostLiveUrls(post, userAgent = 'hippo0913-blog-sync/1.0') {
  const urls = [post.canonicalUrl, post.coverUrl, ...(post.inlineImages || [])].filter(Boolean);
  const failures = [];
  for (const u of urls) {
    try {
      const status = await checkUrl200(u, userAgent);
      if (status !== 200) failures.push(`${status} ${u}`);
    } catch (err) {
      failures.push(`ERR(${err.message}) ${u}`);
    }
  }
  return failures;
}

export function appendStepSummary(lines) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath) return;
  fs.appendFileSync(summaryPath, `${lines.join('\n')}\n`, 'utf8');
}
