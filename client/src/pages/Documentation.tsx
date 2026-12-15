import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, ChevronDown, Copy, Search } from 'lucide-react'
import { PageHeader } from '@/components/layout/page-header'
import { PLATFORMS, getGatewayBaseUrl } from '@/lib/platforms'
import { apiFetch } from '@/lib/api'
import type { Platform } from '../../../shared/types'
import './documentation.css'

const instructions: Record<Platform, string> = {
  google: 'In Google AI Studio, choose a project and create a Gemini API key. Paste the key here. A Vertex AI service account file will not work.',
  groq: 'In Groq Console, open API Keys, create a named key and copy it. Check that your project allows the selected model.',
  cerebras: 'Open Cerebras Cloud, choose your project and create an inference API key under API Keys.',
  sambanova: 'Sign in to SambaNova Cloud. Open the API keys area and create a key for the account that has model access.',
  nvidia: 'Open a hosted model in NVIDIA Build and choose Get API Key or Generate Key. Accept any required model terms before testing.',
  mistral: 'In Mistral Studio, select your workspace and create an API key. Check model availability below before activating a paid plan.',
  openrouter: 'Create an OpenRouter key. Set a spending limit and check the pricing for the exact model ID, including any :free suffix.',
  github: 'Create a GitHub personal access token with Models read permission. Check your organization permits GitHub Models. A repository token alone may not have access.',
  cohere: 'Create a trial or production API key in the Cohere dashboard. Check the model is available through the compatibility API.',
  cloudflare: 'Copy the Account ID from your Cloudflare dashboard. Create a Workers AI API token scoped to that account. Enter Account ID and token in their separate fields. Cosmox combines them.',
  zhipu: 'Create an API key on BigModel China. This adapter uses open.bigmodel.cn. A key issued for the international Z.ai endpoint may fail.',
  ollama: 'Sign in to Ollama and create a cloud API key under Settings → Keys. Check your plan includes the cloud model. This adapter uses ollama.com, not a local Ollama installation.',
  kilo: 'Open the Kilo gateway guide and obtain a Kilo token. Check access to the selected route. Some older free model IDs return 404.',
  pollinations: 'Create a key in the Pollinations dashboard. This adapter uses the classic text.pollinations.ai endpoint. If your key only supports the new endpoint, choose another provider.',
  llm7: 'Sign in to LLM7, copy your API token and check your remaining allowance. A 429 response means you may need to wait for quota renewal.',
  huggingface: 'Create a fine-grained Hugging Face token with permission to make calls to Inference Providers. Accept any gated model terms first.',
  ovh: 'Create an AI Endpoints token for your OVHcloud project. Paste the token only. A dummy token can trigger 403 even when a public demo works.',
}

const base = getGatewayBaseUrl()
const script = 'C:/Users/YOUR_USERNAME/AppData/Local/Programs/Cosmox Multi LLM/server/cosmox-mcp.mjs'
const topics = ['Start here', 'Providers', 'Antigravity', 'Codex', 'Other apps', 'Troubleshooting']

function Example({ code }: { code: string }) {
  const [label, setLabel] = useState('Copy')
  return <div className="doc-example">
    <button onClick={async () => {
      try { await navigator.clipboard.writeText(code); setLabel('Copied') }
      catch { setLabel('Select text manually') }
      setTimeout(() => setLabel('Copy'), 2200)
    }}><Copy size={14}/> {label}</button>
    <pre><code>{code}</code></pre>
  </div>
}

function Providers() {
  const [search, setSearch] = useState('')
  const models = useQuery<{ platform: string; enabled: boolean; modelId: string }[]>({
    queryKey: ['docs-models'], queryFn: () => apiFetch('/api/models'), retry: 1,
  })
  const matches = PLATFORMS.filter(p => (p.label + ' ' + p.value + ' ' + instructions[p.value]).toLowerCase().includes(search.trim().toLowerCase()))
  return <>
    <h2>Set up a provider</h2>
    <p>Choose one provider to begin. Each account has its own terms, pricing and limits. Counts show locally enabled models. Confirm access with a test message.</p>
    <label className="doc-search"><Search size={17}/><input type="search" aria-label="Search providers" placeholder="Search providers or keywords" value={search} onChange={e => setSearch(e.target.value)}/></label>
    {models.isError && <p role="alert">Couldn’t load model counts. <button onClick={() => models.refetch()}>Retry</button></p>}
    {!matches.length && <p>No matching provider. <button onClick={() => setSearch('')}>Clear search</button></p>}
    {matches.map(p => {
      const available = models.data?.filter(m => m.enabled && m.platform === p.value)
      return <details key={p.value}>
        <summary><p.icon size={18} color={p.hex}/>{p.label}<small>{available ? available.length + ' enabled' : models.isPending ? 'Checking…' : 'Unknown'}</small><ChevronDown size={16}/></summary>
        <p>{instructions[p.value]}</p>
        {available?.length === 0 ? <p>No enabled models here. Choose another provider or update the local catalog first.</p> :
          <p>Select Connect, paste the credential and click Save key. In Chat, choose {p.label} under Provider, then select {available?.[0]?.modelId || 'a model from this provider'} and send “Reply OK”. Check Request logs for the actual route.</p>}
        <div className="doc-links"><a href={p.docsUrl} target="_blank" rel="noreferrer">Provider portal <ArrowUpRight size={15}/></a><Link to={'/keys?provider=' + p.value}>Connect {p.label} →</Link></div>
      </details>
    })}
  </>
}

