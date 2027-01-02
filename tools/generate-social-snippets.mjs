#!/usr/bin/env node
/**
 * Multi-platform short-form social snippet generator CLI (zero external dependencies).
 *
 * Generates 4 community-native drafts from any source/_posts/**\/*.md post:
 *   1. Xiaohongshu (小红书): 4-5 image-card structured copy
 *   2. X / Twitter: 5-tweet technical thread (each <= 280 weighted chars)
 *   3. Reddit: zero-bare-URL self-contained engineering write-up
 *   4. Zhihu Q&A (知乎问答): direct-answer Q&A draft
 *
 * Usage:
 *   node tools/generate-social-snippets.mjs <source/_posts/.../post.md> [--out <dir>] [--json]
 *   node tools/generate-social-snippets.mjs <post.md> --posts-root <dir> --out <dir> --json
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  generateSocialSnippets,
  sanitizeSensitiveText,
} from './lib/social-snippets.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '..');
export const DEFAULT_POSTS_ROOT = path.join(REPO_ROOT, 'source', '_posts');

const PROTECTED_REPO_DIRS = [
  'source',
  'source-en',
  'source-ja',
  'source-ko',
  'source-zh-tw',
  'source-es',
  'source-fr',
  'source-ru',
  'tools',
  'tests',
  '.git',
  '.evolve',
  '.github',
  'scripts',
  'i18n',
  'node_modules',
];

const PROTECTED_SYSTEM_DIRS = [
  '/etc',
  '/usr',
  '/bin',
  '/sbin',
  '/boot',
  '/proc',
  '/sys',
  '/dev',
  '/root',
];

export const OUTPUT_FILE_NAMES = {
  xiaohongshu: 'xiaohongshu.md',
  x: 'x-thread.md',
  reddit: 'reddit.md',
  zhihu: 'zhihu-qa.md',
  manifest: 'manifest.json',
};

export function isPathInside(childPath, parentPath) {
  const rel = path.relative(parentPath, childPath);
  return Boolean(rel) && !rel.startsWith('..') && !path.isAbsolute(rel);
}

export function isSameOrInside(childPath, parentPath) {
  const rel = path.relative(parentPath, childPath);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function assertCleanPathString(raw, label) {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new Error(`${label} is required`);
  }
  if (raw.includes('\0')) {
    throw new Error(`${label} contains null byte`);
  }
}

function lstatOrNull(targetPath) {
  try {
    return fs.lstatSync(targetPath);
  } catch (err) {
    if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) return null;
    throw err;
  }
}

function writeFileNoFollow(filePath, content) {
  const flags = fs.constants.O_WRONLY
    | fs.constants.O_CREAT
    | fs.constants.O_TRUNC
    | (fs.constants.O_NOFOLLOW || 0);
  const fd = fs.openSync(filePath, flags, 0o644);
  try {
    fs.writeFileSync(fd, content, 'utf8');
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Validates and resolves an input Markdown post path within allowed postsRoot.
 * Rejects path traversal, non-.md files, symlinks (including dangling), and symlink directory escapes.
 */
export function resolveSafeInputPath(rawInput, { repoRoot = REPO_ROOT, postsRoot = DEFAULT_POSTS_ROOT } = {}) {
  assertCleanPathString(rawInput, 'Input post path');
  assertCleanPathString(postsRoot, 'Posts root');

  const resolvedPostsRoot = path.resolve(repoRoot, postsRoot);
  if (!fs.existsSync(resolvedPostsRoot)) {
    throw new Error(`Posts root does not exist: ${sanitizeSensitiveText(resolvedPostsRoot)}`);
  }
  const realPostsRoot = fs.realpathSync(resolvedPostsRoot);
  const candidate = path.resolve(repoRoot, rawInput);

  if (path.extname(candidate).toLowerCase() !== '.md') {
    throw new Error(`Input file must be a .md file: ${path.basename(candidate)}`);
  }

  const lstat = lstatOrNull(candidate);
  if (!lstat) {
    throw new Error(`Input file not found: ${sanitizeSensitiveText(rawInput)}`);
  }
  if (lstat.isSymbolicLink()) {
    throw new Error(`Refusing symlink input file: ${sanitizeSensitiveText(rawInput)}`);
  }
  if (!lstat.isFile()) {
    throw new Error(`Input path must be a regular file: ${sanitizeSensitiveText(rawInput)}`);
  }

  const realCandidate = fs.realpathSync(candidate);
  if (!isPathInside(realCandidate, realPostsRoot)) {
    throw new Error(`Input path escapes allowed posts root: ${sanitizeSensitiveText(rawInput)}`);
  }

  const relPath = path.relative(realPostsRoot, realCandidate).replace(/\\/g, '/');
  return {
    absPath: realCandidate,
    relPath,
    postsRoot: realPostsRoot,
  };
}

