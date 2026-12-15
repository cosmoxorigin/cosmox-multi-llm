import crypto from 'crypto';
import { getDb, hasDb } from '../db/index.js';
import type { ChatCompletionResponse } from '@cosmox-multi-llm/shared/types.js';

export function getSetting(key: string, fallback = ''): string {
  if (!hasDb()) return fallback;
  const row = getDb().prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row?.value ?? fallback;
}

export function setSetting(key: string, value: string): void {
  getDb()
    .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, value);
}

export function isCacheEnabled(): boolean {
  return getSetting('cache_enabled', '0') === '1';
}

export function getCacheTtlSeconds(): number {
  const n = Number(getSetting('cache_ttl_seconds', '3600'));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 86400 * 7) : 3600;
}

export function buildCacheKey(payload: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

export function getCachedResponse(cacheKey: string): ChatCompletionResponse | null {
  if (!hasDb()) return null;
  const now = Date.now();
  const row = getDb()
    .prepare('SELECT response_json, expires_at FROM response_cache WHERE cache_key = ?')
    .get(cacheKey) as { response_json: string; expires_at: number } | undefined;
  if (!row) return null;
  if (row.expires_at <= now) {
    getDb().prepare('DELETE FROM response_cache WHERE cache_key = ?').run(cacheKey);
    return null;
  }
  try {
    return JSON.parse(row.response_json) as ChatCompletionResponse;
  } catch {
    return null;
  }
}

export function setCachedResponse(
  cacheKey: string,
  model: string,
  platform: string,
  response: ChatCompletionResponse,
  ttlSeconds = getCacheTtlSeconds(),
): void {
  if (!hasDb()) return;
  const now = Date.now();
  const db = getDb();
  db.prepare('DELETE FROM response_cache WHERE expires_at <= ?').run(now);
  db.prepare(`
    INSERT INTO response_cache (cache_key, model, platform, response_json, expires_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(cache_key) DO UPDATE SET
      model = excluded.model,
      platform = excluded.platform,
      response_json = excluded.response_json,
      expires_at = excluded.expires_at
  `).run(cacheKey, model, platform, JSON.stringify(response), now + ttlSeconds * 1000);
}

export function clearResponseCache(): number {
  if (!hasDb()) return 0;
  return getDb().prepare('DELETE FROM response_cache').run().changes;
}

export function getCacheCount(): number {
  if (!hasDb()) return 0;
  const row = getDb()
    .prepare('SELECT COUNT(*) AS cnt FROM response_cache WHERE expires_at > ?')
    .get(Date.now()) as { cnt: number };
  return row.cnt;
}
