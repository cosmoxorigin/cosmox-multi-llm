import crypto from 'crypto';
import { Router } from 'express';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getDb, getUnifiedApiKey, regenerateUnifiedKey } from '../db/index.js';
import { maskKey } from '../lib/crypto.js';
import { clearResponseCache, getCacheCount, getCacheTtlSeconds, getSetting, isCacheEnabled, setSetting } from '../services/cache.js';
import { sendTestWebhook, validateWebhookUrl } from '../services/webhooks.js';

export const settingsRouter = Router();

settingsRouter.get('/api-key', (_req: Request, res: Response) => {
  res.json({ apiKey: getUnifiedApiKey() });
});

settingsRouter.post('/api-key/regenerate', (_req: Request, res: Response) => {
  const newKey = regenerateUnifiedKey();
  res.json({ apiKey: newKey });
});

const createGatewayKeySchema = z.object({
  name: z.string().trim().min(1).max(80),
  rpmLimit: z.number().int().positive().nullable().optional(),
  rpdLimit: z.number().int().positive().nullable().optional(),
});

settingsRouter.get('/gateway-keys', (_req: Request, res: Response) => {
  const rows = getDb()
    .prepare('SELECT id, name, api_key, rpm_limit, rpd_limit, enabled, created_at, last_used_at FROM gateway_keys ORDER BY id DESC')
    .all() as any[];

  res.json(rows.map(r => ({
    id: r.id,
    name: r.name,
    maskedKey: maskKey(r.api_key),
    rpmLimit: r.rpm_limit ?? null,
    rpdLimit: r.rpd_limit ?? null,
    enabled: r.enabled === 1,
    createdAt: r.created_at,
    lastUsedAt: r.last_used_at ?? null,
  })));
});

settingsRouter.post('/gateway-keys', (req: Request, res: Response) => {
  const parsed = createGatewayKeySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: { message: parsed.error.issues.map(e => e.message).join(', ') } });
    return;
  }

  const { name, rpmLimit = null, rpdLimit = null } = parsed.data;
  const apiKey = `cosmox-app-${crypto.randomBytes(20).toString('hex')}`;
  const info = getDb()
    .prepare('INSERT INTO gateway_keys (name, api_key, rpm_limit, rpd_limit, enabled) VALUES (?, ?, ?, ?, 1)')
    .run(name, apiKey, rpmLimit, rpdLimit);

  res.status(201).json({
    id: Number(info.lastInsertRowid),
    name,
    apiKey,
    maskedKey: maskKey(apiKey),
    rpmLimit,
    rpdLimit,
    enabled: true,
    createdAt: new Date().toISOString(),
    lastUsedAt: null,
  });
});

settingsRouter.patch('/gateway-keys/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    res.status(400).json({ error: { message: 'Invalid gateway key ID' } });
    return;
  }

  const schema = z.object({
    enabled: z.boolean().optional(),
    rpmLimit: z.number().int().positive().nullable().optional(),
    rpdLimit: z.number().int().positive().nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: { message: parsed.error.issues.map(e => e.message).join(', ') } });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT id, enabled, rpm_limit, rpd_limit FROM gateway_keys WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: { message: 'Gateway key not found' } });
    return;
  }

  const enabled = parsed.data.enabled !== undefined ? (parsed.data.enabled ? 1 : 0) : existing.enabled;
  const rpmLimit = parsed.data.rpmLimit !== undefined ? parsed.data.rpmLimit : existing.rpm_limit;
  const rpdLimit = parsed.data.rpdLimit !== undefined ? parsed.data.rpdLimit : existing.rpd_limit;

  db.prepare('UPDATE gateway_keys SET enabled = ?, rpm_limit = ?, rpd_limit = ? WHERE id = ?')
    .run(enabled, rpmLimit, rpdLimit, id);

  res.json({ success: true, enabled: enabled === 1, rpmLimit, rpdLimit });
});

settingsRouter.delete('/gateway-keys/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    res.status(400).json({ error: { message: 'Invalid gateway key ID' } });
    return;
  }
  const result = getDb().prepare('DELETE FROM gateway_keys WHERE id = ?').run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: { message: 'Gateway key not found' } });
    return;
  }
  res.json({ success: true });
});

settingsRouter.get('/preferences', (_req: Request, res: Response) => {
  const eventsRaw = getSetting('webhook_events', 'key_invalid,rate_limited,exhausted');
  res.json({
    cacheEnabled: isCacheEnabled(),
    cacheTtlSeconds: getCacheTtlSeconds(),
    cacheEntries: getCacheCount(),
    webhookUrl: getSetting('webhook_url', ''),
    webhookEvents: eventsRaw.split(',').map(s => s.trim()).filter(Boolean),
  });
});

settingsRouter.put('/preferences', async (req: Request, res: Response) => {
  const schema = z.object({
    cacheEnabled: z.boolean().optional(),
    cacheTtlSeconds: z.number().int().min(30).max(86400 * 7).optional(),
    webhookUrl: z.string().max(500).optional(),
    webhookEvents: z.array(z.enum(['key_invalid', 'rate_limited', 'exhausted'])).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: { message: parsed.error.issues.map(e => e.message).join(', ') } });
    return;
  }

  try {
    if (parsed.data.webhookUrl !== undefined) {
      const safe = await validateWebhookUrl(parsed.data.webhookUrl);
      setSetting('webhook_url', safe);
    }
    if (parsed.data.cacheEnabled !== undefined) {
      setSetting('cache_enabled', parsed.data.cacheEnabled ? '1' : '0');
    }
    if (parsed.data.cacheTtlSeconds !== undefined) {
      setSetting('cache_ttl_seconds', String(parsed.data.cacheTtlSeconds));
    }
    if (parsed.data.webhookEvents !== undefined) {
      setSetting('webhook_events', parsed.data.webhookEvents.join(','));
    }
  } catch (err: any) {
    res.status(400).json({ error: { message: err?.message ?? 'Invalid preference value' } });
    return;
  }

  res.json({
    cacheEnabled: isCacheEnabled(),
    cacheTtlSeconds: getCacheTtlSeconds(),
    cacheEntries: getCacheCount(),
    webhookUrl: getSetting('webhook_url', ''),
    webhookEvents: getSetting('webhook_events', '').split(',').map(s => s.trim()).filter(Boolean),
  });
});

settingsRouter.delete('/cache', (_req: Request, res: Response) => {
  const cleared = clearResponseCache();
  res.json({ success: true, cleared });
});

settingsRouter.post('/webhook/test', async (_req: Request, res: Response) => {
  try {
    await sendTestWebhook();
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ error: { message: err?.message ?? 'Webhook delivery failed' } });
  }
});
