import { routeRequest } from '../services/router.js';
import { Router } from 'express';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getDb } from '../db/index.js';
import { encrypt, decrypt, maskKey } from '../lib/crypto.js';
import { contentToString } from '../lib/content.js';
import { getProvider } from '../providers/index.js';
import { recordRequest, recordTokens, canMakeRequest, isOnCooldown, setCooldown } from '../services/ratelimit.js';
import { resolveFreeModels, clearFreeModelCache } from '../services/freeModels.js';
import { checkKeyHealth } from '../services/health.js';
import type { Platform } from '@cosmox-multi-llm/shared/types.js';

export const keysRouter = Router();

// Active providers — must match providers/index.ts registrations + shared/types.ts Platform.
// Moonshot and MiniMax direct integrations were dropped in V4. HuggingFace
// was dropped in V4 and re-added in V13 via the router.huggingface.co route.
const PLATFORMS = [
  'google', 'groq', 'cerebras', 'sambanova', 'nvidia', 'mistral',
  'openrouter', 'github', 'cohere', 'cloudflare', 'zhipu', 'ollama',
  'kilo', 'pollinations', 'llm7', 'huggingface', 'ovh',
] as const;

const addKeySchema = z.object({
  platform: z.enum(PLATFORMS),
  key: z.string().trim().min(1),
  label: z.string().optional(),
});

// List all keys (masked)
keysRouter.get('/', (_req: Request, res: Response) => {
  const db = getDb();
  const rows = db.prepare('SELECT k.*, p.key_id AS preferred FROM api_keys k LEFT JOIN primary_keys p ON p.key_id=k.id ORDER BY k.created_at DESC').all() as any[];

  const keys = rows.map(row => {
    let maskedKey = '****';
    try {
      const realKey = decrypt(row.encrypted_key, row.iv, row.auth_tag);
      maskedKey = maskKey(realKey);
    } catch {
      maskedKey = '[decrypt failed]';
    }
    return {
      id: row.id,
      preferred: row.preferred != null,
      platform: row.platform,
      label: row.label,
      maskedKey,
      status: row.status,
      enabled: row.enabled === 1,
      createdAt: row.created_at,
      lastCheckedAt: row.last_checked_at,
    };
  });

  res.json(keys);
});

// Add a key
keysRouter.post('/', (req: Request, res: Response) => {
  const parsed = addKeySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: { message: parsed.error.issues.map(e => e.message).join(', ') } });
    return;
  }

  const { platform, key, label } = parsed.data;
  const db = getDb();
  const existing = db.prepare('SELECT encrypted_key, iv, auth_tag FROM api_keys WHERE platform = ?')
    .all(platform) as { encrypted_key: string; iv: string; auth_tag: string }[];
  for (const row of existing) {
    let saved: string;
    try { saved = decrypt(row.encrypted_key, row.iv, row.auth_tag); }
    catch { continue; }
    if (saved === key) {
      res.status(409).json({ error: { message: 'This key is already saved. Use a different key for backup.' } });
      return;
    }
  }
  const { encrypted, iv, authTag } = encrypt(key);
  const result = db.prepare(`
    INSERT INTO api_keys (platform, label, encrypted_key, iv, auth_tag, status, enabled)
    VALUES (?, ?, ?, ?, ?, 'unknown', 1)
  `).run(platform, label ?? '', encrypted, iv, authTag);

  clearFreeModelCache(Number(result.lastInsertRowid));

  res.status(201).json({
    id: result.lastInsertRowid,
    platform,
    label: label ?? '',
    maskedKey: maskKey(key),
    status: 'unknown',
    enabled: true,
  });
});

