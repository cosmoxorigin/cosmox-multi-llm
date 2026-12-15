import { customRequest } from '../services/custom.js';
import { Router } from 'express';
import { getDb } from '../db/index.js';
import { decrypt } from '../lib/crypto.js';
import { getProvider } from '../providers/index.js';
import { getRateLimitStatus, cooldownSeconds } from '../services/ratelimit.js';
import type { Platform } from '@cosmox-multi-llm/shared/types.js';

export const studio = Router();
type Key = { id:number; platform:Platform; encrypted_key:string; iv:string; auth_tag:string; label:string; enabled:number; status:string };
function keys() {
  return getDb().prepare('SELECT k.* FROM api_keys k LEFT JOIN primary_keys p ON p.key_id=k.id ORDER BY (p.key_id IS NOT NULL) DESC,k.id').all() as Key[];
}
function secret(k: Key) { return decrypt(k.encrypted_key,k.iv,k.auth_tag); }

async function json(url: string, headers: Record<string,string> = {}, body?: object) {
  const r = await fetch(url, {
    method: body ? 'POST' : 'GET', headers, body:body ? JSON.stringify(body) : undefined,
    signal:AbortSignal.timeout(body ? 120000 : 15000), redirect:'error',
  });
  if (!r.ok) throw new Error('Upstream HTTP ' + r.status);
  return await r.json() as any;
}

studio.get('/stats', (req,res) => {
  const db = getDb();
  const range = ['1','7','30'].includes(String(req.query.days)) ? String(req.query.days) : '7';
  const usage = db.prepare(`
    SELECT platform, model_id AS model, COUNT(*) AS attempts,
      SUM(status='success') AS completed,
      ROUND(AVG(CASE WHEN status='success' THEN latency_ms END)) AS latency,
      SUM(CASE WHEN status='success' THEN input_tokens ELSE 0 END) AS input,
      SUM(CASE WHEN status='success' THEN output_tokens ELSE 0 END) AS output
    FROM requests WHERE datetime(created_at)>=datetime('now',?)
    GROUP BY platform, model_id ORDER BY completed DESC
  `).all('-'+range+' days');
  const rows = db.prepare('SELECT * FROM models WHERE enabled=1 AND platform=?');
  const quota = keys().map(k => ({
    id:k.id, platform:k.platform, label:k.label, enabled:!!k.enabled, status:k.status,
    models:rows.all(k.platform).map((m:any) => ({
      model:m.model_id, wait:cooldownSeconds(k.platform,m.model_id,k.id),
      ...getRateLimitStatus(k.platform,m.model_id,k.id,{
        rpm:m.rpm_limit,rpd:m.rpd_limit,tpm:m.tpm_limit,tpd:m.tpd_limit,
      }),
    })),
  }));
  res.json({usage,quota});
});

studio.get('/balance/:id', async (req,res) => {
  const key = keys().find(k=>k.id===Number(req.params.id) && k.enabled && k.platform==='openrouter');
  if (!key) return res.status(404).json({error:{message:'No enabled OpenRouter key.'}});
  try {
    const {data} = await json('https://openrouter.ai/api/v1/key',{ Authorization:'Bearer '+secret(key) });
    res.json({remaining:data.limit_remaining ?? null, used:data.usage ?? null});
  } catch { res.status(502).json({error:{message:'Could not read OpenRouter key credit limit.'}}); }
});

