/**
 * Shared Markdown parsing, series classification, image URL extraction,
 * live URL verification, and secret lookup utilities for 4-platform sync tools
 * (sync-devto.mjs, sync-qiita.mjs, sync-zenn.mjs, sync-cnblogs.mjs).
 */

import fs from 'node:fs';
import path from 'node:path';
import { loadSecret } from './secrets.mjs';

export function loadSecretFromEnvOrFile(key, fallback = '', secretsPath = '') {
  return loadSecret(key, fallback, secretsPath);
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

/**
 * Shared flagship priority order for 4-platform automated syndication
 * (Dev.to / Qiita / Zenn / Cnblogs). Never removes any post; promotes
 * proven high-ROI viral hits and OSS Kit-backed deep dives to the front.
 */
export const FLAGSHIP_PRIORITY_SLUGS = [
  '05-vim9-vimplus-frosted-glass-and-performance',
  '07-vim9-vimplus-troubleshooting-cheatsheet',
  '01-dark-frosted-glass-and-file-manager-blur',
  '06-dev-tools-unification-vscode-tmux-delta-fzf-typora',
  '01-harness-architecture-and-setup-handbook',
  '02-harness-daily-workflow-and-usage-tutorial',
  '03-harness-optimization-and-evals-guide',
  '04-harness-field-notes-pitfalls-and-lessons',
  'claude-code-harness-engineering',
  'dual-agent-ssot-agents-md-skills-mcp-architecture',
  'antigravity-vs-claude-code-selection-and-coexistence',
  'adv-01-agyr-launcher-isolation-and-notifications',
  'adv-02-mcp-lazy-proxy-and-chrome-tab-group',
  'adv-03-project-agent-isolation-hooks-and-readonly-mcp',
  'adv-05-multi-session-chrome-guard-and-orange-ui-state',
  'adv-06-stop-hook-quality-gate-and-three-plugin-architecture',
  'claude-code-hooks-guard-workflow',
  'claude-code-hooks-practice',
  'claude-code-faq-troubleshooting-cheatsheet',
  'antigravity-faq-install-fork-browser-troubleshooting',
  '14-permissions-sandbox-and-enterprise-governance',
  '15-python-sdk-and-claude-code-migration',
  '13-ide-editor-extensions-and-browser-automation',
  '01-antigravity-overview-and-architecture',
  '02-agy-cli-daily-workflow',
  'what-is-rag',
];

export const COMPANION_KITS = [
  {
    key: 'ubuntuKit',
    repo: 'ubuntu-dev-workstation-kit',
    fullName: 'hippo0913/ubuntu-dev-workstation-kit',
    url: 'https://github.com/hippo0913/ubuntu-dev-workstation-kit',
    series: new Set(['ubuntu-gnome']),
    pathMatch: /(?:^|\/)linux-tools\//,
    copy: {
      'zh-CN': '配套开源仓库（含一键 `--dry-run` / `--restore` 可回滚脚本与 Vim 9 / GNOME 配置）',
      'zh-TW': '配套開源倉庫（含一鍵 `--dry-run` / `--restore` 可還原腳本與 Vim 9 / GNOME 設定）',
      en: 'Companion open-source kit (reversible `--dry-run` / `--restore` scripts for Ubuntu GNOME & Vim 9)',
      ja: '関連オープンソースキット（`--dry-run` / `--restore` 対応の Ubuntu GNOME・Vim 9 設定スクリプト）',
      es: 'Kit open-source complementario (scripts reversibles `--dry-run` / `--restore` para Ubuntu GNOME y Vim 9)',
      fr: 'Kit open-source associé (scripts réversibles `--dry-run` / `--restore` pour Ubuntu GNOME et Vim 9)',
    },
  },
  {
    key: 'agyKit',
    repo: 'agy-multi-session-kit',
    fullName: 'hippo0913/agy-multi-session-kit',
    url: 'https://github.com/hippo0913/agy-multi-session-kit',
    series: new Set(['antigravity', 'antigravity-advanced']),
    pathMatch: /(?:^|\/)antigravity\//,
    copy: {
      'zh-CN': '配套开源仓库（含 `agyr` 多会话隔离启动器、MCP 懒加载与 Chrome Tab Group 扩展）',
      'zh-TW': '配套開源倉庫（含 `agyr` 多會話隔離啟動器、MCP 延遲載入與 Chrome Tab Group 擴充）',
      en: 'Companion open-source kit (`agyr` multi-session launcher, lazy MCP proxy & Chrome Tab Group extension)',
      ja: '関連オープンソースキット（`agyr` マルチセッション分離ランチャー・遅延 MCP・Chrome Tab Group 拡張）',
      es: 'Kit open-source complementario (lanzador multisesión `agyr`, proxy MCP lazy y extensión Chrome Tab Group)',
      fr: 'Kit open-source associé (lanceur multi-session `agyr`, proxy MCP lazy et extension Chrome Tab Group)',
    },
  },
  {
    key: 'harnessKit',
    repo: 'agent-harness-starter',
    fullName: 'hippo0913/agent-harness-starter',
    url: 'https://github.com/hippo0913/agent-harness-starter',
    series: new Set(['harness-engineering', 'claude-code', 'claude-code-advanced']),
    pathMatch: /(?:^|\/)ai-tools\//,
    copy: {
      'zh-CN': '配套开源仓库（0 依赖 Hooks 防逃逸护栏、SHA-256 测试防篡改与 `--verify` 自检脚本）',
      'zh-TW': '配套開源倉庫（0 依賴 Hooks 防逃逸護欄、SHA-256 測試防竄改與 `--verify` 自檢腳本）',
      en: 'Companion open-source kit (zero-dependency Hooks guardrails, SHA-256 test integrity & `--verify` checks)',
      ja: '関連オープンソースキット（依存ゼロの Hooks ガードレール・SHA-256 改ざん検知・`--verify` 検証）',
      es: 'Kit open-source complementario (guardrails de Hooks sin dependencias, integridad SHA-256 y `--verify`)',
      fr: 'Kit open-source associé (garde-fous Hooks sans dépendance, intégrité SHA-256 et `--verify`)',
    },
  },
];

export function deriveSlugFromUrl(url) {
  const clean = String(url || '').trim().split(/[?#]/)[0].replace(/\/+$/, '');
  if (!clean) return '';
  const seg = clean.split('/').pop() || '';
  return seg.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
}

export function buildTrackedUrl(rawUrl, { source, medium = 'syndication', campaign = '' } = {}) {
  const base = String(rawUrl || '').trim();
  if (!base || !source) return base;
  const [withoutHash, hash = ''] = base.split('#');
  const sep = withoutHash.includes('?') ? '&' : '?';
  const params = new URLSearchParams();
  params.set('utm_source', String(source).trim());
  params.set('utm_medium', String(medium || 'syndication').trim());
  const cleanCampaign = String(campaign || '').trim();
  if (cleanCampaign) params.set('utm_campaign', cleanCampaign);
  return `${withoutHash}${sep}${params.toString()}${hash ? `#${hash}` : ''}`;
}

export function resolveCompanionKit(seriesKey = '', relPath = '') {
  const key = String(seriesKey || '').trim();
  const norm = String(relPath || '').replace(/\\/g, '/');
  for (const kit of COMPANION_KITS) {
    if (key && kit.series.has(key)) return kit;
  }
  for (const kit of COMPANION_KITS) {
    if (norm && kit.pathMatch.test(norm)) return kit;
  }
  return null;
}

export function buildCompanionKitNote({ seriesKey = '', relPath = '', locale = 'en', source = '', campaign = '' } = {}) {
  const kit = resolveCompanionKit(seriesKey, relPath);
  if (!kit) return '';
  const label = kit.copy[locale] || kit.copy.en;
  const href = source
    ? buildTrackedUrl(kit.url, { source, medium: 'syndication', campaign })
    : kit.url;
  return `${label}: [${kit.fullName}](${href})`;
}