// Choose the first key for this provider without disabling fallback.
keysRouter.post('/:id/primary', (req,res)=>{
  const id=Number(req.params.id);
  const preferred=req.body?.preferred;
  if(!Number.isSafeInteger(id)||id<1||typeof preferred!=='boolean')
    return res.status(400).json({error:{message:'Invalid key selection.'}});
  const db=getDb();
  const key=db.prepare('SELECT platform,enabled,status FROM api_keys WHERE id=?').get(id) as
    {platform:string;enabled:number;status:string}|undefined;
  if(!key)return res.status(404).json({error:{message:'Key no longer available.'}});
  if(preferred){
    if(!key.enabled||key.status==='invalid')return res.status(409).json({error:{message:'Enable and check this key before selecting it.'}});
    db.prepare('INSERT INTO primary_keys(platform,key_id) VALUES(?,?) ON CONFLICT(platform) DO UPDATE SET key_id=excluded.key_id').run(key.platform,id);
  }else db.prepare('DELETE FROM primary_keys WHERE key_id=?').run(id);
  res.json({id,preferred});
});

// Delete a key
keysRouter.delete('/:id', (req: Request, res: Response) => {
  const id = parseInt(req.params.id as string, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: { message: 'Invalid key ID' } });
    return;
  }

  const db = getDb();
  const result = db.prepare('DELETE FROM api_keys WHERE id = ?').run(id);

  if (result.changes === 0) {
    res.status(404).json({ error: { message: 'Key not found' } });
    return;
  }

  clearFreeModelCache(id);
  res.json({ success: true });
});

// Toggle enable/disable
keysRouter.patch('/:id', (req: Request, res: Response) => {
  const id = parseInt(req.params.id as string, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: { message: 'Invalid key ID' } });
    return;
  }

  const { enabled } = req.body;
  if (typeof enabled !== 'boolean') {
    res.status(400).json({ error: { message: 'enabled must be a boolean' } });
    return;
  }

  const db = getDb();
  const result = db.prepare('UPDATE api_keys SET enabled = ? WHERE id = ?').run(enabled ? 1 : 0, id);

  if (result.changes === 0) {
    res.status(404).json({ error: { message: 'Key not found' } });
    return;
  }

  clearFreeModelCache(id);
  res.json({ success: true, enabled });
});

function classifyCheckError(err: unknown): string {
  const msg = String(err);
  if (
    /\b401\b/.test(msg) ||
    /api[_ ]?key.*(not valid|invalid|expired|missing)|invalid[_ ]?api[_ ]?key|not authenticated|unable to authenticate|must be in format|incorrect api key/i.test(msg)
  ) {
    return 'Check key';
  }
  if (/\b402\b/.test(msg) || /insufficient balance|insufficient_quota|out of credits|payment_method_required/i.test(msg)) {
    return 'Credits required';
  }
  if (/\b403\b/.test(msg)) return 'Denied';
  if (/\b(404|410)\b/.test(msg)) return 'Unavailable';
  if (/\b429\b|rate[ _-]?limit|too many requests|resource_exhausted/i.test(msg)) return 'Rate limited';
  if (/timeout|abort/i.test(msg)) return 'Timeout';
  const code = msg.match(/API error (\d{3})/)?.[1];
  return code ? `HTTP ${code}` : 'Check failed';
}

function updateKeyStatusFromCheck(keyId: number, status: string): void {
  const db = getDb();
  if (status === 'Verified') {
    db.prepare("UPDATE api_keys SET status = 'healthy', last_checked_at = datetime('now') WHERE id = ?").run(keyId);
    return;
  }
  if (status === 'Check key') {
    db.prepare("UPDATE api_keys SET status = 'invalid', last_checked_at = datetime('now') WHERE id = ?").run(keyId);
    return;
  }
  if (status === 'Rate limited') {
    const hasVerified = db.prepare(
      "SELECT 1 FROM model_checks WHERE key_id = ? AND status = 'Verified' AND checked > (unixepoch() - 86400) * 1000 LIMIT 1",
    ).get(keyId);
    if (!hasVerified) {
      db.prepare("UPDATE api_keys SET status = 'rate_limited', last_checked_at = datetime('now') WHERE id = ? AND status != 'invalid'").run(keyId);
      return;
    }
  }
  db.prepare("UPDATE api_keys SET last_checked_at = datetime('now') WHERE id = ?").run(keyId);
}

interface ModelCheckTarget {
  id: number;
  mid: number;
  platform: Platform;
  model_id: string;
  rpm_limit: number | null;
  rpd_limit: number | null;
  tpm_limit: number | null;
  tpd_limit: number | null;
}

