import { useQuery } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from '@/lib/api'
import { getPlatformMeta } from '@/lib/platforms'
import type { Stats } from '@/lib/studio'

const store = 'cosmox-free-tier-v1'
function subscribe(fn: () => void) {
  window.addEventListener('storage', fn)
  window.addEventListener(store, fn)
  return () => { window.removeEventListener('storage', fn); window.removeEventListener(store, fn) }
}
const read = () => localStorage.getItem(store) || '{}'
const fmt = (n:number) => n.toLocaleString('en-US')
export function FreeTokens({ compact=false, onNavigate }: {compact?:boolean; onNavigate?:()=>void}) {
  const raw = useSyncExternalStore(subscribe, read)
  const plans:Record<string,{tier:boolean;budget:number}> = JSON.parse(raw)
  const {data,isError} = useQuery<Stats>({queryKey:['studio',1],queryFn:()=>apiFetch('/api/studio/stats?days=1'),refetchInterval:30000,staleTime:10000})
  if (!data) return isError ? <small>Free usage unavailable</small> : null
  const keys=data.quota.filter(k=>k.enabled && k.status!=='invalid')
  const providers=[...new Set(keys.map(k=>k.platform))]
  if (!providers.length) return null
  const rows=providers.map(platform=>{
    const tier=!!plans[platform]?.tier
    const free=(id:string)=>tier || id.endsWith(':free') || id==='openrouter/free'
    const models=new Map(keys.filter(k=>k.platform===platform).flatMap(k=>k.models.map(m=>[m.model,m] as const)))
    const ids=[...models.keys()].filter(free)
    const meters=ids.map(id=>models.get(id)?.tpd.limit)
    const local=meters.length && meters.every(m=>m && m>0) ? Math.min(...meters.map(Number)) : null
    const cap=ids.length ? plans[platform]?.budget || local : null
    const usage=data.usage.filter(u=>u.platform===platform && free(u.model))
    const used=usage.reduce((n,u)=>n+u.input+u.output,0)
    return {platform,tier,ids,cap,used,usage,left:cap==null?null:Math.max(0,cap-used)}
  })
  const known=rows.filter(r=>r.left!==null)
  const total=known.reduce((sum,r)=>sum+(r.left??0),0)
  const used=rows.reduce((sum,r)=>sum+r.used,0)
  const count=rows.reduce((sum,r)=>sum+r.ids.length,0)
  const estimate=known.length ? '~'+fmt(total) : 'Unknown'
  const caption=known.length<rows.length && known.length ? 'Partial estimate' : 'Free tokens left'
  if(compact) return <Link className="free-sidebar" to="/studio?tab=Keys%20%26%20limits" onClick={onNavigate}>
    <span>{caption}<b>{estimate}</b></span>
    <small>{count} free models / {fmt(used)} used in 24h</small>
  </Link>
  return <section><h2>Free tokens</h2>
    <p>{caption} <strong>{estimate}</strong> · {fmt(used)} used in 24h · {count} enabled free models</p>
    <p>Only explicitly free model IDs count automatically. A daily budget applies to these models. Mark a provider as free only if all its models use your free plan. Each provider counts once across keys. Estimates subtract this gateway’s last 24 hours of logged usage from your budget or the lowest configured daily token limit. Unknown balances are excluded. Request limits and credits are not tokens.</p>
    {rows.map(r=><details key={r.platform} className="free-row">
      <summary>{getPlatformMeta(r.platform).label} · {r.ids.length} free models · {r.left==null?'Balance unknown':'~'+fmt(r.left)+' left'} · {fmt(r.used)} used</summary>
      <form onSubmit={e=>{
        e.preventDefault()
        const form=new FormData(e.currentTarget)
        const next={...plans}
        const budget=Number(form.get('budget'))
        if(form.has('free') || budget) next[r.platform]={tier:form.has('free'),budget}
        else delete next[r.platform]
        localStorage.setItem(store,JSON.stringify(next))
        window.dispatchEvent(new Event(store))
      }}>
        <label><input type="checkbox" name="free" defaultChecked={r.tier}/> All models on free tier</label>
        <input type="number" name="budget" aria-label="Daily free token budget" placeholder="Daily tokens (optional)" min="1" max="999999999999" defaultValue={plans[r.platform]?.budget||''}/>
        <button>Save</button>
      </form>
      <p>{r.tier?'Free tier selected. ':''}{r.cap?'Shared daily budget: '+fmt(r.cap):'No daily token budget reported.'}</p>
      {r.ids.map(id=>{const u=r.usage.find(item=>item.model===id);return <div key={id}>{id} · {fmt(u?u.input+u.output:0)} used</div>})}
    </details>)}
  </section>
}
