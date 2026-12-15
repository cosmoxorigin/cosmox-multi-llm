import { preferences } from '@/lib/studio'
import { Link } from 'react-router-dom'
import { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/lib/api'
import { getPlatformMeta, getGatewayBaseUrl } from '@/lib/platforms'
import { ModelSelector, type ChatModel } from '@/components/features/playground/model-selector'
import { ChatBubble } from '@/components/features/playground/chat-bubble'
import { ChatInput, type AttachedDocument } from '@/components/features/playground/chat-input'
import { ParamsPanel } from '@/components/features/playground/params-panel'
import { ViewCodeModal } from '@/components/features/playground/view-code-modal'
import { useChatHistory } from '@/lib/chat-history-context'
import type { ChatMessage, ChatMessageContent } from '@/lib/chat-utils'
import type { CustomProvider } from '../../../shared/types'
import { Mail, Lightbulb, CalendarDays, Braces, ArrowUpRight, Code2, SlidersHorizontal, PanelLeft, KeyRound, ChevronDown, Copy, Check, X } from 'lucide-react'

interface ChatRequestPayload {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: ChatMessageContent }>
  temperature: number
  max_tokens: number
  top_p: number
  stream?: boolean
  model?: string
}

interface ChatCompletionResponse {
  choices?: Array<{ message?: { content?: string } }>
  _routed_via?: { platform?: string; model?: string }
  error?: { message?: string }
}

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

