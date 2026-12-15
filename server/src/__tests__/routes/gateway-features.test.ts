import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import type { Express } from 'express';
import { createApp } from '../../app.js';
import { initDb, getDb, getUnifiedApiKey } from '../../db/index.js';
import { resetGatewayAuthLimits } from '../../services/gatewayAuth.js';
import { resetAllRateLimits as resetRateLimits } from '../../services/ratelimit.js';

async function request(app: Express, method: string, path: string, body?: any, headers: Record<string, string> = {}) {
  const server = app.listen(0);
  const addr = server.address() as any;
  const url = `http://127.0.0.1:${addr.port}${path}`;

  const res = await fetch(url, {
    method,
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.text();
  server.close();

  let json: any = null;
  try { json = JSON.parse(data); } catch {}
  return { status: res.status, body: json, headers: res.headers, raw: data };
}

describe('Gateway features: scoped keys, caching, capabilities, custom fallback, sync, trace logs', () => {
  let app: Express;

  beforeAll(() => {
    process.env.ENCRYPTION_KEY = '0'.repeat(64);
    initDb(':memory:');
    app = createApp();
  });

  beforeEach(() => {
    resetGatewayAuthLimits();
    resetRateLimits();
    const db = getDb();
    db.prepare('DELETE FROM api_keys').run();
    db.prepare('DELETE FROM gateway_keys').run();
    db.prepare('DELETE FROM custom_providers').run();
    db.prepare('DELETE FROM response_cache').run();
    db.prepare('DELETE FROM requests').run();
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('cache_enabled', '0')").run();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces scoped gateway keys, RPM limits, and logs trace metadata', async () => {
    await request(app, 'POST', '/api/keys', { platform: 'groq', key: 'gsk_test_1', label: 'Primary' });

    const created = await request(app, 'POST', '/api/settings/gateway-keys', {
      name: 'CI Agent',
      rpmLimit: 1,
    });
    expect(created.status).toBe(201);
    const scopedKey = created.body.apiKey as string;
    expect(scopedKey.startsWith('cosmox-app-')).toBe(true);

    const origFetch = global.fetch;
    vi.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
      const s = typeof url === 'string' ? url : url.toString();
      if (s.startsWith('http://127.0.0.1')) return origFetch(url, init);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 'cmpl-1',
          object: 'chat.completion',
          created: 1,
          model: 'groq-test',
          choices: [{ index: 0, message: { role: 'assistant', content: 'hi' }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 },
        }),
      } as Response;
    });

    // First call succeeds with x-api-key header + custom X-Request-Id
    const res1 = await request(app, 'POST', '/v1/chat/completions', {
      messages: [{ role: 'user', content: 'hello' }],
    }, { 'x-api-key': scopedKey, 'X-Request-Id': 'trace-abc-123' });
    expect(res1.status).toBe(200);
    expect(res1.headers.get('X-Request-Id')).toBe('trace-abc-123');

    // Second call within 60s exceeds rpmLimit: 1
    const res2 = await request(app, 'POST', '/v1/chat/completions', {
      messages: [{ role: 'user', content: 'hello again' }],
    }, { Authorization: `Bearer ${scopedKey}` });
    expect(res2.status).toBe(429);

    // Check analytics logs carry requestId, keyId, attempt
    const logsRes = await request(app, 'GET', '/api/analytics/requests');
    expect(logsRes.status).toBe(200);
    expect(logsRes.body[0].requestId).toBe('trace-abc-123');
    expect(logsRes.body[0].keyId).toBeTypeOf('number');
    expect(logsRes.body[0].attempt).toBe(0);

    // Disabling the key rejects future requests
    await request(app, 'PATCH', `/api/settings/gateway-keys/${created.body.id}`, { enabled: false });
    const res3 = await request(app, 'POST', '/v1/chat/completions', {
      messages: [{ role: 'user', content: 'disabled' }],
    }, { Authorization: `Bearer ${scopedKey}` });
    expect(res3.status).toBe(401);
  });

  it('serves identical requests from response cache when enabled', async () => {
    await request(app, 'POST', '/api/keys', { platform: 'groq', key: 'gsk_cache_1', label: 'CacheKey' });
    await request(app, 'PUT', '/api/settings/preferences', { cacheEnabled: true, cacheTtlSeconds: 600 });

    const origFetch = global.fetch;
    let upstreamCalls = 0;
    vi.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
      const s = typeof url === 'string' ? url : url.toString();
      if (s.startsWith('http://127.0.0.1')) return origFetch(url, init);
      upstreamCalls++;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: `cmpl-${upstreamCalls}`,
          object: 'chat.completion',
          created: 1,
          model: 'groq-model',
          choices: [{ index: 0, message: { role: 'assistant', content: `call-${upstreamCalls}` }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 5, completion_tokens: 3, total_tokens: 8 },
        }),
      } as Response;
    });

    const headers = { Authorization: `Bearer ${getUnifiedApiKey()}` };
    const payload = { messages: [{ role: 'user', content: 'cacheable prompt' }] };

    const first = await request(app, 'POST', '/v1/chat/completions', payload, headers);
    expect(first.status).toBe(200);
    expect(first.headers.get('X-Cache')).toBe('MISS');
    expect(upstreamCalls).toBe(1);

    const second = await request(app, 'POST', '/v1/chat/completions', payload, headers);
    expect(second.status).toBe(200);
    expect(second.headers.get('X-Cache')).toBe('HIT');
    expect(second.body.choices[0].message.content).toBe('call-1');
    expect(upstreamCalls).toBe(1);

    const bypassed = await request(app, 'POST', '/v1/chat/completions', payload, {
      ...headers,
      'X-Cosmox-No-Cache': 'true',
    });
    expect(bypassed.status).toBe(200);
    expect(bypassed.body.choices[0].message.content).toBe('call-2');
    expect(upstreamCalls).toBe(2);
  });

  it('prefers vision-capable providers for multimodal image requests', async () => {
    // Configure groq (text-only higher priority) and google (vision-capable)
    await request(app, 'POST', '/api/keys', { platform: 'groq', key: 'gsk_vis', label: 'Groq' });
    await request(app, 'POST', '/api/keys', { platform: 'google', key: 'AIza_vis', label: 'Google' });

    const origFetch = global.fetch;
    let calledGoogle = false;
    vi.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
      const s = typeof url === 'string' ? url : url.toString();
      if (s.startsWith('http://127.0.0.1')) return origFetch(url, init);
      if (s.includes('generativelanguage.googleapis.com')) {
        calledGoogle = true;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: 'I see a red pixel.' }] }, finishReason: 'STOP' }],
            usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 },
          }),
        } as Response;
      }
      throw new Error(`Unexpected non-vision provider hit: ${s}`);
    });

    const res = await request(app, 'POST', '/v1/chat/completions', {
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'What is in this image?' },
            { type: 'image_url', image_url: { url: 'data:image/png;base64,iVBORw0KGgo=' } },
          ],
        },
      ],
    }, { Authorization: `Bearer ${getUnifiedApiKey()}` });

    expect(res.status).toBe(200);
    expect(calledGoogle).toBe(true);
    expect(res.headers.get('X-Routed-Via')).toMatch(/^google\//);
  });

  it('validates custom providers and routes to local fallback when cloud is empty', async () => {
    const ssrfReject = await request(app, 'POST', '/api/custom-providers', {
      name: 'Bad Custom',
      kind: 'custom',
      baseUrl: 'http://169.254.169.254/latest',
      modelId: 'evil',
    });
    expect(ssrfReject.status).toBe(400);

    const created = await request(app, 'POST', '/api/custom-providers', {
      name: 'Local Ollama',
      kind: 'local',
      baseUrl: 'http://127.0.0.1:11434/v1',
      modelId: 'llama3.2-local',
      supportsTools: true,
      supportsVision: false,
    });
    expect(created.status).toBe(201);

    // /v1/models advertises custom endpoint
    const modelsRes = await request(app, 'GET', '/v1/models');
    expect(modelsRes.body.data.some((m: any) => m.id === 'llama3.2-local' && m.owned_by === 'local')).toBe(true);

    const origFetch = global.fetch;
    vi.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
      const s = typeof url === 'string' ? url : url.toString();
      if (s.includes('11434/v1/chat/completions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 'local-1',
            object: 'chat.completion',
            created: 1,
            model: 'llama3.2-local',
            choices: [{ index: 0, message: { role: 'assistant', content: 'Served locally' }, finish_reason: 'stop' }],
            usage: { prompt_tokens: 4, completion_tokens: 3, total_tokens: 7 },
          }),
        } as Response;
      }
      return origFetch(url, init);
    });

    // Test endpoint connection check
    const testConn = await request(app, 'POST', `/api/custom-providers/${created.body.id}/test`);
    expect(testConn.status).toBe(200);
    expect(testConn.body.ok).toBe(true);

    // No cloud api_keys configured -> falls back cleanly to local endpoint
    const chatRes = await request(app, 'POST', '/v1/chat/completions', {
      messages: [{ role: 'user', content: 'hi local' }],
    }, { Authorization: `Bearer ${getUnifiedApiKey()}` });
    expect(chatRes.status).toBe(200);
    expect(chatRes.headers.get('X-Routed-Via')).toBe('local/llama3.2-local');
    expect(chatRes.body.choices[0].message.content).toBe('Served locally');
  });

  it('syncs live free models from OpenRouter catalog via POST /api/models/sync', async () => {
    const origFetch = global.fetch;
    vi.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
      const s = typeof url === 'string' ? url : url.toString();
      if (s.startsWith('http://127.0.0.1')) return origFetch(url, init);
      if (s.includes('openrouter.ai/api/v1/models')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: [
              {
                id: 'newvendor/fresh-free-vision:free',
                name: 'Fresh Free Vision Model',
                pricing: { prompt: '0', completion: '0' },
                context_length: 131072,
                architecture: { output_modalities: ['text'], input_modalities: ['text', 'image'] },
              },
            ],
          }),
        } as Response;
      }
      return { ok: true, status: 200, json: async () => ({ data: [] }) } as Response;
    });

    const syncRes = await request(app, 'POST', '/api/models/sync');
    expect(syncRes.status).toBe(200);
    expect(syncRes.body.added).toContainEqual({
      platform: 'openrouter',
      modelId: 'newvendor/fresh-free-vision:free',
    });

    const addedRow = getDb()
      .prepare("SELECT enabled, supports_vision FROM models WHERE platform = 'openrouter' AND model_id = ?")
      .get('newvendor/fresh-free-vision:free') as { enabled: number; supports_vision: number };
    expect(addedRow.enabled).toBe(1);
    expect(addedRow.supports_vision).toBe(1);
  });

  it('fails over seamlessly when nvidia::auto encounters a 400 Bad Request on one model', async () => {
    await request(app, 'POST', '/api/keys', { platform: 'nvidia', key: 'nvapi-test-400', label: 'NV' });

    const origFetch = global.fetch;
    const seenModels: string[] = [];
    vi.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
      const s = typeof url === 'string' ? url : url.toString();
      if (s.startsWith('http://127.0.0.1')) return origFetch(url, init);
      const body = JSON.parse((init as any).body);
      seenModels.push(body.model);
      if (seenModels.length === 1) {
        return new Response(JSON.stringify({ status: 400, title: 'Bad Request', detail: 'Model rejected top_p' }), {
          status: 400,
          statusText: 'Bad Request',
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 'nv-fallback',
          object: 'chat.completion',
          created: 1,
          model: body.model,
          choices: [{ index: 0, message: { role: 'assistant', content: 'Recovered via fallback model' }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 5, completion_tokens: 4, total_tokens: 9 },
        }),
      } as Response;
    });

    const res = await request(app, 'POST', '/v1/chat/completions', {
      model: 'nvidia::auto',
      messages: [{ role: 'user', content: 'hi' }],
    }, { Authorization: `Bearer ${getUnifiedApiKey()}` });

    expect(res.status).toBe(200);
    expect(seenModels.length).toBeGreaterThanOrEqual(2);
    expect(res.body.choices[0].message.content).toBe('Recovered via fallback model');
  });

  it('omits no-op top_p=1 and folds reasoning-only SSE stream chunks without trailing newline', async () => {
    await request(app, 'POST', '/api/keys', { platform: 'nvidia', key: 'nvapi-stream-1', label: 'NVStream' });

    const origFetch = global.fetch;
    let capturedBody: any = null;
    vi.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
      const s = typeof url === 'string' ? url : url.toString();
      if (s.startsWith('http://127.0.0.1')) return origFetch(url, init);
      capturedBody = JSON.parse((init as any).body);
      // Stream emits only reasoning_content and ends without trailing newline before [DONE]
      const sse = 'data: {"id":"s1","object":"chat.completion.chunk","created":1,"model":"m","choices":[{"index":0,"delta":{"reasoning_content":"Final reasoned answer"},"finish_reason":"stop"}]}\ndata: [DONE]';
      return new Response(sse, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    });

    const res = await request(app, 'POST', '/v1/chat/completions', {
      model: 'nvidia::auto',
      stream: true,
      top_p: 1,
      messages: [{ role: 'user', content: 'think' }],
    }, { Authorization: `Bearer ${getUnifiedApiKey()}` });

    expect(res.status).toBe(200);
    expect(capturedBody.top_p).toBeUndefined();
    expect(res.raw).toContain('Final reasoned answer');
    expect(res.raw).toContain('data: [DONE]');
  });
});
