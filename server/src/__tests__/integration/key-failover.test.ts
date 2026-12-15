import { expect, it, vi } from 'vitest';
import { once } from 'node:events';
import { createApp } from '../../app.js';
import { initDb, getUnifiedApiKey } from '../../db/index.js';
import { getProvider } from '../../providers/index.js';

it('uses the primary until 429, retries the same model with its backup, then recovers', async () => {
  process.env.ENCRYPTION_KEY = '0'.repeat(64);
  initDb(':memory:');
  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Missing address');
  const post = (path: string, body: object) => fetch('http://127.0.0.1:' + addr.port + path, {
    method: 'POST', body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + getUnifiedApiKey() },
  });
  const chat = () => post('/v1/chat/completions', {
    model: 'openrouter::auto', messages: [{role: 'user', content: 'hello'}],
  });
  const send = vi.spyOn(getProvider('openrouter')!, 'chatCompletion');
  try {
    for (const key of ['primary', 'backup']) {
      expect((await post('/api/keys', { platform: 'openrouter', key })).status).toBe(201);
    }
    expect((await post('/api/keys', {platform: 'openrouter', key: 'backup'})).status).toBe(409);
    const ok = { choices: [{ message: { content: 'OK' } }] } as any;
    send.mockResolvedValueOnce(ok).mockRejectedValueOnce(new Error('429 Too Many Requests')).mockResolvedValue(ok);
    expect((await chat()).status).toBe(200);
    const retry = await chat();
    expect(retry.status).toBe(200);
    expect(retry.headers.get('X-Fallback-Attempts')).toBe('1');
    expect((await chat()).status).toBe(200);
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + 121000);
    expect((await chat()).status).toBe(200);
    expect(send.mock.calls.map(c => c[0])).toEqual(['primary','primary','backup','backup','primary']);
    expect(new Set(send.mock.calls.map(c => c[2])).size).toBe(1);
    const choose=(id:number,preferred=true)=>post('/api/keys/'+id+'/primary',{preferred});
    expect((await choose(999)).status).toBe(404);
    expect((await choose(2)).status).toBe(200);
    send.mockClear();
    await chat();
    send.mockRejectedValueOnce(new Error('429 Too Many Requests'));
    await chat();
    expect(send.mock.calls.map(c=>c[0])).toEqual(['backup','backup','primary']);
    vi.mocked(Date.now).mockReturnValue(now+250000);
    await chat();
    expect(send.mock.calls.at(-1)?.[0]).toBe('backup');
    expect((await choose(2,false)).status).toBe(200);
    await chat();
    expect(send.mock.calls.at(-1)?.[0]).toBe('primary');
    const pinned=(id:number)=>fetch('http://127.0.0.1:'+addr.port+'/v1/chat/completions',{
      method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+getUnifiedApiKey(),'X-Cosmox-Key-Id':String(id)},
      body:JSON.stringify({model:'openrouter::auto',messages:[{role:'user',content:'test'}]}),
    });
    expect((await pinned(2)).status).toBe(200);
    expect(send.mock.calls.at(-1)?.[0]).toBe('backup');
    expect((await pinned(999)).status).toBe(400);
  } finally {
    vi.restoreAllMocks();
    server.close();
  }
});
