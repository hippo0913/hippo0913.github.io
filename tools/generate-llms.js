#!/usr/bin/env node
'use strict'

const fs = require('fs')
const path = require('path')
const { SITE_ORIGIN, LOCALES } = require('../scripts/i18n-locales')

const REPO_ROOT = path.resolve(__dirname, '..')
const ZH_POSTS_DIR = path.join(REPO_ROOT, 'source', '_posts')
const EN_POSTS_DIR = path.join(REPO_ROOT, 'source-en', '_posts')

const SERIES_ORDER = [
  {
    key: 'harness-engineering',
    name: 'Agent Harness Engineering Notes',
    indexSlug: 'ai-tools/harness-engineering/harness-engineering-series-index',
    summary: 'End-to-end engineering handbook for building, running, evaluating, and hardening AI coding agent harnesses (Hooks, Skills, MCP, evals, and production field lessons).'
  },
  {
    key: 'antigravity-advanced',
    name: 'Google Antigravity (AGY) Engineering in Practice',
    indexSlug: 'antigravity/antigravity-advanced-series-index',
    summary: 'Production scripts and guardrails for `agyr` session isolation, lazy-loading MCP proxies, dual-protocol Hooks, multi-session Chrome isolation, Stop-hook quality gates, and cross-machine backups.'
  },
  {
    key: 'antigravity',
    name: 'Google Antigravity (AGY) Field Guide',
    indexSlug: 'antigravity/antigravity-series-index',
    summary: 'Complete hands-on coverage of `agy` CLI, Antigravity 2.0 desktop, Rules, Skills, Hooks, MCP & MCP Apps, Plugins, Subagents/Swarm/Workflows, OS sandboxing, and Python SDK.'
  },
  {
    key: 'claude-code-advanced',
    name: 'Claude Code in Practice',
    indexSlug: 'ai-tools/claude-code-advanced-series-index',
    summary: 'Real-world blog/Go backend workflows, `CLAUDE.md` anti-patterns, context management, custom statusline, Hooks guard workflows, and RAG vs grep/glob architecture.'
  },
  {
    key: 'claude-code',
    name: 'Claude Code Complete Guide',
    indexSlug: 'ai-tools/claude-code-series-index',
    summary: 'Deep walkthroughs of official documentation plus hands-on guides for CLI, Hooks, Subagents, Skills, MCP, and Agent Harness engineering.'
  },
  {
    key: 'ubuntu-gnome',
    name: 'Ubuntu Developer Workstation Setup',
    indexSlug: 'linux-tools/ubuntu-gnome/ubuntu-gnome-series-index',
    summary: 'Dual-verified (Ubuntu 22.04 / 24.04) dark frosted-glass GNOME framework, Inter + HarmonyOS Sans SC + Sarasa font stack, GRUB/Plymouth/GDM boot loop, Vim 9 + `vimplus` optimization, and VS Code / Cursor / tmux / git-delta / fzf / Typora unification.'
  }
]

const FLAGSHIP_REL_PATHS = [
  'antigravity/antigravity-vs-claude-code-selection-and-coexistence',
  'ai-tools/dual-agent-ssot-agents-md-skills-mcp-architecture',
  'ai-tools/claude-code-faq-troubleshooting-cheatsheet',
  'antigravity/antigravity-faq-install-fork-browser-troubleshooting',
  'antigravity/adv-05-multi-session-chrome-guard-and-orange-ui-state',
  'antigravity/adv-03-project-agent-isolation-hooks-and-readonly-mcp',
  'ai-tools/claude-code-harness-engineering',
  'ai-tools/what-is-rag',
  'linux-tools/ubuntu-gnome/05-vim9-vimplus-frosted-glass-and-performance',
  'linux-tools/ubuntu-gnome/06-dev-tools-unification-vscode-tmux-delta-fzf-typora'
]

function walkMd(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      walkMd(full, base, out)
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      out.push({ full, rel: path.relative(base, full).replace(/\\/g, '/') })
    }
  }
  return out
}

function unquote(v) {
  const s = String(v || '').trim()
  if (s.length >= 2 && ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'")))) {
    return s.slice(1, -1).replace(/\\"/g, '"').replace(/''/g, "'")
  }
  return s
}

function parseFrontMatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  if (!m) return {}
  const out = {}
  for (const line of m[1].split(/\r?\n/)) {
    if (!line || /^\s/.test(line) || line.trim().startsWith('#')) continue
    const idx = line.indexOf(':')
    if (idx === -1) continue
    const k = line.slice(0, idx).trim()
    const v = line.slice(idx + 1).trim()
    if (['title', 'date', 'updated', 'series', 'series_index', 'description'].includes(k)) {
      out[k] = unquote(v)
    }
  }
  return out
}

