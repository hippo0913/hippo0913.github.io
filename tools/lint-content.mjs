#!/usr/bin/env node
/**
 * Blog Content Quality Gate v3.0 (zero external dependencies).
 *
 * Automated checks for hippo0913.github.io:
 *  - Front matter, taxonomy, 7-locale & 6-platform limits (Juejin/Zenn/WebP/leak guard)
 *  - Anti-AI voice checks (marketing inflation, modern AI buzzwords, mechanical bridges,
 *    overused "not A, but B" templates, bold-bullet walls, verbose Mermaid)
 *  - Readability & structure (heading hierarchy, untagged code fences, overly long sentences)
 *
 * Usage:
 *   node tools/lint-content.mjs                    # Audit all ZH posts (+ EN AI-ism & JA title length check)
 *   node tools/lint-content.mjs path1.md path2.md  # Audit specific ZH markdown file(s)
 *   node tools/lint-content.mjs --strict           # Exit non-zero on WARN as well as ERROR
 *   node tools/lint-content.mjs --json             # Output structured JSON report
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const ZH_POSTS_DIR = path.join(REPO_ROOT, 'source', '_posts');
const EN_POSTS_DIR = path.join(REPO_ROOT, 'source-en', '_posts');
const JA_POSTS_DIR = path.join(REPO_ROOT, 'source-ja', '_posts');
const IMG_ROOT = path.join(REPO_ROOT, 'source', 'img');

const VALID_CATEGORIES = new Set([
  'Antigravity 实战',
  'AI 工具系列',
  'Linux 工具',
]);

const VALID_TAGS = new Set([
  'Claude Code',
  'Antigravity',
  'Gemini',
  '工作流与入门',
  '工程化实战',
  'MCP 与工具集成',
  'Linux 环境',
  'Hooks 与自动化',
  '上下文与规则',
  'Skills 与 Plugins',
  '多 Agent 编排',
]);

const MAX_ZH_TITLE = 55;
const MAX_JA_TITLE = 70;
const MAX_ZH_DESC = 120; // warn > 100 (Juejin), error > 140
const MAX_IMAGE_BYTES = 300 * 1024;

const AI_OPENING_RES = [
  /在当今快速发展的/,
  /随着.{0,16}(?:技术|时代|大模型|AI|人工智能)的(?:不断|飞速|快速)?(?:发展|演进|崛起|普及)/,
  /在现代软件(?:开发|工程)领域/,
];

const AI_HARD_CLICHES = ['赋能', '重塑', '颠覆性', '划时代', '终极指南', '无缝集成', '不可或缺的基石'];
const AI_SOFT_CLICHES = [
  '革命性',
  '总而言之',
  '综上所述',
  '值得注意的是',
  '需要指出的是',
  '深度剖析',
  '一文彻底搞懂',
  '一文读懂',
  '降维打击',
  '核心抓手',
  '止血配方',
  '核心止血',
  '概率服从',
  '工程复利',
  '鲁布·戈德堡',
  '浇了一盆冷水',
  '毫不夸张地说',
  '不可否认的是',
  '换句话说',
  '爆炸半径',
];
const AI_BRIDGE_RES = [
  /作为本系列的/,
  /前文在.{0,24}搭好了/,
  /本文聚焦.{0,12}个.{0,8}问题/,
  /让我们一起来看/,
  /话不多说/,
  /接下来我们将/,
];
const AI_NOT_BUT_RE = /(?:不是|并非|不只是|不仅仅)[^。！？\n]{2,40}[，,]?(?:而是|更是)/g;
const EN_AI_CLICHES = [
  /\bdelve\s+into\b/i,
  /\btestament\s+to\b/i,
  /\bgame[- ]changer\b/i,
  /\brevolutionize(?:s|d|ing)?\b/i,
  /\bsupercharge(?:s|d|ing)?\b/i,
  /\bseamlessly\s+integrat/i,
];

const SECRET_LEAK_RES = [
  { name: 'hardcoded API key/token', re: /\b(?:sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,}|AKIA[0-9A-Z]{16})\b/ },
  { name: 'private key block', re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { name: 'local personal home path (/home/yy)', re: /\/home\/yy(?:\/|\b)/ },
];

function walkMd(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walkMd(full, out);
    else if (e.isFile() && e.name.endsWith('.md')) out.push(full);
  }
  return out.sort();
}

function unquote(val) {
  const s = String(val || '').trim();
  if (s.length >= 2 && ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'")))) {
    return s.slice(1, -1).replace(/\\"/g, '"').replace(/''/g, "'");
  }
  return s;
}

function parsePost(raw) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { fm: null, body: raw };
  const fm = {};
  let currentListKey = null;
  for (const line of m[1].split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const listM = line.match(/^\s+-\s+(.+)$/);
    if (listM && currentListKey) {
      fm[currentListKey].push(unquote(listM[1]));
      continue;
    }
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!kv) {
      currentListKey = null;
      continue;
    }
    const key = kv[1];
    const val = kv[2].trim();
    if (!val) {
      fm[key] = [];
      currentListKey = key;
    } else if (val.startsWith('[') && val.endsWith(']')) {
      currentListKey = null;
      fm[key] = val.slice(1, -1).split(',').map(unquote).filter(Boolean);
    } else {
      currentListKey = null;
      fm[key] = unquote(val);
    }
  }
  return { fm, body: m[2] };
}

export function lintZhPost(absPath) {
  const relPath = path.relative(REPO_ROOT, absPath).replace(/\\/g, '/');
  const raw = fs.readFileSync(absPath, 'utf8');
  const { fm, body } = parsePost(raw);
  const issues = [];
  const add = (level, rule, msg) => issues.push({ level, rule, msg });

  // 1. Front Matter & Taxonomy & Platform Limits
  if (!fm) {
    add('ERROR', 'frontmatter.missing', 'Missing YAML front matter');
    return { relPath, issues };
  }
  for (const k of ['title', 'date', 'description', 'cover']) {
    if (!fm[k] || !String(fm[k]).trim()) add('ERROR', 'frontmatter.missing', `Missing required field: ${k}`);
  }
  const title = String(fm.title || '').trim();
  const desc = String(fm.description || '').trim();
  if ([...title].length > MAX_ZH_TITLE) {
    add('ERROR', 'frontmatter.title_length', `Title length ${[...title].length} > ${MAX_ZH_TITLE}: "${title}"`);
  }
  if (desc && [...desc].length < 20) {
    add('WARN', 'frontmatter.desc_short', `Description very short (${[...desc].length} chars)`);
  } else if ([...desc].length > 140) {
    add('ERROR', 'frontmatter.desc_length', `Description length ${[...desc].length} > 140`);
  } else if ([...desc].length > 100) {
    add('WARN', 'frontmatter.desc_juejin', `Description length ${[...desc].length} > 100 (Juejin limit)`);
  }
  if (/^(?:本文(?:将|主要)?介绍|这篇文章(?:将|主要)?介绍)/.test(desc)) {
    add('WARN', 'frontmatter.desc_fluff', 'Description opens with filler ("本文将介绍...")');
  }

  const cats = Array.isArray(fm.categories) ? fm.categories : fm.categories ? [fm.categories] : [];
  if (cats.length === 0) add('ERROR', 'frontmatter.taxonomy', 'Missing categories');
  for (const c of cats) {
    if (!VALID_CATEGORIES.has(c)) add('ERROR', 'frontmatter.taxonomy', `Non-standard category: "${c}"`);
  }
  const tags = Array.isArray(fm.tags) ? fm.tags : fm.tags ? [fm.tags] : [];
  if (tags.length === 0) add('ERROR', 'frontmatter.taxonomy', 'Missing tags');
  for (const t of tags) {
    if (!VALID_TAGS.has(t)) add('ERROR', 'frontmatter.taxonomy', `Non-standard tag: "${t}"`);
  }

  // 2. Cover & Inline Image checks
  const checkImg = (webPath, kind) => {
    if (!webPath || webPath.startsWith('http://') || webPath.startsWith('https://')) return;
    if (!webPath.startsWith('/img/')) return;
    const relImg = webPath.slice('/img/'.length);
    const fullImg = path.join(IMG_ROOT, relImg);
    if (!fs.existsSync(fullImg)) {
      add('ERROR', 'media.missing', `${kind} image missing: ${webPath}`);
      return;
    }
    const ext = path.extname(fullImg).toLowerCase();
    if (!['.webp', '.svg'].includes(ext)) {
      add('ERROR', 'media.non_webp', `${kind} image is not .webp/.svg: ${webPath}`);
    }
    const size = fs.statSync(fullImg).size;
    if (size > MAX_IMAGE_BYTES) {
      add('ERROR', 'media.oversize', `${kind} image ${webPath} is ${(size / 1024).toFixed(1)}KB > 300KB`);
    }
  };
  checkImg(String(fm.cover || '').trim(), 'cover');

  // 3. Parse lines: separate fenced code blocks, Mermaid blocks, and prose
  const lines = body.split(/\r?\n/);
  let inFence = false;
  let inMermaid = false;
  let mermaidOpenCount = 0;
  let mermaidCloseCount = 0;
  let currentMermaid = [];
  const mermaidBlocks = [];
  const proseLines = [];
  let prevHeadingLevel = 1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (/^\{%\s*mermaid\b/.test(trimmed)) {
      inMermaid = true;
      mermaidOpenCount += 1;
      currentMermaid = [];
      continue;
    }
    if (/^\{%\s*endmermaid\s*%\}/.test(trimmed)) {
      inMermaid = false;
      mermaidCloseCount += 1;
      mermaidBlocks.push({ startLine: i + 1, lines: currentMermaid });
      currentMermaid = [];
      continue;
    }
    if (inMermaid) {
      currentMermaid.push(line);
      continue;
    }

    const fenceM = line.match(/^```(.*)$/);
    if (fenceM) {
      if (!inFence) {
        inFence = true;
        const lang = fenceM[1].trim();
        if (!lang) {
          add('ERROR', 'code.untagged_fence', `Fenced code block without language tag at body line ${i + 1}`);
        }
      } else {
        inFence = false;
      }
      continue;
    }
    if (inFence) continue;

    // Outside code blocks: check headings
    const hm = line.match(/^(#{1,6})\s+(.+)$/);
    if (hm) {
      const level = hm[1].length;
      if (level === 1) {
        add('ERROR', 'structure.h1_in_body', `H1 heading in body at line ${i + 1}: ${hm[2].slice(0, 30)}`);
      } else if (level > prevHeadingLevel + 1) {
        add('ERROR', 'structure.heading_skip', `Heading jump H${prevHeadingLevel} -> H${level} at line ${i + 1}: ${hm[2].slice(0, 30)}`);
      }
      prevHeadingLevel = level;
      continue;
    }

    // Inline images in markdown
    for (const im of line.matchAll(/!\[[^\]]*\]\((\/img\/[^)\s]+)\)/g)) {
      checkImg(im[1], 'inline');
    }

    proseLines.push({ lineNo: i + 1, text: line });
  }

  if (mermaidOpenCount !== mermaidCloseCount) {
    add('ERROR', 'mermaid.unbalanced', `Unbalanced mermaid tags: open=${mermaidOpenCount}, close=${mermaidCloseCount}`);
  }

  // 4. Security / Sanitization leak check (scan full raw text, ignoring explicit regex demo lines)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/SECRET_RE|re\.compile|BLOCKED_PATTERNS/.test(line)) continue;
    for (const rule of SECRET_LEAK_RES) {
      if (rule.re.test(line)) {
        add('ERROR', 'security.leak', `Potential ${rule.name} at body line ${i + 1}`);
      }
    }
  }

  // 5. Excerpt separator & internal links
  if (!/<!--\s*more\s*-->/.test(body)) {
    add('WARN', 'structure.missing_more', 'Missing <!-- more --> excerpt marker');
  }
  const internalLinks = [...body.matchAll(/\]\(\/20\d{2}\/\d{2}\/\d{2}\/[^)\s]+\)/g)];
  if (internalLinks.length < 2) {
    add('WARN', 'seo.few_internal_links', `Only ${internalLinks.length} internal post link(s) (recommend >= 2)`);
  }

  // 6. Mermaid Anti-AI-Slop checks
  for (let idx = 0; idx < mermaidBlocks.length; idx++) {
    const blk = mermaidBlocks[idx];
    const text = blk.lines.join('\n');
    const isFlow = /^\s*(?:flowchart|graph)\b/m.test(text);
    if (!isFlow) continue;
    const nodeLabels = [];
    for (const line of blk.lines) {
      if (/^\s*subgraph\b/i.test(line)) continue;
      for (const m of line.matchAll(/(?:^|[\s>])([A-Za-z0-9_]+)\s*(?:\["([^"]+)"\]|\{"([^"]+)"\}|\("([^"]+)"\)|\[([^\]"]+)\])/g)) {
        const label = m[2] || m[3] || m[4] || m[5] || '';
        if (label) nodeLabels.push(label);
      }
    }
    if (nodeLabels.length > 12) {
      add('WARN', 'mermaid.too_many_nodes', `Mermaid #${idx + 1} has ${nodeLabels.length} nodes (> 12); simplify or split`);
    }
    const verboseNodes = nodeLabels.filter((lbl) => {
      const brCount = (lbl.match(/<br\s*\/?>/gi) || []).length;
      const plain = lbl.replace(/<br\s*\/?>/gi, ' ').trim();
      const cjkCount = (plain.match(/[\u4e00-\u9fff]/g) || []).length;
      return brCount >= 2 || cjkCount > 22 || plain.length > 48;
    });
    if (verboseNodes.length > 0) {
      add('WARN', 'mermaid.verbose_node', `Mermaid #${idx + 1} has ${verboseNodes.length} verbose node(s) (e.g. "${verboseNodes[0].slice(0, 32)}...")`);
    }
  }

  // 7. Anti-AI Voice checks (prose only)
  const openingProse = proseLines
    .map((p) => p.text.trim())
    .filter((t) => t && !t.startsWith('<!--') && !t.startsWith('{%') && !t.startsWith('---'))
    .slice(0, 4)
    .join(' ');
  for (const re of AI_OPENING_RES) {
    if (re.test(openingProse)) {
      add('WARN', 'ai_voice.opening', `Opening matches AI cliché pattern: ${re}`);
    }
  }

  const proseOnlyText = proseLines.map((p) => p.text).join('\n');
  const hardHits = AI_HARD_CLICHES.filter((w) => proseOnlyText.includes(w));
  const softHits = AI_SOFT_CLICHES.filter((w) => proseOnlyText.includes(w));
  if (hardHits.length > 0) {
    add('WARN', 'ai_voice.cliches', `AI inflation words found: ${hardHits.join(', ')}`);
  }
  if (softHits.length >= 2) {
    add('WARN', 'ai_voice.cliches', `Multiple AI filler/buzzword phrases found: ${softHits.join(', ')}`);
  }

  const bridgeHits = AI_BRIDGE_RES.filter((re) => re.test(proseOnlyText)).map((re) => re.source);
  if (bridgeHits.length > 0) {
    add('WARN', 'ai_voice.bridge_cliche', `Mechanical series bridge phrasing found: ${bridgeHits.join(', ')}`);
  }

  const notButMatches = proseOnlyText.match(AI_NOT_BUT_RE) || [];
  if (notButMatches.length >= 5) {
    add('WARN', 'ai_voice.not_but_overuse', `Heavy "不是/并非…而是…" pattern (${notButMatches.length} times; keep <= 2 in new posts)`);
  }

  // Bold-bullet wall detection: `- **xxx**：` or `1. **xxx**：`
  let maxConsecBoldBullets = 0;
  let consec = 0;
  let totalBoldBullets = 0;
  for (const { text } of proseLines) {
    const t = text.trim();
    if (/^(?:[-*]|\d+\.)\s+\*\*[^*]+\*\*\s*[：:]/.test(t)) {
      consec += 1;
      totalBoldBullets += 1;
      if (consec > maxConsecBoldBullets) maxConsecBoldBullets = consec;
    } else if (t) {
      consec = 0;
    }
  }
  if (maxConsecBoldBullets >= 6 || totalBoldBullets >= 14) {
    add('WARN', 'ai_voice.bold_bullets', `Heavy bold-colon bullet pattern (max consecutive=${maxConsecBoldBullets}, total=${totalBoldBullets})`);
  }

  // 8. Long run-on Chinese sentences (prose paragraphs only, ignoring tables/lists/links/code)
  let longSentences = 0;
  for (const { text } of proseLines) {
    const t = text.trim();
    if (!t || t.startsWith('|') || t.startsWith('>') || t.startsWith('{%') || t.startsWith('<!--') || t.startsWith('![')) continue;
    const cleaned = t
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/`[^`]+`/g, 'CODE')
      .replace(/\*\*([^*]+)\*\*/g, '$1');
    for (const seg of cleaned.split(/[。！？!?；;]/)) {
      const s = seg.trim();
      const cjk = (s.match(/[\u4e00-\u9fff]/g) || []).length;
      if (cjk >= 55) longSentences += 1;
    }
  }
  if (longSentences >= 3) {
    add('WARN', 'readability.long_sentences', `${longSentences} very long Chinese sentence(s) (>= 55 CJK chars without break)`);
  }

  return { relPath, issues };
}