export default function PlaygroundPage() {
  const {
    activeThreadId,
    activeThread,
    sidebarCollapsed,
    toggleSidebar,
    newChat,
    createThread,
    updateThread,
  } = useChatHistory()

  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [attachment, setAttachment] = useState<string | null>(null)
  const [attachedDoc, setAttachedDoc] = useState<AttachedDocument | null>(null)
  const [loading, setLoading] = useState(false)
  const abortControllerRef = useRef<AbortController | null>(null)
  const [selectedModel, setSelectedModel] = useState<string>(() => {
    const provider = new URLSearchParams(window.location.search).get('provider')
    return provider && getPlatformMeta(provider).value === provider ? provider + '::' + (new URLSearchParams(window.location.search).get('model') || 'auto') : 'auto'
  })

  // Developer Parameters States
  const [systemPrompt, setSystemPrompt] = useState('')
  const [temperature, setTemperature] = useState(0.7)
  const [maxTokens, setMaxTokens] = useState(4096)
  const [topP, setTopP] = useState(1.0)

  // Separate inline desktop toggle (xl+) from slide-over drawer (< xl) so resizing never triggers a modal popup
  const [showDesktopParams, setShowDesktopParams] = useState(false)
  const [showDrawerParams, setShowDrawerParams] = useState(false)
  const [isXlViewport, setIsXlViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : true
  )
  const [showCode, setShowCode] = useState(false)

  const messagesEndRef = useRef<HTMLDivElement>(null)

  const queryClient = useQueryClient()
  const health = useQuery<{ platforms: { platform: string; totalKeys: number }[]; keys: {platform: string; status: string; enabled: boolean}[] }>({
    queryKey: ['health-topbar'],
    queryFn: () => apiFetch('/api/health'),
    retry: 1,
  })
  const customProvidersQuery = useQuery<CustomProvider[]>({
    queryKey: ['custom-providers'],
    queryFn: () => apiFetch('/api/custom-providers'),
    refetchInterval: 30000,
    retry: 1,
  })
  const enabledCustom = (customProvidersQuery.data ?? []).filter(c => c.enabled)
  const hasProvider = Boolean(health.data?.platforms.some(p => p.totalKeys > 0) || enabledCustom.length > 0)

  const { data: keyData } = useQuery<{ apiKey: string }>({
    queryKey: ['unified-key'],
    queryFn: () => apiFetch('/api/settings/api-key'),
  })

  const catalog = useQuery<ChatModel[]>({
    queryKey: ['chat-models'],
    queryFn: () => apiFetch('/api/models'),
    refetchInterval: 20000,
    retry: 1,
  })
  const customKinds = Array.from(new Set(enabledCustom.map(c => c.kind)))
  const providers = [...(health.data?.platforms.map(p => p.platform) ?? []), ...customKinds]
  const usable = new Set(health.data?.keys?.filter(k => k.enabled && k.status !== 'invalid').map(k => k.platform))
  const cloudModels = (catalog.data ?? []).filter(m =>
    m.enabled && m.fallbackEnabled && m.keyCount > 0 && usable.has(m.platform))
  const customModels: ChatModel[] = enabledCustom.map(c => ({
    id: -c.id,
    modelId: c.modelId,
    displayName: `${c.name} (${c.modelId})`,
    platform: c.kind,
    enabled: true,
    fallbackEnabled: true,
    verified: true,
    keyCount: 1,
  }))
  const availableModels = [...cloudModels, ...customModels]
  const [connectionOpen,setConnectionOpen]=useState(false)
  const [copied,setCopied]=useState(false)
  const connection=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(!connectionOpen)return
    const outside=(e:Event)=>{if(!connection.current?.contains(e.target as Node))setConnectionOpen(false)}
    const escape=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){
        setConnectionOpen(false)
        connection.current?.querySelector('button')?.focus()
      }
    }
    document.addEventListener('pointerdown',outside)
    document.addEventListener('focusin',outside)
    document.addEventListener('keydown',escape)
    return ()=>{
      document.removeEventListener('pointerdown',outside)
      document.removeEventListener('focusin',outside)
      document.removeEventListener('keydown',escape)
    }
  },[connectionOpen])
  const [chatKey,setChatKey]=useState('auto')
  const [autoTest,setAutoTest]=useState(true)
  const [probe,setProbe]=useState<{route:string;key:string;id:number;attempt:number}|null>(null)
  const [result,setResult]=useState('')
  const chatKeys=useQuery<{id:number;platform:string;maskedKey:string;preferred:boolean;enabled:boolean;status:string;label:string}[]>({
    queryKey:['keys'],queryFn:()=>apiFetch('/api/keys'),refetchInterval:30000,
  })
  const [provider, model] = selectedModel.split('::')

  const options=(chatKeys.data??[]).filter(k=>k.platform===provider&&k.enabled&&k.status!=='invalid')
    .sort((a,b)=>Number(!!b.preferred)-Number(!!a.preferred)||a.id-b.id)
  function chooseRoute(route:string,key:string,test=autoTest){
    setSelectedModel(route)
    setChatKey(key)
    const m=availableModels.find(m=>m.platform+'::'+m.modelId===route)
    const probeable = Boolean(test && m && m.id > 0)
    setResult(probeable?'Testing…':'')
    setProbe(probeable && m?{route,key,id:m.id,attempt:Date.now()}:null)
  }
  useEffect(()=>{
    if(!probe)return
    let active=true
    const timer=setTimeout(async()=>{
      try{
        const data=await apiFetch<{status:string;keyId?:number}>('/api/keys/'+probe.key+'/models/'+probe.id+'/check',{
          method:'POST',body:JSON.stringify({allowQuota:true}),
        })
        if(active)setResult(data.status+(data.keyId?' · Key #'+data.keyId:''))
        for(const name of ['checks','studio','chat-models','token-usage'])void queryClient.invalidateQueries({queryKey:[name]})
      }catch(error){if(active)setResult((error as Error).message)}
    },550)
    return ()=>{active=false;clearTimeout(timer)}
  },[probe,queryClient])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    if (activeThread) {
      setMessages(activeThread.messages || [])
      setSystemPrompt(activeThread.systemPrompt ?? '')
      setTemperature(activeThread.temperature ?? 0.7)
      setMaxTokens(activeThread.maxTokens ?? 4096)
      setTopP(activeThread.topP ?? 1.0)
    } else {
      setMessages([])
      setSystemPrompt('')
      setTemperature(0.7)
      setMaxTokens(4096)
      setTopP(1.0)
    }
  }, [activeThreadId, activeThread])

  // Track xl viewport breakpoint cleanly for accurate aria-expanded reporting
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1280px)')
    const onChange = (e: MediaQueryListEvent) => setIsXlViewport(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // Escape closes slide-over Params drawer
  useEffect(() => {
    if (!showDrawerParams) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowDrawerParams(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [showDrawerParams])

  const handleParamsToggle = () => {
    if (typeof window !== 'undefined' && window.innerWidth >= 1280) {
      setShowDesktopParams((prev) => !prev)
    } else {
      setShowDrawerParams((prev) => !prev)
    }
  }

  const handleStop = () => {
    abortControllerRef.current?.abort()
  }

  const dispatchCompletion = async (
    historyMsgs: ChatMessage[],
    persistNewTitle?: string
  ) => {
    const controller = new AbortController()
    abortControllerRef.current = controller

    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (chatKey !== 'auto' && provider !== 'local' && provider !== 'custom') headers['X-Cosmox-Key-Id'] = chatKey
    if (keyData?.apiKey) headers['Authorization'] = `Bearer ${keyData.apiKey}`

    const requestMessages: ChatRequestPayload['messages'] = []
    const memory = preferences()
    if (memory) requestMessages.push({ role: 'system', content: memory })
    if (systemPrompt.trim()) {
      requestMessages.push({ role: 'system', content: systemPrompt })
    }
    for (const m of historyMsgs) {
      if (m.meta?.isError) continue
      if (m.role === 'assistant' && typeof m.content === 'string' && m.content.startsWith('Error: ')) continue
      const prev = requestMessages[requestMessages.length - 1]
      if (prev && prev.role === m.role && typeof prev.content === 'string' && typeof m.content === 'string') {
        prev.content = `${prev.content}\n\n${m.content}`
      } else {
        requestMessages.push({ role: m.role, content: m.content })
      }
    }

    const body: ChatRequestPayload = {
      messages: requestMessages,
      temperature,
      max_tokens: maxTokens,
      top_p: topP,
      stream: true,
    }
    if (selectedModel !== 'auto') body.model = selectedModel

    const base = import.meta.env.BASE_URL.replace(/\/$/, '')
    const start = Date.now()
    let streamedText = ''
    let activeMeta: ChatMessage['meta'] = {}

    try {
      const res = await fetch(`${base}/v1/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      })

      const latency = Date.now() - start
      const routedVia = res.headers.get('X-Routed-Via')
      const fallbackAttempts = res.headers.get('X-Fallback-Attempts')
      const requestId = res.headers.get('X-Request-Id') ?? undefined
      const cached = res.headers.get('X-Cache') === 'HIT'

      activeMeta = {
        platform: routedVia ? routedVia.split('/')[0] : undefined,
        model: routedVia ? routedVia.split('/').slice(1).join('/') : undefined,
        latency,
        fallbackAttempts: fallbackAttempts ? parseInt(fallbackAttempts, 10) : undefined,
        requestId,
        cached,
      }

      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({
          error: { message: `HTTP ${res.status}` },
        }))) as ChatCompletionResponse
        const assistantErrorMsg: ChatMessage = {
          role: 'assistant',
          content: `Error: ${errBody.error?.message ?? 'Unknown error'}`,
          meta: { requestId, isError: true },
        }
        const finalMsgs = [...historyMsgs, assistantErrorMsg]
        setMessages(finalMsgs)
        if (activeThreadId) {
          updateThread(activeThreadId, finalMsgs, systemPrompt, temperature, maxTokens, topP)
        }
        return
      }

      const contentType = res.headers.get('content-type') ?? ''
      if (contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let thinkingText = ''
        let lastFinishReason: string | undefined

        const handleSseLine = (rawLine: string) => {
          const line = rawLine.trim()
          if (!line.startsWith('data: ')) return
          const payload = line.slice(6).trim()
          if (!payload || payload === '[DONE]') return
          try {
            const parsed = JSON.parse(payload) as {
              choices?: Array<{
                delta?: { content?: string; reasoning_content?: string; reasoning?: string }
                finish_reason?: string | null
              }>
              error?: { message?: string }
            }
            if (parsed.error?.message) {
              streamedText += `\n\n[Stream error: ${parsed.error.message}]`
            }
            const choice = parsed.choices?.[0]
            if (choice?.finish_reason) lastFinishReason = choice.finish_reason
            const delta = choice?.delta?.content
            const reasoning = choice?.delta?.reasoning_content ?? choice?.delta?.reasoning
            if (reasoning) {
              thinkingText += reasoning
              if (!streamedText) {
                const liveMeta = { ...activeMeta, latency: Date.now() - start }
                setMessages([...historyMsgs, { role: 'assistant', content: `_Thinking…_\n\n${thinkingText.slice(-400)}`, meta: liveMeta }])
              }
            }
            if (delta) {
              streamedText += delta
              const liveMeta = { ...activeMeta, latency: Date.now() - start }
              setMessages([...historyMsgs, { role: 'assistant', content: streamedText, meta: liveMeta }])
            }
          } catch {
            // Ignore malformed partial SSE frame
          }
        }

        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop() ?? ''
          for (const rawLine of lines) handleSseLine(rawLine)
        }
        if (buffer.trim()) handleSseLine(buffer)

        const finalMeta = { ...activeMeta, latency: Date.now() - start, finishReason: lastFinishReason }
        const assistantMsg: ChatMessage = {
          role: 'assistant',
          content: streamedText || thinkingText || '(empty response)',
          meta: finalMeta,
        }
        const finalMessages = [...historyMsgs, assistantMsg]
        setMessages(finalMessages)
        if (!activeThreadId && persistNewTitle) {
          createThread(persistNewTitle, finalMessages, systemPrompt, temperature, maxTokens, topP)
        } else if (activeThreadId) {
          updateThread(activeThreadId, finalMessages, systemPrompt, temperature, maxTokens, topP)
        }
        return
      }

      const data = (await res.json()) as ChatCompletionResponse
      const content = data.choices?.[0]?.message?.content ?? JSON.stringify(data, null, 2)
      const via =
        data._routed_via ??
        (routedVia
          ? {
              platform: routedVia.split('/')[0],
              model: routedVia.split('/').slice(1).join('/'),
            }
          : undefined)

      const assistantMsg: ChatMessage = {
        role: 'assistant',
        content,
        meta: {
          platform: via?.platform,
          model: via?.model,
          latency: Date.now() - start,
          fallbackAttempts: fallbackAttempts ? parseInt(fallbackAttempts, 10) : undefined,
          requestId,
          cached,
        },
      }

      const finalMessages = [...historyMsgs, assistantMsg]
      setMessages(finalMessages)

      if (!activeThreadId && persistNewTitle) {
        createThread(persistNewTitle, finalMessages, systemPrompt, temperature, maxTokens, topP)
      } else if (activeThreadId) {
        updateThread(activeThreadId, finalMessages, systemPrompt, temperature, maxTokens, topP)
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (streamedText.trim()) {
          const stoppedMsgs = [
            ...historyMsgs,
            {
              role: 'assistant' as const,
              content: streamedText + '\n\n_[Stopped]_',
              meta: { ...activeMeta, latency: Date.now() - start },
            },
          ]
          setMessages(stoppedMsgs)
          if (!activeThreadId && persistNewTitle) {
            createThread(persistNewTitle, stoppedMsgs, systemPrompt, temperature, maxTokens, topP)
          } else if (activeThreadId) {
            updateThread(activeThreadId, stoppedMsgs, systemPrompt, temperature, maxTokens, topP)
          }
        } else {
          setMessages(historyMsgs)
        }
        return
      }
      throw err
    } finally {
      abortControllerRef.current = null
    }
  }

  const handleSend = async () => {
    const rawText = input.trim()
    if ((!rawText && !attachment && !attachedDoc) || loading) return

    const docPrefix = attachedDoc
      ? `[Document: ${attachedDoc.name}]\n\`\`\`\n${attachedDoc.text.slice(0, 48000)}\n\`\`\``
      : ''
    const text = docPrefix
      ? (rawText ? `${docPrefix}\n\n${rawText}` : `${docPrefix}\n\nSummarize the attached document.`)
      : rawText

    const userContent: ChatMessageContent = attachment
      ? [
          { type: 'text', text },
          { type: 'image_url', image_url: { url: attachment } },
        ]
      : text

    const userMsg: ChatMessage = { role: 'user', content: userContent }
    const newMessages = [...messages, userMsg]
    setMessages(newMessages)
    setInput('')
    setAttachment(null)
    setAttachedDoc(null)
    setLoading(true)

    try {
      const labelSource = rawText || attachedDoc?.name || 'Image query'
      const firstLine = labelSource.slice(0, 24)
      const title = firstLine + (labelSource.length > 24 ? '…' : '')
      await dispatchCompletion(newMessages, title)
    } catch (err: unknown) {
      setMessages([
        ...newMessages,
        {
          role: 'assistant',
          content: `Error: ${getErrorMessage(err)}`,
          meta: { isError: true },
        },
      ])
    } finally {
      void queryClient.invalidateQueries({ queryKey: ['token-usage'] })
      setLoading(false)
    }
  }

  const handleContinue = async () => {
    if (loading || messages.length === 0) return
    const continueUserMsg: ChatMessage = { role: 'user', content: 'Continue exactly where you left off without repeating previous text.' }
    const newMessages = [...messages, continueUserMsg]
    setMessages(newMessages)
    setLoading(true)
    try {
      await dispatchCompletion(newMessages)
    } catch (err: unknown) {
      setMessages([
        ...newMessages,
        {
          role: 'assistant',
          content: `Error: ${getErrorMessage(err)}`,
          meta: { isError: true },
        },
      ])
    } finally {
      void queryClient.invalidateQueries({ queryKey: ['token-usage'] })
      setLoading(false)
    }
  }

  const handleRegenerate = async (index: number) => {
    if (loading) return

    const newMessages = messages.slice(0, index)
    if (newMessages.length === 0) return

    const lastUserMsg = newMessages[newMessages.length - 1]
    if (lastUserMsg.role !== 'user') return

    setMessages(newMessages)
    setLoading(true)

    try {
      await dispatchCompletion(newMessages)
    } catch (err: unknown) {
      setMessages([
        ...newMessages,
        {
          role: 'assistant',
          content: `Error: ${getErrorMessage(err)}`,
          meta: { isError: true },
        },
      ])
    } finally {
      void queryClient.invalidateQueries({ queryKey: ['token-usage'] })
      setLoading(false)
    }
  }

  const activeModelLabel = selectedModel === 'auto' ? 'Auto · all providers'
    : getPlatformMeta(provider).label + ' · ' + (model === 'auto' ? 'Auto'
      : availableModels.find(m => m.platform === provider && m.modelId === model)?.displayName ?? model)

  const paramsDrawerOverlay =
    showDrawerParams && typeof document !== 'undefined'
      ? createPortal(
          <div className="fixed inset-0 z-50 xl:hidden flex justify-end">
            <div
              className="absolute inset-0 bg-slate-900/35 backdrop-blur-xs"
              onClick={() => setShowDrawerParams(false)}
            />
            <aside className="relative w-[88vw] max-w-[340px] h-full bg-white border-l border-indigo-500/15 shadow-2xl p-4 sm:p-5 overflow-y-auto custom-scrollbar z-10 animate-slide-left flex flex-col">
              <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-slate-100">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Parameters
                </span>
                <button
                  onClick={() => setShowDrawerParams(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 cursor-pointer"
                  aria-label="Close Parameters"
                >
                  <X className="size-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0">
                <ParamsPanel
                  systemPrompt={systemPrompt}
                  setSystemPrompt={setSystemPrompt}
                  temperature={temperature}
                  setTemperature={setTemperature}
                  maxTokens={maxTokens}
                  setMaxTokens={setMaxTokens}
                  topP={topP}
                  setTopP={setTopP}
                />
              </div>
            </aside>
          </div>,
          document.body
        )
      : null

  return (
    <div className="flex flex-col flex-1 min-h-0 relative select-none">
      {/* Compact single-row Workspace Bar */}
      <div className="chat-tools flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-indigo-500/10 shrink-0">
        <h1 className="sr-only">Chat</h1>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap w-full">
          <div className="route-container flex-1 min-w-0">
            <ModelSelector
              value={selectedModel}
              onChange={route=>chooseRoute(route,route.split('::')[0]===provider?chatKey:'auto')}
              keyControl={<div className="connection-control" ref={connection}>
                <button type="button" className="connection-trigger" aria-expanded={connectionOpen} aria-label="API key and connection"
                  title={(result||'API key and connection')+(autoTest?' · Auto-test uses quota and may cost credits':'')}
                  onClick={()=>setConnectionOpen(!connectionOpen)}>
                  <KeyRound size={16}/>
                  <span>{chatKey==='auto'?'Auto key':'Key #'+chatKey}</span>
                  {result&&<i aria-hidden data-state={result.startsWith('Verified')?'ok':result==='Testing…'?'busy':'warn'}/>}
                  <ChevronDown size={14}/>
                </button>
                {connectionOpen&&<section className="connection-pop" aria-label="Connection options">
                  <div className="connection-head"><strong>Connection</strong><Link to="/keys">Manage keys</Link></div>
                  {provider==='auto'?<p>Select a provider to choose a key.</p>:(provider==='local'||provider==='custom')?<p>Uses the endpoint configured in Gateway settings.</p>:<label>API key
                <select aria-label="Chat API key" value={chatKey} disabled={loading} onChange={e=>chooseRoute(selectedModel,e.target.value)}>
                  <option value="auto">Auto · failover</option>
                  {chatKey!=='auto'&&!options.some(k=>String(k.id)===chatKey)&&<option disabled value={chatKey}>Unavailable</option>}
                  {options.map((k,i)=><option key={k.id} value={k.id}>{i?'Backup '+i:'Primary'} · {k.label||k.maskedKey} #{k.id}</option>)}
                </select>
              </label>}
                  {provider!=='auto'&&<p>{chatKey==='auto'?'Automatically switches keys when a limit is reached.':'Only this key will be used for this chat request.'}</p>}
                  <label className="probe-switch">Auto-test models<input type="checkbox" checked={autoTest} onChange={e=>{setAutoTest(e.target.checked);chooseRoute(selectedModel,chatKey,e.target.checked)}}/></label>
                  <p>Changing a model or key runs a short test when enabled. Tests use quota and may cost credits.</p>
                  {model&&model!=='auto'&&<div className="connection-test">
                    <span>{result||'Not tested'}</span>
                    <button type="button" disabled={result==='Testing…'||loading} onClick={()=>chooseRoute(selectedModel,chatKey,true)}>Test now</button>
                  </div>}
                  <button type="button" className="endpoint-copy" aria-label="Copy Gateway Endpoint URL" onClick={async()=>{
                    await navigator.clipboard.writeText(getGatewayBaseUrl())
                    setCopied(true);setTimeout(()=>setCopied(false),1800)
                  }}><span>{copied?'Copied':getGatewayBaseUrl()}</span>{copied?<Check size={15}/>:<Copy size={15}/>}</button>
                </section>}
              </div>}
              availableModels={availableModels}
              providers={providers}
              loading={loading || catalog.isPending || health.isPending}
            />
            <span className="sr-only" role="status">{result}</span>
          </div>

          <div className="chat-actions">
            <button onClick={toggleSidebar} className="hidden lg:flex"
              title={sidebarCollapsed?'Show chat history':'Hide chat history'} aria-label="Toggle chat history">
              <PanelLeft size={18}/>
            </button>

            <button
              onClick={() => setShowCode(true)}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 hover:border-slate-300 rounded-xl text-xs font-bold transition-all active:scale-95 shadow-xs cursor-pointer h-[36px]"
              aria-label="View code" title="View integration code"
            >
              <Code2 className="size-3.5 shrink-0" />
              <span className="hidden sm:inline">View Code</span>
            </button>

            <button
              onClick={handleParamsToggle}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 border rounded-xl text-xs font-bold transition-all active:scale-95 shadow-xs cursor-pointer h-[36px] ${
                showDrawerParams
                  ? 'bg-indigo-50 text-indigo-700 border-indigo-500/20'
                  : showDesktopParams
                  ? 'xl:bg-indigo-50 xl:text-indigo-700 xl:border-indigo-500/20 bg-white text-slate-600 border-slate-200'
                  : 'bg-white text-slate-600 hover:text-slate-900 border-slate-200'
              }`}
              aria-label="Chat settings" title="Chat settings"
              aria-expanded={isXlViewport ? showDesktopParams : showDrawerParams}
            >
              <SlidersHorizontal className="size-3.5 shrink-0" />
              <span>Settings</span>
            </button>
          </div>
        </div>
      </div>

      {catalog.isError && <p role="alert">Could not load models. <button onClick={() => catalog.refetch()}>Retry</button></p>}
      {/* Main 2-column workspace panel filling exact remaining flex height */}
      <div className="flex-1 flex gap-4 min-h-0 items-stretch relative overflow-hidden">
        {/* Chat Window */}
        <div className="conversation flex-1 min-w-0 flex flex-col rounded-2xl border border-indigo-500/10 bg-white shadow-[0_8px_30px_rgba(99,102,241,0.02)] overflow-hidden min-h-0 relative">
          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-5 space-y-3 custom-scrollbar">
            {messages.length === 0 ? (
              <div className="welcome flex flex-col items-center justify-center min-h-full text-center p-2 sm:p-4 select-none max-w-xl mx-auto">
                <img className="orbit" src={import.meta.env.BASE_URL + "orbit.svg"} width="34" alt="" />
                <h3 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
                  {hasProvider === false ? 'Let’s get started.' : 'How can I help?'}
                </h3>
                <div className="mt-2 text-sm leading-relaxed text-slate-600" role="status">
                  {health.isPending ? 'Checking providers…' : health.isError ? (
                    <>Couldn’t check providers. <button className="underline text-indigo-700" onClick={() => health.refetch()}>Try again</button></>
                  ) : hasProvider ? (
                    <>Using <strong className="text-indigo-700">{activeModelLabel}</strong></>
                  ) : (
                    <>
                      <p>Connect a provider to start your first chat.</p>
                      <Link className="mt-4 inline-flex items-center rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-5 py-3" to="/keys">Add API key <ArrowUpRight size={17} /></Link>
                    </>
                  )}
                </div>

                <div className="starters grid grid-cols-2 gap-2 w-full mt-4 text-left">
                  {[
                    { icon: Mail, label: 'Write an email', prompt: 'Draft a friendly follow-up after a meeting.' },
                    { icon: Lightbulb, label: 'Learn something', prompt: 'Explain AI models with a simple example.' },
                    { icon: CalendarDays, label: 'Plan my day', prompt: 'Help me prioritize my tasks for today.' },
                    { icon: Braces, label: 'Write code', prompt: 'Build a simple timer in Python.' },
                  ].map((chip) => (
                    <button
                      key={chip.label}
                      onClick={() => { setInput(chip.prompt); document.querySelector<HTMLTextAreaElement>('.composer textarea')?.focus() }}
                      className="p-3.5 rounded-xl border border-slate-200/90 bg-slate-50/60 hover:bg-white hover:border-indigo-300 hover:shadow-xs transition-all text-left cursor-pointer group"
                    >
                      <chip.icon size={19} aria-hidden />
                      <span className="block text-sm font-semibold text-slate-800 group-hover:text-indigo-600 mb-0.5">
                        {chip.label}
                      </span>
                      <span className="hidden sm:block text-[13px] text-slate-600 leading-snug">
                        {chip.prompt}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg, i) => (
                  <ChatBubble
                    key={i}
                    role={msg.role}
                    content={msg.content}
                    meta={msg.meta}
                    onRegenerate={() => handleRegenerate(i)}
                    onContinue={i === messages.length - 1 ? handleContinue : undefined}
                  />
                ))}
                {loading && messages[messages.length - 1]?.role !== 'assistant' && (
                  <div className="flex justify-start mb-3 select-none">
                    <div className="bg-white border border-indigo-500/10 rounded-2xl px-4 py-3 shadow-[0_2px_8px_rgba(99,102,241,0.02)]">
                      <div className="flex gap-1.5 items-center">
                        <span className="size-1.5 rounded-full bg-indigo-500 animate-bounce" style={{ animationDelay: '0ms' }} />
                        <span className="size-1.5 rounded-full bg-indigo-500 animate-bounce" style={{ animationDelay: '150ms' }} />
                        <span className="size-1.5 rounded-full bg-indigo-500 animate-bounce" style={{ animationDelay: '300ms' }} />
                      </div>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </>
            )}
          </div>

          <ChatInput
            input={input}
            setInput={setInput}
            attachment={attachment}
            setAttachment={setAttachment}
            attachedDoc={attachedDoc}
            setAttachedDoc={setAttachedDoc}
            onSend={handleSend}
            onStop={handleStop}
            onClear={newChat}
            loading={loading}
            hasMessages={messages.length > 0}
          />
        </div>

        {/* Desktop Inline Parameters Panel (xl+ >= 1280px) */}
        {showDesktopParams && (
          <aside className="w-[268px] 2xl:w-[290px] bg-white border border-indigo-500/10 rounded-2xl shadow-[0_8px_30px_rgba(99,102,241,0.02)] p-3.5 shrink-0 hidden xl:flex flex-col overflow-y-auto max-h-full animate-slide-left custom-scrollbar">
            <ParamsPanel
              systemPrompt={systemPrompt}
              setSystemPrompt={setSystemPrompt}
              temperature={temperature}
              setTemperature={setTemperature}
              maxTokens={maxTokens}
              setMaxTokens={setMaxTokens}
              topP={topP}
              setTopP={setTopP}
            />
          </aside>
        )}
      </div>

      {paramsDrawerOverlay}

      <ViewCodeModal
        isOpen={showCode}
        onClose={() => setShowCode(false)}
        selectedModel={selectedModel}
        messages={messages}
        systemPrompt={systemPrompt}
        temperature={temperature}
        maxTokens={maxTokens}
        topP={topP}
        apiKey={keyData?.apiKey ?? ''}
      />
    </div>
  )
}
