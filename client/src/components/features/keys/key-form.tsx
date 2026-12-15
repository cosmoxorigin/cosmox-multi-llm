import { useState, useRef } from 'react'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Plus, KeyRound, Tag, ShieldAlert, Eye, EyeOff } from 'lucide-react'
import { PLATFORMS, getPlatformMeta } from '@/lib/platforms'

interface KeyFormProps {
  onAdd: (body: { platform: string; key: string; label?: string }) => void
  pending: boolean
  error: Error | null
  selectedPlatform?: string
  onPlatformChange?: (platform: string) => void
  sectionRef?: React.RefObject<HTMLElement | null>
}

export function KeyForm({
  onAdd,
  pending,
  error,
  selectedPlatform,
  onPlatformChange,
  sectionRef,
}: KeyFormProps) {
  const [internalPlatform, setInternalPlatform] = useState<string>('')
  const [apiKey, setApiKey] = useState('')
  const [accountId, setAccountId] = useState('')
  const [label, setLabel] = useState('')
  const [showSecret, setShowSecret] = useState(false)
  const keyInputRef = useRef<HTMLInputElement>(null)

  const platform = selectedPlatform !== undefined ? selectedPlatform : internalPlatform
  const setPlatform = (val: string) => {
    if (onPlatformChange) onPlatformChange(val)
    else setInternalPlatform(val)
  }

  const needsAccountId = platform === 'cloudflare'
  const allowsAnonymous = platform === 'kilo' || platform === 'pollinations' || platform === 'llm7' || platform === 'ovh'
  const noFreeCatalog = platform === 'mistral' || platform === 'github'
  const selectedMeta = platform ? getPlatformMeta(platform) : null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!platform || !apiKey) return
    if (needsAccountId && !accountId) return

    const key = needsAccountId ? `${accountId}:${apiKey}` : apiKey
    onAdd({ platform, key, label: label || undefined })

    setPlatform('')
    setApiKey('')
    setAccountId('')
    setLabel('')
    setShowSecret(false)
  }

  return (
    <section
      ref={sectionRef}
      className="glass-card relative overflow-hidden rounded-3xl p-4 sm:p-6 shadow-xl transition-all duration-300 hover:shadow-indigo-500/5 group border border-indigo-500/10"
    >
      <div className="absolute -bottom-24 -right-24 w-72 h-72 bg-gradient-to-tr from-purple-500/5 to-indigo-500/5 rounded-full blur-3xl opacity-80 pointer-events-none group-hover:scale-110 transition-transform duration-700" />

      <div className="flex items-center gap-2.5 mb-4 sm:mb-5 pb-3.5 border-b border-indigo-500/10">
        <div className="p-2 rounded-xl bg-purple-50 text-purple-600 border border-purple-500/10 flex items-center justify-center shrink-0">
          <KeyRound className="size-4.5" />
        </div>
        <h2 className="text-sm sm:text-base font-bold text-slate-700">Connect a provider</h2>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 items-end">
          {/* Platform selection */}
          <div className="space-y-2 flex flex-col min-w-0">
            <Label className="text-xs font-bold text-slate-500 tracking-wide">Provider</Label>
            <Select
              value={platform}
              onValueChange={(v) => {
                setPlatform(v ?? '')
                setTimeout(() => keyInputRef.current?.focus(), 60)
              }}
            >
              <SelectTrigger aria-label="Provider" className="provider-trigger w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-3 focus:border-indigo-500/40 focus:ring-4 focus:ring-indigo-500/5 transition-all text-slate-700 text-xs font-medium cursor-pointer shadow-xs h-[46px]">
                <SelectValue placeholder="Select provider" className="min-w-0">
                  {selectedMeta ? (
                    <span className="flex items-center gap-2 min-w-0">
                      <selectedMeta.icon size={17} color={selectedMeta.hex} />
                      <span className="truncate">{selectedMeta.label}</span>
                    </span>
                  ) : undefined}
                </SelectValue>
              </SelectTrigger>
              <SelectContent align="start" alignItemWithTrigger={false} sideOffset={6} className="provider-menu">
                {PLATFORMS.map(p => (
                  <SelectItem key={p.value} value={p.value} className="cursor-pointer">
                    <p.icon size={17} color={p.hex} />
                    <span>{p.label}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Account ID for Cloudflare */}
          {needsAccountId && (
            <div className="space-y-2 min-w-0">
              <Label className="text-xs font-bold text-slate-500 tracking-wide">Account ID</Label>
              <Input
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                placeholder="a1b2c3d4…"
                className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-4 py-3 font-mono text-xs font-medium text-slate-700 focus:border-indigo-500/40 focus:ring-4 focus:ring-indigo-500/5 transition-all shadow-xs h-[46px] outline-none"
              />
            </div>
          )}

          {/* API Key / Token input */}
          <div className={`space-y-2 min-w-0 ${needsAccountId ? 'col-span-1' : 'sm:col-span-1 lg:col-span-2'}`}>
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs font-bold text-slate-500 tracking-wide">
                {needsAccountId ? 'API Bearer Token' : 'API key'}
              </Label>
              {selectedMeta?.docsUrl && (
                <a
                  href={selectedMeta.docsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 hover:underline flex items-center gap-1 shrink-0"
                >
                  Get Key ↗
                </a>
              )}
            </div>
            <div className="relative flex items-center h-[46px]">
              <Input
                ref={keyInputRef}
                type={showSecret ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={
                  needsAccountId
                    ? 'Enter Cloudflare Bearer Token'
                    : allowsAnonymous
                      ? 'Paste API key (or "anonymous" for free tier)'
                      : 'Paste your API key'
                }
                className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl pl-4 pr-10 py-3 font-mono text-xs font-medium text-slate-700 focus:border-indigo-500/40 focus:ring-4 focus:ring-indigo-500/5 transition-all shadow-xs h-full outline-none"
              />
              <button
                type="button"
                onClick={() => setShowSecret(!showSecret)}
                className="absolute right-3 text-slate-400 hover:text-slate-600 cursor-pointer p-1"
                title={showSecret ? 'Hide token' : 'Reveal token'}
                aria-label={showSecret ? 'Hide token' : 'Reveal token'}
              >
                {showSecret ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>

          {/* Custom label tag */}
          <div className={`space-y-2 min-w-0 ${needsAccountId ? '' : 'sm:col-span-2 lg:col-span-1'}`}>
            <Label className="text-xs font-bold text-slate-500 tracking-wide whitespace-nowrap">Label (optional)</Label>
            <div className="relative flex items-center h-[46px]">
              <Input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Personal"
                className="w-full bg-white border border-slate-200 hover:border-slate-300 rounded-xl pl-4 pr-10 py-3 text-xs font-medium text-slate-700 focus:border-indigo-500/40 focus:ring-4 focus:ring-indigo-500/5 transition-all shadow-xs h-full outline-none"
              />
              <div className="absolute right-3.5 text-slate-400 pointer-events-none">
                <Tag className="size-4" />
              </div>
            </div>
          </div>
        </div>

        {/* Action Button Deck */}
        <div className="flex items-center justify-between mt-1 flex-wrap gap-3">
          {error ? (
            <div className="flex items-center gap-2 text-xs text-rose-600 font-semibold bg-rose-50/70 border border-rose-500/15 px-3.5 py-2 rounded-xl">
              <ShieldAlert className="size-4 shrink-0 text-rose-500" />
              <span>{error.message}</span>
            </div>
          ) : (
              <span className="text-sm text-zinc-600">
                {noFreeCatalog
                  ? 'No active free catalog models for this provider. Saving validates your key.'
                  : 'Saving verifies your key by testing available free models. Tests use minimal request quota.'}
              </span>
          )}
          <button
            type="submit"
            disabled={!platform || !apiKey || (needsAccountId && !accountId) || pending}
            className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-6 py-3 bg-gradient-to-r from-indigo-600 via-purple-600 to-violet-600 hover:from-indigo-500 hover:via-purple-500 hover:to-violet-500 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-500/10 hover:shadow-indigo-500/20 active:scale-95 transition-all disabled:opacity-40 disabled:pointer-events-none cursor-pointer h-[44px]"
          >
            <Plus className="size-4" />
            <span>{pending ? 'Saving…' : 'Save key'}</span>
          </button>
        </div>
      </form>
    </section>
  )
}
