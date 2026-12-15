import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { initDb, getDb } from '../../db/index.js';
import { canMakeRequest, canUseTokens, recordRequest, recordTokens, getRateLimitStatus } from '../../services/ratelimit.js';
import { buildCacheKey, clearResponseCache, getCacheCount, getCachedResponse, setCachedResponse } from '../../services/cache.js';
import { emitWebhookEvent, validateWebhookUrl } from '../../services/webhooks.js';

describe('Persistent rate limits, response cache, and webhooks', () => {
  beforeEach(() => {
    process.env.ENCRYPTION_KEY = '0'.repeat(64);
    initDb(':memory:');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('persists daily rpd and tpd counters in SQLite rate_limit_counters', () => {
    recordRequest('openrouter', 'test/free-model', 42);
    recordTokens('openrouter', 'test/free-model', 42, 750);

    const row = getDb()
      .prepare('SELECT req_count, token_count FROM rate_limit_counters WHERE counter_key = ?')
      .get('openrouter:test/free-model:42:daily') as { req_count: number; token_count: number };

    expect(row.req_count).toBe(1);
    expect(row.token_count).toBe(750);

    expect(canMakeRequest('openrouter', 'test/free-model', 42, { rpm: null, rpd: 1, tpm: null, tpd: null })).toBe(false);
    expect(canUseTokens('openrouter', 'test/free-model', 42, 300, { tpm: null, tpd: 1000 })).toBe(false);

    const status = getRateLimitStatus('openrouter', 'test/free-model', 42, { rpm: 10, rpd: 50, tpm: 5000, tpd: 10000 });
    expect(status.rpd.used).toBe(1);
    expect(status.tpd.used).toBe(750);
  });

  it('stores, serves, expires, and clears response cache entries', () => {
    const k1 = buildCacheKey({ model: 'auto', messages: [{ role: 'user', content: 'ping' }] });
    const k2 = buildCacheKey({ model: 'auto', messages: [{ role: 'user', content: 'pong' }] });
    expect(k1).not.toBe(k2);

    const fakeResponse = {
      id: 'chatcmpl-1',
      object: 'chat.completion' as const,
      created: 123,
      model: 'test-model',
      choices: [{ index: 0, message: { role: 'assistant' as const, content: 'pong' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 4, completion_tokens: 2, total_tokens: 6 },
    };

    setCachedResponse(k1, 'test-model', 'groq', fakeResponse, 60);
    expect(getCacheCount()).toBe(1);
    expect(getCachedResponse(k1)?.choices[0].message.content).toBe('pong');

    // Expire immediately
    getDb().prepare('UPDATE response_cache SET expires_at = ? WHERE cache_key = ?').run(Date.now() - 10, k1);
    expect(getCachedResponse(k1)).toBeNull();

    setCachedResponse(k2, 'test-model', 'groq', fakeResponse, 60);
    expect(clearResponseCache()).toBe(1);
    expect(getCacheCount()).toBe(0);
  });

  it('validates webhook URLs against SSRF and delivers subscribed events', async () => {
    await expect(validateWebhookUrl('http://169.254.169.254/latest')).rejects.toThrow(/HTTPS/i);
    await expect(validateWebhookUrl('https://user:pass@example.com/hook')).rejects.toThrow(/credentials/i);
    const localSafe = await validateWebhookUrl('http://127.0.0.1:9999/webhook');
    expect(localSafe).toBe('http://127.0.0.1:9999/webhook');

    getDb().prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('webhook_url', ?)").run(localSafe);
    getDb().prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('webhook_events', ?)").run('exhausted');

    let deliveredBody: any = null;
    vi.spyOn(global, 'fetch').mockImplementation(async (_url, init) => {
      deliveredBody = JSON.parse((init as any).body);
      return { ok: true, status: 200 } as Response;
    });

    // Unsubscribed event should not post
    emitWebhookEvent('rate_limited', 'ignored', {});
    await new Promise(r => setTimeout(r, 20));
    expect(deliveredBody).toBeNull();

    // Subscribed event should post Discord/Slack compatible body
    emitWebhookEvent('exhausted', 'All providers exhausted', { requestId: 'req-123' });
    await new Promise(r => setTimeout(r, 30));
    expect(deliveredBody?.event).toBe('exhausted');
    expect(deliveredBody?.content).toContain('exhausted');
    expect(deliveredBody?.details?.requestId).toBe('req-123');
  });
});
