import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { once } from 'node:events';
import { createApp } from '../../app.js';
import { initDb, getDb } from '../../db/index.js';
import { getProvider } from '../../providers/index.js';
import { clearFreeModelCache } from '../../services/freeModels.js';

async function startTestServer() {
  process.env.ENCRYPTION_KEY = '1'.repeat(64);
  const db = initDb(':memory:');
  clearFreeModelCache();
  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw Error();
  const base = 'http://127.0.0.1:' + addr.port + '/api/';
  const post = (path: string, body: object) =>
    fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  return { db, server, base, post };
}

describe('Model checks & key verification', () => {
  beforeEach(() => {
    clearFreeModelCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('checks each model on the selected key, keeps backup access independent, and gates non-free models', async () => {
    const { db, server, base, post } = await startTestServer();
    const origFetch = global.fetch;
    vi.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
      const u = typeof url === 'string' ? url : url.toString();
      if (u.startsWith(base)) return origFetch(url, init);
      throw new Error('offline in unit test');
    });
    const send = vi.spyOn(getProvider('nvidia')!, 'chatCompletion');
    try {
      for (const key of ['first', 'second']) await post('keys', { platform: 'nvidia', key });

      // Enable an unconfirmed model via Studio — must have free=false and require allowQuota=true.
      await post('studio/enable', { platform: 'nvidia', model: 'custom/paid-model' });
      const list = await (await fetch(base + 'keys/1/models')).json();
      const curated = list.find((r: any) => r.model !== 'custom/paid-model');
      const custom = list.find((r: any) => r.model === 'custom/paid-model');
      expect(curated.free).toBe(true);
      expect(custom.free).toBe(false);

      expect((await post('keys/1/models/' + custom.id + '/check', { allowQuota: false })).status).toBe(409);
      expect(send).not.toHaveBeenCalled();

      // Curated free model can be tested without allowQuota=true.
      send.mockRejectedValueOnce(Error('API error 403: private detail'));
      expect(await (await post('keys/1/models/' + curated.id + '/check', { allowQuota: false })).json()).toEqual({
        status: 'Denied',
        keyId: 1,
      });

      send.mockResolvedValueOnce({ choices: [{ message: { content: 'OK' } }] } as any);
      expect(await (await post('keys/2/models/' + curated.id + '/check', { allowQuota: false })).json()).toEqual({
        status: 'Verified',
        keyId: 2,
      });
      expect(send.mock.calls.map(c => c[0])).toEqual(['first', 'second']);

      // Key 2 verified -> healthy; Key 1 denied on single model -> not marked invalid.
      const keysAfter = await (await fetch(base + 'keys')).json();
      expect(keysAfter.find((k: any) => k.id === 2).status).toBe('healthy');
      expect(keysAfter.find((k: any) => k.id === 1).status).toBe('unknown');

      send.mockResolvedValueOnce({ choices: [{ message: { content: 'OK' } }] } as any);
      expect(await (await post('keys/auto/models/' + curated.id + '/check', { allowQuota: true })).json()).toMatchObject({
        keyId: 2,
        status: 'Verified',
      });

      const models = async () => (await (await fetch(base + 'models')).json()).find((r: any) => r.id === curated.id);
      expect(await models()).toMatchObject({ verified: true, keyCount: 1 });
      db.exec('UPDATE model_checks SET checked=0');
      expect(await models()).toMatchObject({ verified: false, keyCount: 2 });
      db.exec('DELETE FROM api_keys');
      expect(db.prepare('SELECT * FROM model_checks').all()).toHaveLength(0);
    } finally {
      server.close();
    }
  });

  it('verifies all available free models on POST /api/keys/:id/verify and marks key healthy', async () => {
    const { server, base, post } = await startTestServer();
    const origFetch = global.fetch;
    vi.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
      const u = typeof url === 'string' ? url : url.toString();
      if (u.startsWith(base)) return origFetch(url, init);
      if (u.includes('api.groq.com/openai/v1/models')) {
        return new Response(
          JSON.stringify({ data: [{ id: 'openai/gpt-oss-120b' }, { id: 'qwen/qwen3.8-27b' }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      throw new Error('unexpected external fetch: ' + u);
    });
    const send = vi.spyOn(getProvider('groq')!, 'chatCompletion').mockResolvedValue({
      choices: [{ message: { content: 'OK' } }],
      usage: { prompt_tokens: 4, completion_tokens: 1, total_tokens: 5 },
    } as any);

    try {
      const created = await (await post('keys', { platform: 'groq', key: 'gsk_valid_test' })).json();
      const verifyRes = await (await post(`keys/${created.id}/verify`, {})).json();
      expect(verifyRes.status).toBe('healthy');
      expect(verifyRes.total).toBe(2);
      expect(verifyRes.checked).toBe(2);
      expect(verifyRes.verified).toBe(2);
      expect(send).toHaveBeenCalledTimes(2);
      expect(send.mock.calls.map(c => c[2]).sort()).toEqual(['openai/gpt-oss-120b', 'qwen/qwen3.8-27b']);
    } finally {
      server.close();
    }
  });

  it('stops verification on invalid key errors (including Google 400 API key not valid) and marks key invalid', async () => {
    const { server, base, post } = await startTestServer();
    const origFetch = global.fetch;
    vi.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
      const u = typeof url === 'string' ? url : url.toString();
      if (u.startsWith(base)) return origFetch(url, init);
      return new Response(JSON.stringify({ error: { message: 'API key not valid' } }), { status: 400 });
    });
    const send = vi.spyOn(getProvider('google')!, 'chatCompletion').mockRejectedValue(
      new Error('Google API error 400: API key not valid. Please pass a valid API key.'),
    );

    try {
      const created = await (await post('keys', { platform: 'google', key: 'AIza_bad' })).json();
      const verifyRes = await (await post(`keys/${created.id}/verify`, {})).json();
      expect(verifyRes.status).toBe('invalid');
      expect(verifyRes.checked).toBe(1);
      expect(verifyRes.verified).toBe(0);
      expect(verifyRes.results[0].status).toBe('Check key');
      expect(send).toHaveBeenCalledTimes(1);

      const keysAfter = await (await fetch(base + 'keys')).json();
      expect(keysAfter[0].status).toBe('invalid');
    } finally {
      server.close();
    }
  });

  it('validates key health when provider has zero active free catalog models (e.g. mistral)', async () => {
    const { server, base, post } = await startTestServer();
    const origFetch = global.fetch;
    vi.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
      const u = typeof url === 'string' ? url : url.toString();
      if (u.startsWith(base)) return origFetch(url, init);
      return new Response(JSON.stringify({ data: [] }), { status: 200 });
    });
    const validate = vi.spyOn(getProvider('mistral')!, 'validateKey').mockResolvedValueOnce(true);

    try {
      const created = await (await post('keys', { platform: 'mistral', key: 'mistral_key' })).json();
      const verifyRes = await (await post(`keys/${created.id}/verify`, {})).json();
      expect(validate).toHaveBeenCalledWith('mistral_key');
      expect(verifyRes).toEqual({
        keyId: created.id,
        status: 'healthy',
        total: 0,
        checked: 0,
        verified: 0,
        results: [],
      });
    } finally {
      server.close();
    }
  });
});
