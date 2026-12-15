import { test, beforeAll, afterAll, expect } from 'vitest';
import { once } from 'node:events';
import { createApp } from '../../app.js';
import { initDb, getDb } from '../../db/index.js';
import { setCooldown, recordRequest, recordTokens } from '../../services/ratelimit.js';

const server=createApp().listen(0,'127.0.0.1');
let base:string;
beforeAll(async()=>{
  process.env.ENCRYPTION_KEY='0'.repeat(64);
  initDb(':memory:');
  if(!server.listening) await once(server,'listening');
  const a=server.address();
  if(!a||typeof a==='string')throw Error();
  base='http://127.0.0.1:'+a.port+'/api/';
});
afterAll(()=>{server.close()});
const post=(path:string,body:object)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});

test('usage excludes failed tokens and omits secrets',async()=>{
  const db=getDb();
  db.exec("INSERT INTO requests(platform,model_id,status,input_tokens,output_tokens) VALUES ('groq','test','success',7,13),('groq','test','error',7,0)");
  const key=await (await post('keys',{platform:'groq',key:'test-private-value'})).json();
  const m=(db.prepare("SELECT model_id FROM models WHERE platform='groq' AND enabled=1 LIMIT 1").get() as {model_id:string}).model_id;
  recordRequest('groq',m,key.id);
  recordTokens('groq',m,key.id,20);
  setCooldown('groq',m,key.id,60000);
  const data=await (await fetch(base+'studio/stats')).json();
  expect(JSON.stringify(data)).not.toContain('test-private-value');
  expect(data.usage[0]).toMatchObject({input:7,output:13,attempts:2,completed:1});
  expect(data.quota[0].models.find((x:any)=>x.model===m)).toMatchObject({rpm:{used:1},tpd:{used:20},wait:expect.any(Number)});
  expect(await (await fetch(base+'analytics/tokens')).json()).toEqual({input:7,output:13,total:20});
});
test('model enrollment requires a configured provider and is idempotent',async()=>{
  expect((await post('studio/enable',{platform:'google',model:'absent'})).status).toBe(400);
  await post('keys',{platform:'nvidia',key:'test-only'});
  for(let i=0;i<2;i++) expect((await post('studio/enable',{platform:'nvidia',model:'test/model'})).status).toBe(200);
  const models=await (await fetch(base+'models')).json();
  expect(models.filter((m:any)=>m.modelId==='test/model'&&m.fallbackEnabled)).toHaveLength(1);
});
test('rejects unknown local engines and cross-origin dashboard writes',async()=>{
  expect((await post('studio/local',{engine:'other'})).status).toBe(400);
  expect((await fetch(base+'studio/stats',{headers:{Origin:'https://example.org'}})).status).toBe(403);
  expect((await post('studio/custom',{base:'http://example.org',token:''})).status).toBe(502);
});
