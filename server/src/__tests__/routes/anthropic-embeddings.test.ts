import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import type { Express } from 'express';
import { createApp } from '../../app.js';
import { initDb, getDb, getUnifiedApiKey } from '../../db/index.js';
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

describe('Anthropic /v1/messages & OpenAI /v1/embeddings compatibility', () => {
  let app: Express;

  beforeAll(() => {
    process.env.ENCRYPTION_KEY = '0'.repeat(64);
    initDb(':memory:');
    app = createApp();
  });

  beforeEach(() => {
    resetRateLimits();
    const db = getDb();
    db.prepare('DELETE FROM api_keys').run();
    db.prepare('DELETE FROM requests').run();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('handles Anthropic /v1/messages with x-api-key, system prompt, tools, and tool_use response', async () => {
    await request(app, 'POST', '/api/keys', { platform: 'groq', key: 'gsk_anth_1', label: 'AnthropicTest' });

    const origFetch = global.fetch;
    let upstreamPayload: any = null;
    vi.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
      const s = typeof url === 'string' ? url : url.toString();
      if (s.startsWith('http://127.0.0.1')) return origFetch(url, init);
      upstreamPayload = JSON.parse((init as any).body);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 'cmpl-anth-1',
          object: 'chat.completion',
          created: 1,
          model: 'groq-tool-model',
          choices: [{
            index: 0,
            message: {
              role: 'assistant',
              content: 'Checking weather...',
              tool_calls: [{
                id: 'call_wx_1',
                type: 'function',
                function: { name: 'get_weather', arguments: '{"city":"Delhi"}' },
              }],
            },
            finish_reason: 'tool_calls',
          }],
          usage: { prompt_tokens: 18, completion_tokens: 9, total_tokens: 27 },
        }),
      } as Response;
    });

    const res = await request(app, 'POST', '/v1/messages', {
      model: 'claude-3-5-sonnet-20241022',
      system: 'Always be brief.',
      max_tokens: 512,
      tools: [
        {
          name: 'get_weather',
          description: 'Get current weather',
          input_schema: { type: 'object', properties: { city: { type: 'string' } }, required: ['city'] },
        },
      ],
      tool_choice: { type: 'auto' },
      messages: [
        { role: 'user', content: [{ type: 'text', text: 'Weather in Delhi?' }] },
      ],
    }, { 'x-api-key': getUnifiedApiKey() });

    expect(res.status).toBe(200);
    expect(upstreamPayload.messages[0]).toEqual({ role: 'system', content: 'Always be brief.' });
    expect(upstreamPayload.tools[0].function.name).toBe('get_weather');
    expect(res.body.type).toBe('message');
    expect(res.body.role).toBe('assistant');
    expect(res.body.stop_reason).toBe('tool_use');
    expect(res.body.content).toEqual([
      { type: 'text', text: 'Checking weather...' },
      { type: 'tool_use', id: 'call_wx_1', name: 'get_weather', input: { city: 'Delhi' } },
    ]);
    expect(res.body.usage).toEqual({ input_tokens: 18, output_tokens: 9 });
  });

  it('streams Anthropic SSE events when stream=true on POST /v1/messages', async () => {
    await request(app, 'POST', '/api/keys', { platform: 'groq', key: 'gsk_anth_stream', label: 'StreamTest' });

    const origFetch = global.fetch;
    vi.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
      const s = typeof url === 'string' ? url : url.toString();
      if (s.startsWith('http://127.0.0.1')) return origFetch(url, init);
      const sse = [
        'data: {"id":"1","object":"chat.completion.chunk","created":1,"model":"m","choices":[{"index":0,"delta":{"role":"assistant","content":"Hello "},"finish_reason":null}]}\n\n',
        'data: {"id":"1","object":"chat.completion.chunk","created":1,"model":"m","choices":[{"index":0,"delta":{"content":"Claude"},"finish_reason":"stop"}]}\n\n',
        'data: [DONE]\n\n',
      ].join('');
      return new Response(sse, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    });

    const res = await request(app, 'POST', '/v1/messages', {
      model: 'auto',
      stream: true,
      max_tokens: 256,
      messages: [{ role: 'user', content: 'Say hi' }],
    }, { 'x-api-key': getUnifiedApiKey() });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    expect(res.raw).toContain('event: message_start');
    expect(res.raw).toContain('event: content_block_delta');
    expect(res.raw).toContain('Hello ');
    expect(res.raw).toContain('Claude');
    expect(res.raw).toContain('event: message_stop');
  });

  it('serves OpenAI-compatible POST /v1/embeddings across Google free embeddings', async () => {
    await request(app, 'POST', '/api/keys', { platform: 'google', key: 'AIza_emb_test', label: 'GoogleEmb' });

    const origFetch = global.fetch;
    let calledUrl = '';
    vi.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
      const s = typeof url === 'string' ? url : url.toString();
      if (s.startsWith('http://127.0.0.1')) return origFetch(url, init);
      calledUrl = s;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          embeddings: [
            { values: [0.1, 0.2, 0.3] },
            { values: [0.4, 0.5, 0.6] },
          ],
        }),
      } as Response;
    });

    const res = await request(app, 'POST', '/v1/embeddings', {
      model: 'text-embedding-3-small',
      input: ['hello world', 'cosmox gateway'],
    }, { Authorization: `Bearer ${getUnifiedApiKey()}` });

    expect(res.status).toBe(200);
    expect(calledUrl).toContain('batchEmbedContents');
    expect(res.body.object).toBe('list');
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data[0].embedding).toEqual([0.1, 0.2, 0.3]);
    expect(res.body.data[1].embedding).toEqual([0.4, 0.5, 0.6]);
  });
});
