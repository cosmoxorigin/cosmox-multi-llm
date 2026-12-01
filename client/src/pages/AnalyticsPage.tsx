import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '@/lib/api'
import { PageHeader } from '@/components/layout/page-header'
import { StatCard } from '@/components/features/analytics/stat-card'
import {
  PlatformRequestsChart,
  PlatformLatencyChart,
  TimelineChart,
  PlatformErrorsChart,
  type PlatformChartDatum,
  type TimelineChartDatum,
  type PlatformErrorDatum,
} from '@/components/features/analytics/analytics-charts'
import { ErrorLogsTable } from '@/components/features/analytics/error-logs-table'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { getPlatformMeta } from '@/lib/platforms'
import {
  BarChart3,
  Clock,
  TrendingUp,
  AlertOctagon,
  ShieldCheck,
  Search,
  ArrowUpDown,
  ChevronUp,
  ChevronDown,
  Activity,
  CircleDollarSign,
  type LucideIcon,
} from 'lucide-react'

type TimeRange = '24h' | '7d' | '30d'

interface HealthPlatform {
  platform: string
  totalKeys: number
  healthyKeys: number
  rateLimitedKeys: number
  invalidKeys: number
  errorKeys: number
  unknownKeys: number
}

interface HealthData {
  platforms: HealthPlatform[]
  keys: { id: number; platform: string; status: string; lastCheckedAt: string | null }[]
}

interface AnalyticsSummary {
  totalRequests: number
  successRate: number
  totalInputTokens: number
  totalOutputTokens: number
  avgLatencyMs: number
}

interface ModelStat {
  displayName: string
  platform: string
  requests: number
  successRate: number
  avgLatencyMs: number
  totalInputTokens: number
  totalOutputTokens: number
}

interface ErrorLogRow {
  id: number
  platform: string
  error: string
  createdAt: string
}

interface ErrorDistData {
  byCategory: Array<{ category: string; count: number }>
  byPlatform: PlatformErrorDatum[]
  detailed: Array<Record<string, unknown>>
}

type SortField =
  | 'displayName'
  | 'platform'
  | 'requests'
  | 'successRate'
  | 'avgLatencyMs'
  | 'totalInputTokens'
  | 'totalOutputTokens'

