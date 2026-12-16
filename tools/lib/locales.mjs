/**
 * Single source of truth for locale metadata, Chinese-only post exclusions,
 * series definitions, and tracked GitHub repositories across tools/*.mjs.
 *
 * Bridges CommonJS `scripts/i18n-locales.js` into Node 22 ESM tools so
 * adding a locale or a Chinese-only post only requires updating one place.
 */

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const i18nLocales = require('../../scripts/i18n-locales.js');

export const SITE_ORIGIN = i18nLocales.SITE_ORIGIN || 'https://hippo0913.com';
export const LOCALES = i18nLocales.LOCALES;

export const LOCALE_DIRS = LOCALES.map((loc) => ({
  code: loc.code,
  dir: `${loc.sourceDir}/_posts`,
  prefix: loc.prefix ? `${loc.prefix}/` : '/',
}));

export const LOCALE_META = LOCALES.map((loc) => ({
  code: loc.code,
  label: loc.nativeLabel,
  short: loc.shortLabel,
  prefix: loc.prefix ? `${loc.prefix}/` : '/',
}));

// Intentionally Chinese-only posts (zh-CN + zh-TW only, excluded from non-Chinese translation parity)
export const CHINESE_ONLY_POSTS = new Set([
  'linux-tools/ubuntu-gnome/08-fcitx5-chinese-ime-troubleshooting-cheatsheet.md',
]);

export const SERIES_LABELS = {
  'antigravity': 'Antigravity 实战',
  'antigravity-advanced': 'AGY 进阶工程',
  'claude-code': 'Claude Code 入门',
  'claude-code-advanced': 'Claude Code 进阶',
  'claude-code-official': 'Claude 官方精读',
  'ubuntu-gnome': 'Ubuntu 工作站',
  'harness-engineering': 'Agent Harness 工程化',
  'linux-tools': 'Linux 工具',
  'ai-tools': 'AI 工具与架构',
};

export const SERIES_PILLARS = [
  { id: 'antigravity', name: 'Antigravity 基础实战', desc: '15 篇手册 + FAQ + 对比目录' },
  { id: 'antigravity-advanced', name: 'AGY 进阶工程', desc: '6 篇硬核改造与多会话隔离' },
  { id: 'harness-engineering', name: 'Agent Harness 工程化', desc: '5 篇搭建、工作流、Evals 与避坑笔记' },
  { id: 'claude-code', name: 'Claude Code 与 AI 工具', desc: '入门实践、进阶避坑与官方精读' },
  { id: 'ubuntu-gnome', name: 'Ubuntu 开发工作站', desc: '暗色毛玻璃美化与全栈工具对齐' },
];

export const GITHUB_TRACKED_REPOS = [
  {
    owner: 'hippo0913',
    repo: 'hippo0913.github.io',
    label: '博客主站源码',
    role: 'Hexo 8 语种博客与自动部署仓库',
    isBlogSite: true,
  },
  {
    owner: 'hippo0913',
    repo: 'agy-multi-session-kit',
    label: 'AGY 多会话工具',
    role: 'Antigravity 并行会话隔离与安全拦截脚本',
  },
  {
    owner: 'hippo0913',
    repo: 'ubuntu-dev-workstation-kit',
    label: 'Ubuntu 工作站',
    role: 'GNOME 毛玻璃、字体输入法与 Vim 9 模块化配置',
  },
  {
    owner: 'hippo0913',
    repo: 'agent-harness-starter',
    label: 'Agent Harness 模板',
    role: '规则索引、OS 沙箱、Hooks 与防作弊最小脚手架',
  },
];
