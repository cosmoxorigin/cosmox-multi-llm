import {useEffect, useRef, useState} from 'react'
import {Link} from 'react-router-dom'
import {useQuery, useQueryClient} from '@tanstack/react-query'
import {apiFetch} from '@/lib/api'
import {getPlatformMeta} from '@/lib/platforms'
import type {ApiKey} from '../../../../../shared/types'

type Model={id:number;name:string;model:string;status:string;free:boolean;checked:number|null}
export function ModelChecks({keys,saved}:{keys:ApiKey[];saved?:number}){
  const [chosen,choose]=useState<number>()
  const [busy,setBusy]=useState(false)
  const [selected,select]=useState<number[]>([])
  const [current,show]=useState(0)
  const [note,say]=useState('')
  const [filter,setFilter]=useState('All')
  const stop=useRef(false)
  const started=useRef<number | undefined>(undefined)
  const client=useQueryClient()
  const active=keys.filter(k=>k.enabled && k.status!=='invalid')
  const key=active.find(k=>k.id===chosen)??active.find(k=>k.id===saved)??active[0]
  const id=key?.id
  const url='/api/keys/'+id+'/models'
  const queryKey=['checks',id]
  const {data:rows=[],isPending,isError}=useQuery<Model[]>({queryKey,enabled:!!id,queryFn:()=>apiFetch(url),retry:false})
  const free=rows.filter(m=>m.free)
  const verified=rows.filter(m=>m.status==='Verified')
  const shown=filter==='Free'?free:filter==='Verified'?verified:rows
  async function run(list:Model[],manual=false){
    if(!list.length||busy)return
    const allowQuota=manual&&list.some(m=>!m.free)
    if(allowQuota&&!window.confirm('Free pricing is not confirmed for all selected models. Each test sends a short prompt and may use credits. Continue?'))return
    stop.current=false
    setBusy(true);say('')
    let done=0
    try{
      for(const m of list){
        if(stop.current)break
        show(m.id)
        const {status}=await apiFetch<{status:string}>(url+'/'+m.id+'/check',{method:'POST',body:JSON.stringify({allowQuota:allowQuota&&!m.free})})
        client.setQueryData<Model[]>(queryKey,old=>old?.map(r=>r.id===m.id?{...r,status,checked:Date.now()}:r))
        done++
        if(['Check key','Credits required'].includes(status))break
        if(done<list.length)await new Promise(resolve=>setTimeout(resolve,status==='Rate limited'?5000:1800))
      }
      say('Checked '+done+' of '+list.length+'.')
    }catch(e){say((e as Error).message)}
    finally{
      setBusy(false);show(0)
      for(const name of ['chat-models','studio','checks','models','tokens'])void client.invalidateQueries({queryKey:[name]})
    }
  }
  useEffect(()=>{choose(saved);select([]);setFilter('All');say('')},[saved])
  useEffect(()=>{
    if(!saved||id!==saved||started.current===saved||!rows.length||busy)return
    started.current=saved
    void run(free)
  })
  useEffect(()=>()=>{stop.current=true},[])
  if(!key)return null
  return <section className="model-checks" aria-label="Verify models">
    <div className="check-bar"><h2>Verify models</h2>
      <select aria-label="Key to test" disabled={busy} value={id} onChange={e=>{choose(+e.target.value);select([]);setFilter('All');say('')}}>
      {active.map(k=><option key={k.id} value={k.id}>{getPlatformMeta(k.platform).label} · {k.label||k.maskedKey} #{k.id}</option>)}</select>
    </div>
    <p>Verified means this key returned text in the last 24 hours. Free means OpenRouter lists zero text pricing. Other providers depend on your plan.</p>
    <div className="check-bar">
      {['All','Free','Verified'].map((f,i)=><button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f} {[rows,free,verified][i].length}</button>)}
      <span role="status">{busy?'Testing '+rows.find(m=>m.id===current)?.name+'…':note}</span>
    </div>
    {key.platform==='nvidia' && rows.some(m=>m.status==='Denied') && <p>403 · NVIDIA denied model access. Check your NIM permissions. If you have OpenRouter, select its key above to test free alternatives.</p>}
    <div className="check-list">
      {shown.map(m=><div key={m.id} className="check-row">
        <label><input type="checkbox" disabled={busy} checked={selected.includes(m.id)} onChange={e=>select(e.target.checked?[...selected,m.id]:selected.filter(v=>v!==m.id))}/><span>{m.name}<small>{m.model}</small></span></label>
        <span>{m.free?'Free':'Plan dependent'}</span>
        <strong title={m.checked?new Date(m.checked).toLocaleString():''} data-ok={m.status==='Verified'}>{current===m.id?'Testing…':m.status}</strong>
        {m.status==='Verified'?<Link to={'/playground?provider='+key.platform+'&model='+encodeURIComponent(m.model)}>Chat →</Link>:<button disabled={busy} onClick={()=>run([m],true)}>Test</button>}
      </div>)}
      {!shown.length&&<p>{isPending?'Checking catalog…':isError?'Could not load models.':filter==='Free'?'No confirmed free pricing for this key. Check All for plan-dependent options.':filter==='Verified'?'No verified replies yet.':'Enable a model in Model routing first.'}</p>}
    </div>
    <div className="check-bar">
      {busy?<button onClick={()=>{stop.current=true}}>Stop after this test</button>:<>
        <button disabled={!free.length} onClick={()=>run(free)}>Verify free models</button>
        <button disabled={!selected.length} onClick={()=>run(rows.filter(m=>selected.includes(m.id)),true)}>Test selected ({selected.length})</button>
        <button disabled={!rows.length} onClick={()=>run(rows,true)}>Test all ({rows.length})</button>
        {!!selected.length&&<button onClick={()=>select([])}>Clear</button>}
      </>}
    </div>
    <p>Each test uses one request. Checks pause on key or billing errors. Denied models are skipped for this key until retested or after 24 hours.</p>
  </section>
}