function inferSeriesKey(relNoExt, fmSeries) {
  if (fmSeries && SERIES_ORDER.some(s => s.key === fmSeries)) return fmSeries
  if (relNoExt.startsWith('ai-tools/harness-engineering/')) return 'harness-engineering'
  if (relNoExt.startsWith('linux-tools/')) return 'ubuntu-gnome'
  if (relNoExt.startsWith('antigravity/adv-') || relNoExt === 'antigravity/antigravity-advanced-series-index') {
    return 'antigravity-advanced'
  }
  if (relNoExt.startsWith('antigravity/')) return 'antigravity'
  if (relNoExt.startsWith('ai-tools/')) return 'standalone-ai'
  return 'other'
}

function buildUrl(prefix, dateStr, relNoExt) {
  const dm = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!dm) return null
  return `${SITE_ORIGIN}${prefix}/${dm[1]}/${dm[2]}/${dm[3]}/${relNoExt}/`
}

function loadPosts() {
  const zhFiles = walkMd(ZH_POSTS_DIR)
  const posts = []
  for (const { full, rel } of zhFiles) {
    const relNoExt = rel.slice(0, -3)
    const zhFm = parseFrontMatter(fs.readFileSync(full, 'utf8'))
    const enPath = path.join(EN_POSTS_DIR, rel)
    const enFm = fs.existsSync(enPath) ? parseFrontMatter(fs.readFileSync(enPath, 'utf8')) : {}
    const dateStr = zhFm.date || enFm.date || ''
    const zhUrl = buildUrl('', dateStr, relNoExt)
    const enUrl = fs.existsSync(enPath) ? buildUrl('/en', dateStr, relNoExt) : null
    if (!zhUrl) continue
    const seriesIndex = /^\d+$/.test(String(zhFm.series_index || '')) ? Number(zhFm.series_index) : 9999
    posts.push({
      relNoExt,
      date: dateStr.slice(0, 10),
      seriesKey: inferSeriesKey(relNoExt, zhFm.series),
      seriesIndex,
      zhTitle: zhFm.title || relNoExt,
      zhDesc: (zhFm.description || '').trim(),
      enTitle: enFm.title || zhFm.title || relNoExt,
      enDesc: (enFm.description || zhFm.description || '').trim(),
      zhUrl,
      enUrl
    })
  }
  return posts
}

function countAllLocalizedPages() {
  let total = 0
  for (const loc of LOCALES) {
    const dir = path.join(REPO_ROOT, loc.sourceDir, '_posts')
    if (fs.existsSync(dir)) total += walkMd(dir).length
  }
  return total
}

