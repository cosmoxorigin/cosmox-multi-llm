import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { apiFetch } from '@/lib/api'
import { PageHeader } from '@/components/layout/page-header'
import { TokenUsageBar } from '@/components/features/fallback/token-budget-bar'
import { SortableModelRow } from '@/components/features/fallback/fallback-row'
import { Shuffle, Check, ShieldAlert, Brain, Zap, Coins, Search, CheckCheck, Ban, Sparkles, RefreshCw } from 'lucide-react'

interface FallbackEntry {
  modelDbId: number
  priority: number
  effectivePriority: number
  penalty: number
  rateLimitHits: number
  enabled: boolean
  platform: string
  modelId: string
  displayName: string
  intelligenceRank: number
  speedRank: number
  sizeLabel: string
  rpmLimit: number | null
  rpdLimit: number | null
  monthlyTokenBudget: string
  keyCount: number
  supportsTools?: boolean
  supportsVision?: boolean
  supportsReasoning?: boolean
}

interface TokenUsageData {
  totalBudget: number
  totalUsed: number
  models: { displayName: string; platform: string; budget: number }[]
}

export default function FallbackPage() {
  const queryClient = useQueryClient()
  const [localEntries, setLocalEntries] = useState<FallbackEntry[] | null>(null)
  const [search, setSearch] = useState('')
  const [syncMessage, setSyncMessage] = useState<string | null>(null)

  const syncMutation = useMutation({
    mutationFn: () => apiFetch<{
      checked: number
      added: Array<{ platform: string; modelId: string }>
      disabled: Array<{ platform: string; modelId: string }>
      reactivated: Array<{ platform: string; modelId: string }>
    }>('/api/models/sync', { method: 'POST' }),
    onSuccess: (res) => {
      for (const k of ['fallback', 'chat-models', 'models', 'checks']) {
        void queryClient.invalidateQueries({ queryKey: [k] })
      }
      setSyncMessage(`Synced live free catalogs (${res.checked} checked, +${res.added.length} added, +${res.reactivated.length} restored, -${res.disabled.length} disabled).`)
      setTimeout(() => setSyncMessage(null), 6000)
    },
    onError: (err: Error) => {
      setSyncMessage(`Sync failed: ${err.message}`)
      setTimeout(() => setSyncMessage(null), 6000)
    },
  })

  const { data: entries = [], isLoading } = useQuery<FallbackEntry[]>({
    queryKey: ['fallback'],
    queryFn: () => apiFetch('/api/fallback'),
  })

  const { data: tokenUsage } = useQuery<TokenUsageData>({
    queryKey: ['fallback', 'token-usage'],
    queryFn: () => apiFetch('/api/fallback/token-usage'),
  })

  const saveMutation = useMutation({
    mutationFn: (data: { modelDbId: number; priority: number; enabled: boolean }[]) =>
      apiFetch('/api/fallback', { method: 'PUT', body: JSON.stringify(data) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fallback'] })
      setLocalEntries(null)
    },
  })

  const sortMutation = useMutation({
    mutationFn: (preset: string) =>
      apiFetch(`/api/fallback/sort/${preset}`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fallback'] })
      setLocalEntries(null)
    },
  })

  const allEntries = localEntries ?? entries
  const configuredEntries = allEntries.filter((e) => e.keyCount > 0)
  const unconfiguredPlatforms = [
    ...new Set(allEntries.filter((e) => e.keyCount === 0).map((e) => e.platform)),
  ]

  const enabledCount = configuredEntries.filter((e) => e.enabled).length
  const isFiltering = search.trim().length > 0

  const displayEntries = isFiltering
    ? configuredEntries.filter(
        (e) =>
          e.displayName.toLowerCase().includes(search.toLowerCase()) ||
          e.modelId.toLowerCase().includes(search.toLowerCase()) ||
          e.platform.toLowerCase().includes(search.toLowerCase())
      )
    : configuredEntries

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return

    const oldIndex = configuredEntries.findIndex((e) => e.modelDbId === active.id)
    const newIndex = configuredEntries.findIndex((e) => e.modelDbId === over.id)
    if (oldIndex === -1 || newIndex === -1) return

    const reorderedVisible = arrayMove(configuredEntries, oldIndex, newIndex)
    const unconfigured = allEntries.filter((e) => e.keyCount === 0)
    const merged = [
      ...reorderedVisible.map((e, i) => ({ ...e, priority: i + 1 })),
      ...unconfigured.map((e, i) => ({ ...e, priority: reorderedVisible.length + i + 1 })),
    ]
    setLocalEntries(merged)
  }

  function handleToggle(modelDbId: number, enabled: boolean) {
    const updated = allEntries.map((e) =>
      e.modelDbId === modelDbId ? { ...e, enabled } : e
    )
    setLocalEntries(updated)
  }

  function handleToggleAll(enabled: boolean) {
    const updated = allEntries.map((e) =>
      e.keyCount > 0 ? { ...e, enabled } : e
    )
    setLocalEntries(updated)
  }

  function handleSave() {
    if (!localEntries) return
    saveMutation.mutate(
      allEntries.map((e) => ({
        modelDbId: e.modelDbId,
        priority: e.priority,
        enabled: e.enabled,
      }))
    )
  }

  const hasChanges = localEntries !== null

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in select-none pb-8">
      <PageHeader title="Model routing" description="Drag models into priority order. If one fails, the next model takes over."
        actions={
          <div className="flex gap-1 flex-wrap items-center bg-white border border-slate-200 p-1 rounded-xl shadow-xs min-h-[44px] w-full sm:w-auto">
            <button
              onClick={() => sortMutation.mutate('intelligence')}
              disabled={sortMutation.isPending}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-purple-50 text-[11px] font-bold text-slate-600 hover:text-purple-700 transition-all active:scale-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              title="Sort chain prioritizing highest intelligence reasoning benchmarks"
            >
              <Brain className="size-3.5 text-purple-500 shrink-0" />
              <span>Quality</span>
            </button>
            <button
              onClick={() => sortMutation.mutate('speed')}
              disabled={sortMutation.isPending}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-indigo-50 text-[11px] font-bold text-slate-600 hover:text-indigo-700 transition-all active:scale-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              title="Sort chain prioritizing lowest latency endpoints"
            >
              <Zap className="size-3.5 text-indigo-500 shrink-0" />
              <span>Speed</span>
            </button>
            <button
              onClick={() => sortMutation.mutate('budget')}
              disabled={sortMutation.isPending}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-emerald-50 text-[11px] font-bold text-slate-600 hover:text-emerald-700 transition-all active:scale-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              title="Sort chain prioritizing maximum free token quotas"
            >
              <Coins className="size-3.5 text-emerald-500 shrink-0" />
              <span>Budget</span>
            </button>
            <button
              onClick={() => syncMutation.mutate()}
              disabled={syncMutation.isPending}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-sky-50 text-[11px] font-bold text-slate-600 hover:text-sky-700 transition-all active:scale-95 disabled:opacity-50 cursor-pointer whitespace-nowrap border-l border-slate-100"
              title="Discover new $0 live free models and prune deprecated ones"
            >
              <RefreshCw className={`size-3.5 text-sky-500 shrink-0 ${syncMutation.isPending ? 'animate-spin' : ''}`} />
              <span>{syncMutation.isPending ? 'Syncing…' : 'Sync free'}</span>
            </button>
          </div>
        }
      />

      {syncMessage && (
        <div role="status" className="px-3.5 py-2.5 rounded-xl bg-sky-50 border border-sky-200 text-xs font-semibold text-sky-800">
          {syncMessage}
        </div>
      )}

      {/* Allocation status bar */}
      {tokenUsage && tokenUsage.totalBudget > 0 && <TokenUsageBar data={tokenUsage} />}

      {/* Main Sortable Lists */}
      <section className="space-y-4">
        {/* Controls Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2 flex-wrap">
              Model priority
              <span className="text-xs font-mono font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2.5 py-0.5 rounded-full">
                {enabledCount} / {configuredEntries.length} Active
              </span>
            </h2>
          </div>

          <div className="flex flex-col xs:flex-row sm:flex-row items-stretch sm:items-center gap-2.5">
            {/* Search */}
            <div className="relative w-full sm:w-56">
              <Search className="size-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search chain models..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-white border border-slate-200 pl-8.5 pr-3 py-1.5 rounded-xl text-xs font-medium text-slate-700 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 outline-none h-[38px] shadow-xs"
              />
            </div>

            {/* Quick Toggle All Buttons */}
            {configuredEntries.length > 0 && (
              <div className="flex items-center gap-1 border border-slate-200 bg-white p-1 rounded-xl shadow-xs min-h-[38px] shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggleAll(true)}
                  className="flex-1 sm:flex-initial justify-center px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Enable all configured models in the chain"
                >
                  <CheckCheck className="size-3 text-emerald-500" />
                  <span>All On</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleAll(false)}
                  className="flex-1 sm:flex-initial justify-center px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Disable all models"
                >
                  <Ban className="size-3 text-rose-500" />
                  <span>All Off</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Unsaved Change Banner */}
        {hasChanges && (
          <div className="p-3.5 sm:p-4 bg-indigo-50/95 border border-indigo-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm animate-slide-up">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-indigo-600 shrink-0" />
              <span className="text-xs font-bold text-indigo-900">
                You have unsaved changes to the routing order.
              </span>
            </div>
            <div className="flex items-center gap-2 self-end sm:self-center">
              <button
                onClick={() => setLocalEntries(null)}
                className="px-3.5 py-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-600 rounded-xl transition-all cursor-pointer shadow-xs"
              >
                Discard
              </button>
              <button
                onClick={handleSave}
                disabled={saveMutation.isPending}
                className="px-4 py-1.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-bold rounded-xl shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Check className="size-3.5" />
                <span>{saveMutation.isPending ? 'Saving...' : 'Save Routing Order'}</span>
              </button>
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="glass-card rounded-3xl p-12 sm:p-16 flex items-center justify-center border border-indigo-500/10">
            <span className="text-xs font-bold text-indigo-500/70 animate-pulse tracking-wide uppercase">
              Loading routing orders…
            </span>
          </div>
        ) : configuredEntries.length === 0 ? (
          <div className="glass-card rounded-3xl p-10 sm:p-12 text-center border border-dashed border-indigo-500/15 min-h-[220px] flex flex-col justify-center items-center">
            <div className="size-12 rounded-2xl bg-indigo-50 border border-indigo-500/10 flex items-center justify-center text-indigo-500 mb-4 shadow-inner animate-pulse">
              <Shuffle className="size-5" />
            </div>
            <h3 className="text-sm font-bold text-slate-700">No models connected</h3>
            <p className="text-xs text-slate-500 mt-1.5 max-w-sm mx-auto leading-relaxed">

              <Link to="/keys" className="text-indigo-600 font-bold hover:underline">
                Add an API key
              </Link>{' '}
              to choose your models.
            </p>
          </div>
        ) : displayEntries.length === 0 ? (
          <div className="glass-card rounded-3xl p-10 text-center border border-dashed border-slate-200 flex flex-col justify-center items-center">
            <p className="text-xs font-bold text-slate-500">No models match "{search}"</p>
          </div>
        ) : (
          <>
            <div className="space-y-3 animate-slide-up">
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={displayEntries.map((e) => e.modelDbId)}
                  strategy={verticalListSortingStrategy}
                >
                  {displayEntries.map((entry) => {
                    const trueRank =
                      configuredEntries.findIndex((c) => c.modelDbId === entry.modelDbId) + 1
                    return (
                      <SortableModelRow
                        key={entry.modelDbId}
                        entry={entry}
                        rank={trueRank}
                        dragDisabled={isFiltering}
                        onToggle={handleToggle}
                      />
                    )
                  })}
                </SortableContext>
              </DndContext>
            </div>

            {unconfiguredPlatforms.length > 0 && (
              <div className="flex items-start sm:items-center gap-2 text-[10px] uppercase tracking-wider font-bold text-slate-500 bg-slate-50/70 border border-slate-200/70 px-4 py-3 rounded-2xl select-none animate-fade-in relative pl-6 mt-4">
                <div className="absolute left-0 top-3 bottom-3 w-1 rounded-r-lg bg-slate-300" />
                <ShieldAlert className="size-4 text-slate-400 shrink-0 mt-0.5 sm:mt-0" />
                <span className="leading-relaxed">
                  Bypassed Platforms (missing credentials): {unconfiguredPlatforms.join(', ')}
                </span>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  )
}
