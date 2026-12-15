import { Activity, Trash2, CheckCircle2, AlertTriangle, XCircle, HelpCircle, type LucideIcon } from 'lucide-react'
import { getPlatformMeta } from '@/lib/platforms'
import type { ApiKey } from '../../../../../shared/types'

const statusColor: Record<
  string,
  {
    dot: string
    bg: string
    text: string
    border: string
    icon: LucideIcon
  }
> = {
  healthy: {
    dot: 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]',
    bg: 'bg-emerald-50/45',
    border: 'border-emerald-500/15 hover:border-emerald-500/30',
    text: 'text-emerald-700',
    icon: CheckCircle2,
  },
  rate_limited: {
    dot: 'bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.5)]',
    bg: 'bg-amber-50/45',
    border: 'border-amber-500/15 hover:border-amber-500/30',
    text: 'text-amber-700',
    icon: AlertTriangle,
  },
  invalid: {
    dot: 'bg-rose-500 shadow-[0_0_10px_rgba(239,68,68,0.5)]',
    bg: 'bg-rose-50/45',
    border: 'border-rose-500/15 hover:border-rose-500/30',
    text: 'text-rose-700',
    icon: XCircle,
  },
  error: {
    dot: 'bg-rose-500 shadow-[0_0_10px_rgba(239,68,68,0.5)]',
    bg: 'bg-rose-50/45',
    border: 'border-rose-500/15 hover:border-rose-500/30',
    text: 'text-rose-700',
    icon: XCircle,
  },
  unknown: {
    dot: 'bg-slate-400 shadow-[0_0_10px_rgba(148,163,184,0.4)]',
    bg: 'bg-slate-50/60',
    border: 'border-slate-200/70 hover:border-slate-300',
    text: 'text-slate-600',
    icon: HelpCircle,
  },
}

interface ProviderCardProps {
  label: string
  platformValue: string
  keys: ApiKey[]
  healthKeyMap: Map<number, { status: string; lastCheckedAt: string | null }>
  onPrimary: (id: number, preferred: boolean) => void
  savingPrimary: boolean
  primaryError?: string
  onAddBackup: () => void
  onCheck: (id: number) => void
  onDelete: (id: number) => void
  checkPending: boolean
  deletePending: boolean
}

export function ProviderCard({
  label,
  platformValue,
  keys,
  healthKeyMap,
  onPrimary, savingPrimary, primaryError,
  onAddBackup,
  onCheck,
  onDelete,
  checkPending,
  deletePending,
}: ProviderCardProps) {
  const brand = getPlatformMeta(platformValue)
  const BrandIcon = brand.icon

  return (
    <div className="glass-card relative overflow-hidden rounded-3xl p-4 sm:p-5 shadow-lg hover:shadow-xl transition-all duration-300 hover:border-indigo-500/20 flex flex-col h-full group pl-5 sm:pl-6 border border-indigo-500/10 min-w-0">
      {/* Brand custom indicator bar */}
      <div className={`absolute left-0 top-0 bottom-0 w-1.5 bg-gradient-to-b ${brand.gradient}`} />

      {/* Card header */}
      <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-slate-100 mb-4 select-none">
        <div className="flex items-center gap-2 min-w-0">
          <div className={`p-1.5 rounded-lg ${brand.bg} ${brand.text} flex items-center justify-center shrink-0`}>
            <BrandIcon className="size-3.5" />
          </div>
          <h3 className="text-sm font-bold text-slate-700 group-hover:text-slate-900 transition-colors truncate">
            {label}
          </h3>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-slate-50 border border-slate-100 text-[9px] font-bold text-slate-500 tracking-wider tabular-nums uppercase shrink-0">
          {keys.length} key{keys.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* List of keys under this platform */}
      <div className="flex-1 space-y-3">
        {primaryError && <p role="alert" className="text-sm text-red-700">{primaryError}</p>}
        {[...keys].sort((a,b) => Number(!!b.preferred)-Number(!!a.preferred)||a.id-b.id).map((k, index) => {
          const h = healthKeyMap.get(k.id)
          const status = h?.status ?? k.status
          const lastChecked = h?.lastCheckedAt
          const meta = statusColor[status] ?? statusColor.unknown
          const StatusIcon = meta.icon

          return (
            <div
              key={k.id}
              className={`flex flex-col gap-3 p-3.5 rounded-2xl border ${meta.bg} ${meta.border} transition-all duration-300 shadow-xs relative group/key`}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-medium text-slate-700">
                {index === 0 ? k.preferred ? 'Primary · Selected' : 'Primary · Auto' : 'Backup ' + index}{!k.enabled && ' · Disabled'}
              </span>
              {(keys.length>1 || k.preferred) && <button type="button"
                className="rounded-full border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 cursor-pointer disabled:opacity-50"
                disabled={savingPrimary || (!k.preferred && (!k.enabled || status==='invalid'))}
                onClick={()=>onPrimary(k.id,!k.preferred)}>
                {k.preferred?'Use auto':'Make primary'}
              </button>}
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <div className="relative flex size-2 shrink-0">
                  <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-60 ${meta.dot}`} />
                  <span className={`relative inline-flex rounded-full h-2 w-2 ${meta.dot}`} />
                </div>

                <code className="text-[11px] font-mono font-bold text-slate-700 select-all truncate flex-1 min-w-0 tabular-nums" title={k.maskedKey}>
                  {k.maskedKey}
                </code>

                {k.label && (
                  <span
                    className="text-[9px] font-bold text-slate-500 bg-white/80 border border-slate-200/70 rounded-md px-1.5 py-0.5 truncate max-w-[80px] shrink-0"
                    title={k.label}
                  >
                    {k.label}
                  </span>
                )}

                {/* Actions deck: visible by default on touch/mobile, reveal on hover for lg+ */}
                <div className="flex items-center gap-1.5 shrink-0 opacity-100 lg:opacity-0 lg:group-hover/key:opacity-100 focus-within:opacity-100 transition-opacity duration-200">
                  <button
                    onClick={() => onCheck(k.id)}
                    disabled={checkPending}
                    title="Validate credentials"
                    aria-label="Validate credentials"
                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-indigo-600 hover:border-indigo-500/25 hover:shadow-xs active:scale-90 transition-all duration-200 disabled:opacity-50 cursor-pointer"
                  >
                    <Activity className="size-3.5" />
                  </button>
                  <button
                    onClick={() => onDelete(k.id)}
                    disabled={deletePending}
                    title="Remove credentials"
                    aria-label="Remove credentials"
                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-500/25 hover:shadow-xs active:scale-90 transition-all duration-200 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>

              {/* Status details line */}
              <div className="flex items-center justify-between gap-2 text-[9px] uppercase tracking-wider font-bold select-none text-slate-400 border-t border-slate-200/50 pt-2.5">
                <div className={`flex items-center gap-1 font-bold ${meta.text}`}>
                  <StatusIcon className="size-3 shrink-0" />
                  <span>{status.replace('_', ' ')}</span>
                </div>
                {lastChecked && (
                  <span className="tabular-nums font-semibold text-slate-400 truncate">
                    Checked {new Date(lastChecked).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                )}
              </div>
            </div>
          )
        })}
        <button type="button" onClick={onAddBackup} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-indigo-700 hover:bg-indigo-50 cursor-pointer">+ Add backup key</button>
      </div>
    </div>
  )
}
