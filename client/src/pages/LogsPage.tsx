import { useQueryClient } from '@tanstack/react-query'
import { useState, Fragment } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '@/lib/api'
import { PageHeader } from '@/components/layout/page-header'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { getPlatformMeta, getGatewayBaseUrl } from '@/lib/platforms'
import {
  Search,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  Flame,
  Database,
  Download,
  Check,
  Terminal,
} from 'lucide-react'

interface RequestLog {
  id: number
  platform: string
  modelId: string
  status: string
  error: string | null
  latencyMs: number
  inputTokens: number
  outputTokens: number
  requestId?: string | null
  keyId?: number | null
  attempt?: number
  createdAt: string
}

export default function LogsPage() {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'error'>('all')
  const [platformFilter, setPlatformFilter] = useState<string>('all')
  const [autoPoll, setAutoPoll] = useState(true)
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [showCleanupModal, setShowCleanupModal] = useState(false)
  const [confirmClearType, setConfirmClearType] = useState<'all' | 'old' | null>(null)
  const [clearing, setClearing] = useState(false)
  const [clearFeedback, setClearFeedback] = useState<string | null>(null)
  const [copiedCurlId, setCopiedCurlId] = useState<number | null>(null)

  const baseUrl = getGatewayBaseUrl()

  const { data: logs = [], refetch, isFetching } = useQuery<RequestLog[]>({
    queryKey: ['debugger-logs'],
    queryFn: () => apiFetch('/api/analytics/requests'),
    refetchInterval: autoPoll ? 4000 : false,
  })

  const queryClient = useQueryClient()
  const handleClearLogs = async (type: 'all' | 'old') => {
    setClearing(true)
    try {
      const res = await apiFetch<{ success: boolean; message: string }>(
        `/api/analytics/clear?type=${type}`,
        { method: 'DELETE' }
      )
      void queryClient.invalidateQueries({ queryKey: ['token-usage'] })
      setClearFeedback(res.message || 'Logs updated.')
      setTimeout(() => setClearFeedback(null), 4000)
      refetch()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to clear logs'
      setClearFeedback(msg)
      setTimeout(() => setClearFeedback(null), 4000)
    } finally {
      setClearing(false)
      setConfirmClearType(null)
      setShowCleanupModal(false)
    }
  }

  const exportLogs = () => {
    const data = JSON.stringify(filteredLogs, null, 2)
    const blob = new Blob([data], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `cosmox-logs-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const copyCurl = (log: RequestLog) => {
    const curl = `curl -X POST "${baseUrl}/chat/completions" \\
  -H "Authorization: Bearer cosmox-your-api-key" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${log.modelId}",
    "messages": [
      {"role": "user", "content": "Hello from debug replay"}
    ]
  }'`
    navigator.clipboard.writeText(curl)
    setCopiedCurlId(log.id)
    setTimeout(() => setCopiedCurlId(null), 2000)
  }

  const platforms = ['all', ...new Set(logs.map((l) => l.platform))]

  const filteredLogs = logs.filter((log) => {
    const matchesSearch =
      log.modelId.toLowerCase().includes(search.toLowerCase()) ||
      log.platform.toLowerCase().includes(search.toLowerCase()) ||
      (log.requestId && log.requestId.toLowerCase().includes(search.toLowerCase())) ||
      (log.error && log.error.toLowerCase().includes(search.toLowerCase()))

    const matchesStatus = statusFilter === 'all' || log.status === statusFilter
    const matchesPlatform = platformFilter === 'all' || log.platform === platformFilter

    return matchesSearch && matchesStatus && matchesPlatform
  })

  function toggleExpand(id: number) {
    setExpandedId(expandedId === id ? null : id)
  }

  const successCount = logs.filter((l) => l.status === 'success').length
  const failureCount = logs.filter((l) => l.status === 'error').length
  const avgLatency =
    logs.length > 0
      ? Math.round(logs.reduce((acc, curr) => acc + curr.latencyMs, 0) / logs.length)
      : 0

  const renderExpandedDetails = (log: RequestLog) => {
    const isSuccess = log.status === 'success'
    const pColor = getPlatformMeta(log.platform)

    return (
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 text-xs font-bold text-slate-400 border-b border-slate-100 pb-3.5 select-none">
          <div className="flex flex-col min-w-0">
            <span className="text-[10px] uppercase tracking-wide">Record ID</span>
            <span className="text-slate-800 font-mono text-xs mt-1 font-bold">#{log.id}</span>
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[10px] uppercase tracking-wide">Input Tokens</span>
            <span className="text-slate-800 font-mono text-xs mt-1 font-bold">{log.inputTokens} tok</span>
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[10px] uppercase tracking-wide">Output Tokens</span>
            <span className="text-slate-800 font-mono text-xs mt-1 font-bold">{log.outputTokens} tok</span>
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[10px] uppercase tracking-wide">Trace Request ID</span>
            <span className="text-slate-800 font-mono text-[11px] mt-1 font-bold truncate" title={log.requestId ?? undefined}>
              {log.requestId || '—'}
            </span>
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[10px] uppercase tracking-wide">Provider Key</span>
            <span className="text-slate-800 font-mono text-xs mt-1 font-bold">
              {log.keyId ? `#${log.keyId}` : 'Auto / Custom'}
            </span>
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[10px] uppercase tracking-wide">Failover Attempt</span>
            <span className="text-slate-800 font-mono text-xs mt-1 font-bold">
              Attempt #{(log.attempt ?? 0) + 1}
            </span>
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[10px] uppercase tracking-wide">Timestamp</span>
            <span className="text-slate-800 font-mono text-[11px] mt-1 font-bold break-words">
              {new Date(log.createdAt).toLocaleString()}
            </span>
          </div>
        </div>

        <div className="flex flex-col">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
            <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400 select-none">
              {isSuccess ? 'Routing Diagnostics' : 'Reroute Failure Traceback'}
            </span>
            <button
              onClick={(e) => {
                e.stopPropagation()
                copyCurl(log)
              }}
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 text-xs font-bold text-slate-600 hover:text-indigo-600 transition-all cursor-pointer shadow-xs whitespace-nowrap"
              title="Copy reproducible cURL request to clipboard"
            >
              {copiedCurlId === log.id ? (
                <Check className="size-3 text-emerald-600" />
              ) : (
                <Terminal className="size-3 text-slate-500" />
              )}
              <span>{copiedCurlId === log.id ? 'cURL Copied!' : 'Copy cURL'}</span>
            </button>
          </div>

          {isSuccess ? (
            <div className="text-xs text-slate-600 font-medium leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-100 break-words">
              Request completed successfully via{' '}
              <span
                className={`font-bold px-2 py-0.5 rounded-full border mx-0.5 text-[10px] uppercase select-none ${pColor.bg} ${pColor.border} ${pColor.text}`}
              >
                {log.platform}
              </span>{' '}
              using{' '}
              <span className="font-mono font-bold text-slate-800 bg-white border border-slate-200 px-1.5 py-0.5 rounded-md mx-0.5 break-all">
                {log.modelId}
              </span>{' '}
              in{' '}
              <span className="font-mono font-extrabold text-indigo-700 bg-indigo-50 border border-indigo-100 px-1.5 py-0.5 rounded-md mx-0.5">
                {log.latencyMs}ms
              </span>
              .
            </div>
          ) : (
            <div className="space-y-2">
              <div className="text-xs text-rose-700 font-semibold leading-relaxed flex items-center gap-1.5 select-none">
                <AlertTriangle className="size-4 shrink-0 text-rose-500" />
                <span>Downstream Provider Error Captured:</span>
              </div>
              <pre className="p-3.5 bg-rose-50/70 border border-rose-200 rounded-2xl text-xs font-mono text-rose-800 whitespace-pre-wrap break-words leading-relaxed shadow-inner">
                {log.error ?? 'Unknown error occurred during proxy completions.'}
              </pre>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in pb-8 select-none">
      <PageHeader title="Request logs" description="Inspect each request and see which model handled it."
        actions={
          <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
            <button
              onClick={() => setAutoPoll(!autoPoll)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer min-h-[40px] select-none ${
                autoPoll
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-500/20 shadow-xs'
                  : 'bg-white text-slate-500 border-slate-200 hover:text-slate-800'
              }`}
            >
              <span className={`size-2 rounded-full bg-current ${autoPoll ? 'animate-pulse' : ''}`} />
              <span>{autoPoll ? 'Live Streaming' : 'Stream Paused'}</span>
            </button>

            <button
              onClick={() => refetch()}
              disabled={isFetching}
              className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-800 active:scale-95 transition-all disabled:opacity-50 cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center shadow-xs"
              title="Refresh Logs"
              aria-label="Refresh Logs"
            >
              <RefreshCw className={`size-4 ${isFetching ? 'animate-spin text-indigo-500' : ''}`} />
            </button>

            {logs.length > 0 && (
              <button
                onClick={exportLogs}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 active:scale-95 transition-all cursor-pointer min-h-[40px] shadow-xs text-xs font-bold"
                title="Export logs as JSON file"
              >
                <Download className="size-4 text-slate-400" />
                <span>Export JSON</span>
              </button>
            )}

            {/* Database Actions Toggle */}
            <div className="relative">
              <button
                onClick={() => {
                  setConfirmClearType(null)
                  setShowCleanupModal(!showCleanupModal)
                }}
                disabled={clearing}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 active:scale-95 transition-all disabled:opacity-50 cursor-pointer min-h-[40px] shadow-xs"
                title="Manage Database Storage"
              >
                <Database className="size-4 shrink-0 text-slate-500" />
                <span className="text-xs font-bold">Manage Logs</span>
              </button>

              {showCleanupModal && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => {
                      setShowCleanupModal(false)
                      setConfirmClearType(null)
                    }}
                  />
                  <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-indigo-500/15 bg-white p-2.5 shadow-xl z-50 animate-slide-up flex flex-col gap-1.5">
                    <div className="px-2.5 py-1.5 border-b border-slate-100 select-none">
                      <p className="text-[10px] uppercase font-extrabold text-slate-400">Database Cleanup</p>
                    </div>

                    {confirmClearType ? (
                      <div className="p-2 space-y-2.5">
                        <p className="text-xs font-semibold text-slate-700 leading-snug">
                          {confirmClearType === 'all'
                            ? 'Delete ALL request logs permanently?'
                            : 'Prune request logs older than 7 days?'}
                        </p>
                        <div className="flex gap-2">
                          <button
                            onClick={() => setConfirmClearType(null)}
                            disabled={clearing}
                            className="flex-1 py-1.5 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => handleClearLogs(confirmClearType)}
                            disabled={clearing}
                            className="flex-1 py-1.5 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            {clearing ? 'Clearing…' : 'Confirm'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <button
                          onClick={() => setConfirmClearType('old')}
                          className="w-full text-left px-3 py-2 hover:bg-amber-50 hover:text-amber-700 text-slate-700 font-bold rounded-lg text-xs transition-colors flex items-center gap-2 cursor-pointer"
                        >
                          <RefreshCw className="size-3.5 shrink-0 text-amber-500" />
                          <span>Prune Logs &gt; 7 Days</span>
                        </button>
                        <button
                          onClick={() => setConfirmClearType('all')}
                          className="w-full text-left px-3 py-2 hover:bg-rose-50 hover:text-rose-700 text-rose-600 font-bold rounded-lg text-xs transition-colors flex items-center gap-2 cursor-pointer"
                        >
                          <History className="size-3.5 shrink-0 text-rose-500" />
                          <span>Clear All Logs</span>
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        }
      />

      {clearFeedback && (
        <div className="p-3.5 rounded-2xl border border-indigo-200 bg-indigo-50/90 text-xs font-bold text-indigo-800 flex items-center justify-between animate-fade-in">
          <span>{clearFeedback}</span>
        </div>
      )}

      {/* Bento summary statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="glass-card p-3.5 sm:p-4 pl-4.5 sm:pl-5 rounded-2xl relative overflow-hidden shadow-lg border border-indigo-500/10 hover:shadow-indigo-500/5 hover:-translate-y-0.5 transition-all min-w-0">
          <div className="absolute left-0 top-3 bottom-3 w-1 rounded-r-lg bg-emerald-500" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
              Success
            </span>
            <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 shrink-0">
              <CheckCircle2 className="size-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-lg sm:text-xl font-extrabold text-slate-800 tabular-nums leading-none">
              {successCount} requests
            </span>
          </div>
        </div>

        <div className="glass-card p-3.5 sm:p-4 pl-4.5 sm:pl-5 rounded-2xl relative overflow-hidden shadow-lg border border-indigo-500/10 hover:shadow-indigo-500/5 hover:-translate-y-0.5 transition-all min-w-0">
          <div className="absolute left-0 top-3 bottom-3 w-1 rounded-r-lg bg-rose-500" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
              Failovers
            </span>
            <div className="p-1.5 rounded-lg bg-rose-500/10 text-rose-600 shrink-0">
              <AlertTriangle className="size-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-lg sm:text-xl font-extrabold text-slate-800 tabular-nums leading-none">
              {failureCount} reroutes
            </span>
          </div>
        </div>

        <div className="glass-card p-3.5 sm:p-4 pl-4.5 sm:pl-5 rounded-2xl relative overflow-hidden shadow-lg border border-indigo-500/10 hover:shadow-indigo-500/5 hover:-translate-y-0.5 transition-all min-w-0">
          <div className="absolute left-0 top-3 bottom-3 w-1 rounded-r-lg bg-indigo-500" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
              Avg Latency
            </span>
            <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-600 shrink-0">
              <Flame className="size-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-lg sm:text-xl font-extrabold text-slate-800 tabular-nums leading-none">
              {avgLatency} ms
            </span>
          </div>
        </div>
      </div>

      {/* Filters and Search toolbar */}
      <div className="glass-card rounded-3xl p-3.5 sm:p-4 shadow-xl border border-indigo-500/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 w-full lg:max-w-lg">
          <Search className="size-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search model, platform, or error..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-white border border-slate-200 hover:border-slate-300 pl-10 pr-4 py-2 rounded-xl text-xs font-semibold focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/5 outline-none shadow-xs transition-all text-slate-700 h-[40px]"
          />
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
          <div className="flex gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs min-h-[40px] items-center">
            {(['all', 'success', 'error'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all uppercase select-none cursor-pointer ${
                  statusFilter === s
                    ? s === 'error'
                      ? 'bg-rose-50 text-rose-700 border border-rose-500/20 shadow-xs'
                      : 'bg-indigo-50 text-indigo-700 border border-indigo-500/20 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {s === 'error' ? 'Errors' : s === 'success' ? 'Success' : 'All'}
              </button>
            ))}
          </div>

          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            className="w-full sm:w-auto bg-white border border-slate-200 hover:border-slate-300 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 uppercase tracking-wide focus:border-indigo-500 outline-none shadow-xs h-[40px] cursor-pointer"
          >
            {platforms.map((p) => (
              <option key={p} value={p} className="text-xs font-medium text-slate-700 py-2">
                {p === 'all' ? 'All Providers' : p.toUpperCase()}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Debugger logs view */}
      <section className="space-y-4">
        {filteredLogs.length === 0 ? (
          <div className="glass-card rounded-3xl p-10 sm:p-12 text-center border border-dashed border-indigo-500/15 min-h-[200px] flex flex-col justify-center items-center">
            <div className="size-12 rounded-2xl bg-indigo-50 border border-indigo-500/10 flex items-center justify-center text-indigo-500 mb-4 shadow-inner animate-pulse">
              <History className="size-5" />
            </div>
            <h3 className="text-sm font-bold text-slate-700">No matching requests</h3>
            <p className="text-xs text-slate-500 mt-1.5 max-w-sm mx-auto leading-relaxed">
              Send a message in Chat to see your first request here.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile & Tablet (< lg) Responsive Card Stream — zero horizontal scroll, clean inline expansion */}
            <div className="lg:hidden space-y-2.5 animate-slide-up">
              {filteredLogs.map((log) => {
                const isExpanded = expandedId === log.id
                const isSuccess = log.status === 'success'
                const pColor = getPlatformMeta(log.platform)
                const isFast = log.latencyMs < 600
                const isSlow = log.latencyMs > 2500

                return (
                  <div
                    key={log.id}
                    className={`rounded-2xl border bg-white/90 shadow-sm overflow-hidden transition-colors ${
                      isExpanded ? 'border-indigo-500/25 bg-indigo-50/[0.15]' : 'border-indigo-500/10'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleExpand(log.id)}
                      className="w-full text-left p-3.5 flex flex-col gap-2 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[9px] uppercase font-bold tracking-wide ${
                              isSuccess
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-500/20'
                                : 'bg-rose-50 text-rose-700 border-rose-500/20'
                            }`}
                          >
                            <span className={`size-1.5 rounded-full ${isSuccess ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                            <span>{log.status === 'success' ? '200 OK' : 'Error'}</span>
                          </span>
                          <span
                            className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${pColor.bg} ${pColor.border} ${pColor.text}`}
                          >
                            {log.platform}{typeof log.attempt === 'number' && log.attempt > 0 ? ` · Retry #${log.attempt + 1}` : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`text-xs font-mono font-bold tabular-nums ${
                              isFast ? 'text-emerald-600' : isSlow ? 'text-amber-600' : 'text-slate-600'
                            }`}
                          >
                            {log.latencyMs}ms
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="size-4 text-slate-400" />
                          ) : (
                            <ChevronDown className="size-4 text-slate-400" />
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-bold text-slate-800 truncate min-w-0">
                          {log.modelId}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400 shrink-0 tabular-nums">
                          {new Date(log.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </span>
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="px-3.5 pb-3.5 pt-1 border-t border-indigo-500/10">
                        {renderExpandedDetails(log)}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Desktop (lg+) Full Table */}
            <div className="hidden lg:block overflow-hidden rounded-3xl border border-indigo-500/10 bg-white/85 backdrop-blur-md shadow-xl animate-slide-up">
              <Table>
                <TableHeader className="bg-slate-50/70 border-b border-slate-100">
                  <TableRow className="border-indigo-500/[0.03] hover:bg-transparent">
                    <TableHead className="w-[40px]"></TableHead>
                    <TableHead className="font-bold text-slate-400 text-[10px] uppercase tracking-wide pl-4 w-[110px]">
                      Status
                    </TableHead>
                    <TableHead className="font-bold text-slate-400 text-[10px] uppercase tracking-wide w-[120px]">
                      Provider
                    </TableHead>
                    <TableHead className="font-bold text-slate-400 text-[10px] uppercase tracking-wide min-w-[180px]">
                      Routed Model
                    </TableHead>
                    <TableHead className="text-right font-bold text-slate-400 text-[10px] uppercase tracking-wide w-[100px]">
                      Latency
                    </TableHead>
                    <TableHead className="text-right font-bold text-slate-400 text-[10px] uppercase tracking-wide w-[100px]">
                      Tokens
                    </TableHead>
                    <TableHead className="text-right pr-6 font-bold text-slate-400 text-[10px] uppercase tracking-wide w-[105px]">
                      Time
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLogs.map((log) => {
                    const isExpanded = expandedId === log.id
                    const isSuccess = log.status === 'success'
                    const pColor = getPlatformMeta(log.platform)
                    const isFast = log.latencyMs < 600
                    const isSlow = log.latencyMs > 2500

                    return (
                      <Fragment key={log.id}>
                        <TableRow
                          onClick={() => toggleExpand(log.id)}
                          className={`border-indigo-500/[0.04] cursor-pointer hover:bg-indigo-50/[0.15] transition-colors ${
                            isExpanded ? 'bg-indigo-50/[0.25]' : ''
                          }`}
                        >
                          <TableCell className="text-center">
                            {isExpanded ? (
                              <ChevronUp className="size-4 text-slate-400 mx-auto" />
                            ) : (
                              <ChevronDown className="size-4 text-slate-400 mx-auto" />
                            )}
                          </TableCell>
                          <TableCell className="pl-4">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[9px] uppercase font-bold tracking-wide select-none ${
                                isSuccess
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-500/20'
                                  : 'bg-rose-50 text-rose-700 border-rose-500/20'
                              }`}
                            >
                              <span className={`size-1.5 rounded-full ${isSuccess ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                              <span>{log.status === 'success' ? '200 OK' : 'Error'}</span>
                            </span>
                          </TableCell>
                          <TableCell className="text-[10px] select-none">
                            <span
                              className={`font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${pColor.bg} ${pColor.border} ${pColor.text}`}
                            >
                              {log.platform}{typeof log.attempt === 'number' && log.attempt > 0 ? ` · Retry #${log.attempt + 1}` : ''}
                            </span>
                          </TableCell>
                          <TableCell className="text-xs font-bold text-slate-800 font-mono truncate max-w-[280px]" title={log.modelId}>
                            <span className="truncate">{log.modelId}</span>
                            {typeof log.attempt === 'number' && log.attempt > 0 && (
                              <span className="ml-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-50 border border-amber-500/20 text-amber-700">
                                Retry #{log.attempt + 1}
                              </span>
                            )}
                            {log.requestId && (
                              <span className="ml-1.5 text-[9px] font-mono text-slate-400">
                                [{log.requestId}]
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-right text-xs font-mono font-bold tabular-nums">
                            <span className={isFast ? 'text-emerald-600' : isSlow ? 'text-amber-600' : 'text-slate-600'}>
                              {log.latencyMs} ms
                            </span>
                          </TableCell>
                          <TableCell className="text-right text-xs font-mono font-semibold text-slate-500 tabular-nums">
                            {log.inputTokens + log.outputTokens > 0 ? (
                              <span title={`${log.inputTokens} prompt / ${log.outputTokens} completion`}>
                                {log.inputTokens + log.outputTokens}
                              </span>
                            ) : (
                              <span className="text-slate-300 font-bold">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right pr-6 text-xs font-mono font-medium text-slate-400 tabular-nums">
                            {new Date(log.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                            })}
                          </TableCell>
                        </TableRow>

                        {isExpanded && (
                          <TableRow className="border-indigo-500/[0.04] bg-indigo-50/[0.08] hover:bg-indigo-50/[0.08]">
                            <TableCell colSpan={7} className="px-6 py-4 whitespace-normal">
                              {renderExpandedDetails(log)}
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
