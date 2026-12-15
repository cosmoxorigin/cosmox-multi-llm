import https from 'node:https';
import { lookup } from 'node:dns/promises';
import ipaddr from 'ipaddr.js';

// Resolve once and connect to that address. Never follow redirects or mix in saved keys.
export async function customRequest(base: string, key: string, model?: string, prompt?: string) {
  const url = new URL(base);
  if (url.protocol !== 'https:' || url.port || url.username || url.password || url.search || url.hash) throw new Error();
  const { address: ip } = await lookup(url.hostname,{family:4});
  if (!ip || ipaddr.parse(ip).range() !== 'unicast') throw new Error();
  const payload = model ? JSON.stringify({model,messages:[{role:'user',content:prompt}],stream:false}) : undefined;
  return new Promise<unknown>((resolve,reject)=>{
    const r = https.request({
      hostname:ip, servername:url.hostname, agent:false, method:payload?'POST':'GET',
      path:url.pathname.replace(/\/+$/,'')+(payload?'/chat/completions':'/models'),
      headers:{Host:url.hostname,'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},
      signal:AbortSignal.timeout(90000),
    }, response=>{
      const parts:Buffer[]=[];
      let size=0;
      response.on('error',reject);
      response.on('data',(chunk:Buffer)=>{
        size+=chunk.length;
        if(size>4000000) response.destroy(new Error('Response too large'));
        else parts.push(chunk);
      });
      response.on('end',()=>{
        try {
          if(response.statusCode!==200) throw new Error();
          const data=JSON.parse(Buffer.concat(parts).toString());
          resolve(model?{choices:data.choices,usage:data.usage}:{data:data.data});
        } catch { reject(new Error('Bad response')); }
      });
    });
    r.on('error',reject);
    r.end(payload);
  });
}