/**
 * Resolves the real normalized path of a target directory even if leaf segments do not exist yet,
 * rejecting dangling symlinks and direct symlink targets without following via existsSync.
 */
function resolveFutureRealPath(targetPath, rawOutDir = targetPath) {
  const resolvedTarget = path.resolve(targetPath);
  const missingSegments = [];
  let cursor = resolvedTarget;

  while (true) {
    const st = lstatOrNull(cursor);
    if (st) {
      if (st.isSymbolicLink()) {
        if (cursor === resolvedTarget) {
          throw new Error(`Refusing symlink output directory: ${sanitizeSensitiveText(rawOutDir)}`);
        }
        try {
          const realCursor = fs.realpathSync(cursor);
          return path.join(realCursor, ...missingSegments);
        } catch (err) {
          if (err && err.code === 'ENOENT') {
            throw new Error(`Refusing dangling symlink in output path: ${sanitizeSensitiveText(rawOutDir)}`);
          }
          throw err;
        }
      }
      const realCursor = fs.realpathSync(cursor);
      return path.join(realCursor, ...missingSegments);
    }
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    missingSegments.unshift(path.basename(cursor));
    cursor = parent;
  }

  return path.join(cursor, ...missingSegments);
}

/**
 * Validates that --out directory is safe to write to (blocks symlinks including dangling ones,
 * repo root, protected source/config/git/evolve dirs, and sensitive system directories).
 */
export function resolveSafeOutDir(rawOutDir, { repoRoot = REPO_ROOT } = {}) {
  assertCleanPathString(rawOutDir, 'Output directory');
  const candidate = path.resolve(repoRoot, rawOutDir);

  const directStat = lstatOrNull(candidate);
  if (directStat) {
    if (directStat.isSymbolicLink()) {
      throw new Error(`Refusing symlink output directory: ${sanitizeSensitiveText(rawOutDir)}`);
    }
    if (!directStat.isDirectory()) {
      throw new Error(`Output path exists and is not a directory: ${sanitizeSensitiveText(rawOutDir)}`);
    }
  }

  const realTarget = resolveFutureRealPath(candidate, rawOutDir);
  if (realTarget === path.parse(realTarget).root) {
    throw new Error('Refusing filesystem root as output directory');
  }

  for (const sysDir of PROTECTED_SYSTEM_DIRS) {
    if (isSameOrInside(realTarget, sysDir)) {
      throw new Error(`Refusing protected system directory for --out: ${sysDir}`);
    }
  }

  const realRepoRoot = fs.existsSync(repoRoot) ? fs.realpathSync(repoRoot) : path.resolve(repoRoot);
  if (realTarget === realRepoRoot) {
    throw new Error('Refusing repository root as --out directory; specify a dedicated subdirectory');
  }
  for (const protectedRel of PROTECTED_REPO_DIRS) {
    const protectedAbs = path.join(realRepoRoot, protectedRel);
    if (isSameOrInside(realTarget, protectedAbs)) {
      throw new Error(`Refusing protected repository directory for --out: ${protectedRel}`);
    }
  }

  return realTarget;
}

/**
 * Writes the 4 platform markdown drafts + manifest.json safely into outDir.
 */
export function writeSocialBundle(outDir, bundle, { repoRoot = REPO_ROOT } = {}) {
  const safeOutDir = resolveSafeOutDir(outDir, { repoRoot });
  fs.mkdirSync(safeOutDir, { recursive: true });

  const entries = [
    [OUTPUT_FILE_NAMES.xiaohongshu, `${bundle.drafts.xiaohongshu.markdown.trimEnd()}\n`],
    [OUTPUT_FILE_NAMES.x, `${bundle.drafts.x.markdown.trimEnd()}\n`],
    [OUTPUT_FILE_NAMES.reddit, `${bundle.drafts.reddit.markdown.trimEnd()}\n`],
    [OUTPUT_FILE_NAMES.zhihu, `${bundle.drafts.zhihu.markdown.trimEnd()}\n`],
    [OUTPUT_FILE_NAMES.manifest, `${JSON.stringify(bundle, null, 2)}\n`],
  ];

  const writtenFiles = [];
  for (const [filename, content] of entries) {
    const dest = path.join(safeOutDir, filename);
    const st = lstatOrNull(dest);
    if (st && (st.isSymbolicLink() || st.isDirectory())) {
      throw new Error(`Refusing to overwrite symlink or directory: ${filename}`);
    }
    writeFileNoFollow(dest, content);
    writtenFiles.push(dest);
  }
  return { outDir: safeOutDir, writtenFiles };
}

