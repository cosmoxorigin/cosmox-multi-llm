import { lookup } from 'node:dns/promises';
import ipaddr from 'ipaddr.js';
import { getSetting } from './cache.js';
import { hasDb } from '../db/index.js';

export type WebhookEvent = 'key_invalid' | 'rate_limited' | 'exhausted';

export async function validateWebhookUrl(rawUrl: string): Promise<string> {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  const url = new URL(trimmed);
  if (url.username || url.password || url.hash) {
    throw new Error('Webhook URL must not include credentials or fragments.');
  }
  const isLocal = (url.hostname === '127.0.0.1' || url.hostname === 'localhost') && url.protocol === 'http:';
  if (!isLocal) {
    if (url.protocol !== 'https:') {
      throw new Error('Webhook URL must use HTTPS (or local http://127.0.0.1 / http://localhost).');
    }
    const { address } = await lookup(url.hostname, { family: 4 });
    if (!address || ipaddr.parse(address).range() !== 'unicast') {
      throw new Error('Webhook host must resolve to a public IPv4 address.');
    }
  }
  return url.toString();
}

async function postWebhook(url: string, event: WebhookEvent | 'test', message: string, details: Record<string, unknown>) {
  const payload = {
    event,
    message,
    details,
    timestamp: new Date().toISOString(),
    // Compatible with Discord (`content`) and Slack (`text`) incoming webhooks.
    content: `[Cosmox Multi-LLM] **${event}**: ${message}`,
    text: `[Cosmox Multi-LLM] *${event}*: ${message}`,
  };
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(5000),
    redirect: 'error',
  });
  if (!res.ok) {
    throw new Error(`Webhook responded with HTTP ${res.status}`);
  }
}

export function emitWebhookEvent(
  event: WebhookEvent,
  message: string,
  details: Record<string, unknown> = {},
): void {
  if (!hasDb()) return;
  const url = getSetting('webhook_url', '').trim();
  if (!url) return;
  const enabled = new Set(
    getSetting('webhook_events', 'key_invalid,rate_limited,exhausted')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean),
  );
  if (!enabled.has(event)) return;

  void validateWebhookUrl(url)
    .then(safeUrl => (safeUrl ? postWebhook(safeUrl, event, message, details) : undefined))
    .catch(err => console.error('[Webhook] Delivery failed:', err?.message ?? err));
}

export async function sendTestWebhook(): Promise<void> {
  const raw = getSetting('webhook_url', '').trim();
  if (!raw) throw new Error('Set and save a webhook URL first.');
  const safeUrl = await validateWebhookUrl(raw);
  await postWebhook(safeUrl, 'test', 'Test notification from Cosmox Multi-LLM', { source: 'settings' });
}