function AgentGuide({ codex }: { codex: boolean }) {
  return <>
    <h2>{codex ? 'Codex' : 'Antigravity'} with Cosmox</h2>
    <p>Use the included MCP tool to ask another model for a second opinion. Your main agent stays the same. The gateway serves Chat Completions and does not expose a Responses API.</p>
    <ol>
      <li>Run Cosmox locally and test Chat first. Check that <code>node --version</code> shows Node 20.3 or newer. Replace YOUR_USERNAME in the example with your Windows user folder, or use the full path to your installed script.</li>
      <li>{codex ? 'In a local PowerShell terminal with Codex CLI installed, register the server once. The second command lists your servers.' : 'Open the MCP manager in Antigravity and edit mcp_config.json. Merge the cosmox entry into the existing mcpServers object. Preserve other servers. In Antigravity CLI, use /mcp to check the connection.'}</li>
    </ol>
    <Example code={codex ? 'codex mcp add cosmox -- node "' + script + '"\ncodex mcp list' : JSON.stringify({mcpServers:{cosmox:{command:'node',args:[script]}}}, null, 2)}/>
    {codex && <><h3>Using the Codex app instead?</h3><p>In MCP settings add a local STDIO server named cosmox. Use node as the command and the script path as the only argument. Alternatively, add this section once to your local ~/.codex/config.toml.</p>
      <Example code={'[mcp_servers.cosmox]\ncommand = "node"\nargs = ["' + script + '"]'}/></>}
    <h3>Test the connection</h3>
    <p>Reload the server or start a new chat. Look for ask_cosmox and approve only prompts you want to send to a provider. The tool reads the gateway key locally and sends the prompt through auto routing. Do not include secrets or private files.</p>
    <Example code="Use ask_cosmox with the prompt 'Reply with OK' and show me its answer."/>
    <p>Check <Link to="/logs">Request logs</Link> for the model used. If node cannot be found, use the full executable path from <code>where.exe node</code>. The MCP process and gateway must run on the same machine.</p>
    <a target="_blank" rel="noreferrer" href={codex ? 'https://developers.openai.com/codex/mcp' : 'https://antigravity.google/docs/ide/mcp'}>Official {codex ? 'Codex' : 'Antigravity'} MCP guide ↗</a>
  </>
}

