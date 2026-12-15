import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { config } from 'dotenv'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true })
function gatewayOrigin() {
  let port = process.env.PORT || '3001'
  try { port = readFileSync(new URL('../gateway.port', import.meta.url), 'utf8').trim() }
  catch (error) { if (error.code !== 'ENOENT') throw error }
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) throw new Error('Invalid gateway port')
  return 'http://127.0.0.1:' + Number(port)
}
const server = new McpServer({ name: 'cosmox', version: '1.1.0' })
const result = (text, isError = false) => ({ content: [{ type: 'text', text }], isError })

async function fetchGatewayKey(origin, options) {
  const settings = await fetch(origin + '/api/settings/api-key', options)
  if (!settings.ok) return null
  const { apiKey } = await settings.json()
  return apiKey || null
}

server.registerTool('ask_cosmox', {
  description: 'Send the supplied prompt to a configured external AI provider through Cosmox. Do not include secrets.',
  inputSchema: { prompt: z.string().trim().min(1).max(32000), model: z.string().min(1).optional() },
}, async ({ prompt, model = 'auto' }, { signal }) => {
  const options = { redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(120000)]) }
  try {
    const origin = gatewayOrigin()
    const apiKey = await fetchGatewayKey(origin, options)
    if (!apiKey) return result('Check the local Cosmox gateway or gateway key.', true)
    const response = await fetch(origin + '/v1/chat/completions', {
      ...options, method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
      body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }] }),
    })
    if (!response.ok) return result('Cosmox HTTP ' + response.status + '. Check API keys, model routing and request logs.', true)
    const text = (await response.json()).choices?.[0]?.message?.content
    return typeof text === 'string' && text.trim() ? result(text) : result('No text returned. Try another model.', true)
  } catch {
    return result('Cannot reach Cosmox or request timed out. Check the local server.', true)
  }
})

server.registerTool('list_models', {
  description: 'List models configured in Cosmox Multi-LLM with availability, key counts, and tool/vision/reasoning capabilities.',
  inputSchema: {
    platform: z.string().trim().optional(),
    capability: z.enum(['tools', 'vision', 'reasoning']).optional(),
    availableOnly: z.boolean().optional(),
  },
}, async ({ platform, capability, availableOnly = true }, { signal }) => {
  const options = { redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]) }
  try {
    const origin = gatewayOrigin()
    const res = await fetch(origin + '/api/models', options)
    if (!res.ok) return result('Cosmox HTTP ' + res.status + ' querying models.', true)
    let models = await res.json()
    models = models.filter(m => m.enabled)
    if (availableOnly) models = models.filter(m => m.keyCount > 0)
    if (platform) models = models.filter(m => m.platform === platform)
    if (capability === 'tools') models = models.filter(m => m.supportsTools)
    if (capability === 'vision') models = models.filter(m => m.supportsVision)
    if (capability === 'reasoning') models = models.filter(m => m.supportsReasoning)
    if (models.length === 0) return result('No matching models found.')
    const lines = models.map(m => {
      const caps = [
        m.supportsTools ? 'tools' : null,
        m.supportsVision ? 'vision' : null,
        m.supportsReasoning ? 'reasoning' : null,
      ].filter(Boolean).join(',')
      return `${m.platform}::${m.modelId} | ${m.displayName} | keys=${m.keyCount}${m.verified ? ' (verified)' : ''} | ctx=${m.contextWindow ?? '?'} | [${caps}]`
    })
    return result(lines.join('\n'))
  } catch {
    return result('Cannot reach Cosmox gateway.', true)
  }
})

server.registerTool('check_health', {
  description: 'Check API key health across providers in Cosmox Multi-LLM. Optionally trigger a fresh verification pass.',
  inputSchema: {
    refresh: z.boolean().optional(),
  },
}, async ({ refresh = false }, { signal }) => {
  const options = { redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]) }
  try {
    const origin = gatewayOrigin()
    if (refresh) {
      await fetch(origin + '/api/health/check-all', { ...options, method: 'POST' })
    }
    const res = await fetch(origin + '/api/health', options)
    if (!res.ok) return result('Cosmox HTTP ' + res.status + ' querying health.', true)
    const data = await res.json()
    const lines = (data.platforms ?? []).map(p =>
      `${p.platform}: total=${p.totalKeys}, healthy=${p.healthyKeys}, rate_limited=${p.rateLimitedKeys}, invalid=${p.invalidKeys}, unknown=${p.unknownKeys}`
    )
    if (lines.length === 0) return result('No API keys configured yet.')
    return result(`DB: ${data.dbSize}\n` + lines.join('\n'))
  } catch {
    return result('Cannot reach Cosmox gateway.', true)
  }
})

server.registerTool('compare_models', {
  description: 'Run the same prompt across 2 to 4 models in parallel through Cosmox and return side-by-side outputs.',
  inputSchema: {
    prompt: z.string().trim().min(1).max(16000),
    models: z.array(z.string().trim().min(1)).min(2).max(4),
  },
}, async ({ prompt, models }, { signal }) => {
  const options = { redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(120000)]) }
  try {
    const origin = gatewayOrigin()
    const apiKey = await fetchGatewayKey(origin, options)
    if (!apiKey) return result('Gateway key unavailable.', true)

    const settled = await Promise.allSettled(models.map(async (model) => {
      const t0 = Date.now()
      const res = await fetch(origin + '/v1/chat/completions', {
        ...options,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
        body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }] }),
      })
      const ms = Date.now() - t0
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        return { model, ok: false, ms, text: `HTTP ${res.status}: ${err?.error?.message ?? res.statusText}` }
      }
      const routedVia = res.headers.get('X-Routed-Via') || model
      const data = await res.json()
      const content = data?.choices?.[0]?.message?.content ?? ''
      return { model, routedVia, ok: true, ms, text: typeof content === 'string' ? content : JSON.stringify(content) }
    }))

    const sections = settled.map((item, i) => {
      const requested = models[i]
      if (item.status === 'rejected') {
        return `### ${requested}\nError: ${item.reason?.message ?? 'Failed'}`
      }
      const r = item.value
      return r.ok
        ? `### ${requested} (via ${r.routedVia}, ${r.ms}ms)\n${r.text}`
        : `### ${requested} (${r.ms}ms)\nError: ${r.text}`
    })
    return result(sections.join('\n\n---\n\n'))
  } catch {
    return result('Cannot reach Cosmox gateway or comparison timed out.', true)
  }
})

await server.connect(new StdioServerTransport())
