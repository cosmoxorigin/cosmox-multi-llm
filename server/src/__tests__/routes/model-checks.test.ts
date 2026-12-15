import {expect,it,vi} from 'vitest';
import {once} from 'node:events';
import {createApp} from '../../app.js';
import {initDb} from '../../db/index.js';
import {getProvider} from '../../providers/index.js';

it('checks each model on the selected key and keeps backup access independent',async()=>{
  process.env.ENCRYPTION_KEY='1'.repeat(64);
  const db=initDb(':memory:');
  const server=createApp().listen(0,'127.0.0.1');
  await once(server,'listening');
  const addr=server.address();
  if(!addr||typeof addr==='string')throw Error();
  const base='http://127.0.0.1:'+addr.port+'/api/';
  const post=(path:string,body:object)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const send=vi.spyOn(getProvider('nvidia')!,'chatCompletion');
  try{
    for(const key of ['first','second'])await post('keys',{platform:'nvidia',key});
    const [m]=await (await fetch(base+'keys/1/models')).json();
    const check=(id:number,allowQuota=true)=>post('keys/'+id+'/models/'+m.id+'/check',{allowQuota});
    expect((await check(1,false)).status).toBe(409);
    expect(send).not.toHaveBeenCalled();
    send.mockRejectedValueOnce(Error('API error 403: private detail'));
    expect(await (await check(1)).json()).toEqual({status:'Denied'});
    send.mockResolvedValueOnce({choices:[{message:{content:'OK'}}]} as any);
    expect(await (await check(2)).json()).toEqual({status:'Verified'});
    expect(send.mock.calls.map(c=>c[0])).toEqual(['first','second']);
    const models=async()=>(await (await fetch(base+'models')).json()).find((r:any)=>r.id===m.id);
    expect(await models()).toMatchObject({verified:true,keyCount:1});
    db.exec('UPDATE model_checks SET checked=0');
    expect(await models()).toMatchObject({verified:false,keyCount:2});
    db.exec('DELETE FROM api_keys');
    expect(db.prepare('SELECT * FROM model_checks').all()).toHaveLength(0);
  }finally{vi.restoreAllMocks();server.close()}
});