async function runSingleModelCheck(row: ModelCheckTarget, apiKey: string): Promise<string> {
  const db = getDb();
  const provider = getProvider(row.platform);
  if (!provider) return 'Check failed';

  const { id, mid, platform, model_id: model } = row;
  const limits = { rpm: row.rpm_limit, rpd: row.rpd_limit, tpm: row.tpm_limit, tpd: row.tpd_limit };
  if (isOnCooldown(platform, model, id) || !canMakeRequest(platform, model, id, limits)) {
    return 'Rate limited';
  }

  const start = Date.now();
  let status = 'No reply';
  let input = 0;
  let output = 0;
  recordRequest(platform, model, id);

  try {
    const result = await provider.chatCompletion(
      apiKey,
      [{ role: 'user', content: 'Reply only OK.' }],
      model,
      { max_tokens: 128 },
    );
    if (contentToString(result.choices?.[0]?.message?.content).trim()) status = 'Verified';
    input = result.usage?.prompt_tokens ?? 0;
    output = result.usage?.completion_tokens ?? 0;
    recordTokens(platform, model, id, input + output);
  } catch (e) {
    status = classifyCheckError(e);
    if (status === 'Rate limited') setCooldown(platform, model, id, 60000);
  }

  db.prepare('INSERT OR REPLACE INTO model_checks SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM api_keys WHERE id=?) AND EXISTS(SELECT 1 FROM models WHERE id=?)')
    .run(id, mid, status, Date.now(), id, mid);
  db.prepare('INSERT INTO requests(platform,model_id,status,input_tokens,output_tokens,latency_ms,error) VALUES(?,?,?,?,?,?,?)')
    .run(platform, model, status === 'Verified' ? 'success' : 'error', input, output, Date.now() - start, status === 'Verified' ? null : status);
  updateKeyStatusFromCheck(id, status);

  return status;
}

keysRouter.get('/:id/models', async (req, res) => {
  const db = getDb();
  const keyRow = db.prepare('SELECT id, platform, encrypted_key, iv, auth_tag, enabled FROM api_keys WHERE id = ?')
    .get(req.params.id) as { id: number; platform: Platform; encrypted_key: string; iv: string; auth_tag: string; enabled: number } | undefined;

  if (!keyRow || keyRow.enabled !== 1) {
    res.json([]);
    return;
  }

  let apiKey = '';
  try {
    apiKey = decrypt(keyRow.encrypted_key, keyRow.iv, keyRow.auth_tag);
  } catch {
    apiKey = '';
  }

  const rows = db.prepare(`
    SELECT m.id, m.model_id AS model, m.display_name AS name, m.platform,
           COALESCE(CASE WHEN c.checked > (unixepoch() - 86400) * 1000 THEN c.status ELSE 'Untested' END, 'Untested') AS status,
           c.checked
    FROM models m
    JOIN fallback_config f ON f.model_db_id = m.id
    LEFT JOIN model_checks c ON c.model_id = m.id AND c.key_id = ?
    WHERE m.platform = ? AND m.enabled = 1 AND f.enabled = 1
    ORDER BY f.priority
  `).all(keyRow.id, keyRow.platform) as { id: number; model: string; name: string; platform: Platform; status: string; checked: number | null }[];

  const { free, liveIds } = await resolveFreeModels(keyRow.platform, keyRow.id, apiKey);
  res.json(rows.map(m => ({
    ...m,
    free: free.has(m.model),
    available: liveIds ? liveIds.has(m.model) : true,
  })));
});

const checking = new Set<number>();

