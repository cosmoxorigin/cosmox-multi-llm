import { apiFetch } from './api'

export type Model = {platform:string;modelId:string;displayName:string;intelligenceRank:number;speedRank:number;enabled:boolean;fallbackEnabled:boolean;keyCount:number}
export type Usage = {platform:string;model:string;input:number;output:number;attempts:number;completed:number;latency:number|null}
type Meter = {used:number;limit:number|null}
export type Key = {id:number;platform:string;label:string;enabled:boolean;status:string;models:{model:string;wait:number;rpm:Meter;rpd:Meter;tpm:Meter;tpd:Meter}[]}
export type Stats = {usage:Usage[];quota:Key[]}
export type Source = {title:string;url:string;snippet:string}
export const routeId = (m:Model)=>m.platform+'::'+m.modelId
export const post = <T,>(path:string,body:object)=>apiFetch<T>('/api/studio/'+path,{method:'POST',body:JSON.stringify(body)})
export const message = (e:unknown)=>e instanceof Error ? e.message : 'Request failed'
export const memoryKey='cosmox-preferences'
export function preferences() {
  try { return localStorage.getItem(memoryKey) || '' } catch { return '' }
}
export function bestModel(text:string,models:Model[]) {
  const task=/code|python|sql|debug|function|typescript|javascript|react\b/i.test(text)?'Coding':
    /math|proof|reason|analy[sz]|solve|calculate/i.test(text)?'Reasoning':
    /draft|rewrite|write|email|story|translate/i.test(text)?'Writing':'General'
  const score=(m:Model)=>{
    const id=m.modelId.toLowerCase()
    const fit=task==='Coding'?/coder|code|devstral/.test(id):task==='Reasoning'?/think|reason|r1|oss/.test(id):
      task==='Writing'?/instruct|gemma|command/.test(id):false
    return (fit?-1000:0)+m.intelligenceRank+(task==='General'?m.speedRank:0)
  }
  return {task,model:[...models].sort((a,b)=>score(a)-score(b))[0]}
}
export type Reply = {choices?:{message:{content:string};finish_reason?:string}[];usage?:{total_tokens:number}}
export async function gateway(model:string,prompt:string) {
  const {apiKey}=await apiFetch<{apiKey:string}>('/api/settings/api-key')
  return apiFetch<Reply>('/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+apiKey},
    body:JSON.stringify({model,messages:[{role:'user',content:prompt}],max_tokens:2048})})
}