export function parseCliArgs(argv) {
  const opts = {
    inputPath: '',
    outDir: '',
    postsRoot: '',
    json: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      opts.help = true;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg === '--out') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        throw new Error('Missing value for --out');
      }
      opts.outDir = next;
      i += 1;
    } else if (arg.startsWith('--out=')) {
      opts.outDir = arg.slice('--out='.length);
      if (!opts.outDir) throw new Error('Missing value for --out=');
    } else if (arg === '--posts-root') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        throw new Error('Missing value for --posts-root');
      }
      opts.postsRoot = next;
      i += 1;
    } else if (arg.startsWith('--posts-root=')) {
      opts.postsRoot = arg.slice('--posts-root='.length);
      if (!opts.postsRoot) throw new Error('Missing value for --posts-root=');
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      if (opts.inputPath) {
        throw new Error(`Expected a single input post path, got extra argument: ${arg}`);
      }
      opts.inputPath = arg;
    }
  }
  return opts;
}

export function formatHumanSummary(bundle, written = null) {
  const lines = [
    `=== Social Snippets Generated: ${bundle.meta.slug} ===`,
    `Title: ${bundle.meta.title}`,
    `Series: ${bundle.meta.seriesKey} | Companion Kit: ${bundle.meta.companionKit ? bundle.meta.companionKit.fullName : 'none'}`,
    `Extracted: ${bundle.extracted.conclusions.length} conclusion(s), ${bundle.extracted.commands.length} command(s), ${bundle.extracted.codeSnippets.length} code snippet(s), ${bundle.extracted.tables.length} table(s)`,
    `Validation: ${bundle.validation.ok ? 'PASS' : `FAIL (${bundle.validation.errors.length})`}`,
  ];
  if (written) {
    lines.push('', `Written to ${sanitizeSensitiveText(written.outDir)}:`);
    for (const f of written.writtenFiles) {
      lines.push(`  - ${path.basename(f)}`);
    }
  } else {
    lines.push(
      '',
      '============================================================',
      bundle.drafts.xiaohongshu.markdown.trim(),
      '',
      '============================================================',
      bundle.drafts.x.markdown.trim(),
      '',
      '============================================================',
      bundle.drafts.reddit.markdown.trim(),
      '',
      '============================================================',
      bundle.drafts.zhihu.markdown.trim()
    );
  }
  return lines.join('\n');
}

function printHelp() {
  console.log([
    'Usage:',
    '  node tools/generate-social-snippets.mjs <source/_posts/.../post.md> [--out <dir>] [--json]',
    '',
    'Options:',
    '  --out <dir>          Write xiaohongshu.md, x-thread.md, reddit.md, zhihu-qa.md, manifest.json to <dir>',
    '  --json               Print structured JSON payload to stdout',
    '  --posts-root <dir>   Override allowed posts root boundary (default: source/_posts)',
    '  -h, --help           Show this help message',
  ].join('\n'));
}

export function runCli(argv = process.argv.slice(2), { repoRoot = REPO_ROOT } = {}) {
  const opts = parseCliArgs(argv);
  if (opts.help) {
    printHelp();
    return { exitCode: 0, help: true };
  }
  if (!opts.inputPath) {
    throw new Error('Missing input post path. Run with --help for usage.');
  }

  const postsRoot = opts.postsRoot || path.join(repoRoot, 'source', '_posts');
  const resolved = resolveSafeInputPath(opts.inputPath, { repoRoot, postsRoot });
  const rawContent = fs.readFileSync(resolved.absPath, 'utf8');
  const bundle = generateSocialSnippets(rawContent, { relPath: resolved.relPath });

  if (!bundle.validation.ok) {
    throw new Error(`Generated drafts failed validation:\n - ${bundle.validation.errors.join('\n - ')}`);
  }

  let written = null;
  if (opts.outDir) {
    written = writeSocialBundle(opts.outDir, bundle, { repoRoot });
  }

  const payload = written
    ? {
        ...bundle,
        output: {
          outDir: written.outDir,
          files: written.writtenFiles.map((f) => path.basename(f)),
        },
      }
    : bundle;

  if (opts.json) {
    console.log(JSON.stringify(payload, null, 2));
  } else {
    console.log(formatHumanSummary(bundle, written));
  }

  return { exitCode: 0, bundle: payload, written };
}

const IS_MAIN = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (IS_MAIN) {
  try {
    runCli(process.argv.slice(2));
  } catch (err) {
    console.error(`[generate-social-snippets] Error: ${sanitizeSensitiveText(err?.message || String(err))}`);
    process.exit(1);
  }
}