keysRouter.post('/:id/models/:model/check', async (req, res) => {
  const db = getDb();
  let target = Number(req.params.id);
  if (req.params.id === 'auto') {
    const model = db.prepare('SELECT platform,model_id FROM models WHERE id=?').get(req.params.model) as { platform: string; model_id: string } | undefined;
    if (!model) return res.status(404).json({ error: { message: 'Model unavailable.' } });
    try { target = routeRequest(40, undefined, undefined, { platform: model.platform, modelId: model.model_id }).keyId; }
    catch { return res.status(409).json({ error: { message: 'No eligible key. Check access and quota.' } }); }
  }
  const row = db.prepare(`
    SELECT k.id, k.platform, k.encrypted_key, k.iv, k.auth_tag,
           m.id AS mid, m.model_id, m.rpm_limit, m.rpd_limit, m.tpm_limit, m.tpd_limit
    FROM api_keys k
    JOIN models m ON k.platform = m.platform
    JOIN fallback_config f ON f.model_db_id = m.id
    WHERE k.id = ? AND m.id = ? AND k.enabled = 1 AND m.enabled = 1 AND f.enabled = 1
  `).get(target, req.params.model) as (ModelCheckTarget & { encrypted_key: string; iv: string; auth_tag: string }) | undefined;

  const provider = row && getProvider(row.platform);
  if (!provider || !row) return res.status(404).json({ error: { message: 'Enable this key and model first.' } });

  const { id, platform, model_id: model } = row;
  if (checking.has(id)) return res.status(409).json({ error: { message: 'Verification already running.' } });
  checking.add(id);

  try {
    const apiKey = decrypt(row.encrypted_key, row.iv, row.auth_tag);
    if (req.body?.allowQuota !== true) {
      const { free } = await resolveFreeModels(platform, id, apiKey);
      if (!free.has(model)) {
        return res.status(409).json({ error: { message: 'Free pricing not confirmed. Select manually to test.' } });
      }
    }
    const status = await runSingleModelCheck(row, apiKey);
    res.json({ status, keyId: id });
  } finally {
    checking.delete(id);
  }
});

keysRouter.post('/:id/verify', async (req, res) => {
  const db = getDb();
  const keyRow = db.prepare('SELECT id, platform, encrypted_key, iv, auth_tag, enabled FROM api_keys WHERE id = ?')
    .get(req.params.id) as { id: number; platform: Platform; encrypted_key: string; iv: string; auth_tag: string; enabled: number } | undefined;

  if (!keyRow || keyRow.enabled !== 1 || !getProvider(keyRow.platform)) {
    return res.status(404).json({ error: { message: 'Enable this key first.' } });
  }
  if (checking.has(keyRow.id)) {
    return res.status(409).json({ error: { message: 'Verification already running.' } });
  }

  checking.add(keyRow.id);
  try {
    const apiKey = decrypt(keyRow.encrypted_key, keyRow.iv, keyRow.auth_tag);
    const { free } = await resolveFreeModels(keyRow.platform, keyRow.id, apiKey);
    const rows = db.prepare(`
      SELECT m.id AS mid, m.model_id, m.platform, m.rpm_limit, m.rpd_limit, m.tpm_limit, m.tpd_limit
      FROM models m
      JOIN fallback_config f ON f.model_db_id = m.id
      WHERE m.platform = ? AND m.enabled = 1 AND f.enabled = 1
      ORDER BY f.priority
    `).all(keyRow.platform) as Array<Omit<ModelCheckTarget, 'id'>>;

    const freeRows = rows.filter(r => free.has(r.model_id));
    if (freeRows.length === 0) {
      const healthStatus = await checkKeyHealth(keyRow.id);
      res.json({
        keyId: keyRow.id,
        status: healthStatus,
        total: 0,
        checked: 0,
        verified: 0,
        results: [],
      });
      return;
    }

    const results: Array<{ id: number; model: string; status: string }> = [];
    for (const m of freeRows) {
      const status = await runSingleModelCheck({ ...m, id: keyRow.id }, apiKey);
      results.push({ id: m.mid, model: m.model_id, status });
      if (status === 'Check key' || status === 'Credits required') break;
    }

    const updated = db.prepare('SELECT status FROM api_keys WHERE id = ?').get(keyRow.id) as { status: string } | undefined;
    const verified = results.filter(r => r.status === 'Verified').length;
    res.json({
      keyId: keyRow.id,
      status: updated?.status ?? 'unknown',
      total: freeRows.length,
      checked: results.length,
      verified,
      results,
    });
  } finally {
    checking.delete(keyRow.id);
  }
});
