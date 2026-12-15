import { getPlatformMeta } from '@/lib/platforms'

interface TokenUsageData {
  totalBudget: number
  totalUsed: number
  models: { displayName: string; platform: string; budget: number }[]
}

function formatTokens(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

export function TokenUsageBar({ data }: { data: TokenUsageData }) {
  const { totalBudget, totalUsed, models } = data
  const remaining = Math.max(0, totalBudget - totalUsed)
  const remainingPct = totalBudget > 0 ? Math.round((remaining / totalBudget) * 100) : 0

  const modelsWithWidth = models.map((m) => ({
    ...m,
    remainingTokens: totalBudget > 0 ? (m.budget / totalBudget) * remaining : 0,
    widthPct: totalBudget > 0 ? (m.budget / totalBudget) * (remaining / totalBudget) * 100 : 0,
  }))
  const usedPct = totalBudget > 0 ? (totalUsed / totalBudget) * 100 : 0

  return (
    <section className="glass-card relative overflow-hidden rounded-3xl p-4 sm:p-6 shadow-xl transition-all duration-300 hover:shadow-indigo-500/5 border border-indigo-500/10 group pl-5 sm:pl-7">
      <div className="absolute left-0 top-3 bottom-3 w-1.5 rounded-r-lg bg-gradient-to-b from-indigo-500 to-purple-600" />
      <div className="absolute -top-24 -right-24 w-64 h-64 bg-gradient-to-br from-indigo-500/5 to-purple-500/5 rounded-full blur-3xl opacity-80 pointer-events-none group-hover:scale-110 transition-transform duration-700" />

      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 sm:gap-3 mb-5 select-none">
        <h2 className="text-sm font-bold text-slate-700">Monthly model estimates (shared limits may overlap)</h2>
        <span className="text-xs text-slate-500 font-semibold tabular-nums flex flex-wrap items-center gap-1">
          <span className="text-indigo-700 font-bold bg-indigo-50 border border-indigo-500/10 px-2 py-0.5 rounded-md">
            {formatTokens(remaining)}
          </span>
          <span>estimated tokens left</span>
          <span className="mx-1 text-slate-300">|</span>
          <span className="font-bold text-slate-700">{remainingPct}%</span>
          <span>of {formatTokens(totalBudget)}</span>
        </span>
      </div>

      {/* Modern pill usage progress bar */}
      <div className="flex h-3.5 rounded-full overflow-hidden bg-slate-100/90 p-0.5 border border-slate-200/60 shadow-inner">
        {modelsWithWidth.map((m, i) => (
          <div
            key={i}
            title={`${m.displayName} (${m.platform}) — ${formatTokens(m.remainingTokens)} remaining`}
            className="rounded-full first:rounded-l-full last:rounded-r-full transition-all duration-300 hover:opacity-90"
            style={{
              width: `${m.widthPct}%`,
              backgroundColor: getPlatformMeta(m.platform).hex,
            }}
          />
        ))}
        {totalUsed > 0 && (
          <div
            title={`Used — ${formatTokens(totalUsed)}`}
            className="bg-slate-300 rounded-r-full shadow-inner"
            style={{ width: `${usedPct}%` }}
          />
        )}
      </div>

      {/* Responsive breakdown tags */}
      <div className="mt-5 sm:mt-6 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-3 text-xs tabular-nums select-none">
        {modelsWithWidth.map((m, i) => (
          <div
            key={i}
            className="flex items-center gap-2.5 p-3 rounded-2xl border border-slate-100 bg-white/60 hover:bg-white transition-all duration-200 shadow-xs hover:border-slate-200 pl-3.5 group/item min-w-0"
          >
            <span
              className="size-2 rounded-full shrink-0 shadow-[0_0_8px_rgba(0,0,0,0.05)] group-hover/item:scale-110 transition-transform duration-200"
              style={{ backgroundColor: getPlatformMeta(m.platform).hex }}
            />
            <span className="font-bold text-slate-700 truncate flex-1 min-w-0" title={m.displayName}>
              {m.displayName}
            </span>
            <span className="font-mono font-bold text-slate-500 shrink-0">
              {formatTokens(m.remainingTokens)}
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}
