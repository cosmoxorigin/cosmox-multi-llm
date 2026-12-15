import { RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'

type Desktop = {
  cosmoxVersion?: string
  chrome?: {webview?: {
    postMessage: (value:string)=>void
    addEventListener: (event:string,listener:(message:MessageEvent)=>void)=>void
    removeEventListener: (event:string,listener:(message:MessageEvent)=>void)=>void
  }}
}

export function UpdateIcon() {
  const {cosmoxVersion,chrome} = window as Window & Desktop
  const host = chrome?.webview
  const [busy,setBusy] = useState(false)
  const [available,setAvailable] = useState(false)
  useEffect(()=>{
    if (!host || !cosmoxVersion) return
    const done=(event:MessageEvent)=>{
      if(event.data==='update-finished') setBusy(false)
      if(event.data==='update-available') setAvailable(true)
      if(event.data==='update-current') setAvailable(false)
    }
    host.addEventListener('message',done)
    host.postMessage('update-status')
    return ()=>host.removeEventListener('message',done)
  },[host,cosmoxVersion])
  if (!host || !cosmoxVersion) return null
  const label=busy?'Checking for updates...':available?'Update available':'Check for updates'
  return <button type="button" disabled={busy} aria-label={label} title={label+' (v'+cosmoxVersion+')'}
    className="relative grid size-6 shrink-0 cursor-pointer place-items-center rounded-full text-stone-500 hover:bg-stone-200 hover:text-black focus-visible:outline-2"
    onClick={()=>{setBusy(true);host.postMessage('check-updates')}}>
    <RefreshCw size={13} aria-hidden className={busy?'motion-safe:animate-spin':''}/>
    {available && <i aria-hidden className="absolute right-0 top-0 size-1.5 rounded-full bg-emerald-600"/>}
  </button>
}
