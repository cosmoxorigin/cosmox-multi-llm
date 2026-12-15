import { useState } from 'react'
import {
  Download,
  Copy,
  Check,
  Share2,
  RotateCw,
  MoreHorizontal,
  BookOpen,
  Cpu,
  Zap,
  Activity,
  Server,
  User,
  Sparkles,
} from 'lucide-react'
import type { ChatMessageContent } from '@/lib/chat-utils'

interface ChatBubbleProps {
  role: 'user' | 'assistant' | 'system'
  content: ChatMessageContent
  meta?: {
    platform?: string
    model?: string
    latency?: number
    fallbackAttempts?: number
    requestId?: string
    cached?: boolean
    finishReason?: string
    isError?: boolean
  }
  onRegenerate?: () => void
  onContinue?: () => void
}

function CodeBlock({ code, lang, isUser }: { code: string; lang: string; isUser: boolean }) {
  const [copied, setCopied] = useState(false)

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      console.error('Failed to copy code:', err)
    }
  }

  return (
    <div
      className={`my-3 rounded-xl border overflow-hidden font-mono text-xs select-text shadow-xs max-w-full ${
        isUser
          ? 'border-white/15 bg-slate-950/40 text-white'
          : 'border-slate-200 bg-slate-950 text-slate-100'
      }`}
    >
      <div
        className={`px-3.5 py-2 border-b flex items-center justify-between text-[10px] font-bold uppercase tracking-wider select-none ${
          isUser
            ? 'bg-white/10 border-white/10 text-white/80'
            : 'bg-slate-900 border-slate-800 text-slate-400'
        }`}
      >
        <span>{lang || 'code'}</span>
        <button
          onClick={copyCode}
          className={`flex items-center gap-1 px-2 py-0.5 rounded transition-all cursor-pointer ${
            copied
              ? 'text-emerald-400 bg-emerald-500/10'
              : 'hover:text-white hover:bg-white/10 text-slate-400'
          }`}
          title="Copy code snippet"
        >
          {copied ? <Check className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3.5 sm:p-4 overflow-x-auto leading-relaxed whitespace-pre font-mono text-xs text-indigo-100/90 custom-scrollbar">
        <code>{code}</code>
      </pre>
    </div>
  )
}

