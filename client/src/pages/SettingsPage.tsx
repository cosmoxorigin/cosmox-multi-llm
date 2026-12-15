import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  KeyRound, Copy, Check, RefreshCw, Plus, Trash2, Database, Bell,
  Server, Sun, Moon, Send, PlugZap, Eye, EyeOff,
} from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { getGatewayBaseUrl } from '@/lib/platforms'
import { useTheme } from '@/lib/theme'
import type { CustomProvider, GatewayKey, GatewayPreferences } from '../../../shared/types'

type WebhookEventName = 'key_invalid' | 'rate_limited' | 'exhausted'

export default function SettingsPage() {
  const queryClient = useQueryClient()
  const { theme, setTheme } = useTheme()
  const gatewayBase = getGatewayBaseUrl()

  // Master API Key
  const { data: keyData } = useQuery<{ apiKey: string }>({
    queryKey: ['unified-key'],
    queryFn: () => apiFetch('/api/settings/api-key'),
  })
  const [revealMaster, setRevealMaster] = useState(false)
  const [copiedKey, setCopiedKey] = useState(false)
  const [statusBanner, setStatusBanner] = useState<{ ok: boolean; text: string } | null>(null)

  const regenMutation = useMutation({
    mutationFn: () => apiFetch<{ apiKey: string }>('/api/settings/api-key/regenerate', { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['unified-key'] })
      setStatusBanner({ ok: true, text: 'Master gateway key regenerated.' })
    },
    onError: (err: Error) => setStatusBanner({ ok: false, text: err.message }),
  })

  // Scoped Gateway Keys
  const { data: gatewayKeys = [] } = useQuery<GatewayKey[]>({
    queryKey: ['gateway-keys'],
    queryFn: () => apiFetch('/api/settings/gateway-keys'),
  })
  const [gkName, setGkName] = useState('')
  const [gkRpm, setGkRpm] = useState('')
  const [gkRpd, setGkRpd] = useState('')
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<string | null>(null)

  const createGk = useMutation({
    mutationFn: () => apiFetch<GatewayKey & { apiKey: string }>('/api/settings/gateway-keys', {
      method: 'POST',
      body: JSON.stringify({
        name: gkName.trim(),
        rpmLimit: gkRpm.trim() ? Number(gkRpm) : null,
        rpdLimit: gkRpd.trim() ? Number(gkRpd) : null,
      }),
    }),
    onSuccess: (created) => {
      setNewlyCreatedKey(created.apiKey)
      setGkName('')
      setGkRpm('')
      setGkRpd('')
      void queryClient.invalidateQueries({ queryKey: ['gateway-keys'] })
    },
    onError: (err: Error) => setStatusBanner({ ok: false, text: err.message }),
  })

  const toggleGk = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) =>
      apiFetch(`/api/settings/gateway-keys/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['gateway-keys'] }),
  })

  const deleteGk = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/settings/gateway-keys/${id}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['gateway-keys'] }),
  })

  // Cache & Webhook Preferences
  const { data: prefs } = useQuery<GatewayPreferences>({
    queryKey: ['gateway-preferences'],
    queryFn: () => apiFetch('/api/settings/preferences'),
  })
  const [cacheEnabled, setCacheEnabled] = useState(false)
  const [cacheTtl, setCacheTtl] = useState('3600')
  const [webhookUrl, setWebhookUrl] = useState('')
  const [webhookEvents, setWebhookEvents] = useState<WebhookEventName[]>(['key_invalid', 'rate_limited', 'exhausted'])

  useEffect(() => {
    if (!prefs) return
    setCacheEnabled(prefs.cacheEnabled)
    setCacheTtl(String(prefs.cacheTtlSeconds))
    setWebhookUrl(prefs.webhookUrl)
    setWebhookEvents(prefs.webhookEvents as WebhookEventName[])
  }, [prefs])

  const savePrefs = useMutation({
    mutationFn: () => apiFetch<GatewayPreferences>('/api/settings/preferences', {
      method: 'PUT',
      body: JSON.stringify({
        cacheEnabled,
        cacheTtlSeconds: Number(cacheTtl) || 3600,
        webhookUrl: webhookUrl.trim(),
        webhookEvents,
      }),
    }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['gateway-preferences'] })
      setStatusBanner({ ok: true, text: 'Gateway preferences saved.' })
    },
    onError: (err: Error) => setStatusBanner({ ok: false, text: err.message }),
  })

  const clearCache = useMutation({
    mutationFn: () => apiFetch<{ cleared: number }>('/api/settings/cache', { method: 'DELETE' }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['gateway-preferences'] })
      setStatusBanner({ ok: true, text: `Cleared ${res.cleared} cached responses.` })
    },
    onError: (err: Error) => setStatusBanner({ ok: false, text: err.message }),
  })

  const testWebhook = useMutation({
    mutationFn: () => apiFetch('/api/settings/webhook/test', { method: 'POST' }),
    onSuccess: () => setStatusBanner({ ok: true, text: 'Test webhook delivered successfully.' }),
    onError: (err: Error) => setStatusBanner({ ok: false, text: err.message }),
  })

  // Custom / Local Fallback Endpoints
  const { data: customProviders = [] } = useQuery<CustomProvider[]>({
    queryKey: ['custom-providers'],
    queryFn: () => apiFetch('/api/custom-providers'),
  })
  const [cpName, setCpName] = useState('')
  const [cpKind, setCpKind] = useState<'local' | 'custom'>('local')
  const [cpBaseUrl, setCpBaseUrl] = useState('http://127.0.0.1:11434/v1')
  const [cpModelId, setCpModelId] = useState('')
  const [cpApiKey, setCpApiKey] = useState('')
  const [cpTools, setCpTools] = useState(true)
  const [cpVision, setCpVision] = useState(false)
  const [cpTestStatus, setCpTestStatus] = useState<Record<number, string>>({})

  const createCustom = useMutation({
    mutationFn: () => apiFetch('/api/custom-providers', {
      method: 'POST',
      body: JSON.stringify({
        name: cpName.trim(),
        kind: cpKind,
        baseUrl: cpBaseUrl.trim(),
        modelId: cpModelId.trim(),
        apiKey: cpApiKey.trim() || undefined,
        supportsTools: cpTools,
        supportsVision: cpVision,
      }),
    }),
    onSuccess: () => {
      setCpName('')
      setCpModelId('')
      setCpApiKey('')
      void queryClient.invalidateQueries({ queryKey: ['custom-providers'] })
      setStatusBanner({ ok: true, text: 'Local / Custom fallback endpoint added.' })
    },
    onError: (err: Error) => setStatusBanner({ ok: false, text: err.message }),
  })

  const toggleCustom = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) =>
      apiFetch(`/api/custom-providers/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['custom-providers'] }),
  })

  const deleteCustom = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/custom-providers/${id}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['custom-providers'] }),
  })

  const testCustomEndpoint = async (id: number) => {
    setCpTestStatus(prev => ({ ...prev, [id]: 'Testing…' }))
    try {
      const res = await apiFetch<{ ok: boolean; latencyMs?: number; error?: string }>(`/api/custom-providers/${id}/test`, {
        method: 'POST',
      })
      setCpTestStatus(prev => ({
        ...prev,
        [id]: res.ok ? `OK (${res.latencyMs ?? 0}ms)` : (res.error ?? 'Failed'),
      }))
    } catch (err) {
      setCpTestStatus(prev => ({ ...prev, [id]: (err as Error).message }))
    }
  }

  const toggleWebhookEvent = (ev: WebhookEventName) => {
    setWebhookEvents(prev => prev.includes(ev) ? prev.filter(x => x !== ev) : [...prev, ev])
  }

  const masterKey = keyData?.apiKey ?? ''

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="page-heading">
        <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Gateway settings</h1>
        <p className="text-slate-600 mt-1">
          Manage client gateway keys, response caching, webhook alerts, local/custom fallback endpoints, and workspace theme.
        </p>
      </div>

      {statusBanner && (
        <div
          role="status"
          className={`px-4 py-3 rounded-xl border text-sm font-medium flex items-center justify-between ${
            statusBanner.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{statusBanner.text}</span>
          <button type="button" onClick={() => setStatusBanner(null)} className="text-xs underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Appearance & Unified Gateway Endpoints */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="glass-card border rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <KeyRound className="size-4 text-indigo-600" />
              Master Key & Endpoints
            </h2>
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Regenerate master key? Existing clients using it will need the new key.')) {
                  regenMutation.mutate()
                }
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="size-3.5" />
              Regenerate
            </button>
          </div>
          <div className="flex items-center gap-2">
            <code className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono truncate">
              {revealMaster ? masterKey : masterKey.replace(/^(cosmox-[a-f0-9]{6}).*$/, '$1••••••••••••••••')}
            </code>
            <button
              type="button"
              onClick={() => setRevealMaster(v => !v)}
              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
              aria-label={revealMaster ? 'Hide master key' : 'Reveal master key'}
            >
              {revealMaster ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!masterKey) return
                await navigator.clipboard.writeText(masterKey)
                setCopiedKey(true)
                setTimeout(() => setCopiedKey(false), 1800)
              }}
              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
              aria-label="Copy master key"
            >
              {copiedKey ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
            </button>
          </div>
          <div className="text-xs text-slate-500 space-y-1 pt-1 font-mono">
            <div>OpenAI Chat: {gatewayBase}/chat/completions</div>
            <div>Anthropic Messages: {gatewayBase}/messages</div>
            <div>Embeddings: {gatewayBase}/embeddings</div>
          </div>
        </section>

        <section className="glass-card border rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              {theme === 'dark' ? <Moon className="size-4 text-indigo-500" /> : <Sun className="size-4 text-amber-500" />}
              Workspace Theme
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Switch between light and dark surface contrast across chat, logs, and dashboards.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                theme === 'light' ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Sun className="size-4" />
              Light mode
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                theme === 'dark' ? 'border-indigo-500 bg-indigo-50/15 text-indigo-400' : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Moon className="size-4" />
              Dark mode
            </button>
          </div>
        </section>
      </div>

      {/* Scoped App Gateway Keys */}
      <section className="glass-card border rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <KeyRound className="size-4 text-indigo-600" />
            Scoped Gateway Keys
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Issue dedicated gateway keys per app or CLI (Claude Code, Continue, scripts) with optional RPM and daily RPD caps.
          </p>
        </div>

        {newlyCreatedKey && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1.5">
            <div className="font-semibold text-emerald-900">Copy this new key now — it is masked after refresh:</div>
            <div className="flex items-center gap-2">
              <code className="font-mono flex-1 bg-white px-2.5 py-1.5 rounded-lg border border-emerald-200 text-slate-900 select-all">
                {newlyCreatedKey}
              </code>
              <button
                type="button"
                onClick={() => void navigator.clipboard.writeText(newlyCreatedKey)}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold cursor-pointer"
              >
                Copy
              </button>
            </div>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!gkName.trim()) return
            createGk.mutate()
          }}
          className="grid grid-cols-1 sm:grid-cols-4 gap-2"
        >
          <input
            type="text"
            placeholder="App name (e.g. Claude Code)"
            value={gkName}
            onChange={(e) => setGkName(e.target.value)}
            required
            className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
          />
          <input
            type="number"
            min="1"
            placeholder="RPM limit (optional)"
            value={gkRpm}
            onChange={(e) => setGkRpm(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
          />
          <div className="flex gap-2">
            <input
              type="number"
              min="1"
              placeholder="RPD (opt)"
              value={gkRpd}
              onChange={(e) => setGkRpd(e.target.value)}
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
            />
            <button
              type="submit"
              disabled={createGk.isPending || !gkName.trim()}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Plus className="size-3.5" />
              Create
            </button>
          </div>
        </form>

        {gatewayKeys.length === 0 ? (
          <p className="text-xs text-slate-500">No scoped gateway keys created yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {gatewayKeys.map((gk) => (
              <div key={gk.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900">{gk.name}</div>
                  <div className="font-mono text-slate-500 mt-0.5">
                    {gk.maskedKey}
                    {gk.rpmLimit ? ` · ${gk.rpmLimit} RPM` : ''}
                    {gk.rpdLimit ? ` · ${gk.rpdLimit} RPD` : ''}
                    {gk.lastUsedAt ? ` · Used ${gk.lastUsedAt}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleGk.mutate({ id: gk.id, enabled: !gk.enabled })}
                    className={`px-2.5 py-1 rounded-lg border font-semibold cursor-pointer ${
                      gk.enabled
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}
                  >
                    {gk.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteGk.mutate(gk.id)}
                    aria-label={`Delete ${gk.name}`}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Response Cache & Webhook Alerts */}
      <section className="glass-card border rounded-2xl p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Database className="size-4 text-indigo-600" />
              Response Cache
            </h2>
            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-slate-900">Enable gateway cache</div>
                <div className="text-[11px] text-slate-500">
                  Serve identical non-streaming requests directly from SQLite ({prefs?.cacheEntries ?? 0} entries cached).
                </div>
              </div>
              <input
                type="checkbox"
                checked={cacheEnabled}
                onChange={(e) => setCacheEnabled(e.target.checked)}
                className="size-4 accent-indigo-600"
              />
            </label>
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-600 whitespace-nowrap">TTL (seconds):</label>
              <input
                type="number"
                min="30"
                max="604800"
                value={cacheTtl}
                onChange={(e) => setCacheTtl(e.target.value)}
                className="w-28 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
              />
              <button
                type="button"
                onClick={() => clearCache.mutate()}
                disabled={clearCache.isPending}
                className="ml-auto px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Clear cache
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Bell className="size-4 text-indigo-600" />
              Webhook Alerts (Discord / Slack / HTTP)
            </h2>
            <input
              type="url"
              placeholder="https://discord.com/api/webhooks/..."
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
            />
            <div className="flex flex-wrap gap-3 text-xs">
              {(['key_invalid', 'rate_limited', 'exhausted'] as const).map((ev) => (
                <label key={ev} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={webhookEvents.includes(ev)}
                    onChange={() => toggleWebhookEvent(ev)}
                    className="accent-indigo-600"
                  />
                  <span>{ev}</span>
                </label>
              ))}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => savePrefs.mutate()}
                disabled={savePrefs.isPending}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
              >
                Save preferences
              </button>
              <button
                type="button"
                onClick={() => testWebhook.mutate()}
                disabled={testWebhook.isPending}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                <Send className="size-3.5" />
                Send test webhook
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Local & Custom Fallback Providers */}
      <section className="glass-card border rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <Server className="size-4 text-indigo-600" />
            Local & Custom Fallback Endpoints
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Automatically serves as final fallback when all free cloud quotas are exhausted, or route directly via <code className="font-mono">local::model</code>.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!cpName.trim() || !cpBaseUrl.trim() || !cpModelId.trim()) return
            createCustom.mutate()
          }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2"
        >
          <input
            type="text"
            placeholder="Name (e.g. Local Ollama)"
            value={cpName}
            onChange={(e) => setCpName(e.target.value)}
            required
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
          />
          <select
            value={cpKind}
            onChange={(e) => {
              const kind = e.target.value as 'local' | 'custom'
              setCpKind(kind)
              if (kind === 'local' && cpBaseUrl.startsWith('https://')) {
                setCpBaseUrl('http://127.0.0.1:11434/v1')
              } else if (kind === 'custom' && cpBaseUrl.includes('127.0.0.1')) {
                setCpBaseUrl('https://api.example.com/v1')
              }
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
          >
            <option value="local">Local (Ollama / LM Studio)</option>
            <option value="custom">Custom HTTPS OpenAI-Compat</option>
          </select>
          <input
            type="url"
            placeholder="http://127.0.0.1:11434/v1"
            value={cpBaseUrl}
            onChange={(e) => setCpBaseUrl(e.target.value)}
            required
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
          />
          <input
            type="text"
            placeholder="Model ID (e.g. llama3.2)"
            value={cpModelId}
            onChange={(e) => setCpModelId(e.target.value)}
            required
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
          />
          <input
            type="password"
            placeholder="API key (optional)"
            value={cpApiKey}
            onChange={(e) => setCpApiKey(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
          />
          <div className="sm:col-span-2 lg:col-span-5 flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={cpTools} onChange={(e) => setCpTools(e.target.checked)} className="accent-indigo-600" />
                <span>Supports tools</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={cpVision} onChange={(e) => setCpVision(e.target.checked)} className="accent-indigo-600" />
                <span>Supports vision</span>
              </label>
            </div>
            <button
              type="submit"
              disabled={createCustom.isPending}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="size-3.5" />
              Add endpoint
            </button>
          </div>
        </form>

        {customProviders.length === 0 ? (
          <p className="text-xs text-slate-500">No local or custom fallback endpoints configured.</p>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {customProviders.map((cp) => (
              <div key={cp.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 flex items-center gap-2">
                    <span>{cp.name}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-mono uppercase">{cp.kind}</span>
                    <span className="font-mono text-indigo-600">{cp.modelId}</span>
                  </div>
                  <div className="text-slate-500 font-mono mt-0.5 truncate">
                    {cp.baseUrl}
                    {cp.supportsTools ? ' · tools' : ''}
                    {cp.supportsVision ? ' · vision' : ''}
                    {cpTestStatus[cp.id] ? ` · ${cpTestStatus[cp.id]}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void testCustomEndpoint(cp.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    <PlugZap className="size-3" />
                    Test
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleCustom.mutate({ id: cp.id, enabled: !cp.enabled })}
                    className={`px-2.5 py-1 rounded-lg border font-semibold cursor-pointer ${
                      cp.enabled
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-slate-50 border-slate-200 text-slate-500'
                    }`}
                  >
                    {cp.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCustom.mutate(cp.id)}
                    aria-label={`Delete ${cp.name}`}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