function generateLlmsFiles() {
  const posts = loadPosts()
  const byRel = new Map(posts.map(p => [p.relNoExt, p]))
  const postCount = posts.length
  const localeCount = LOCALES.length
  const totalPages = countAllLocalizedPages()

  // Count non-index English-available articles per series so counts match the linked /en/ series index
  const seriesCounts = new Map()
  for (const s of SERIES_ORDER) seriesCounts.set(s.key, 0)
  for (const p of posts) {
    if (seriesCounts.has(p.seriesKey) && !p.relNoExt.endsWith('-series-index') && p.enUrl) {
      seriesCounts.set(p.seriesKey, seriesCounts.get(p.seriesKey) + 1)
    }
  }

  const llmsLines = [
    '# Hippo\'s Tech Blog (hippo0913.com)',
    '',
    `> Practical engineering notes on Google Antigravity (AGY), Claude Code, MCP, Hooks, Skills, multi-agent orchestration, and Ubuntu/Linux developer workstations. Published across ${localeCount} languages (zh-CN, en, ja, ko, zh-TW, es, fr, ru) with ${postCount} original technical articles (${totalPages} localized article pages total).`,
    '',
    '## Languages',
    '- Simplified Chinese (default): https://hippo0913.com/',
    '- English: https://hippo0913.com/en/',
    '- Japanese: https://hippo0913.com/ja/',
    '- Korean: https://hippo0913.com/ko/',
    '- Traditional Chinese: https://hippo0913.com/zh-tw/',
    '- Spanish: https://hippo0913.com/es/',
    '- French: https://hippo0913.com/fr/',
    '- Russian: https://hippo0913.com/ru/',
    '',
    `## Core Completed Series (${localeCount} Languages)`
  ]

  for (const s of SERIES_ORDER) {
    const idxPost = byRel.get(s.indexSlug)
    const count = seriesCounts.get(s.key) || 0
    if (idxPost) {
      llmsLines.push(`- [${s.name} (${count} Parts)](${idxPost.enUrl || idxPost.zhUrl}): ${s.summary}`)
    }
  }

  llmsLines.push('', '## Flagship Engineering Articles')
  for (const relNoExt of FLAGSHIP_REL_PATHS) {
    const p = byRel.get(relNoExt)
    if (!p) continue
    llmsLines.push(`- [${p.enTitle}](${p.enUrl || p.zhUrl}): ${p.enDesc}`)
  }

  llmsLines.push(
    '',
    '## Sitemaps, Feeds & Full Catalog',
    `- Full Article Index (EN + ZH): ${SITE_ORIGIN}/llms-full.txt`,
    `- Master Sitemap Index: ${SITE_ORIGIN}/sitemap_index.xml`,
    `- Atom Feeds: ${SITE_ORIGIN}/atom.xml (and \`/<lang>/atom.xml\` for en, ja, ko, zh-tw, es, fr, ru)`
  )

  const llmsTxt = `${llmsLines.join('\n')}\n`

  // Generate llms-full.txt with complete bilingual article index grouped by series
  const fullLines = [
    '# Hippo\'s Tech Blog — Full Article Index (hippo0913.com)',
    '',
    `> Complete catalog of all ${postCount} original engineering articles (${totalPages} localized pages across ${localeCount} languages: zh-CN, en, ja, ko, zh-TW, es, fr, ru). Most articles exist at \`/<lang>/YYYY/MM/DD/<slug>/\` (omit \`/<lang>\` for Simplified Chinese; Chinese-specific IME topics are kept on Chinese locales only).`,
    ''
  ]

  const groups = [
    { key: 'standalone-ai', title: 'Flagship Guides, FAQs & Cross-Tool Architecture' },
    ...SERIES_ORDER.map(s => ({ key: s.key, title: s.name })),
    { key: 'other', title: 'Other Technical Notes' }
  ]

  // Place standalone flagship/FAQ posts under Flagship section if they have no series_index
  const grouped = new Map(groups.map(g => [g.key, []]))
  for (const p of posts) {
    const isStandaloneFlagship =
      p.seriesIndex === 9999 &&
      (p.relNoExt.includes('faq') || p.relNoExt.includes('vs-claude-code') || p.relNoExt.includes('dual-agent-ssot'))
    const bucket = isStandaloneFlagship ? 'standalone-ai' : (grouped.has(p.seriesKey) ? p.seriesKey : 'other')
    grouped.get(bucket).push(p)
  }

  for (const g of groups) {
    const list = grouped.get(g.key) || []
    if (list.length === 0) continue
    list.sort((a, b) => {
      if (a.seriesIndex !== b.seriesIndex) return a.seriesIndex - b.seriesIndex
      if (a.date !== b.date) return b.date.localeCompare(a.date)
      return a.relNoExt.localeCompare(b.relNoExt)
    })
    fullLines.push(`## ${g.title} (${list.length})`, '')
    for (const p of list) {
      fullLines.push(`- **${p.enTitle}** (${p.date})`)
      if (p.enUrl) {
        fullLines.push(`  - EN: ${p.enUrl}`)
      }
      fullLines.push(`  - ZH${p.enUrl ? '' : ' (Chinese-only)'}: ${p.zhUrl} — ${p.zhTitle}`)
      if (p.enDesc) fullLines.push(`  - Summary: ${p.enDesc}`)
    }
    fullLines.push('')
  }

  const llmsFullTxt = `${fullLines.join('\n').trimEnd()}\n`

  const llmsPath = path.join(REPO_ROOT, 'source', 'llms.txt')
  const llmsFullPath = path.join(REPO_ROOT, 'source', 'llms-full.txt')
  fs.writeFileSync(llmsPath, llmsTxt, 'utf8')
  fs.writeFileSync(llmsFullPath, llmsFullTxt, 'utf8')
  return { postCount, totalPages, llmsPath, llmsFullPath }
}

if (require.main === module) {
  const res = generateLlmsFiles()
  console.log(`[generate-llms] Wrote source/llms.txt and source/llms-full.txt (${res.postCount} posts/locale, ${res.totalPages} localized pages).`)
}

module.exports = { generateLlmsFiles }