function parseInlineStyles(text: string, isUser: boolean): React.ReactNode {
  if (!text) return ''

  const tokens: React.ReactNode[] = []
  const inlineRegex = /(\*\*|__)(.*?)\1|(\*|_)(.*?)\3|(`)(.*?)\5/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  let keyIdx = 0

  while ((match = inlineRegex.exec(text)) !== null) {
    const before = text.slice(lastIndex, match.index)
    if (before) {
      tokens.push(<span key={`text-${keyIdx++}`}>{before}</span>)
    }

    if (match[1]) {
      tokens.push(
        <strong key={`bold-${keyIdx++}`} className={isUser ? 'font-extrabold text-white' : 'font-extrabold text-slate-900'}>
          {match[2]}
        </strong>
      )
    } else if (match[3]) {
      tokens.push(<em key={`italic-${keyIdx++}`} className="italic">{match[4]}</em>)
    } else if (match[5]) {
      tokens.push(
        <code
          key={`code-${keyIdx++}`}
          className={
            isUser
              ? 'px-1.5 py-0.5 rounded bg-white/20 border border-white/15 text-white font-mono text-[11px] font-bold break-all'
              : 'px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-indigo-700 font-mono text-[11px] font-bold break-all'
          }
        >
          {match[6]}
        </code>
      )
    }

    lastIndex = inlineRegex.lastIndex
  }

  const after = text.slice(lastIndex)
  if (after) {
    tokens.push(<span key={`text-${keyIdx++}`}>{after}</span>)
  }

  return tokens.length > 0 ? <>{tokens}</> : text
}

function renderMarkdownText(text: string, isUser: boolean): React.ReactNode[] {
  const lines = text.split('\n')
  return lines.map((line, idx) => {
    const numberedListMatch = line.match(/^(\s*)(\d+)\.\s+(.*)$/)
    const bulletListMatch = line.match(/^(\s*)([-*+])\s+(.*)$/)

    if (numberedListMatch) {
      const indent = numberedListMatch[1].length
      const num = numberedListMatch[2]
      const content = numberedListMatch[3]
      return (
        <div key={idx} className="flex gap-2 text-sm leading-relaxed my-0.5" style={{ paddingLeft: `${Math.min(indent, 4) * 10}px` }}>
          <span className={isUser ? 'text-white/80 font-bold font-mono shrink-0' : 'text-indigo-500 font-bold font-mono shrink-0'}>{num}.</span>
          <span className="flex-1 min-w-0 break-words">{parseInlineStyles(content, isUser)}</span>
        </div>
      )
    }

    if (bulletListMatch) {
      const indent = bulletListMatch[1].length
      const content = bulletListMatch[3]
      return (
        <div key={idx} className="flex gap-2 text-sm leading-relaxed my-0.5" style={{ paddingLeft: `${Math.min(indent, 4) * 10}px` }}>
          <span className={isUser ? 'text-white/80 font-bold font-mono shrink-0' : 'text-indigo-500 font-bold font-mono shrink-0'}>•</span>
          <span className="flex-1 min-w-0 break-words">{parseInlineStyles(content, isUser)}</span>
        </div>
      )
    }

    return (
      <div key={idx} className="min-h-[1.25rem] text-sm leading-relaxed break-words">
        {parseInlineStyles(line, isUser)}
      </div>
    )
  })
}

function renderMarkdown(text: string, isUser: boolean): React.ReactNode {
  if (!text) return ''

  const parts: React.ReactNode[] = []
  const codeBlockRegex = /```(\w+)?\n([\s\S]*?)\n```/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = codeBlockRegex.exec(text)) !== null) {
    const textBefore = text.slice(lastIndex, match.index)
    if (textBefore) {
      parts.push(...renderMarkdownText(textBefore, isUser))
    }

    const lang = match[1] || ''
    const code = match[2]
    parts.push(<CodeBlock key={`code-${match.index}`} code={code} lang={lang} isUser={isUser} />)

    lastIndex = codeBlockRegex.lastIndex
  }

  const textAfter = text.slice(lastIndex)
  if (textAfter) {
    parts.push(...renderMarkdownText(textAfter, isUser))
  }

  return <div className="space-y-1 min-w-0">{parts}</div>
}

export function ChatBubble({ role, content, meta, onRegenerate, onContinue }: ChatBubbleProps) {
  const isUser = role === 'user'

  const [copied, setCopied] = useState(false)
  const [showSources, setShowSources] = useState(false)
  const [showMoreMenu, setShowMoreMenu] = useState(false)
  const [shared, setShared] = useState(false)

  const textContent = Array.isArray(content)
    ? content.find((b): b is { type: 'text'; text: string } => b.type === 'text')?.text ?? ''
    : content

  const imageContent = Array.isArray(content)
    ? content.find((b): b is { type: 'image_url'; image_url: { url: string } } => b.type === 'image_url')?.image_url?.url ?? null
    : null

  function handleDownload() {
    const codeBlockRegex = /```(\w+)?\n([\s\S]+?)\n```/
    const match = String(textContent).match(codeBlockRegex)

    let downloadContent = String(textContent)
    let filename = 'response.txt'
    let mimeType = 'text/plain'

    if (match) {
      const lang = match[1] ? match[1].toLowerCase() : ''
      const code = match[2]
      downloadContent = code

      const extMap: Record<string, { ext: string; mime: string }> = {
        html: { ext: 'html', mime: 'text/html' },
        javascript: { ext: 'js', mime: 'application/javascript' },
        js: { ext: 'js', mime: 'application/javascript' },
        typescript: { ext: 'ts', mime: 'application/javascript' },
        ts: { ext: 'ts', mime: 'application/javascript' },
        python: { ext: 'py', mime: 'text/x-python' },
        py: { ext: 'py', mime: 'text/x-python' },
        css: { ext: 'css', mime: 'text/css' },
        json: { ext: 'json', mime: 'application/json' },
        bash: { ext: 'sh', mime: 'application/x-sh' },
        sh: { ext: 'sh', mime: 'application/x-sh' },
        sql: { ext: 'sql', mime: 'text/x-sql' },
      }

      const metaDetails = extMap[lang] ?? { ext: 'txt', mime: 'text/plain' }
      filename = `code.${metaDetails.ext}`
      mimeType = metaDetails.mime
    }

    const blob = new Blob([downloadContent], { type: mimeType })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(String(textContent))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      console.error('Failed to copy text:', err)
    }
  }

  const handleShare = () => {
    try {
      const shareUrl = window.location.href
      navigator.clipboard.writeText(shareUrl)
      setShared(true)
      setTimeout(() => setShared(false), 2000)
    } catch (err) {
      console.error('Failed to generate share link:', err)
    }
  }

  return (
    <div className={`flex items-start gap-2.5 sm:gap-3 w-full mb-3 sm:mb-4 ${isUser ? 'justify-end' : 'justify-start'}`}>
      {/* Avatar for assistant (hidden on tiny screens for breathing room) */}
      {!isUser && (
        <div className="hidden sm:flex size-7 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-600 items-center justify-center text-white shrink-0 shadow-sm mt-0.5">
          <Sparkles className="size-3.5" />
        </div>
      )}

      <div
        className={`max-w-[92%] sm:max-w-[85%] lg:max-w-[80%] min-w-0 rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 text-sm leading-relaxed shadow-sm transition-all ${
          isUser
            ? 'bg-gradient-to-tr from-indigo-600 via-indigo-600 to-purple-600 text-white rounded-tr-xs shadow-indigo-500/10'
            : 'bg-white border border-indigo-500/10 text-slate-800 rounded-tl-xs shadow-[0_2px_12px_rgba(99,102,241,0.03)]'
        }`}
      >
        {/* Assistant quick status badge */}
        {!isUser && meta?.model && (
          <div className="flex items-center flex-wrap gap-1.5 sm:gap-2 mb-2 pb-2 border-b border-slate-100 text-[11px] select-none">
            <span className="font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-md font-mono truncate max-w-[180px] sm:max-w-none">
              {meta.model.split('/').pop()}
            </span>
            {meta.platform && (
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                via {meta.platform}
              </span>
            )}
            {meta.latency != null && (
              <span className="ml-auto text-[10px] font-mono text-slate-400 font-semibold tabular-nums">
                {meta.latency}ms
              </span>
            )}
          </div>
        )}

        {imageContent && (
          <div className="mb-3">
            <img
              src={imageContent}
              alt="Uploaded context"
              className="max-w-full rounded-xl border border-white/10 shadow-sm max-h-[260px] sm:max-h-[300px] object-contain"
            />
          </div>
        )}

        <div className="font-medium select-text min-w-0">{renderMarkdown(String(textContent), isUser)}</div>

        {/* Detailed Sources diagnostics block */}
        {showSources && (
          <div className="mt-3.5 p-3 sm:p-4 rounded-xl border border-indigo-500/10 bg-slate-50/80 text-xs space-y-3 select-none animate-fade-in">
            <div className="flex items-center justify-between gap-2 border-b border-indigo-500/5 pb-2 flex-wrap">
              <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                <BookOpen className="size-3.5 text-indigo-500" />
                Downstream Routing Trace
              </span>
              <span className="bg-emerald-50 border border-emerald-500/15 text-emerald-700 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider">
                Live Route
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="flex items-start gap-2 p-2 rounded-lg bg-white border border-slate-100">
                <Zap className="size-3.5 text-amber-500 mt-0.5 shrink-0" />
                <div className="flex flex-col min-w-0">
                  <span className="text-[9px] text-slate-400 font-bold uppercase">Provider Gate</span>
                  <span className="font-semibold text-slate-700 capitalize truncate">
                    {meta?.platform || 'Auto Fallback'}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2 p-2 rounded-lg bg-white border border-slate-100">
                <Cpu className="size-3.5 text-indigo-500 mt-0.5 shrink-0" />
                <div className="flex flex-col min-w-0">
                  <span className="text-[9px] text-slate-400 font-bold uppercase">Model Route</span>
                  <span className="font-semibold text-slate-700 truncate" title={meta?.model}>
                    {meta?.model?.split('/').pop() || 'Dynamic Model Selection'}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2 p-2 rounded-lg bg-white border border-slate-100">
                <Activity className="size-3.5 text-emerald-500 mt-0.5 shrink-0" />
                <div className="flex flex-col">
                  <span className="text-[9px] text-slate-400 font-bold uppercase">Roundtrip Latency</span>
                  <span className="font-semibold text-slate-700 font-mono">
                    {meta?.latency != null ? `${meta.latency} ms` : 'N/A'}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2 p-2 rounded-lg bg-white border border-slate-100">
                <Server className="size-3.5 text-purple-500 mt-0.5 shrink-0" />
                <div className="flex flex-col">
                  <span className="text-[9px] text-slate-400 font-bold uppercase">Failover Hops</span>
                  <span className="font-semibold text-slate-700">
                    {meta?.fallbackAttempts ?? 0} hop{(meta?.fallbackAttempts ?? 0) !== 1 ? 's' : ''}
                  </span>
                </div>
              </div>
            </div>

            <div className="text-[10px] text-slate-400 font-mono flex flex-wrap gap-2 justify-between pt-1 border-t border-indigo-500/5">
              <span>Token Estimate: ~{Math.round(textContent.length / 4)} tokens</span>
              <span className="text-indigo-600 font-semibold">
                {meta?.cached ? 'Cache: HIT' : 'Router: Authenticated'}
                {meta?.requestId ? ` · Trace: ${meta.requestId}` : ''}
              </span>
            </div>
          </div>
        )}

        {/* Action Bar for assistant responses */}
        {!isUser && (
          <div className="flex items-center gap-1 mt-3 flex-wrap border-t border-indigo-500/[0.06] pt-2 relative select-none">
            <button
              onClick={handleCopy}
              className="p-1.5 rounded-lg bg-slate-50 hover:bg-indigo-50 border border-slate-200/80 hover:border-indigo-500/20 text-slate-500 hover:text-indigo-600 transition-all cursor-pointer"
              title="Copy response to clipboard"
              aria-label="Copy response"
            >
              {copied ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
            </button>

            <button
              onClick={handleShare}
              className="p-1.5 rounded-lg bg-slate-50 hover:bg-indigo-50 border border-slate-200/80 hover:border-indigo-500/20 text-slate-500 hover:text-indigo-600 transition-all cursor-pointer relative"
              title="Copy share link"
              aria-label="Copy share link"
            >
              {shared ? <Check className="size-3.5 text-emerald-500" /> : <Share2 className="size-3.5" />}
            </button>

            {meta?.finishReason === 'length' && onContinue && (
              <button
                type="button"
                onClick={onContinue}
                className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300/60 text-amber-800 text-[11px] font-bold transition-all cursor-pointer"
                title="Output hit max_tokens limit; click to continue generating"
              >
                Continue reply
              </button>
            )}

            {onRegenerate && (
              <button
                onClick={onRegenerate}
                className="p-1.5 rounded-lg bg-slate-50 hover:bg-indigo-50 border border-slate-200/80 hover:border-indigo-500/20 text-slate-500 hover:text-indigo-600 transition-all cursor-pointer"
                title="Regenerate this response"
                aria-label="Regenerate response"
              >
                <RotateCw className="size-3.5" />
              </button>
            )}

            {/* More Menu Dropdown Toggle */}
            <div className="relative">
              <button
                onClick={() => setShowMoreMenu(!showMoreMenu)}
                className={`p-1.5 rounded-lg border text-slate-500 hover:text-indigo-600 transition-all cursor-pointer ${
                  showMoreMenu
                    ? 'bg-indigo-50 border-indigo-500/20 text-indigo-600'
                    : 'bg-slate-50 border-slate-200/80 hover:border-indigo-500/20'
                }`}
                title="More Actions"
                aria-label="More actions"
              >
                <MoreHorizontal className="size-3.5" />
              </button>

              {showMoreMenu && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setShowMoreMenu(false)} />
                  <div className="absolute bottom-full left-0 mb-1.5 w-44 bg-white border border-slate-200 rounded-xl shadow-xl p-1 z-30 animate-fade-in select-none">
                    <button
                      onClick={() => {
                        handleDownload()
                        setShowMoreMenu(false)
                      }}
                      className="w-full text-left px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-indigo-600 hover:bg-indigo-50/70 rounded-lg flex items-center gap-2 cursor-pointer"
                    >
                      <Download className="size-3.5" />
                      Download Code File
                    </button>
                    <button
                      onClick={() => {
                        handleCopy()
                        setShowMoreMenu(false)
                      }}
                      className="w-full text-left px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-indigo-600 hover:bg-indigo-50/70 rounded-lg flex items-center gap-2 cursor-pointer"
                    >
                      <Copy className="size-3.5" />
                      Copy Raw Text
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Sources Toggle Button */}
            <button
              onClick={() => setShowSources(!showSources)}
              className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer ml-auto ${
                showSources
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700 shadow-xs'
                  : 'bg-slate-50 border-slate-200/80 hover:border-indigo-200 text-slate-500 hover:text-indigo-600'
              }`}
              title="Show downstream routing details"
            >
              <BookOpen className="size-3" />
              <span>Trace</span>
            </button>
          </div>
        )}
      </div>

      {/* Avatar for user (hidden on tiny screens for breathing room) */}
      {isUser && (
        <div className="hidden sm:flex size-7 rounded-xl bg-slate-800 items-center justify-center text-white shrink-0 shadow-sm mt-0.5">
          <User className="size-3.5 text-slate-200" />
        </div>
      )}
    </div>
  )
}