function lintCrossLocaleExtras() {
  const extras = [];
  for (const full of walkMd(EN_POSTS_DIR)) {
    const relPath = path.relative(REPO_ROOT, full).replace(/\\/g, '/');
    const { body } = parsePost(fs.readFileSync(full, 'utf8'));
    const prose = body.replace(/```[\s\S]*?```/g, '');
    const hits = EN_AI_CLICHES.filter((re) => re.test(prose)).map((re) => re.source);
    if (hits.length > 0) {
      extras.push({ relPath, issues: [{ level: 'WARN', rule: 'en_ai_voice.cliches', msg: `EN AI cliché(s): ${hits.join(', ')}` }] });
    }
  }
  for (const full of walkMd(JA_POSTS_DIR)) {
    const relPath = path.relative(REPO_ROOT, full).replace(/\\/g, '/');
    const { fm } = parsePost(fs.readFileSync(full, 'utf8'));
    const title = String((fm && fm.title) || '').trim();
    if ([...title].length > MAX_JA_TITLE) {
      extras.push({
        relPath,
        issues: [{ level: 'WARN', rule: 'ja.title_zenn_limit', msg: `JA title ${[...title].length} > ${MAX_JA_TITLE} chars (Zenn trims)` }],
      });
    }
  }
  return extras;
}

