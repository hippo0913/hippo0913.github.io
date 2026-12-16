/**
 * Single source of truth for cloud GitHub Actions schedules and shared
 * repository lock path resolution across cloud & workstation tooling.
 */

import os from 'node:os';
import path from 'node:path';

export const CLOUD_WORKFLOW_SCHEDULES = [
  {
    file: 'sync-qiita.yml',
    label: 'Qiita (JA)',
    slots: [
      { triggerCst: 8 + 17 / 60, deadlineCst: 9.25 },
      { triggerCst: 19 + 17 / 60, deadlineCst: 20.25 },
    ],
  },
  {
    file: 'sync-zenn.yml',
    label: 'Zenn (JA)',
    slots: [{ triggerCst: 10 + 43 / 60, deadlineCst: 11.75 }],
  },
  {
    file: 'sync-cnblogs.yml',
    label: 'CNBlogs (CN)',
    slots: [
      { triggerCst: 10 + 17 / 60, deadlineCst: 11.25 },
      { triggerCst: 20 + 43 / 60, deadlineCst: 21.75 },
    ],
  },
  {
    file: 'sync-devto.yml',
    label: 'Dev.to (EN/FR/ES)',
    perLangMatch: true,
    slots: [
      { triggerCst: 15 + 19 / 60, deadlineCst: 16.25, lang: 'en', inputs: { lang: 'en' } },
      { triggerCst: 19 + 49 / 60, deadlineCst: 20.75, lang: 'fr', inputs: { lang: 'fr' } },
      { triggerCst: 21 + 19 / 60, deadlineCst: 22.25, lang: 'en', inputs: { lang: 'en' } },
      { triggerCst: 22 + 49 / 60, deadlineCst: 23.75, lang: 'es', inputs: { lang: 'es' } },
    ],
  },
  {
    file: 'sync-stats.yml',
    label: 'Stats & Feishu Digest',
    healthLabel: 'Stats (Cloud)',
    minStartCst: 22.5,
    slots: [{ triggerCst: 23 + 13 / 60, deadlineCst: 23.75 }],
  },
];

export function getHealthWorkflowConfigs() {
  return CLOUD_WORKFLOW_SCHEDULES.map((wf) => ({
    file: wf.file,
    label: wf.healthLabel || wf.label,
    deadlinesCst: wf.slots.map((s) => s.deadlineCst),
  }));
}

export function resolveRepoLockPath(env = process.env) {
  const explicit = String(env.HIPPO_BLOG_REPO_LOCK || '').trim();
  if (explicit) return explicit;
  const uid = typeof process.getuid === 'function' ? process.getuid() : 'user';
  return path.join(os.tmpdir(), `hippo-blog-repo-${uid}.lock`);
}
