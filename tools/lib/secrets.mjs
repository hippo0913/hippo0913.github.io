/**
 * Unified secret loader supporting per-service least-privilege env files.
 *
 * Resolution order:
 *   1. `process.env[key]` (non-empty)
 *   2. File specified by `secretsPath` argument, or `process.env.HIPPO_SECRETS_FILE`
 *   3. Fallback `~/.env.secrets` (unless `secretsPath` or `HIPPO_SECRETS_FILE` was explicitly set)
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const DEFAULT_SECRETS_FILE = path.join(os.homedir(), '.env.secrets');

export function parseEnvText(raw) {
  const env = {};
  for (const line of String(raw || '').split(/\r?\n/)) {
    const trimmed = line.trim().replace(/^export\s+/, '');
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let val = trimmed.slice(eq + 1).trim();
    if (val.length >= 2 && val[0] === val[val.length - 1] && (val[0] === '"' || val[0] === "'")) {
      val = val.slice(1, -1);
    }
    env[key] = val;
  }
  return env;
}

export function resolveSecretsFilePath(explicitPath = '') {
  if (explicitPath) return explicitPath;
  const fromEnv = String(process.env.HIPPO_SECRETS_FILE || '').trim();
  if (fromEnv) return fromEnv;
  return DEFAULT_SECRETS_FILE;
}

export function loadSecretsEnv(explicitPath = '') {
  const filePath = resolveSecretsFilePath(explicitPath);
  if (!fs.existsSync(filePath)) return {};
  return parseEnvText(fs.readFileSync(filePath, 'utf8'));
}

export function loadSecret(key, fallback = '', explicitPath = '') {
  if (process.env[key] && process.env[key].trim()) {
    return process.env[key].trim();
  }
  const fileEnv = loadSecretsEnv(explicitPath);
  const val = fileEnv[key];
  if (typeof val === 'string' && val.trim()) {
    return val.trim();
  }
  return fallback;
}
