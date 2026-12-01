import { useState } from 'react'
import { Eye, EyeOff, Copy, Check, RefreshCw, Globe, Terminal, Shield } from 'lucide-react'
import { getGatewayBaseUrl } from '@/lib/platforms'

interface UnifiedKeyCardProps {
  apiKey: string
  regeneratePending: boolean
  onRegenerate: () => void
}

export function UnifiedKeyCard({ apiKey, regeneratePending, onRegenerate }: UnifiedKeyCardProps) {
  const [showKey, setShowKey] = useState(false)
  const [copied, setCopied] = useState(false)

  const masked = apiKey ? apiKey.slice(0, 13) + '•'.repeat(15) : '…'
  const baseUrl = getGatewayBaseUrl()

  function copy() {
    navigator.clipboard.writeText(apiKey)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <section className="glass-card relative overflow-hidden rounded-3xl p-4 sm:p-6 shadow-xl transition-all duration-300 hover:shadow-indigo-500/5 group border border-indigo-500/10">
      <div className="absolute -top-24 -right-24 w-80 h-80 bg-gradient-to-br from-indigo-500/10 to-purple-500/10 rounded-full blur-3xl opacity-80 pointer-events-none group-hover:scale-110 transition-transform duration-700" />
      <div className="absolute -bottom-24 -left-24 w-60 h-60 bg-gradient-to-tr from-pink-500/5 to-indigo-500/5 rounded-full blur-2xl opacity-60 pointer-events-none" />

      {/* Header Info */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 sm:mb-5 pb-4 sm:pb-5 border-b border-slate-100/80">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center flex-wrap gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-500/10 shadow-xs flex items-center justify-center shrink-0">
              <Shield className="size-4.5" />
            </div>
            <h2 className="text-base font-bold bg-gradient-to-r from-indigo-600 via-purple-600 to-violet-600 bg-clip-text text-transparent">
              Cosmox Primary Router Token
            </h2>
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-indigo-50/80 border border-indigo-100 text-[9px] font-bold text-indigo-600 tracking-wider uppercase">
              Router Active
            </span>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed max-w-xl font-medium">
            Deploy this unified bearer token to authorize external client applications or CLI tools to query your intelligent failover gateway.
          </p>
        </div>
        <button
          onClick={onRegenerate}
          disabled={regeneratePending}
          className="flex items-center gap-1.5 px-4 py-2 border border-slate-200 hover:border-indigo-500/20 bg-white hover:bg-slate-50 text-xs font-bold text-slate-600 hover:text-slate-900 rounded-xl active:scale-95 transition-all disabled:opacity-50 shrink-0 self-start sm:self-center cursor-pointer shadow-xs"
        >
          <RefreshCw className={`size-3 text-slate-400 ${regeneratePending ? 'animate-spin text-indigo-500' : ''}`} />
          <span>{regeneratePending ? 'Regenerating Token…' : 'Rotate Token'}</span>
        </button>
      </div>

      {/* Secure Terminal Vault Layout */}
      <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 shadow-2xl relative group/terminal mb-5 sm:mb-6 overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 rounded-full blur-2xl pointer-events-none" />

        <div className="flex-1 min-w-0 space-y-1.5 z-10">
          <div className="flex items-center gap-1.5 text-[9px] font-bold text-slate-500 tracking-wider uppercase select-none">
            <span className="size-1.5 rounded-full bg-rose-500/80" />
            <span className="size-1.5 rounded-full bg-amber-500/80" />
            <span className="size-1.5 rounded-full bg-emerald-500/80" />
            <span className="ml-1">Cosmox Key Vault</span>
          </div>
          <code className="block font-mono text-xs sm:text-sm text-indigo-300 font-semibold tracking-wider select-all break-all leading-relaxed min-h-[20px]">
            {showKey ? apiKey : masked}
          </code>
        </div>

        <div className="flex gap-2 shrink-0 z-10">
          <button
            onClick={() => setShowKey(!showKey)}
            className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-300 hover:text-white transition-all active:scale-95 cursor-pointer whitespace-nowrap"
          >
            {showKey ? <EyeOff className="size-3.5 shrink-0" /> : <Eye className="size-3.5 shrink-0" />}
            <span>{showKey ? 'Hide' : 'Reveal'}</span>
          </button>
          <button
            onClick={copy}
            className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 text-white border-none text-xs font-bold transition-all active:scale-95 cursor-pointer shadow-md shadow-indigo-500/10 whitespace-nowrap"
          >
            {copied ? <Check className="size-3.5 shrink-0" /> : <Copy className="size-3.5 shrink-0" />}
            <span>{copied ? 'Copied!' : 'Copy Bearer'}</span>
          </button>
        </div>
      </div>

      {/* Network Details Deck */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4 text-xs">
        <div className="flex items-center gap-3 p-3.5 sm:p-4 rounded-2xl border border-slate-100/80 bg-white/60 hover:bg-white transition-colors duration-200 shadow-xs relative pl-5 min-w-0">
          <div className="absolute left-0 top-3 bottom-3 w-1 rounded-r-lg bg-indigo-500" />
          <div className="p-2 rounded-xl bg-indigo-50 text-indigo-500 border border-indigo-500/10 shrink-0">
            <Globe className="size-4" />
          </div>
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-[9px] uppercase tracking-wider font-bold text-slate-400">Gateway Base URL</span>
            <code className="font-mono text-slate-700 font-bold truncate mt-1" title={baseUrl}>
              {baseUrl}
            </code>
          </div>
        </div>
        <div className="flex items-center gap-3 p-3.5 sm:p-4 rounded-2xl border border-slate-100/80 bg-white/60 hover:bg-white transition-colors duration-200 shadow-xs relative pl-5 min-w-0">
          <div className="absolute left-0 top-3 bottom-3 w-1 rounded-r-lg bg-purple-500" />
          <div className="p-2 rounded-xl bg-purple-50 text-purple-500 border border-purple-500/10 shrink-0">
            <Terminal className="size-4" />
          </div>
          <div className="flex flex-col min-w-0 flex-1">
            <span className="text-[9px] uppercase tracking-wider font-bold text-slate-400">Proxy Completion Route</span>
            <code className="font-mono text-slate-700 font-bold truncate mt-1">/v1/chat/completions</code>
          </div>
        </div>
      </div>
    </section>
  )
}
