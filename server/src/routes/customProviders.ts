import { lookup } from 'node:dns/promises';
import ipaddr from 'ipaddr.js';
import { Router } from 'express';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getDb } from '../db/index.js';
import { decrypt, encrypt } from '../lib/crypto.js';
import { OpenAICompatProvider } from '../providers/openai-compat.js';

export const customProvidersRouter = Router();

async function validateProviderBaseUrl(kind: 'local' | 'custom', rawUrl: string): Promise<string> {
  const url = new URL(rawUrl.trim());
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('Base URL must not include credentials, query params, or hash fragments.');
  }
  if (kind === 'local') {
    if (url.protocol !== 'http:' || (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost')) {
      throw new Error('Local endpoints must use http://127.0.0.1 or http://localhost.');
    }
    return url.toString().replace(/\/+$/, '');
  }

  if (url.protocol !== 'https:' || url.port) {
    throw new Error('Custom endpoints must use standard HTTPS on port 443.');
  }
  const { address } = await lookup(url.hostname, { family: 4 });
  if (!address || ipaddr.parse(address).range() !== 'unicast') {
    throw new Error('Custom endpoint host must resolve to a public IPv4 address.');
  }
  return url.toString().replace(/\/+$/, '');
}

const createSchema = z.object({
  name: z.string().trim().min(1).max(60),
  kind: z.enum(['local', 'custom']),
  baseUrl: z.string().trim().min(1).max(300),
  modelId: z.string().trim().min(1).max(180),
  apiKey: z.string().trim().optional(),
  priority: z.number().int().min(1).max(99999).optional(),
  supportsTools: z.boolean().optional(),
  supportsVision: z.boolean().optional(),
});

customProvidersRouter.get('/', (_req: Request, res: Response) => {
  const rows = getDb()
    .prepare('SELECT * FROM custom_providers ORDER BY priority ASC, id ASC')
    .all() as any[];

  res.json(rows.map(r => ({
    id: r.id,
    name: r.name,
    kind: r.kind,
    baseUrl: r.base_url,
    modelId: r.model_id,
    hasKey: Boolean(r.encrypted_key),
    enabled: r.enabled === 1,
    priority: r.priority,
    supportsTools: r.supports_tools === 1,
    supportsVision: r.supports_vision === 1,
    createdAt: r.created_at,
  })));
});

customProvidersRouter.post('/', async (req: Request, res: Response) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: { message: parsed.error.issues.map(e => e.message).join(', ') } });
    return;
  }

  const { name, kind, modelId, apiKey, priority = 1000, supportsTools = true, supportsVision = false } = parsed.data;
  let safeUrl: string;
  try {
    safeUrl = await validateProviderBaseUrl(kind, parsed.data.baseUrl);
  } catch (err: any) {
    res.status(400).json({ error: { message: err?.message ?? 'Invalid endpoint URL' } });
    return;
  }

  let encryptedKey: string | null = null;
  let iv: string | null = null;
  let authTag: string | null = null;
  if (apiKey) {
    const enc = encrypt(apiKey);
    encryptedKey = enc.encrypted;
    iv = enc.iv;
    authTag = enc.authTag;
  }

  const info = getDb().prepare(`
    INSERT INTO custom_providers (name, kind, base_url, encrypted_key, iv, auth_tag, model_id, enabled, priority, supports_tools, supports_vision)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
  `).run(name, kind, safeUrl, encryptedKey, iv, authTag, modelId, priority, supportsTools ? 1 : 0, supportsVision ? 1 : 0);

  res.status(201).json({
    id: Number(info.lastInsertRowid),
    name,
    kind,
    baseUrl: safeUrl,
    modelId,
    hasKey: Boolean(encryptedKey),
    enabled: true,
    priority,
    supportsTools,
    supportsVision,
    createdAt: new Date().toISOString(),
  });
});

customProvidersRouter.patch('/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    res.status(400).json({ error: { message: 'Invalid custom provider ID' } });
    return;
  }
  const schema = z.object({
    enabled: z.boolean().optional(),
    priority: z.number().int().min(1).max(99999).optional(),
    supportsTools: z.boolean().optional(),
    supportsVision: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: { message: parsed.error.issues.map(e => e.message).join(', ') } });
    return;
  }

  const db = getDb();
  const row = db.prepare('SELECT * FROM custom_providers WHERE id = ?').get(id) as any;
  if (!row) {
    res.status(404).json({ error: { message: 'Custom provider not found' } });
    return;
  }

  const enabled = parsed.data.enabled !== undefined ? (parsed.data.enabled ? 1 : 0) : row.enabled;
  const priority = parsed.data.priority ?? row.priority;
  const supportsTools = parsed.data.supportsTools !== undefined ? (parsed.data.supportsTools ? 1 : 0) : row.supports_tools;
  const supportsVision = parsed.data.supportsVision !== undefined ? (parsed.data.supportsVision ? 1 : 0) : row.supports_vision;

  db.prepare('UPDATE custom_providers SET enabled = ?, priority = ?, supports_tools = ?, supports_vision = ? WHERE id = ?')
    .run(enabled, priority, supportsTools, supportsVision, id);

  res.json({ success: true });
});

customProvidersRouter.delete('/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    res.status(400).json({ error: { message: 'Invalid custom provider ID' } });
    return;
  }
  const result = getDb().prepare('DELETE FROM custom_providers WHERE id = ?').run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: { message: 'Custom provider not found' } });
    return;
  }
  res.json({ success: true });
});

customProvidersRouter.post('/:id/test', async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    res.status(400).json({ error: { message: 'Invalid custom provider ID' } });
    return;
  }
  const row = getDb().prepare('SELECT * FROM custom_providers WHERE id = ?').get(id) as any;
  if (!row) {
    res.status(404).json({ error: { message: 'Custom provider not found' } });
    return;
  }

  let apiKey = 'local';
  if (row.encrypted_key && row.iv && row.auth_tag) {
    apiKey = decrypt(row.encrypted_key, row.iv, row.auth_tag);
  }
  const provider = new OpenAICompatProvider({
    platform: row.kind,
    name: row.name,
    baseUrl: row.base_url,
    allowAnonymous: row.kind === 'local',
    timeoutMs: 30000,
  });

  try {
    const start = Date.now();
    const reply = await provider.chatCompletion(apiKey, [{ role: 'user', content: 'Reply only OK.' }], row.model_id, { max_tokens: 32 });
    const text = typeof reply.choices?.[0]?.message?.content === 'string' ? reply.choices[0].message.content.trim() : '';
    res.json({ ok: Boolean(text), latencyMs: Date.now() - start, preview: text.slice(0, 80) });
  } catch (err: any) {
    res.status(502).json({ error: { message: err?.message ?? 'Test failed' } });
  }
});
