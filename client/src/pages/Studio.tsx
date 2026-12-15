import { FreeTokens } from '@/components/layout/free-tokens'
import { useChatHistory } from '@/lib/chat-history-context'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { PageHeader } from '@/components/layout/page-header'
import { apiFetch } from '@/lib/api'
import { getPlatformMeta } from '@/lib/platforms'
import { message, post, preferences, memoryKey, type Model, type Stats, type Key } from '@/lib/studio'
import { Lab } from './StudioLab'
import './studio.css'

const tabs=['Lab','Models','Keys & limits','Reports','Memory']
const label=(id:string)=>getPlatformMeta(id).label
export default function Studio(){
  const [params]=useSearchParams()
  const tab=tabs.find(t=>t===params.get('tab'))||tabs[0]
  const [days,setDays]=useState(7)
  const stats=useQuery<Stats>({queryKey:['studio',days],queryFn:()=>apiFetch('/api/studio/stats?days='+days),refetchInterval:tab===tabs[2]?5000:30000})
  const catalog=useQuery<Model[]>({queryKey:['chat-models'],queryFn:()=>apiFetch('/api/models')})
  const models=(catalog.data||[]).filter(m=>m.enabled&&m.fallbackEnabled&&stats.data?.quota.some(k=>k.platform===m.platform&&k.enabled&&k.status!=='invalid'))
  return <div className="studio">
    <PageHeader title="Studio" description="Compare answers, work with files and manage your model connections."/>
    <nav>{tabs.map(t=><Link key={t} aria-current={tab===t?'page':undefined} to={'/studio?tab='+encodeURIComponent(t)}>{t}</Link>)}</nav>
    {stats.isError||catalog.isError?<p role="alert">Could not load gateway data. <button onClick={()=>{stats.refetch();catalog.refetch()}}>Retry</button></p>:
      !stats.data||!catalog.data?<p>Loading connections…</p>:<>
      <div style={{display:tab===tabs[0]?'block':'none'}}><Lab models={models}/></div>
      {tab===tabs[1]&&<Discovery models={models} keysList={stats.data.quota}/>}
      {tab===tabs[2]&&<FreeTokens/>}
      {tab===tabs[2]&&<section><h2>Key priority & limits</h2>
        <p>Local rolling windows reset on restart. Provider account limits may differ. A dash means no configured limit. Cooldowns refresh every five seconds.</p>
        {!stats.data.quota.length&&<Link to="/keys">Connect a provider →</Link>}
        {stats.data.quota.map((k,i,list)=><Quota key={k.id} item={k} index={list.slice(0,i).filter(x=>x.platform===k.platform).length}/>)}
      </section>}
      {tab===tabs[3]&&<Reports days={days} setDays={setDays} stats={stats.data}/>}
      {tab===tabs[4]&&<Memory/>}
    </>}
  </div>
}
function Memory(){
  const {threads}=useChatHistory()
  const [value,set]=useState(preferences)
  const [status,say]=useState('')
  function save(text:string){
    try{localStorage.setItem(memoryKey,text);set(text);say(text?'Saved on this device.':'Memory cleared.')}
    catch{say('Browser storage unavailable.')}
  }
  return <section><h2>Remember my preferences</h2><p>Saved only in this browser. These notes are included in every standard Chat request, including past conversations when you continue them. Keep sensitive data out. Studio runs stay separate.</p>
    {!!threads.length&&<label>Import a recent chat excerpt for review
      <select aria-label="Import chat" value="" onChange={e=>{
        const t=threads.find(x=>x.id===e.target.value)
        if(!t)return
        const excerpt=t.messages.slice(-6).map(m=>m.role+' · '+(typeof m.content==='string'?m.content:m.content.filter(x=>x.type==='text').map(x=>x.text).join(' '))).join('\n')
        set((value+'\n'+excerpt).trim().slice(0,4000))
        say('Review before saving. Only the first 4,000 characters fit.')
      }}><option value="">Choose a conversation</option>{threads.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label>}
    <textarea rows={6} aria-label="Preferences" value={value} maxLength={4000} placeholder="For example, answer in Hinglish and use Python for code." onChange={e=>{set(e.target.value);say('')}}/>
    <div className="actions"><button onClick={()=>save(value)}>Save memory</button><button onClick={()=>save('')}>Clear</button><span role="status">{status}</span></div></section>
}
function Discovery({models,keysList}:{models:Model[];keysList:Key[]}){
  const providers=[...new Set(keysList.filter(k=>k.enabled&&k.status!=='invalid').map(k=>k.platform))]
  const [params]=useSearchParams()
  const [provider,set]=useState(providers.find(p=>p===params.get('provider'))||providers[0]||'')
  const [filter,search]=useState('')
  const [notice,say]=useState('')
  const cache=useQueryClient()
  const q=useQuery<string[]>({queryKey:['discover',provider],queryFn:()=>apiFetch('/api/studio/discover/'+provider),enabled:!!provider,retry:false,staleTime:60000})
  const ids=q.data?.filter(m=>m.toLowerCase().includes(filter.toLowerCase()))||[]
  async function enable(model:string){
    if(!confirm('Enable '+model+' for Chat and Auto routing? Check pricing first. Requests may incur charges.'))return
    try{await post('enable',{platform:provider,model});await cache.invalidateQueries();say('Enabled '+model)}
    catch(e){say(message(e))}
  }
  return <section><h2>Provider catalog</h2><p>Live results from the first usable key. A listing does not guarantee chat access or free usage. Enable only chat models.</p>
    {!providers.length?<Link to="/keys">Add a provider key →</Link>:<>
      <div className="actions"><select aria-label="Catalog provider" value={provider} onChange={e=>{set(e.target.value);search('');say('')}}>{providers.map(p=><option key={p} value={p}>{label(p)}</option>)}</select>
      <input aria-label="Filter models" placeholder="Filter models" value={filter} onChange={e=>search(e.target.value)}/><button disabled={q.isFetching} onClick={()=>q.refetch()}>Refresh</button></div>
      <p role="status">{q.isFetching?'Checking provider…':q.error?.message||notice||ids.length+' models found'}</p>
      {ids.map(id=><div className="catalog-row" key={id}><span>{id}</span>{models.some(m=>m.modelId===id&&m.platform===provider)?<Link to={'/playground?provider='+provider+'&model='+encodeURIComponent(id)}>Chat →</Link>:<button onClick={()=>enable(id)}>Enable</button>}</div>)}
    </>}
  </section>
}
function Quota({item:k,index}:{item:Key;index:number}){
  const credit=useQuery<{remaining:number|null;used:number|null}>({queryKey:['credit',k.id],queryFn:()=>apiFetch('/api/studio/balance/'+k.id),enabled:k.enabled&&k.platform==='openrouter',retry:false,refetchInterval:60000})
  return <details open={index===0}><summary>{label(k.platform)} · {index?'Backup '+index:'Primary'} {k.label} · {k.enabled?k.status:'Disabled'}</summary>
    {credit.data&&<p>OpenRouter key · {credit.data.remaining==null?'No remaining credit limit reported':'$'+credit.data.remaining+' remaining'} · {credit.data.used==null?'Usage unavailable':'$'+credit.data.used+' used'}</p>}
    {credit.isError&&<p>Credit data unavailable.</p>}
    <div className="scroll-table"><table><thead><tr>{['Model','Req/min','Req/day','Tokens/min','Tokens/day','Cooldown'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>
      {k.models.map(m=><tr key={m.model}><td>{m.model}</td>{([m.rpm,m.rpd,m.tpm,m.tpd]).map((v,i)=><td key={i} title={v.limit==null?'No local cap':Math.max(0,v.limit-v.used)+' remaining'}>{v.used} / {v.limit??'—'}{v.limit!=null&&<small className="remaining">{Math.max(0,v.limit-v.used).toLocaleString()} left</small>}</td>)}<td>{m.wait?m.wait+'s':'—'}</td></tr>)}
    </tbody></table></div></details>
}
function Reports({stats,days,setDays}:{stats:Stats;days:number;setDays:(n:number)=>void}){
  const [price,rate]=useState(3)
  const total=stats.usage.reduce((sum,m)=>sum+m.input+m.output,0)
  return <section><h2>Usage by model</h2><p>Successful tokens only. Attempts include failed routes. Estimated equivalent cost uses your blended price, not an invoice.</p>
    <div className="actions">{[1,7,30].map(n=><button key={n} aria-pressed={n===days} onClick={()=>setDays(n)}>{n===1?'24 hours':n+' days'}</button>)}<label>USD per million tokens <input type="number" min="0" step=".1" value={price} onChange={e=>rate(Math.max(0,Number(e.target.value)))}/></label></div>
    <h3>{total.toLocaleString()} tokens · ${(total*price/1e6).toFixed(4)} equivalent</h3>
    {!stats.usage.length?<p>No activity in this period.</p>:<div className="scroll-table"><table><thead><tr>{['Provider / Model','Success','Input','Output','Mean latency','Equivalent'].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{stats.usage.map(m=><tr key={m.platform+m.model}><td>{m.platform} / {m.model}</td><td>{m.completed}/{m.attempts}</td><td>{m.input}</td><td>{m.output}</td><td>{m.latency==null?'—':m.latency+' ms'}</td><td>${((m.input+m.output)*price/1e6).toFixed(4)}</td></tr>)}</tbody></table></div>}
  </section>
}