function main() {
  const argv = process.argv.slice(2);
  const strict = argv.includes('--strict');
  const asJson = argv.includes('--json');
  const fileArgs = argv.filter((a) => !a.startsWith('--'));

  const targets = fileArgs.length > 0
    ? fileArgs.map((f) => path.resolve(REPO_ROOT, f))
    : walkMd(ZH_POSTS_DIR);

  const results = targets.map(lintZhPost);
  const crossLocale = fileArgs.length === 0 ? lintCrossLocaleExtras() : [];
  const all = [...results, ...crossLocale];

  let totalErrors = 0;
  let totalWarns = 0;
  const ruleCounts = {};
  for (const r of all) {
    for (const iss of r.issues) {
      if (iss.level === 'ERROR') totalErrors += 1;
      else totalWarns += 1;
      const key = `${iss.level}:${iss.rule}`;
      ruleCounts[key] = (ruleCounts[key] || 0) + 1;
    }
  }

  if (asJson) {
    console.log(JSON.stringify({
      checkedZhPosts: targets.length,
      totalErrors,
      totalWarns,
      ruleCounts,
      files: all.filter((r) => r.issues.length > 0),
    }, null, 2));
  } else {
    console.log(`=== Blog Content Quality Lint (${targets.length} ZH post(s)${fileArgs.length === 0 ? ' + EN/JA audit' : ''}) ===`);
    for (const r of all) {
      if (r.issues.length === 0) continue;
      const hasErr = r.issues.some((i) => i.level === 'ERROR');
      if (strict || fileArgs.length > 0 || hasErr || r.issues.length >= 2) {
        console.log(`\n${r.relPath}`);
        for (const iss of r.issues) {
          console.log(`  [${iss.level}] ${iss.rule}: ${iss.msg}`);
        }
      }
    }
    console.log(`\n--- Summary ---`);
    console.log(`ERROR: ${totalErrors} | WARN: ${totalWarns}`);
    const sortedRules = Object.entries(ruleCounts).sort((a, b) => b[1] - a[1]);
    for (const [k, v] of sortedRules) {
      console.log(`  ${String(v).padStart(3)}  ${k}`);
    }
  }

  if (totalErrors > 0 || (strict && totalWarns > 0)) {
    process.exit(1);
  }
}

const IS_MAIN = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (IS_MAIN) {
  main();
}