studio.get('/discover/:platform',async (req,res)=>{
  const key = keys().find(k=>k.platform===req.params.platform && k.enabled && k.status!=='invalid');
  if(!key) return res.status(400).json({error:{message:'Connect a valid provider key first.'}});
  try {
    const token = secret(key);
    const provider = getProvider(key.platform);
    let url = provider?.catalogUrl;
    let headers:Record<string,string> = {Authorization:'Bearer '+token};
    if(key.platform==='google'){
      url='https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000';
      headers={'x-goog-api-key':token};
    } else if(key.platform==='cloudflare'){
      const [account,credential]=token.split(':');
      if(!/^[a-f0-9]{32}$/i.test(account)) throw new Error();
      url='https://api.cloudflare.com/client/v4/accounts/'+account+'/ai/models/search?per_page=100';
      headers={Authorization:'Bearer '+credential};
    } else if(key.platform==='cohere') url='https://api.cohere.ai/v1/models';
    else if(key.platform==='github') url='https://models.github.ai/catalog/models';
    if (!url) throw new Error();
    const data=await json(url,headers);
    const rows = data.data ?? data.models ?? data.result ?? data;
    const ids = rows.map((m:any)=>m.id ?? m.name).filter((v:unknown)=>typeof v==='string')
      .map((v:string)=>key.platform==='google'?v.replace(/^models\//,''):v);
    res.json([...new Set(ids)].sort());
  } catch {res.status(502).json({error:{message:'Provider catalog unavailable. Local models are unchanged.'}});}
});

// Explicit opt-in for a newly discovered model. Never enable paid models on discovery alone.
studio.post('/enable', (req,res)=>{
  const {platform,model}=req.body;
  if (!keys().some(k=>k.platform===platform && k.enabled) ||
    typeof model!=='string' || !/^[\w@.\-/:+]{1,180}$/.test(model) || model.includes('::') ||
    model.includes('..') || model==='auto' || (platform==='google' && model.includes('/'))) {
    return res.status(400).json({error:{message:'Invalid model or provider.'}});
  }
  const db=getDb();
  db.transaction(()=>{
    db.prepare(`INSERT INTO models(platform,model_id,display_name,intelligence_rank,speed_rank)
      VALUES(?,?,?,999,999) ON CONFLICT(platform,model_id) DO UPDATE SET enabled=1`).run(platform,model,model);
    db.prepare(`INSERT INTO fallback_config(model_db_id,priority,enabled)
      VALUES((SELECT id FROM models WHERE platform=? AND model_id=?),
      (SELECT COALESCE(MAX(priority),0)+1 FROM fallback_config),1)
      ON CONFLICT(model_db_id) DO UPDATE SET enabled=1`).run(platform,model);
  })();
  res.json({enabled:true});
});

studio.post('/search',async(req,res)=>{
  const {query,token}=req.body;
  if(typeof query!=='string'||!query.trim()||query.length>350) return res.status(400).json({error:{message:'Enter a search query up to 350 characters.'}});
  try {
    const q=encodeURIComponent(query);
    const data=token ? await json('https://api.search.brave.com/res/v1/web/search?count=5&q='+q,{'X-Subscription-Token':token})
      : await json('https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=5&srsearch='+q,{'User-Agent':'CosmoxMultiLLM/1.0 (https://github.com/cosmoxorigin/cosmox-multi-llm)'});
    const results=(token?data.web.results:data.query.search).map((r:any)=>({
      title:String(r.title),url:token?r.url:'https://en.wikipedia.org/?curid='+r.pageid,
      snippet:String(r.description??r.snippet).replace(/<[^>]+>/g,'').slice(0,550)
    })).filter((r:any)=>/^https?:\/\//.test(r.url));
    res.json(results);
  }catch{res.status(502).json({error:{message:'Search unavailable. Check the search service and credentials.'}});}
});


// Keep local inference separate from every cloud route. No credential forwarding.
studio.post('/local',async(req,res)=>{
  const {engine,model,prompt}=req.body;
  const base=engine==='ollama'?'http://127.0.0.1:11434/v1':engine==='lmstudio'?'http://127.0.0.1:1234/v1':null;
  if (!base || (model && (typeof prompt!=='string'||typeof model!=='string'))) {
    return res.status(400).json({error:{message:'Invalid local request.'}});
  }
  try {
    const reply = model ? await json(base+'/chat/completions',{'Content-Type':'application/json'},
      {model,messages:[{role:'user',content:prompt}],stream:false}) : await json(base+'/models');
    res.json(reply);
  } catch {res.status(502).json({error:{message:'Start your local model server and load a model. No cloud fallback was attempted.'}});}
});

studio.post('/custom', async(req,res)=>{
  const {base,token,model,prompt}=req.body;
  try {
    if(typeof base!=='string'||typeof token!=='string'||(model && (typeof model!=='string'||typeof prompt!=='string'))) throw new Error();
    res.json(await customRequest(base,token,model,prompt));
  } catch {res.status(502).json({error:{message:'Check the public HTTPS base URL, API key and model ID.'}});}
});
