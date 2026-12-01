import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, Copy, Check, Download } from 'lucide-react'
import type { ChatMessage } from '@/lib/chat-utils'
import { getGatewayBaseUrl } from '@/lib/platforms'

interface ViewCodeModalProps {
  isOpen: boolean
  onClose: () => void
  selectedModel: string
  messages: ChatMessage[]
  systemPrompt: string
  temperature: number
  maxTokens: number
  topP: number
  apiKey: string
}

export function ViewCodeModal({
  isOpen,
  onClose,
  selectedModel,
  messages,
  systemPrompt,
  temperature,
  maxTokens,
  topP,
  apiKey,
}: ViewCodeModalProps) {
  const [activeTab, setActiveTab] = useState<'curl' | 'node' | 'python'>('curl')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const baseUrl = getGatewayBaseUrl()

  const fullMessages: Array<{ role: string; content: ChatMessage['content'] }> = []
  if (systemPrompt.trim()) {
    fullMessages.push({ role: 'system', content: systemPrompt })
  }

  messages.forEach((m) => {
    fullMessages.push({ role: m.role, content: m.content })
  })

  if (fullMessages.length === 0) {
    fullMessages.push({ role: 'user', content: 'Hello!' })
  }

  const modelVal = selectedModel === 'auto' ? 'auto' : selectedModel
  const maskedKey = apiKey || 'cosmox-your-api-key'

  const curlCode = `curl -X POST "${baseUrl}/chat/completions" \\
  -H "Authorization: Bearer ${maskedKey}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${modelVal}",
    "temperature": ${temperature},
    "max_tokens": ${maxTokens},
    "top_p": ${topP},
    "messages": ${JSON.stringify(fullMessages, null, 4).replace(/\n/g, '\n    ')}
  }'`

  const nodeCode = `import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: "${maskedKey}",
  baseURL: "${baseUrl}",
});

const response = await openai.chat.completions.create({
  model: "${modelVal}",
  temperature: ${temperature},
  max_tokens: ${maxTokens},
  top_p: ${topP},
  messages: ${JSON.stringify(fullMessages, null, 2).replace(/\n/g, '\n  ')},
});

console.log(response.choices[0].message.content);`

  const pythonCode = `from openai import OpenAI

client = OpenAI(
    api_key="${maskedKey}",
    base_url="${baseUrl}"
)

response = client.chat.completions.create(
    model="${modelVal}",
    temperature=${temperature},
    max_tokens=${maxTokens},
    top_p=${topP},
    messages=${JSON.stringify(fullMessages, null, 4).replace(/\n/g, '\n    ')}
)

print(response.choices[0].message.content)`

  const activeCode =
    activeTab === 'curl' ? curlCode : activeTab === 'node' ? nodeCode : pythonCode

  function copyCode() {
    navigator.clipboard.writeText(activeCode)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  function downloadCode() {
    const mimeMap = {
      curl: { type: 'application/x-sh', name: 'request.sh' },
      node: { type: 'application/javascript', name: 'request.js' },
      python: { type: 'text/x-python', name: 'request.py' },
    }
    const meta = mimeMap[activeTab]
    const blob = new Blob([activeCode], { type: meta.type })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = meta.name
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const modal = (
    <div className="fixed inset-0 bg-slate-900/35 backdrop-blur-xs flex items-center justify-center z-50 p-3 sm:p-4">
      <div className="absolute inset-0" onClick={onClose} />

      <div className="relative w-full max-w-2xl bg-white border border-indigo-500/15 rounded-2xl shadow-2xl p-4 sm:p-6 z-10 flex flex-col max-h-[90dvh] animate-slide-up">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-indigo-500/10 mb-4">
          <div className="flex flex-col min-w-0">
            <h3 className="text-sm font-bold text-slate-800">Integration Code Snippets</h3>
            <p className="text-[11px] text-slate-500 font-medium mt-0.5">
              Copy and paste this structured request block to integrate Cosmox into your application.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-all cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Tab switchers */}
        <div className="flex items-center justify-between gap-3 mb-4 flex-wrap select-none">
          <div className="flex gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs items-center">
            {(['curl', 'node', 'python'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all uppercase select-none cursor-pointer ${
                  activeTab === tab
                    ? 'bg-indigo-50 text-indigo-700 border border-indigo-500/15'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab === 'curl' ? 'cURL' : tab === 'node' ? 'NodeJS' : 'Python'}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <button
              onClick={copyCode}
              className="flex items-center gap-1.5 px-3 py-2 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100/70 text-indigo-700 rounded-xl text-xs font-bold active:scale-95 transition-all cursor-pointer"
            >
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              onClick={downloadCode}
              className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold active:scale-95 transition-all shadow-xs cursor-pointer"
              title="Download Script File"
            >
              <Download className="size-3.5" />
              <span>Download</span>
            </button>
          </div>
        </div>

        {/* Snippet Code block */}
        <div className="flex-1 overflow-y-auto rounded-xl bg-slate-950 p-4 border border-slate-800 shadow-inner font-mono text-[11px] leading-relaxed text-indigo-200 select-text overflow-x-auto min-h-0 custom-scrollbar">
          <pre className="whitespace-pre">{activeCode}</pre>
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal
}
