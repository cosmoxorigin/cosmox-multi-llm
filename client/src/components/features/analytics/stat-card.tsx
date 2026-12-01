import { Zap, Database, BarChart3, ShieldCheck, Heart, CircleDollarSign, type LucideIcon } from 'lucide-react'

interface StatCardProps {
  label: string
  value: string | number
  className?: string
  trend?: string
}

const labelIcons: Record<string, LucideIcon> = {
  'total requests': BarChart3,
  'success rate': ShieldCheck,
  'input tokens': Database,
  'output tokens': Zap,
  'avg latency': Heart,
  'est. savings': CircleDollarSign,
}

const labelColors: Record<string, { bg: string; text: string; stripe: string }> = {
  'total requests': { bg: 'bg-blue-500/10', text: 'text-blue-600', stripe: 'bg-blue-500' },
  'success rate': { bg: 'bg-emerald-500/10', text: 'text-emerald-600', stripe: 'bg-emerald-500' },
  'input tokens': { bg: 'bg-indigo-500/10', text: 'text-indigo-600', stripe: 'bg-indigo-500' },
  'output tokens': { bg: 'bg-purple-500/10', text: 'text-purple-600', stripe: 'bg-purple-500' },
  'avg latency': { bg: 'bg-amber-500/10', text: 'text-amber-600', stripe: 'bg-amber-500' },
  'est. savings': { bg: 'bg-pink-500/10', text: 'text-pink-600', stripe: 'bg-pink-500' },
}

export function StatCard({ label, value, className, trend }: StatCardProps) {
  const normLabel = label.toLowerCase().trim()
  const Icon = labelIcons[normLabel] ?? BarChart3
  const colors = labelColors[normLabel] ?? {
    bg: 'bg-indigo-500/10',
    text: 'text-indigo-600',
    stripe: 'bg-indigo-500',
  }

  const isSuccessRate = normLabel.includes('success')
  const isSavings = normLabel.includes('savings')

  let trendColor = 'bg-indigo-50 border-indigo-500/15 text-indigo-700'
  if (trend) {
    if (isSuccessRate || isSavings || trend.includes('+')) {
      trendColor = 'bg-emerald-50/70 border-emerald-500/15 text-emerald-700 font-bold'
    } else if (trend.includes('-')) {
      trendColor = 'bg-rose-50/70 border-rose-500/15 text-rose-700 font-bold'
    }
  }

  return (
    <div className="glass-card relative overflow-hidden rounded-2xl p-4 sm:p-5 shadow-lg transition-all duration-300 hover:shadow-indigo-500/5 hover:-translate-y-0.5 select-none border border-indigo-500/10 pl-5 sm:pl-6 group min-w-0">
      <div className={`absolute left-0 top-3 bottom-3 w-1 rounded-r-lg ${colors.stripe}`} />

      <div className="flex items-center justify-between gap-2">
        <span className="text-[9px] uppercase tracking-wider font-bold text-slate-400 truncate">
          {label}
        </span>
        <div className={`p-1.5 rounded-lg ${colors.bg} ${colors.text} flex items-center justify-center shrink-0`}>
          <Icon className="size-3.5" />
        </div>
      </div>

      <div className="flex items-baseline justify-between flex-wrap gap-1.5 mt-3">
        <span
          className={`text-xl sm:text-2xl font-bold tracking-tight bg-gradient-to-r from-slate-900 via-slate-800 to-slate-700 bg-clip-text text-transparent font-sans leading-none tabular-nums ${
            className ?? ''
          }`}
        >
          {value}
        </span>
        {trend && (
          <span className={`text-[9px] border px-2 py-0.5 rounded-full flex items-center gap-0.5 ${trendColor} uppercase`}>
            {trend}
          </span>
        )}
      </div>
    </div>
  )
}
