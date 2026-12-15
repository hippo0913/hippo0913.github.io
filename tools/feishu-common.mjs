#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as Lark from '@larksuiteoapi/node-sdk';

export const SECRETS_FILE = path.join(os.homedir(), '.env.secrets');
export const OWNER_STATE_DIR = path.join(os.homedir(), '.config', 'hippo-blog');
export const OWNER_STATE_FILE = path.join(OWNER_STATE_DIR, 'feishu-owner.json');

export function loadSecretsEnv() {
  const env = {};
  if (!fs.existsSync(SECRETS_FILE)) return env;
  const raw = fs.readFileSync(SECRETS_FILE, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim().replace(/^export\s+/, '');
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    env[key] = val;
  }
  return env;
}

export function getFeishuConfig() {
  const fileEnv = loadSecretsEnv();
  const appId = process.env.FEISHU_BLOG_APP_ID || fileEnv.FEISHU_BLOG_APP_ID || '';
  const appSecret = process.env.FEISHU_BLOG_APP_SECRET || fileEnv.FEISHU_BLOG_APP_SECRET || '';
  const envOwner = process.env.FEISHU_BLOG_OWNER_OPEN_ID || fileEnv.FEISHU_BLOG_OWNER_OPEN_ID || '';
  return { appId, appSecret, envOwner };
}

export function readOwnerState() {
  try {
    if (fs.existsSync(OWNER_STATE_FILE)) {
      return JSON.parse(fs.readFileSync(OWNER_STATE_FILE, 'utf8'));
    }
  } catch {
    // Ignore corrupt state
  }
  return null;
}

export function writeOwnerState(state) {
  fs.mkdirSync(OWNER_STATE_DIR, { recursive: true, mode: 0o700 });
  const data = {
    openId: state.openId,
    chatId: state.chatId || '',
    boundAt: state.boundAt || new Date().toISOString(),
  };
  fs.writeFileSync(OWNER_STATE_FILE, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
  return data;
}

export function getEffectiveOwnerOpenId() {
  const { envOwner } = getFeishuConfig();
  if (envOwner) return envOwner;
  return readOwnerState()?.openId || '';
}

export function createFeishuClient() {
  const { appId, appSecret } = getFeishuConfig();
  if (!appId || !appSecret) {
    throw new Error('Missing FEISHU_BLOG_APP_ID or FEISHU_BLOG_APP_SECRET in ~/.env.secrets');
  }
  return new Lark.Client({
    appId,
    appSecret,
    domain: Lark.Domain.Feishu,
    loggerLevel: Lark.LoggerLevel.warn,
  });
}

export async function sendFeishuText(client, receiveId, text, receiveIdType = 'open_id') {
  return client.im.message.create({
    params: { receive_id_type: receiveIdType },
    data: {
      receive_id: receiveId,
      msg_type: 'text',
      content: JSON.stringify({ text }),
    },
  });
}

export async function sendFeishuCard(client, receiveId, card, receiveIdType = 'open_id') {
  return client.im.message.create({
    params: { receive_id_type: receiveIdType },
    data: {
      receive_id: receiveId,
      msg_type: 'interactive',
      content: JSON.stringify(card),
    },
  });
}

export async function replyFeishuText(client, messageId, text) {
  const res = await client.im.message.reply({
    path: { message_id: messageId },
    data: {
      msg_type: 'text',
      content: JSON.stringify({ text }),
    },
  });
  if (res?.code && res.code !== 0) {
    throw new Error(`Feishu reply error code=${res.code}: ${res.msg || 'unknown'}`);
  }
  return res;
}

export async function addFeishuReaction(client, messageId, emojiType = 'OK') {
  try {
    await client.im.messageReaction.create({
      path: { message_id: messageId },
      data: {
        reaction_type: { emoji_type: emojiType },
      },
    });
  } catch {
    // Non-fatal if reaction fails
  }
}
