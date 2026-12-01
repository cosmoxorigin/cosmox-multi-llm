import { useState, useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/lib/api'
import { PageHeader } from '@/components/layout/page-header'
import { UnifiedKeyCard } from '@/components/features/keys/unified-key-card'
import { KeyForm } from '@/components/features/keys/key-form'
import { ProviderCard } from '@/components/features/keys/provider-card'
import { PLATFORMS } from '@/lib/platforms'
import { ShieldCheck, Key, Search, ExternalLink, Plus } from 'lucide-react'
import type { ApiKey } from '../../../shared/types'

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

export default function KeysPage() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'configured' | 'unconfigured'>('all')
  const [selectedPlatform, setSelectedPlatform] = useState<string>('')
  const formSectionRef = useRef<HTMLElement>(null)

  const { data: keys = [], isLoading } = useQuery<ApiKey[]>({
    queryKey: ['keys'],
    queryFn: () => apiFetch('/api/keys'),
  })

  const { data: healthData } = useQuery<HealthData>({
    queryKey: ['health'],
    queryFn: () => apiFetch('/api/health'),
    refetchInterval: 30000,
  })

  const { data: unifiedKeyData } = useQuery<{ apiKey: string }>({
    queryKey: ['unified-key'],
    queryFn: () => apiFetch('/api/settings/api-key'),
  })

  const regenerateKey = useMutation({
    mutationFn: () => apiFetch('/api/settings/api-key/regenerate', { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['unified-key'] }),
  })

  const addKey = useMutation({
    mutationFn: (body: { platform: string; key: string; label?: string }) =>
      apiFetch('/api/keys', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['keys'] })
      queryClient.invalidateQueries({ queryKey: ['health'] })
      queryClient.invalidateQueries({ queryKey: ['fallback'] })
    },
  })

  const deleteKey = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/keys/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['keys'] })
      queryClient.invalidateQueries({ queryKey: ['health'] })
      queryClient.invalidateQueries({ queryKey: ['fallback'] })
    },
  })

  const checkAll = useMutation({
    mutationFn: () => apiFetch('/api/health/check-all', { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health'] })
      queryClient.invalidateQueries({ queryKey: ['keys'] })
    },
  })

  const checkKey = useMutation({
    mutationFn: (keyId: number) => apiFetch(`/api/health/check/${keyId}`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health'] })
      queryClient.invalidateQueries({ queryKey: ['keys'] })
    },
  })

  const healthKeyMap = new Map<number, { status: string; lastCheckedAt: string | null }>()
  for (const k of healthData?.keys ?? []) healthKeyMap.set(k.id, k)

  const allProviders = PLATFORMS.map((p) => {
    const pKeys = keys.filter((k) => k.platform === p.value)
    return {
      ...p,
      keys: pKeys,
      isConfigured: pKeys.length > 0,
    }
  })

  const configuredCount = allProviders.filter((p) => p.isConfigured).length
  const unconfiguredCount = allProviders.filter((p) => !p.isConfigured).length

  const filteredProviders = allProviders.filter((p) => {
    const matchesSearch =
      p.label.toLowerCase().includes(search.toLowerCase()) ||
      p.value.toLowerCase().includes(search.toLowerCase())

    if (!matchesSearch) return false
    if (filter === 'configured') return p.isConfigured
    if (filter === 'unconfigured') return !p.isConfigured
    return true
  })

  const handleQuickAdd = (platformValue: string) => {
    setSelectedPlatform(platformValue)
    formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in select-none pb-8">
      <PageHeader
        title="API Access & Credential Gateways"
        description="Provision and monitor API authentication keys for downstream LLM provider platforms."
        actions={
          keys.length > 0 && (
            <button
              onClick={() => checkAll.mutate()}
              disabled={checkAll.isPending}
              className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 hover:border-indigo-500/20 text-slate-700 hover:text-indigo-600 rounded-xl text-xs font-bold active:scale-95 transition-all shadow-xs disabled:opacity-50 cursor-pointer min-h-[42px] select-none"
            >
              <ShieldCheck className={`size-4 text-indigo-500 ${checkAll.isPending ? 'animate-pulse' : ''}`} />
              <span>{checkAll.isPending ? 'Verifying health…' : 'Verify Provider Health'}</span>
            </button>
          )
        }
      />

      {/* Access card section */}
      <UnifiedKeyCard
        apiKey={unifiedKeyData?.apiKey ?? ''}
        regeneratePending={regenerateKey.isPending}
        onRegenerate={() => regenerateKey.mutate()}
      />

      {/* Add new credentials form */}
      <KeyForm
        sectionRef={formSectionRef}
        selectedPlatform={selectedPlatform}
        onPlatformChange={setSelectedPlatform}
        onAdd={(body) => addKey.mutate(body)}
        pending={addKey.isPending}
        error={addKey.error as Error | null}
      />

      {/* Provider Vaults Header & Filters Toolbar */}
      <section className="space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              Downstream Provider Vaults
              <span className="text-xs font-mono font-bold text-indigo-600 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-full">
                {configuredCount} / {PLATFORMS.length}
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Manage keys and monitor operational health across all supported model networks.
            </p>
          </div>

          <div className="flex flex-col md:flex-row md:items-center gap-2.5 w-full lg:w-auto">
            {/* Search */}
            <div className="relative w-full md:w-52 lg:w-56">
              <Search className="size-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search provider..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-white border border-slate-200 pl-8.5 pr-3 py-1.5 rounded-xl text-xs font-medium text-slate-700 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 outline-none h-[38px] shadow-xs"
              />
            </div>

            {/* Filter segments */}
            <div className="flex gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs min-h-[38px] items-center flex-nowrap overflow-x-auto max-w-full">
              <button
                onClick={() => setFilter('all')}
                className={`flex-1 sm:flex-initial px-2.5 sm:px-3 py-1 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  filter === 'all'
                    ? 'bg-indigo-50 text-indigo-700 border border-indigo-500/15'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                All ({PLATFORMS.length})
              </button>
              <button
                onClick={() => setFilter('configured')}
                className={`flex-1 sm:flex-initial px-2.5 sm:px-3 py-1 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  filter === 'configured'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-500/15'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Configured ({configuredCount})
              </button>
              <button
                onClick={() => setFilter('unconfigured')}
                className={`flex-1 sm:flex-initial px-2.5 sm:px-3 py-1 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  filter === 'unconfigured'
                    ? 'bg-slate-100 text-slate-800'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Needs Keys ({unconfiguredCount})
              </button>
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="glass-card rounded-3xl p-12 sm:p-16 flex items-center justify-center border border-indigo-500/10">
            <span className="text-xs font-bold text-indigo-500/70 animate-pulse tracking-wide uppercase">
              Retrieving configured credentials…
            </span>
          </div>
        ) : filteredProviders.length === 0 ? (
          <div className="glass-card rounded-3xl p-10 sm:p-12 text-center border border-dashed border-indigo-500/15">
            <div className="size-12 rounded-2xl bg-indigo-50 border border-indigo-500/10 flex items-center justify-center mx-auto text-indigo-500 mb-4 shadow-inner">
              <Key className="size-5" />
            </div>
            <h3 className="text-sm font-bold text-slate-700">No matching providers found</h3>
            <p className="text-xs text-slate-500 mt-1.5 max-w-sm mx-auto leading-relaxed">
              Try adjusting your search query or filter to view other available AI gateways.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6 animate-slide-up">
            {filteredProviders.map((group) => {
              if (group.isConfigured) {
                return (
                  <ProviderCard
                    key={group.value}
                    label={group.label}
                    platformValue={group.value}
                    keys={group.keys}
                    healthKeyMap={healthKeyMap}
                    onCheck={(id) => checkKey.mutate(id)}
                    onDelete={(id) => deleteKey.mutate(id)}
                    checkPending={checkKey.isPending}
                    deletePending={deleteKey.isPending}
                  />
                )
              }

              const Icon = group.icon
              return (
                <div
                  key={group.value}
                  className="rounded-3xl p-5 border border-dashed border-slate-200/90 bg-white/50 hover:bg-white/90 transition-all duration-300 hover:border-indigo-300 flex flex-col justify-between h-full group min-w-0"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 mb-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className={`p-1.5 rounded-lg ${group.bg} ${group.text} shrink-0`}>
                          <Icon className="size-3.5" />
                        </div>
                        <h3 className="text-sm font-bold text-slate-700 group-hover:text-slate-900 truncate">
                          {group.label}
                        </h3>
                      </div>
                      <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full uppercase shrink-0">
                        Unconfigured
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed mb-4">
                      Authenticate with your {group.label} credentials to unlock high-speed inference in your failover queue.
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    {group.docsUrl ? (
                      <a
                        href={group.docsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 hover:underline"
                      >
                        <span>Get Free Key</span>
                        <ExternalLink className="size-3" />
                      </a>
                    ) : (
                      <span className="text-[11px] text-slate-400 font-medium">Public / Anon Access</span>
                    )}
                    <button
                      onClick={() => handleQuickAdd(group.value)}
                      className="text-xs font-bold text-slate-600 hover:text-indigo-600 flex items-center gap-1 cursor-pointer"
                    >
                      <span>Add Key</span>
                      <Plus className="size-3.5" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
