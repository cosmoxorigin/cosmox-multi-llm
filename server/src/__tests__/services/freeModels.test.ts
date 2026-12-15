import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { initDb, getDb } from '../../db/index.js';
import { resolveFreeModels, clearFreeModelCache } from '../../services/freeModels.js';

describe('resolveFreeModels across all providers', () => {
  beforeEach(() => {
    process.env.ENCRYPTION_KEY = '0'.repeat(64);
    initDb(':memory:');
    clearFreeModelCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('filters OpenRouter and Kilo strictly by live $0 text pricing', async () => {
    vi.spyOn(global, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.includes('openrouter.ai')) {
        return new Response(JSON.stringify({
          data: [
            {
              id: 'google/gemma-4-31b-it:free',
              pricing: { prompt: '0', completion: '0', request: '0' },
              architecture: { output_modalities: ['text'] },
            },
            {
              id: 'openai/gpt-4o:free',
              pricing: { prompt: '0.001', completion: '0.002' },
              architecture: { output_modalities: ['text'] },
            },
            {
              id: 'some/image-model:free',
              pricing: { prompt: '0', completion: '0' },
              architecture: { output_modalities: ['image'] },
            },
          ],
        }), { status: 200 });
      }
      if (u.includes('api.kilo.ai')) {
        return new Response(JSON.stringify({
          data: [
            {
              id: 'nvidia/nemotron-3-ultra-550b-a55b:free',
              isFree: true,
              pricing: { prompt: '0', completion: '0' },
              architecture: { output_modalities: ['text'] },
            },
          ],
        }), { status: 200 });
      }
      throw new Error('unexpected ' + u);
    });

    const orRes = await resolveFreeModels('openrouter');
    expect(orRes.free.has('google/gemma-4-31b-it:free')).toBe(true);
    expect(orRes.free.has('openai/gpt-4o:free')).toBe(false);
    expect(orRes.free.has('some/image-model:free')).toBe(false);
    expect(orRes.free.has('baidu/ernie-5.5-flash-preview:free')).toBe(false);

    const kiloRes = await resolveFreeModels('kilo');
    expect([...kiloRes.free]).toEqual(['nvidia/nemotron-3-ultra-550b-a55b:free']);
  });

  it('handles Pollinations anonymous models and OVH zero-price chat intersection', async () => {
    vi.spyOn(global, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.includes('pollinations.ai')) {
        return new Response(JSON.stringify([
          { name: 'openai-fast', tier: 'anonymous', output_modalities: ['text'] },
          { name: 'paid-pro', tier: 'seed', output_modalities: ['text'] },
        ]), { status: 200 });
      }
      if (u.includes('ovh.net')) {
        return new Response(JSON.stringify({
          data: [
            { id: 'Olala-v1.0-mini-7A1B', pricing: { prompt: '0', completion: '0', request: '0' } },
            { id: 'whisper-large-v3', pricing: { prompt: '0', completion: '0', request: '0' } },
          ],
        }), { status: 200 });
      }
      throw new Error('unexpected ' + u);
    });

    const pol = await resolveFreeModels('pollinations');
    expect([...pol.free]).toEqual(['openai-fast']);

    const ovh = await resolveFreeModels('ovh');
    expect([...ovh.free]).toEqual(['Olala-v1.0-mini-7A1B']);
  });

  it('intersects public catalogs with curated free rows (SambaNova, NVIDIA, HF, Ollama, LLM7) and skips paid/missing rows', async () => {
    const db = getDb();
    // Simulate a paid SambaNova model enabled manually in Studio
    db.prepare(`
      INSERT INTO models (platform, model_id, display_name, intelligence_rank, speed_rank)
      VALUES ('sambanova', 'GLM-5.3', 'GLM 5.3 Paid', 999, 999)
    `).run();
    const paidRow = db.prepare("SELECT id FROM models WHERE platform='sambanova' AND model_id='GLM-5.3'").get() as { id: number };
    db.prepare('INSERT INTO fallback_config (model_db_id, priority, enabled) VALUES (?, 999, 1)').run(paidRow.id);

    vi.spyOn(global, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.includes('sambanova')) {
        return new Response(JSON.stringify({ data: [{ id: 'gpt-oss-120b' }, { id: 'GLM-5.3' }] }), { status: 200 });
      }
      if (u.includes('nvidia')) {
        return new Response(JSON.stringify({ data: [{ id: 'google/gemma-3-12b-it' }] }), { status: 200 });
      }
      if (u.includes('huggingface')) {
        return new Response(JSON.stringify({ data: [{ id: 'openai/gpt-oss-120b' }] }), { status: 200 });
      }
      if (u.includes('ollama')) {
        return new Response(JSON.stringify({ data: [{ id: 'gemma4:31b' }, { id: 'gpt-oss:20b' }] }), { status: 200 });
      }
      if (u.includes('llm7')) {
        return new Response(JSON.stringify({
          data: [
            { id: 'gpt-oss:20b', tier: 'turbo', model_type: 'chat' },
            { id: 'Inkling-Small', tier: 'pro', model_type: 'chat' },
          ],
        }), { status: 200 });
      }
      throw new Error('unexpected ' + u);
    });

    expect([...(await resolveFreeModels('sambanova')).free]).toEqual(['gpt-oss-120b']);
    expect([...(await resolveFreeModels('nvidia')).free]).toEqual(['google/gemma-3-12b-it']);
    expect([...(await resolveFreeModels('huggingface')).free]).toEqual(['openai/gpt-oss-120b']);
    expect([...(await resolveFreeModels('ollama')).free].sort()).toEqual(['gemma4:31b', 'gpt-oss:20b']);
    expect([...(await resolveFreeModels('llm7')).free]).toEqual(['gpt-oss:20b']);
  });

  it('uses user API keys for Google, Groq, Cerebras, Cohere, Cloudflare, and Zhipu catalogs', async () => {
    const capturedHeaders: Record<string, string> = {};
    vi.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
      const u = String(url);
      const h = (init?.headers ?? {}) as Record<string, string>;
      if (u.includes('googleapis.com')) {
        capturedHeaders.google = h['x-goog-api-key'];
        return new Response(JSON.stringify({
          models: [
            { name: 'models/gemini-4-hydrogen', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/embedding-001', supportedGenerationMethods: ['embedContent'] },
          ],
        }), { status: 200 });
      }
      if (u.includes('api.groq.com')) {
        capturedHeaders.groq = h.Authorization;
        return new Response(JSON.stringify({ data: [{ id: 'openai/gpt-oss-20b', active: true }] }), { status: 200 });
      }
      if (u.includes('api.cerebras.ai')) {
        capturedHeaders.cerebras = h.Authorization;
        return new Response(JSON.stringify({ data: [{ id: 'gpt-oss-120b' }] }), { status: 200 });
      }
      if (u.includes('api.cohere.ai')) {
        capturedHeaders.cohere = h.Authorization;
        return new Response(JSON.stringify({
          models: [{ name: 'command-a-plus-05-2026', endpoints: ['chat'] }],
        }), { status: 200 });
      }
      if (u.includes('api.cloudflare.com')) {
        capturedHeaders.cloudflare = h.Authorization;
        const page = u.includes('page=2') ? 2 : 1;
        return new Response(JSON.stringify({
          success: true,
          result: page === 1
            ? [{ name: '@cf/openai/gpt-oss-120b' }]
            : [{ name: '@cf/zai-org/glm-5.3' }],
          result_info: { total_pages: 2 },
        }), { status: 200 });
      }
      if (u.includes('open.bigmodel.cn')) {
        capturedHeaders.zhipu = h.Authorization;
        return new Response(JSON.stringify({ data: [{ id: 'glm-4.7-flash' }] }), { status: 200 });
      }
      throw new Error('unexpected ' + u);
    });

    expect([...(await resolveFreeModels('google', 1, 'g-key')).free]).toEqual(['gemini-4-hydrogen']);
    expect(capturedHeaders.google).toBe('g-key');

    expect([...(await resolveFreeModels('groq', 2, 'groq-key')).free]).toEqual(['openai/gpt-oss-20b']);
    expect(capturedHeaders.groq).toBe('Bearer groq-key');

    expect([...(await resolveFreeModels('cerebras', 3, 'cer-key')).free]).toEqual(['gpt-oss-120b']);
    expect(capturedHeaders.cerebras).toBe('Bearer cer-key');

    expect([...(await resolveFreeModels('cohere', 4, 'coh-key')).free]).toEqual(['command-a-plus-05-2026']);
    expect(capturedHeaders.cohere).toBe('Bearer coh-key');

    const cfAccount = 'a'.repeat(32);
    expect([...(await resolveFreeModels('cloudflare', 5, `${cfAccount}:cf-tok`)).free].sort()).toEqual([
      '@cf/openai/gpt-oss-120b',
      '@cf/zai-org/glm-5.3',
    ]);
    expect(capturedHeaders.cloudflare).toBe('Bearer cf-tok');

    expect([...(await resolveFreeModels('zhipu', 6, 'z-key')).free]).toEqual(['glm-4.7-flash']);
    expect(capturedHeaders.zhipu).toBe('Bearer z-key');
  });

  it('returns empty free set for retired providers (mistral, github)', async () => {
    expect((await resolveFreeModels('mistral', 1, 'k')).free.size).toBe(0);
    expect((await resolveFreeModels('github', 2, 'k')).free.size).toBe(0);
  });
});
