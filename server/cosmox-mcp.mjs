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
const server = new McpServer({ name: 'cosmox', version: '1.0.0' })
const result = (text, isError = false) => ({ content: [{ type: 'text', text }], isError })

server.registerTool('ask_cosmox', {
  description: 'Send the supplied prompt to a configured external AI provider through Cosmox. Do not include secrets.',
  inputSchema: { prompt: z.string().trim().min(1).max(32000), model: z.string().min(1).optional() },
}, async ({ prompt, model = 'auto' }, { signal }) => {
  const options = { redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(120000)]) }
  try {
    const origin = gatewayOrigin()
    const settings = await fetch(origin + '/api/settings/api-key', options)
    if (!settings.ok) return result('Check the local Cosmox gateway.', true)
    const { apiKey } = await settings.json()
    if (!apiKey) return result('Gateway key unavailable.', true)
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
await server.connect(new StdioServerTransport())
