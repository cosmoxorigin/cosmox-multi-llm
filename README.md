# Cosmox Multi LLM

**One Windows workspace for AI chat, coding projects and a local API gateway.**

Connect your providers once, then choose a model in Chat or use the same gateway from a coding client. Give each app its own key and default model. Follow each request from model selection to response time in the logs.

[**Download 4.0.0.0 for Windows x64**](https://github.com/cosmoxorigin/cosmox-multi-llm/releases/download/v4.0.0.0/Cosmox-Multi-LLM-Setup-4.0.0.0-x64.exe) · [Release notes and signature](https://github.com/cosmoxorigin/cosmox-multi-llm/releases/tag/v4.0.0.0) · [Report an issue](https://github.com/cosmoxorigin/cosmox-multi-llm/issues)

![Chat with provider, model and key selectors above the conversation](repo-assets/v4/chat.png)

## Start on Windows

1. Download and run the x64 installer. The app bundles its own Node.js runtime. Install [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) if Windows prompts you.
2. Open **More tools → API keys**. Choose a provider, paste its key and give it a label. Saving or testing a key can consume provider quota.
3. Return to **Chat**, leave the model on **Auto** and send a message. To try one specific route, select a provider and model. Choose a key if you want to test a backup separately.
4. To connect an external app, keep Cosmox running and copy the base URL from the header. The port can vary by computer.

The screenshots use a temporary demo workspace with sample activity. The addresses, model availability, quotas and timings shown here are examples.

## Connect and verify providers

![API keys page with a provider form and model verification list](repo-assets/v4/keys.png)

Use **Verify models** to see which models returned text with the selected key. A healthy key can still lack access to a particular model. A free listing describes catalog pricing. Your account determines access and limits.

Add another key for the same provider to create a backup. Keys on the same account may share a quota. A backup cannot guarantee additional capacity.

## Choose how requests are routed

![Model routing with strategy choices, quota estimates and a draggable priority list](repo-assets/v4/routing.png)

Drag models into the order you prefer. Use **Priority** for that order, **Balanced** for a mix of speed and quality, **Smartest** for quality, **Fastest** for speed, or **Reliable** for recent success. **Decision** selects a strategy based on the request. **Custom** lets you set the weights yourself.

Auto routing can try another eligible model when a route fails. To keep the same model across providers, use a listed `same::` alias. These aliases require matching model IDs. A provider-specific selection stays on that provider.

![Custom routing controls showing quality, speed and reliability sliders](repo-assets/v4/controls.png)

Open **Gateway settings → Gateway controls → Routing**. Choose **Custom**, adjust the three sliders and save. You can also favor keys with more estimated headroom and opt into free-model discovery every 12 hours while the gateway is running.

**Backup** encrypts your saved routing settings with a password. Keep the password separately. This export excludes chats, provider credentials and app mappings. Restore loads a preview for review before you save.

## Connect Hermes and other coding clients

![Connected apps showing individual model choices for two sample clients](repo-assets/v4/apps.png)

1. Open **Gateway settings → Gateway controls → Connected apps** and choose your client.
2. Create a scoped key. Copy it into the client’s credential field, then copy the endpoint from Cosmox.
3. For an OpenAI-compatible client such as Hermes, select its custom endpoint option, use the base URL ending in `/v1` and set the model to `auto`.
4. Pick a default model for that key in Cosmox. An explicit model sent by the client takes precedence. **Check connection** tests local authentication. Send a short prompt to check the provider too.

| Client or protocol | Connection |
| --- | --- |
| Hermes and OpenCode | OpenAI-compatible base URL and scoped key |
| Codex | Responses API through the gateway provider configuration |
| Claude Code | Anthropic Messages with the gateway origin, without the trailing `/v1` |
| Antigravity | MCP tools where supported. Registering tools does not replace the client’s native model picker. |
| Ollama-compatible text clients | Bearer-authenticated `/api/tags`, `/api/chat` and `/api/generate` |

### Try a request in PowerShell

Copy the actual base URL from your running app. Set `COSMOX_API_KEY` in your session to a scoped key before running the example.

```powershell
$base = (Read-Host 'Gateway base URL including /v1').TrimEnd('/')
$headers = @{ Authorization = "Bearer $env:COSMOX_API_KEY" }
Invoke-RestMethod "$base/auth/check" -Headers $headers

$body = @{
  model = 'auto'
  messages = @(@{ role = 'user'; content = 'Give me three names for a hiking newsletter.' })
  stream = $false
} | ConvertTo-Json -Depth 5

$result = Invoke-RestMethod "$base/chat/completions" -Method Post -Headers $headers -ContentType 'application/json' -Body $body
$result.choices[0].message.content
```

## Compare answers in Studio

![Studio Lab with Smart, Compare, Local, Custom API and File agent modes](repo-assets/v4/studio.png)

Start in **Smart** to match a prompt to a model or use **Compare** to evaluate answers side by side. Preview document text before sharing it. Each participating provider may count a separate request.

![Studio API playground with chat, embeddings, transcription and video options](repo-assets/v4/playground.png)

Use **API playground** to try chat or embeddings through the local gateway. Transcription and video require a compatible endpoint that accepts browser requests and the provider’s own key. Those calls go directly to that provider and may incur charges. Stopping a local wait may leave an upstream job running.

## Work on a code project

![Code projects start screen with the Windows folder picker and path entry](repo-assets/v4/projects.png)

Open a trusted folder. Ask for a plan, inspect the proposed edits in **Diffs**, and review commands before approving them. Use **Terminal** to run project tests and **Git** to check repository status. Project tools such as Git, npm, PHP and Composer must be available on your computer when the project needs them.

## Understand usage and troubleshoot

![Usage dashboard with sample request totals, token counts and provider latency](repo-assets/v4/usage.png)

Select a time range to compare requests, input and output tokens, and provider latency. Reference costs are estimates. For recent median latency, P95 and time to first streamed text, open **Gateway controls → Activity**. These session metrics cover up to 1,000 tracked calls.

![Request logs showing routed models, response status and latency](repo-assets/v4/logs.png)

| Symptom | What to check |
| --- | --- |
| Client cannot connect | Confirm the gateway is online and copy its current URL again. Check whether your client expects the origin or the full `/v1` base URL. |
| Key check passes but chat fails | Verify the selected provider model. The local check does not contact the provider. |
| Provider returns 403 | Check model permissions for the selected provider account. |
| Provider returns 429 | Check cooldowns in Activity. Wait for the quota reset or choose a different eligible route. |
| Slow response | Find the route in Request logs. Compare recent latency and try Fastest for the next request. |

## Privacy, updates and source

The gateway runs locally. Cloud requests send the selected content to the chosen provider. Review files before sharing them and keep keys out of screenshots and issue reports. Provider terms, pricing and free limits can change.

Save active work before updating. The desktop updater checks the detached installer signature. For a manual download, compare the installer SHA-256 with the release notes.

The Windows release is distributed as an installer. The public source tree and GitHub-generated source archives do not contain the full desktop 4.0.0.0 implementation. See the [earlier source setup and provider reference](https://github.com/cosmoxorigin/cosmox-multi-llm/blob/c9e25f2f46ccaace338d0276de4fef15b22cbf1e/README.md), [contributing guide](CONTRIBUTING.md) and [license](LICENSE).
