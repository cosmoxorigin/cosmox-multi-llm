import { Router } from 'express';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getDb } from '../db/index.js';
import { encrypt, decrypt, maskKey } from '../lib/crypto.js';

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
  const rows = db.prepare('SELECT * FROM api_keys ORDER BY created_at DESC').all() as any[];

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

  res.status(201).json({
    id: result.lastInsertRowid,
    platform,
    label: label ?? '',
    maskedKey: maskKey(key),
    status: 'unknown',
    enabled: true,
  });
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

  res.json({ success: true, enabled });
});
import { getProvider } from '../providers/index.js';
import { recordRequest, recordTokens, canMakeRequest, isOnCooldown, setCooldown } from '../services/ratelimit.js';

let catalog: {expires:number; free:Set<string>} | undefined;
async function freeModels(platform:string) {
  if(platform!=='openrouter') return new Set<string>();
  if(catalog && catalog.expires>Date.now()) return catalog.free;
  try {
    const response=await fetch('https://openrouter.ai/api/v1/models',{signal:AbortSignal.timeout(8000),redirect:'error'});
    if(!response.ok) throw Error();
    const {data}=await response.json() as {data:{id:string;pricing:Record<string,string>;architecture:{output_modalities:string[]}}[]};
    const free=new Set(data.filter(m=>m.id.endsWith(':free') && m.architecture?.output_modalities.includes('text')
      && m.pricing?.prompt==='0' && m.pricing.completion==='0' && Number(m.pricing.request??0)===0).map(m=>m.id));
    catalog={expires:Date.now()+300000,free};
    return free;
  } catch {return new Set<string>()}
}

keysRouter.get('/:id/models',async(req,res)=>{
  const db=getDb();
  const rows=db.prepare(`
    SELECT m.id,m.model_id AS model,m.display_name AS name,m.platform,a.access AS status,c.checked
    FROM model_access a JOIN models m ON m.id=a.model_id
    JOIN fallback_config f ON f.model_db_id=m.id
    LEFT JOIN model_checks c ON c.model_id=m.id AND c.key_id=a.key_id
    WHERE a.key_id=? AND m.enabled=1 AND f.enabled=1 ORDER BY f.priority
  `).all(req.params.id) as {model:string;platform:string}[];
  const free=await freeModels(rows[0]?.platform);
  res.json(rows.map(m=>({...m,free:free.has(m.model)})));
});

const checking=new Set<number>();
keysRouter.post('/:id/models/:model/check',async(req,res)=>{
  const db=getDb();
  const row=db.prepare(`
    SELECT k.*,m.id AS mid,m.model_id,m.rpm_limit,m.rpd_limit,m.tpm_limit,m.tpd_limit FROM api_keys k
    JOIN models m ON k.platform=m.platform JOIN fallback_config f ON f.model_db_id=m.id
    WHERE k.id=? AND m.id=? AND k.enabled=1 AND k.status!='invalid' AND m.enabled=1 AND f.enabled=1
  `).get(req.params.id,req.params.model) as any;
  const provider=row && getProvider(row.platform);
  if(!provider)return res.status(404).json({error:{message:'Enable this key and model first.'}});
  const {id,mid,platform,model_id:model}=row;
  if(checking.has(id))return res.status(409).json({error:{message:'Verification already running.'}});
  checking.add(id);
  try {
    if(req.body?.allowQuota!==true && !(await freeModels(platform)).has(model))
      return res.status(409).json({error:{message:'Free pricing not confirmed. Select manually to test.'}});
    const limits={rpm:row.rpm_limit,rpd:row.rpd_limit,tpm:row.tpm_limit,tpd:row.tpd_limit};
    if(isOnCooldown(platform,model,id)||!canMakeRequest(platform,model,id,limits))
      return res.json({status:'Rate limited'});
    const start=Date.now();
    let status='No reply',input=0,output=0;
    recordRequest(platform,model,id);
    try {
      const result=await provider.chatCompletion(decrypt(row.encrypted_key,row.iv,row.auth_tag),
        [{role:'user',content:'Reply only OK.'}],model,{max_tokens:32});
      if(result.choices?.[0]?.message?.content?.trim()) status='Verified';
      input=result.usage?.prompt_tokens??0;
      output=result.usage?.completion_tokens??0;
      recordTokens(platform,model,id,input+output);
    } catch(e){
      const msg=String(e);
      status=/\b403\b/.test(msg)?'Denied':/\b(404|410)\b/.test(msg)?'Unavailable':/\b429\b/.test(msg)?'Rate limited':
        /\b401\b/.test(msg)?'Check key':/\b402\b/.test(msg)?'Credits required':/timeout|abort/i.test(msg)?'Timeout':msg.match(/API error (\d{3})/)?.[1]?'HTTP '+msg.match(/API error (\d{3})/)![1]:'Check failed';
      if(status==='Rate limited')setCooldown(platform,model,id,60000);
    }
    db.prepare('INSERT OR REPLACE INTO model_checks SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM api_keys WHERE id=?) AND EXISTS(SELECT 1 FROM models WHERE id=?)')
      .run(id,mid,status,Date.now(),id,mid);
    db.prepare('INSERT INTO requests(platform,model_id,status,input_tokens,output_tokens,latency_ms,error) VALUES(?,?,?,?,?,?,?)')
      .run(platform,model,status==='Verified'?'success':'error',input,output,Date.now()-start,status==='Verified'?null:status);
    res.json({status});
  }finally{checking.delete(id)}
});