function formatTokens(n?: number): string {
  if (!n) return '0'
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

function Panel({ title, children, icon: Icon }: { title: string; children: React.ReactNode; icon?: LucideIcon }) {
  return (
    <div className="glass-card rounded-3xl overflow-hidden shadow-lg transition-all duration-300 hover:shadow-indigo-500/5 hover:border-indigo-500/20 flex flex-col h-full border border-indigo-500/10 hover:-translate-y-0.5 min-w-0">
      <div className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-100 bg-slate-50/30 flex items-center justify-between select-none">
        <div className="flex items-center gap-2 min-w-0">
          {Icon && (
            <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-500/10 shrink-0">
              <Icon className="size-3.5" />
            </div>
          )}
          <h3 className="text-xs uppercase tracking-wider font-bold text-slate-500 truncate">{title}</h3>
        </div>
      </div>
      <div className="p-4 sm:p-6 flex-1 flex flex-col min-h-[220px] min-w-0">{children}</div>
    </div>
  )
}

export default function AnalyticsPage() {
  const [range, setRange] = useState<TimeRange>('7d')
  const [pricingSlider, setPricingSlider] = useState(5.0)
  const [modelSearch, setModelSearch] = useState('')
  const [sortField, setSortField] = useState<SortField>('requests')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc')

  const { data: summary } = useQuery<AnalyticsSummary>({
    queryKey: ['analytics', 'summary', range],
    queryFn: () => apiFetch<AnalyticsSummary>(`/api/analytics/summary?range=${range}`),
  })

  const { data: byPlatform = [] } = useQuery<PlatformChartDatum[]>({
    queryKey: ['analytics', 'by-platform', range],
    queryFn: () => apiFetch<PlatformChartDatum[]>(`/api/analytics/by-platform?range=${range}`),
  })

  const { data: timeline = [] } = useQuery<TimelineChartDatum[]>({
    queryKey: ['analytics', 'timeline', range],
    queryFn: () => apiFetch<TimelineChartDatum[]>(`/api/analytics/timeline?range=${range}`),
  })

  const { data: byModel = [] } = useQuery<ModelStat[]>({
    queryKey: ['analytics', 'by-model', range],
    queryFn: () => apiFetch<ModelStat[]>(`/api/analytics/by-model?range=${range}`),
  })

  const { data: errors = [] } = useQuery<ErrorLogRow[]>({
    queryKey: ['analytics', 'errors', range],
    queryFn: () => apiFetch<ErrorLogRow[]>(`/api/analytics/errors?range=${range}`),
  })

  const { data: errorDist } = useQuery<ErrorDistData>({
    queryKey: ['analytics', 'error-distribution', range],
    queryFn: () => apiFetch<ErrorDistData>(`/api/analytics/error-distribution?range=${range}`),
  })

  const { data: healthData } = useQuery<HealthData>({
    queryKey: ['health'],
    queryFn: () => apiFetch('/api/health'),
    refetchInterval: 30000,
  })

  const totalInputTokens = summary?.totalInputTokens ?? 0
  const totalOutputTokens = summary?.totalOutputTokens ?? 0
  const accumulatedTokens = totalInputTokens + totalOutputTokens
  const calculatedSavings = ((accumulatedTokens / 1_000_000) * pricingSlider).toFixed(2)

  const activePlatforms = healthData?.platforms?.filter((p) => p.totalKeys > 0) ?? []

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDirection('desc')
    }
  }

  const sortedAndFilteredModels = [...byModel]
    .filter(
      (m) =>
        m.displayName.toLowerCase().includes(modelSearch.toLowerCase()) ||
        m.platform.toLowerCase().includes(modelSearch.toLowerCase())
    )
    .sort((a, b) => {
      const valA = a[sortField]
      const valB = b[sortField]

      if (typeof valA === 'string' && typeof valB === 'string') {
        return sortDirection === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA)
      }
      const numA = Number(valA ?? 0)
      const numB = Number(valB ?? 0)
      return sortDirection === 'asc' ? numA - numB : numB - numA
    })

  const renderSortIndicator = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="size-3 text-slate-300 ml-1 shrink-0 transition-opacity" />
    }
    return sortDirection === 'asc' ? (
      <ChevronUp className="size-3 text-indigo-500 ml-1 shrink-0" />
    ) : (
      <ChevronDown className="size-3 text-indigo-500 ml-1 shrink-0" />
    )
  }

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in pb-8 select-none">
      <PageHeader
        title="Routing & Failover Analytics Console"
        description="Observe real-time failover request metrics, model routing timelines, token budgets, and latency performance charts."
        actions={
          <div className="flex gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs min-h-[42px] items-center">
            {(['24h', '7d', '30d'] as TimeRange[]).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all uppercase select-none cursor-pointer duration-150 ${
                  range === r
                    ? 'bg-indigo-50 text-indigo-700 border border-indigo-500/15 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        }
      />

      <div className="space-y-5 sm:space-y-6">
        {/* Metric summary boxes grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
          <StatCard label="Total Requests" value={summary?.totalRequests ?? 0} trend="+12%" />
          <StatCard label="Success Rate" value={`${summary?.successRate ?? 0}%`} trend="stable" />
          <StatCard label="Input Tokens" value={formatTokens(summary?.totalInputTokens)} />
          <StatCard label="Output Tokens" value={formatTokens(summary?.totalOutputTokens)} />
          <StatCard label="Avg Latency" value={`${summary?.avgLatencyMs ?? 0} ms`} />
          <StatCard label="Est. Savings" value={`$${calculatedSavings}`} trend="+14%" />
        </div>

        {/* Cost savings & Gateway Health Deck */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 sm:gap-6 items-stretch">
          {/* 1. Dynamic ROI & Savings Calculator Widget */}
          <div className="glass-card rounded-3xl p-5 sm:p-6 shadow-lg border border-indigo-500/10 hover:shadow-indigo-500/5 hover:-translate-y-0.5 transition-all duration-300 relative overflow-hidden group pl-6 sm:pl-7 xl:col-span-1 flex flex-col justify-between gap-4">
            <div className="absolute left-0 top-3.5 bottom-3.5 w-1.5 rounded-r-lg bg-pink-500" />
            <div className="absolute -top-20 -right-20 w-48 h-48 bg-gradient-to-br from-pink-500/5 to-purple-500/5 rounded-full blur-3xl opacity-80 pointer-events-none group-hover:scale-110 transition-transform duration-700" />

            <div className="space-y-2 select-none">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-pink-500/10 text-pink-600 border border-pink-500/10">
                  <CircleDollarSign className="size-4.5" />
                </div>
                <h3 className="text-xs uppercase tracking-wider font-bold text-slate-500">Savings Calculator</h3>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed max-w-xs font-medium">
                Adjust the pricing slider to evaluate savings compared to traditional proprietary endpoint models.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-1.5 sm:gap-2 bg-slate-50/70 border border-slate-200/60 rounded-2xl p-2 sm:p-2.5 text-center select-none">
              <div className="flex flex-col min-w-0 px-0.5">
                <span className="text-[8px] uppercase tracking-wider font-extrabold text-slate-400 whitespace-nowrap">Proprietary</span>
                <span className="text-[11px] font-bold text-slate-600 mt-1 font-mono truncate">
                  ${((accumulatedTokens / 1_000_000) * pricingSlider).toFixed(3)}
                </span>
              </div>
              <div className="flex flex-col min-w-0 border-x border-slate-200/70 px-0.5">
                <span className="text-[8px] uppercase tracking-wider font-extrabold text-slate-400 whitespace-nowrap">Cosmox</span>
                <span className="text-[11px] font-black text-emerald-600 mt-1 font-mono">$0.000</span>
              </div>
              <div className="flex flex-col min-w-0 px-0.5">
                <span className="text-[8px] uppercase tracking-wider font-extrabold text-slate-400 whitespace-nowrap">Net Saved</span>
                <span className="text-[11px] font-black text-indigo-600 mt-1 font-mono truncate">
                  ${((accumulatedTokens / 1_000_000) * pricingSlider).toFixed(3)}
                </span>
              </div>
            </div>

            <div className="mb-4 space-y-0.5">
              <span className="text-[9px] uppercase font-bold text-slate-400 block tracking-wide select-none">
                Calculated Net Savings
              </span>
              <span className="text-3xl sm:text-4xl font-black bg-gradient-to-r from-pink-600 via-purple-600 to-indigo-600 bg-clip-text text-transparent font-sans leading-none tabular-nums tracking-tight">
                ${calculatedSavings}
              </span>
              {accumulatedTokens > 0 && (
                <span className="text-[9px] font-bold text-slate-400 block mt-1 select-none">
                  Based on {formatTokens(accumulatedTokens)} routed tokens
                </span>
              )}
            </div>

            <div className="space-y-2 select-none">
              <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-slate-500">
                <span>Equivalent Cost / 1M Tok</span>
                <span className="font-mono text-indigo-600 font-bold bg-indigo-50 border border-indigo-500/10 px-2 py-0.5 rounded shrink-0">
                  ${pricingSlider.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min="1.00"
                max="15.00"
                step="0.50"
                value={pricingSlider}
                onChange={(e) => setPricingSlider(parseFloat(e.target.value))}
                className="w-full h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-indigo-500 focus:outline-none transition-all"
              />
              <div className="flex justify-between text-[8px] font-extrabold text-slate-400 mt-1 select-none font-mono">
                <span>$1.00</span>
                <span>$5.00</span>
                <span>$10.00</span>
                <span>$15.00</span>
              </div>
            </div>
          </div>

          {/* 2. Downstream Active Routing Node Channels Grid */}
          <div className="glass-card rounded-3xl p-5 sm:p-6 shadow-lg border border-indigo-500/10 hover:shadow-indigo-500/5 hover:-translate-y-0.5 transition-all duration-300 relative overflow-hidden group pl-6 sm:pl-7 xl:col-span-2 flex flex-col justify-start gap-4">
            <div className="absolute left-0 top-3.5 bottom-3.5 w-1.5 rounded-r-lg bg-emerald-500" />
            <div className="absolute -bottom-20 -right-20 w-48 h-48 bg-gradient-to-tr from-emerald-500/5 to-teal-500/5 rounded-full blur-3xl opacity-80 pointer-events-none" />

            <div className="space-y-1.5 select-none">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 border border-emerald-500/10">
                  <Activity className="size-4.5" />
                </div>
                <h3 className="text-xs uppercase tracking-wider font-bold text-slate-500">
                  Gateway Routing Nodes ({activePlatforms.length})
                </h3>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed font-medium">
                Monitor operational status, credentials metrics, and active response flows inside the routing gateway.
              </p>
            </div>

            {activePlatforms.length === 0 ? (
              <div className="flex-1 flex items-center justify-center p-6 bg-slate-50/40 border border-dashed border-slate-200 rounded-2xl min-h-[120px] text-[11px] font-bold text-slate-400 select-none uppercase tracking-wide w-full text-center">
                No active routing nodes. Add keys in Credentials Hub.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4 w-full">
                {activePlatforms.map((p) => {
                  const isDegraded = p.rateLimitedKeys > 0
                  const isOffline = p.invalidKeys === p.totalKeys
                  const statusLabel = isOffline ? 'Offline' : isDegraded ? 'Degraded' : 'Healthy'
                  const pColor = getPlatformMeta(p.platform)
                  const PlatformIcon = pColor.icon

                  let statusBadge = 'bg-emerald-50 text-emerald-700 border-emerald-500/15'
                  let pingDot = 'bg-emerald-500 shadow-emerald-500/30'
                  if (isOffline) {
                    statusBadge = 'bg-rose-50 text-rose-700 border-rose-500/15'
                    pingDot = 'bg-rose-500'
                  } else if (isDegraded) {
                    statusBadge = 'bg-amber-50 text-amber-700 border-amber-500/15'
                    pingDot = 'bg-amber-500'
                  }

                  const stats = byPlatform.find(
                    (bp) => bp.platform?.toLowerCase() === p.platform?.toLowerCase()
                  )
                  const platformRequests = stats?.requests ?? 0
                  const platformLatency = stats?.avgLatencyMs ?? 0

                  const totalBlocks = 12
                  const platformErrors = errors.filter(
                    (e) => e.platform?.toLowerCase() === p.platform?.toLowerCase()
                  )
                  const errorCount = platformErrors.length

                  const statusBlocks = Array.from({ length: totalBlocks }).map((_, idx) => {
                    if (platformRequests === 0) return 'inactive'
                    if (errorCount > 0 && idx >= totalBlocks - Math.min(errorCount, 3)) {
                      return 'error'
                    }
                    if (platformLatency > 1500 && idx % 4 === 0) {
                      return 'warning'
                    }
                    return 'healthy'
                  })

                  return (
                    <div
                      key={p.platform}
                      className={`flex flex-col justify-between p-4 rounded-2xl border ${pColor.bg} ${pColor.border} transition-all duration-300 shadow-sm hover:shadow-md hover:scale-[1.01] select-none min-w-0`}
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-slate-200/50 pb-2 mb-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <PlatformIcon className={`size-3 shrink-0 ${pColor.text}`} />
                          <span className={`text-[10px] uppercase font-black tracking-widest truncate ${pColor.text}`}>
                            {p.platform}
                          </span>
                        </div>
                        <div className="relative flex size-1.5 shrink-0 select-none">
                          {!isOffline && (
                            <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-60 ${pingDot}`} />
                          )}
                          <span className={`relative inline-flex rounded-full h-1.5 w-1.5 ${pingDot}`} />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-left mb-2">
                        <div className="flex flex-col min-w-0">
                          <span className="text-[8px] uppercase tracking-wider font-extrabold text-slate-400">Requests</span>
                          <span className="text-xs font-black text-slate-700 font-mono mt-0.5 tabular-nums truncate">
                            {platformRequests}
                          </span>
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="text-[8px] uppercase tracking-wider font-extrabold text-slate-400">Avg Latency</span>
                          <span className="text-xs font-black text-slate-700 font-mono mt-0.5 tabular-nums truncate">
                            {platformLatency > 0 ? `${platformLatency}ms` : '—'}
                          </span>
                        </div>
                      </div>

                      <div className="my-2 space-y-1">
                        <div className="flex items-center justify-between text-[7px] uppercase tracking-wider font-extrabold text-slate-400">
                          <span>Activity Flow</span>
                          <span className={`${isOffline ? 'text-rose-600' : isDegraded ? 'text-amber-600' : 'text-emerald-600'} font-bold`}>
                            {statusLabel}
                          </span>
                        </div>
                        <div className="flex items-center gap-[3px] h-2.5">
                          {statusBlocks.map((block, idx) => {
                            let blockBg = 'bg-slate-200/60'
                            if (block === 'healthy') blockBg = 'bg-emerald-500/80 shadow-[0_0_4px_rgba(16,185,129,0.3)]'
                            if (block === 'warning') blockBg = 'bg-amber-400/80 shadow-[0_0_4px_rgba(245,158,11,0.3)] animate-pulse'
                            if (block === 'error') blockBg = 'bg-rose-500/80 shadow-[0_0_4px_rgba(239,68,68,0.3)] animate-pulse'
                            return (
                              <div
                                key={idx}
                                className={`h-full flex-1 rounded-[1.5px] ${blockBg} transition-all duration-300`}
                                title={`Activity state slot ${idx + 1}`}
                              />
                            )
                          })}
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[9px] uppercase tracking-wide font-extrabold select-none text-slate-400 border-t border-slate-200/50 pt-2">
                        <span className="text-[8px]">{p.healthyKeys}/{p.totalKeys} keys</span>
                        <span className={`px-1.5 py-0.5 rounded-md border tracking-wider text-[8px] font-black ${statusBadge}`}>
                          {statusLabel}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* Dynamic Bento Box Charts Grids */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 sm:gap-6">
          <Panel title="Request Volume by Platform" icon={BarChart3}>
            {byPlatform.length === 0 ? (
              <div className="flex items-center justify-center h-[200px] text-xs font-semibold text-slate-400">
                No logs data found
              </div>
            ) : (
              <PlatformRequestsChart data={byPlatform} />
            )}
          </Panel>

          <Panel title="Avg Network Latency by Platform" icon={Clock}>
            {byPlatform.length === 0 ? (
              <div className="flex items-center justify-center h-[200px] text-xs font-semibold text-slate-400">
                No logs data found
              </div>
            ) : (
              <PlatformLatencyChart data={byPlatform} />
            )}
          </Panel>

          <div className="xl:col-span-2">
            <Panel title="Routing Requests & Failures Timeline" icon={TrendingUp}>
              {timeline.length === 0 ? (
                <div className="flex items-center justify-center h-[220px] text-xs font-semibold text-slate-400">
                  No timeline details
                </div>
              ) : (
                <TimelineChart data={timeline} />
              )}
            </Panel>
          </div>

          <div className="xl:col-span-2">
            <Panel title="Routing Performance by Model" icon={BarChart3}>
              {byModel.length === 0 ? (
                <div className="flex items-center justify-center py-12 text-xs font-semibold text-slate-400">
                  No models active
                </div>
              ) : (
                <div className="flex-1 flex flex-col space-y-4 min-w-0">
                  <div className="relative max-w-md select-none">
                    <Search className="size-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search model statistics by name or provider…"
                      value={modelSearch}
                      onChange={(e) => setModelSearch(e.target.value)}
                      className="w-full bg-white border border-slate-200 hover:border-slate-300 pl-10 pr-4 py-2 rounded-xl text-xs font-semibold focus:border-indigo-500/40 focus:ring-4 focus:ring-indigo-500/5 outline-none shadow-xs transition-all text-slate-700 h-[38px]"
                    />
                  </div>

                  <div className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white/60 shadow-xs flex-1">
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader className="bg-slate-50/70 border-b border-slate-100 select-none">
                          <TableRow className="border-indigo-500/[0.03] hover:bg-transparent">
                            <TableHead
                              onClick={() => handleSort('displayName')}
                              className="pl-4 font-bold text-slate-400 text-[10px] uppercase tracking-wide cursor-pointer hover:bg-slate-100/50 transition-colors select-none min-w-[140px]"
                            >
                              <div className="flex items-center">
                                <span>Model</span>
                                {renderSortIndicator('displayName')}
                              </div>
                            </TableHead>
                            <TableHead
                              onClick={() => handleSort('platform')}
                              className="font-bold text-slate-400 text-[10px] uppercase tracking-wide cursor-pointer hover:bg-slate-100/50 transition-colors select-none"
                            >
                              <div className="flex items-center">
                                <span>Platform</span>
                                {renderSortIndicator('platform')}
                              </div>
                            </TableHead>
                            <TableHead
                              onClick={() => handleSort('requests')}
                              className="text-right font-bold text-slate-400 text-[10px] uppercase tracking-wide cursor-pointer hover:bg-slate-100/50 transition-colors select-none"
                            >
                              <div className="flex items-center justify-end">
                                <span>Req</span>
                                {renderSortIndicator('requests')}
                              </div>
                            </TableHead>
                            <TableHead
                              onClick={() => handleSort('successRate')}
                              className="text-right font-bold text-slate-400 text-[10px] uppercase tracking-wide cursor-pointer hover:bg-slate-100/50 transition-colors select-none"
                            >
                              <div className="flex items-center justify-end">
                                <span>Success</span>
                                {renderSortIndicator('successRate')}
                              </div>
                            </TableHead>
                            <TableHead
                              onClick={() => handleSort('avgLatencyMs')}
                              className="text-right font-bold text-slate-400 text-[10px] uppercase tracking-wide cursor-pointer hover:bg-slate-100/50 transition-colors select-none"
                            >
                              <div className="flex items-center justify-end">
                                <span>Latency</span>
                                {renderSortIndicator('avgLatencyMs')}
                              </div>
                            </TableHead>
                            <TableHead
                              onClick={() => handleSort('totalInputTokens')}
                              className="text-right font-bold text-slate-400 text-[10px] uppercase tracking-wide cursor-pointer hover:bg-slate-100/50 transition-colors select-none"
                            >
                              <div className="flex items-center justify-end">
                                <span>In Tok</span>
                                {renderSortIndicator('totalInputTokens')}
                              </div>
                            </TableHead>
                            <TableHead
                              onClick={() => handleSort('totalOutputTokens')}
                              className="text-right pr-4 font-bold text-slate-400 text-[10px] uppercase tracking-wide cursor-pointer hover:bg-slate-100/50 transition-colors select-none"
                            >
                              <div className="flex items-center justify-end">
                                <span>Out Tok</span>
                                {renderSortIndicator('totalOutputTokens')}
                              </div>
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {sortedAndFilteredModels.length === 0 ? (
                            <TableRow>
                              <TableCell
                                colSpan={7}
                                className="text-center py-8 text-xs font-bold text-slate-400 uppercase select-none tracking-wide"
                              >
                                No matching model statistics
                              </TableCell>
                            </TableRow>
                          ) : (
                            sortedAndFilteredModels.map((m, i) => {
                              const pColor = getPlatformMeta(m.platform)
                              return (
                                <TableRow key={i} className="border-slate-100 hover:bg-slate-50/60 transition-colors">
                                  <TableCell className="pl-4 text-xs font-bold text-slate-800 font-sans tracking-tight">
                                    {m.displayName}
                                  </TableCell>
                                  <TableCell className="text-[10px] select-none">
                                    <span
                                      className={`font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${pColor.bg} ${pColor.border} ${pColor.text}`}
                                    >
                                      {m.platform}
                                    </span>
                                  </TableCell>
                                  <TableCell className="text-right text-xs font-mono font-bold text-slate-700 tabular-nums">
                                    {m.requests}
                                  </TableCell>
                                  <TableCell className="text-right text-xs font-mono font-black text-emerald-600 tabular-nums">
                                    {m.successRate}%
                                  </TableCell>
                                  <TableCell className="text-right text-xs font-mono font-bold text-slate-700 tabular-nums">
                                    {m.avgLatencyMs} ms
                                  </TableCell>
                                  <TableCell className="text-right text-xs font-mono font-semibold text-slate-500 tabular-nums">
                                    {formatTokens(m.totalInputTokens)}
                                  </TableCell>
                                  <TableCell className="text-right pr-4 text-xs font-mono font-semibold text-slate-500 tabular-nums">
                                    {formatTokens(m.totalOutputTokens)}
                                  </TableCell>
                                </TableRow>
                              )
                            })
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                </div>
              )}
            </Panel>
          </div>

          <Panel title="Provider Failure Breakdowns" icon={AlertOctagon}>
            {!errorDist?.byPlatform?.length ? (
              <div className="flex flex-col items-center justify-center py-10 text-center select-none bg-slate-50/40 border border-dashed border-slate-200 rounded-2xl p-6 h-[200px]">
                <div className="size-10 rounded-xl bg-emerald-50 border border-emerald-500/10 flex items-center justify-center text-emerald-500 mb-3 animate-pulse">
                  <ShieldCheck className="size-5" />
                </div>
                <h4 className="text-xs font-bold text-slate-700">All systems 100% stable</h4>
                <p className="text-[11px] text-slate-500 mt-1 max-w-xs leading-relaxed">
                  No gateway errors or downstream API request failures detected across the selected time window.
                </p>
              </div>
            ) : (
              <PlatformErrorsChart data={errorDist.byPlatform} />
            )}
          </Panel>

          <Panel title="Recent Failover Errors Log" icon={AlertOctagon}>
            <ErrorLogsTable errors={errors} />
          </Panel>
        </div>
      </div>
    </div>
  )
}