export default function Documentation() {
  const [params] = useSearchParams()
  const topic = topics.find(t => t === params.get('topic')) ?? topics[0]
  return <div className="docs">
    <PageHeader title="Documentation" description="Connect your first provider, test a model and use Cosmox Multi LLM in other apps."/>
    <nav aria-label="Documentation topics">{topics.map(t => <Link key={t} aria-current={t === topic ? 'page' : undefined} to={'/docs?topic=' + encodeURIComponent(t)}>{t}</Link>)}</nav>
    <article key={topic}>
      {topic === 'Start here' && <>
        <h2>Your first chat</h2>
        <ol>
          <li><strong>Start the gateway.</strong> Open Cosmox Multi LLM from the Windows Start menu. Keep the server running. If this page loaded, the dashboard is already available.</li>
          <li><strong>Choose a provider.</strong> Open the <Link to="/docs?topic=Providers">{PLATFORMS.length} provider guides</Link>, create one provider key and select Connect. Save the key in the provider form.</li>
          <li><strong>Test the connection.</strong> Open <Link to="/playground">Chat</Link>, leave All providers selected and send “Reply OK”. Check <Link to="/logs">Request logs</Link> for the provider, model and result.</li>
          <li><strong>Add a backup key.</strong> On API keys, select Add backup key under the provider and save a different key. Keys run in the order saved. A rate-limited key pauses for that model for two minutes after a 429. Shared account limits can affect all keys. Once a stream starts, an interrupted response is not replayed.</li>
          <li><strong>Add a backup provider.</strong> Connect another provider, then drag models into priority order in <Link to="/fallback">Model routing</Link>. Auto can send a request to another configured provider if one fails.</li>
        </ol>
        <h3>Explore Studio</h3>
        <p><Link to="/studio">Studio Lab</Link> picks a model by task or compares up to four replies. Compare measures latency, returned tokens and optional phrase matches. A phrase match cannot establish factual accuracy. Use Memory for preferences in Chat.</p>
        <p>For local inference, start Ollama on port 11434 or LM Studio on 1234, load a model, then select Local → List models. For Custom API use a public IPv4 HTTPS endpoint on port 443. Both modes run separately from gateway usage reports.</p>
        <p>Use Search to attach Wikipedia snippets or supply a Brave Search key for broader web results. Check source links before relying on claims. File agent requires a browser with file picker support. It sends one selected text file for review and writes only after approval.</p>
        <p><Link to="/studio?tab=Models">Models</Link> checks an enabled provider key. Activating a model adds it to routing and can incur costs. Keys &amp; limits shows local counters and available OpenRouter key credits. Reports uses your chosen price for comparison.</p>
        <h3>Choose where messages go</h3>
        <p>All providers uses your routing order. Select a company to restrict Auto to that provider, or pick a specific model to lock both. Only locally enabled models with a usable key appear. Provider quotas and model access still apply.</p>
        <h3>Connect an external app</h3>
        <p>Copy the <Link to="/keys">Gateway API key</Link> from API keys. Keep provider keys in Cosmox. Use the following base URL and model <code>auto</code> in a local OpenAI-compatible chat client.</p>
        <Example code={base}/>
        <div className="doc-links">{topics.slice(2,5).map(t => <Link key={t} to={'/docs?topic=' + encodeURIComponent(t)}>{t} →</Link>)}</div>
      </>}
      {topic === 'Providers' && <Providers/>}
      {(topic === 'Antigravity' || topic === 'Codex') && <AgentGuide codex={topic === 'Codex'}/>}
      {topic === 'Other apps' && <>
        <h2>OpenAI-compatible clients</h2>
        <p>On this PC select Chat Completions, set the base URL below, paste the <Link to="/keys">Gateway API key</Link> into the API key field and set the model to <code>auto</code>. For clients requesting the full endpoint, append <code>/chat/completions</code> once.</p>
        <Example code={base}/>
        <h3>Continue in VS Code</h3>
        <p>In your local Continue config.yaml add this entry under models. If models already exists, copy only the list item. Define COSMOX_API_KEY in Continue’s local secrets using your gateway key. Reload and select Cosmox Multi LLM in Chat.</p>
        <Example code={'models:\n  - name: Cosmox Multi LLM\n    provider: openai\n    model: auto\n    apiBase: ' + base + '\n    apiKey: ${{ secrets.COSMOX_API_KEY }}\n    roles: [chat]'}/>
        <a href="https://docs.continue.dev/customize/model-providers/top-level/openai" target="_blank" rel="noreferrer">Continue configuration ↗</a>
        <h3>PowerShell</h3>
        <p>Run this locally. Paste the gateway key at the hidden prompt. A successful request prints the reply and may use provider credits.</p>
        <Example code={'$key = Read-Host "Gateway key" -AsSecureString\n$headers = @{ Authorization = "Bearer " + [System.Net.NetworkCredential]::new("", $key).Password }\n$body = @{ model = "auto"; messages = @(@{ role = "user"; content = "Reply OK" }) } | ConvertTo-Json -Depth 5\n$result = Invoke-RestMethod -Method Post -Uri "' + base + '/chat/completions" -Headers $headers -ContentType "application/json" -Body $body\n$result.choices[0].message.content\nRemove-Variable key, headers'}/>
        <h3>Python</h3><p>Install the SDK with <code>python -m pip install openai</code>. Save this as chat.py and run <code>python chat.py</code>.</p>
        <Example code={'from getpass import getpass\nfrom openai import OpenAI\n\nclient = OpenAI(base_url="' + base + '", api_key=getpass("Gateway key: "))\nreply = client.chat.completions.create(\n    model="auto", messages=[{"role": "user", "content": "Reply OK"}]\n)\nprint(reply.choices[0].message.content)'}/>
      </>}
      {topic === 'Troubleshooting' && <>
        <h2>Find the cause</h2>
        <p>Start with <Link to="/logs">Request logs</Link>. If Chat works but another client fails, compare its URL, key and API type with the <Link to="/docs?topic=Other%20apps">client examples</Link>.</p>
        {[
          ['Connection refused', 'Start Cosmox.exe and open the dashboard. A remote agent or container has its own localhost. Use a local process on this PC.'],
          ['401 or 403', 'Copy the current gateway key into the client. If the provider rejected the request, verify its credential and model permissions on the API keys page.'],
          ['404 or unknown model', 'Use auto or an enabled model ID. Check for duplicate /v1 paths. Clients requiring /v1/responses need a different integration.'],
          ['429 or quota exceeded', 'Wait for the provider reset or add a backup provider with available quota.'],
          ['No routes or 503', 'Check for enabled models and a valid provider key. Review the order in Model routing. Try a different provider if the service is down.'],
          ['MCP tool missing', 'Check the absolute script path and Node installation. Reload the MCP server in your local agent, then start a fresh conversation.'],
        ].map(([title, body]) => <details key={title}><summary>{title}<ChevronDown size={16}/></summary><p>{body}</p></details>)}
      </>}
    </article>
  </div>
}
