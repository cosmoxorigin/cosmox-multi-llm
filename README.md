# Cosmox Multi LLM

**One Windows workspace for AI chat, coding projects and a local API gateway.**

Connect your providers once, then choose a model in Chat or use the same gateway from a coding client. Give each app its own key and default model. Follow each request from model selection to response time in the logs.

[**Download 5.0.0.51 for Windows x64**](https://github.com/cosmoxorigin/cosmox-multi-llm/releases/download/v5.0.0.51/Cosmox-Multi-LLM-Setup-5.0.0.51-x64.exe) · [Release notes and signature](https://github.com/cosmoxorigin/cosmox-multi-llm/releases/tag/v5.0.0.51) · [Report an issue](https://github.com/cosmoxorigin/cosmox-multi-llm/issues)

## What's new in 5.0.0.51

- **Keep tool data intact.** JSON compression preserves large numeric IDs, duplicate keys and spaces inside strings. Plain-text tool output keeps its indentation.
- **Connect OpenCode Desktop.** Connector detects the bundled CLI and can sync your selected model to an existing Cosmox Desktop provider.
- **Check local setup.** Check all now reports Claude Desktop MCP files and the OpenCode Desktop key separately. Configured means settings are in place. Use Test model to check a provider response.
- **Reduce repeated retries.** When OpenRouter reports a daily free-model limit, Cosmox pauses free routes on that key for 15 minutes. A temporary NVIDIA screening outage pauses routes on the affected key for one minute. Provider limits can last longer.

### Connector and routing features

- **Check missing tools.** Open Connector → Apps → System tools to see Git, Git Bash, Node.js and agy CLI detection, what each supports and where to download it.
- **Use OpenCode CLI.** Launch a session with a Cosmox provider and switch routes with /models.
- **See more accurate connection status.** Claude Desktop workers no longer count as a standalone Claude Code CLI installation. Missing or unreadable configuration files prompt a resync.
- **Give large requests more time.** Auto allows up to 75 seconds across attempts for an 87k-token input. Fast keeps its 45-second budget. Repeated timeouts trigger longer cooldowns for the affected model and key.
- **Reduce tool output size.** Large JSON tool results can be compacted automatically when compression preferences are unset. Explicit Off is respected.

### Code Projects

- **Code Projects tracks active work.** Follow the current step, elapsed time and completed plan items. Skipped items stay out of the total.
- **Recover from failed commands.** Rule-based suggestions help isolate slow tests, connection errors and failed assertions. Common test commands get up to five minutes. Ordinary commands keep the one-minute limit.
- **Review changes before restoring files.** Preview checkpoint changes and keep an undo backup. Move and Delete approvals expire if the relevant files change.

### Image follow-ups

- After an image request fails or stops before a reply, send a text message in the same chat. Cosmox skips the unanswered image so it no longer forces that message onto a Vision route.
- Choose **Regenerate** on a failed reply to resend the original image. Successful image turns still provide context for follow-up questions.
- Chat compaction skips failed image prompts. A provider returning HTTP 503 may still need time to recover.

### Chat and connectors

- **Chat cancellation.** Start a new chat, switch conversations or delete the active chat to stop its stream. The composer resets so you can send another message. Compatible providers receive a cancellation signal. They may still bill for work already processed.
- **[Claude Desktop Direct Gateway](#claude-desktop-for-windows) (experimental).** Choose a default route, prepare a dedicated key and test the gateway from Connector. MCP tools remain available separately.

### Agent queue and recovery

- **Review unexpected tool output.** Cosmox Agent folds recognized tool instructions returned as plain text. Choose **View raw output** to inspect the model response.
- **Resume on your terms.** After a failed turn, queued follow-ups stay paused even if you send a separate prompt. Review the remaining tasks and choose **Resume queue** when ready.

[How to recover an interrupted task](#recover-an-interrupted-agent-task)

### Chat and attachment features

- **File cards** keep long documents and code out of the message bubble. Expand a card to read the extracted text.
- **Image zoom** stays centered. Send an image without a prompt to ask a vision model for a description.
- **Claude Desktop** has its own Connector card for the Microsoft Store app. Claude Code CLI remains a separate option.
- **View Code** reads COSMOX_API_KEY from the environment in Python, Node.js and cURL examples. Chat masks standard Cosmox gateway keys in extracted text. Review files for other credentials before sharing.
- **Image preview** — Click an uploaded image in Chat. Use + or − to zoom, click the percentage to reset, and press Esc to close.
- **Image actions** — Right-click an uploaded image for Preview image, Copy image or Save image as. The desktop app hides browser commands on empty space and keeps the editing menu in text fields.

### Earlier improvements

- **Chat attachments** — Enter and Send wait for images and documents to load. If reading fails, you can choose the file again. Shift+Enter adds a new line.
- **Desktop history** — Migrated chats, pins and images follow you when the gateway port changes. Identical images share one encrypted file. Lossless compression preserves the original image.
- **Smart Benchmark** — Open **Gateway settings → Gateway controls → Routing** to compare success counts, median first output and median attempt time. The table uses up to 500 timed attempts from the past 24 hours without sending extra requests to providers. Times reflect successful attempts and vary with prompt size.
- **Per-app routing** — Select **Per-app routing** in Smart Benchmark to set a default model and context preference per scoped key. **Compact tool JSON** removes extra spacing in JSON tool results of at least 1,024 characters. Each app follows global compression settings until you change its preference.
- **Request logs** — Expand a request to see individual attempt times and first output timing when available. After a rate limit, automatic routing prioritizes other eligible keys.

## Upgrading with existing chats

1. Save your work, note the gateway port and quit Cosmox from the Windows tray.
2. Before installing, copy the entire `server\data\DesktopProfile` folder from the installation directory to a private backup location.
3. Install the update and open Cosmox. Older chats import when the desktop app opens on their original port. If chats appear missing after a port change, make the original port available and reopen Cosmox on it.

After migration, keep `CosmoxHistory.bin` and the `ChatImages` folder together. Windows protects them under your user account. Older versions cannot read the new archive format. Keep your pre-update backup if you may need to roll back.

### Verify the installer

Run this in PowerShell from your download folder and compare the result with the SHA-256 below.

```powershell
(Get-FileHash .\Cosmox-Multi-LLM-Setup-5.0.0.51-x64.exe -Algorithm SHA256).Hash
```

`371A3B01828B8E59690A33C98B259D9C162011B42FB18FABC92AF455D24BCA98`

## Windows startup and navigation

- **Slow Windows startup:** The desktop app now waits up to 120 seconds for the local gateway. Model picker, bridge and MCP port refreshes start after the gateway begins listening.
- **Startup diagnostics:** If startup fails, open `gateway-startup.log` in the installation folder. A bind timeout means the app did not receive the server’s listening signal. A ping timeout means the gateway did not pass its local health check.
- **Navigation:** Find **API keys** directly above **Connector**. Open **More tools** for **Database reset**, just below **Documentation**.

## Keep connected apps online

**Gateway recovery on Windows** helps connected apps get back online. Choose the setup that matches how your app reaches Cosmox.

| Connection | What starts the gateway | How to recover |
| --- | --- | --- |
| IDE using the bundled Cosmox MCP server | Loading the server or calling a tool can start the desktop gateway in the tray. | Wait for the gateway to reconnect. Check Request logs before retrying an interrupted action. |
| Antigravity desktop model picker | Keep Cosmox running with auto-sync enabled. | Cosmox checks the saved bridge and can restart it if the executable and provider settings pass verification. |
| Hermes or any app using a direct API URL | Open Cosmox or enable **Start at sign-in** in the tray. | A URL alone cannot start a stopped gateway. Check the current base URL and port if the connection fails. |

Closing the workspace leaves the tray running. After repeated gateway failures, recovery pauses for five minutes. Open **Gateway control center** to retry sooner. **Quit and stop server** stops the gateway and blocks MCP auto-start until Cosmox starts again.

### Hermes and routing

**Hermes profiles share the Cosmox model list.** Connect once, then choose a Cosmox model in any synced local profile. Each profile keeps its existing default provider and model. [Set up Hermes](#hermes-agent)

| Change | What to expect |
| --- | --- |
| Profile sync | The running gateway checks for new profiles, model changes and port changes every minute. |
| Hermes authentication | The connector reads the current Windows-protected key when Hermes requests it. You can launch Desktop while the Hermes CLI is running. |
| Streaming | Eligible Auto requests can switch routes sooner when a provider is silent. Active streams get more time to finish. |
| Request logs | Retry counts show actual retries. Average success time includes time spent on earlier attempts. |

## Windows tray and gateway status

Right-click the Cosmox icon in the Windows notification area to see the current gateway port and status. Choose **Open Cosmox Multi LLM** to return to the workspace, **Copy API URL** to connect a client, or **Gateway control center** for diagnostics.

![Windows tray menu preview showing the active port, floating window shortcut, sign-in and update controls](repo-assets/v5019/tray.png)

If the local gateway stops responding, the workspace displays a warning and checks again every five seconds. **Retry now** checks immediately. If automatic recovery pauses, use **Retry gateway** in the tray. After a port change, copy the current URL into manually configured clients. An online gateway confirms local connectivity. Provider credentials and internet access are separate checks.

**Test model** now uses the Responses endpoint for Codex CLI and the Messages endpoint for Claude Code. The test can use provider credits. To confirm the full connection, send a prompt in the external app and check **Request logs**.

## Chat workspace

### Attach and review files

Click **+** to choose a file type or press **Ctrl + U** to open the file picker. Choose **Folder** to search for one supported file inside a directory. Only the selected file is attached. Add a question or leave the prompt blank for a summary. Chat sends up to 48,000 characters of extracted document text.

| Choose a file | Review the card | Expand the text |
| --- | --- | --- |
| ![Attachment menu](docs/screenshots/5.0.0.29/Add-menu.png) | ![Compact file cards](docs/screenshots/5.0.0.29/Files.png) | ![Expanded Python preview](docs/screenshots/5.0.0.29/File-preview.png) |

These screenshots use sample files and messages.

![Chat with provider, model and key selectors above the conversation](repo-assets/v5019/chat.png)

[Setup](#start-on-windows) · [Providers](#connect-and-verify-providers) · [Routing](#choose-how-requests-are-routed) · [Connector](#connect-coding-apps) · [Studio](#compare-answers-in-studio) · [Projects](#work-on-a-code-project) · [Troubleshooting](#understand-usage-and-troubleshoot)

## Start on Windows

1. Download and run the x64 installer. The app bundles its own Node.js runtime. Install [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) if Windows prompts you.
2. Open **API keys** in the sidebar. Choose a provider, paste its key and give it a label. Saving or testing a key can consume provider quota.
3. Return to **Chat**, leave the model on **Auto** and send a message. To try one specific route, select a provider and model. Choose a key if you want to test a backup separately.
4. To connect an external app, keep Cosmox running and copy the base URL from the header. The port can vary by computer.

Use **Ctrl + K** to find chats and tools. Pin conversations you want to keep handy. Expand the sidebar token counter for input and output totals, or collapse it for more room. In Chat, attach documents or choose a vision-capable model for images.

Screenshots use sample activity and simulated connection states in a temporary workspace. Your port, models and provider limits will vary.

## Connect and verify providers

![API keys page with a provider form and model verification list](repo-assets/v5019/keys.png)

Use **Verify models** to see which models returned text with the selected key. A healthy key can still lack access to a particular model. A free listing describes catalog pricing. Your account determines access and limits.

Add another key for the same provider to create a backup. Keys on the same account may share a quota. A backup cannot guarantee additional capacity.

## Choose how requests are routed

![Model routing with strategy choices, quota estimates and a draggable priority list](repo-assets/v5019/routing.png)

Drag models into the order you prefer. Use **Priority** for that order, **Balanced** for a mix of speed and quality, **Smartest** for quality, **Fastest** for speed, or **Reliable** for recent success. **Decision** selects a strategy based on the request. **Custom** lets you set the weights yourself.

Auto routing can try another eligible model when a route fails. To keep the same model across providers, use a listed `same::` alias. These aliases require matching model IDs. A provider-specific selection stays on that provider.

![Custom routing controls showing quality, speed and reliability sliders](repo-assets/v5019/controls.png)

Open **Gateway settings → Gateway controls → Routing**. Choose **Custom**, adjust the three sliders and save. You can also favor keys with more estimated headroom and opt into free-model discovery every 12 hours while the gateway is running.

**Backup** encrypts your saved routing settings with a password. Keep the password separately. This export excludes chats, provider credentials and app mappings. Restore loads a preview for review before you save.

## Connect coding apps

Open **Connector → Apps**. Select Antigravity, Codex CLI, Claude Code CLI, OpenCode CLI or Hermes Agent. Claude Desktop has its own card. Choose a default model, then click **Connect & launch**. Use **Launch** for later sessions. **Sync settings** updates the profile without opening a second window.

### Check your setup

Expand **System tools** to see missing apps and optional dependencies. Git Bash supports Bash hooks in Claude Code, including the Desktop Code tab. Node.js runs hooks written for Node. Git handles repository commands. The agy CLI is for Antigravity CLI model sync. Install only what your workflow needs, then click **Scan again**. If PATH changed, restart Cosmox and the affected app. Start a fresh Claude Code session after installing Git Bash.

**Check all** validates configured app keys and reports Claude Desktop MCP file detection separately. It also checks an existing OpenCode Desktop provider against the local gateway. This check sends no model prompt. To confirm an end-to-end response, send a prompt from the app and check **Request logs**.

### OpenCode Desktop and CLI

On Windows, select **OpenCode CLI → Browse EXE** and choose **opencode-cli.exe** or **opencode-desktop.exe** in the same installation folder. Cosmox uses the bundled CLI for terminal sessions.

For Desktop, set up the Cosmox provider through **MCP & CLI** first. Choose your model under **OpenCode CLI**, click **Sync Desktop model**, then restart OpenCode. This updates the Desktop default while preserving the existing key. If the check fails, verify the gateway port and key before syncing.

Install [OpenCode CLI](https://opencode.ai/docs/), select **Connector → Apps → OpenCode CLI**, choose a default model and click **Connect & launch**. In the launched session, use `/models` to choose a Cosmox route. The provider applies to that session. Relaunch from Connector after changing the gateway port or model list.

![Hermes Agent in Connector with application detection, configuration and launch status](repo-assets/v5019/hermes.png)

| What you want to check | Where to look |
| --- | --- |
| App installed on another drive | **Scan again** checks standard folders, PATH, running apps, shortcuts and Windows registry entries. Use **Browse EXE** to select a trusted executable or CLI script. |
| App moved after setup | Review the detected location and use **Sync settings** before relaunching. |
| Gateway credentials | **Check key** verifies local authentication without a model call. |
| Model availability | **Test model** sends a short uncached prompt through the gateway. This may use credits. |
| End-to-end connection | Send a prompt in the external app, then confirm the model and response in **Request logs**. A running terminal alone cannot confirm a reply. |

### Hermes Agent

1. Open **Connector → Hermes Agent → Scan again**. Check the detected Desktop path. For a custom installation, use **Browse EXE** and select the desktop **Hermes.exe** beside the resources folder. The CLI executable in the bin folder opens a terminal.
2. Fully exit Hermes Desktop. Choose a model and select **Connect & launch**. If you previously used the CLI, confirm the new location with **Sync settings**, then choose **Launch Hermes Agent**.
3. Connector opens the dedicated `cosmox-multi-llm` profile. To use another local profile, switch to it, open the model picker and choose **Cosmox Multi LLM**. Select **Cosmox Auto** for automatic routing or **Cosmox Fast** to prioritize speed.
4. Send a short message. In **Request logs**, confirm the response and the model that handled it. This test can use provider credits.

**How automatic sync works**

- Keep the Cosmox gateway running. It checks the default profile and new local profiles with a `config.yaml` every 60 seconds. Connector reports how many additional profiles synced or were skipped.
- The list includes routing options, eligible verified cloud models and enabled custom endpoints. If only the Auto routes appear, check **API keys → Verify models** and the model's tool support.
- Sync skips remotely managed profiles and conflicting provider entries. If the picker still shows an older list after a minute, fully exit Hermes Desktop and reopen it. Relaunch the dedicated profile from Connector after changing its default model or gateway port.
- All synced Hermes profiles share one scoped connector key. **Disconnect** revokes it across those profiles and removes Cosmox-managed provider entries from additional local profiles. Existing chats and profile folders remain in place.

### Antigravity

![Antigravity desktop model picker setup and sync controls](repo-assets/v5019/antigravity.png)

For MCP, reload the client and ask it to use `ask_cosmox`. For native model selection, review the optional desktop helper and sign-in settings, enable auto-sync and follow the restart notice. Save work before closing Antigravity. Reopen it from Connector and choose an eligible route or verified model.

**Pause** stops future sync. **Disconnect** revokes both MCP and desktop picker access and turns off automatic sync. On reconnection, enable desktop sync again for a new key.

### Claude Desktop for Windows

Open **Connector → Apps → Claude Desktop**. Choose the tab that matches how you want to use Cosmox.

**MCP tools** keeps Claude as the main model. Choose **Set up MCP** or **Sync MCP settings**, fully quit Claude Desktop and reopen it. Ask Claude to use `ask_cosmox` to reply OK. Check **Request logs** to confirm the call. This may use provider credits.

**Direct Gateway (experimental)** lets you try normal chats through Cosmox in Claude Desktop’s third-party mode. Prompts and tool context may reach your selected providers. Use trusted providers and review their costs.

1. Select a default model and click **Prepare gateway**. **Check key** verifies local authentication without contacting a model. **Test model** sends a real prompt and may use credits.
2. On Claude Desktop’s sign-in screen, open **Help → Troubleshooting → Enable Developer Mode**, then **Developer → Configure Third-Party Inference**.
3. Choose **Gateway**, **Static API key** and **Bearer**. Copy the gateway address from Cosmox without a trailing `/v1`. Paste the dedicated app key and clear the clipboard.
4. Select **Test connection** in Claude. If it passes, save your work, choose **Apply Changes → Save & Restart**, and select third-party mode. Send a normal message and verify the route in **Request logs**.

Discovery lists eligible Claude IDs. The default applies to requests that omit the model or send `auto`. Claude Desktop may reject local HTTP or custom routes such as `auto:fast`. Native picker compatibility has not been verified. If the port changes, update the address in Claude.

To return to regular Claude, choose Anthropic sign-in. Use **Revoke direct key** in Cosmox to remove gateway access for that key. Your MCP configuration stays intact. See [Anthropic’s gateway setup guide](https://claude.com/docs/third-party/claude-desktop/gateway).


### Codex CLI and Claude Code

![Connector in dark mode with the Codex CLI profile selected](repo-assets/v5019/dark.png)

Use **Codex CLI** for the Responses API or **Claude Code** for Anthropic Messages. Launch the session from Cosmox so it receives the local gateway settings. A connection here does not add model entries to every external client.

### MCP and manual setup

![MCP and CLI connection options for supported editors](repo-assets/v5019/mcp.png)

Use **Connector → MCP & CLI** to review editor settings. For a client with its own custom provider form, set up a scoped gateway key as described below.

### Scoped keys for other apps

![Gateway settings with scoped keys and optional per-app request limits](repo-assets/v5019/apps.png)

1. Open **Connector → Manual setup** and choose your client.
2. Create a scoped key. Copy it into the client’s credential field, then copy the endpoint from Cosmox.
3. For a manually configured OpenAI-compatible client, select its custom endpoint option, use the base URL ending in `/v1` and set the model to `auto`.
4. Pick a default model for that key in Cosmox. An explicit model sent by the client takes precedence. **Check connection** tests local authentication. Send a short prompt to check the provider too.

| Client or protocol | Connection |
| --- | --- |
| Hermes and OpenCode | OpenAI-compatible base URL and scoped key |
| Codex | Responses API through the gateway provider configuration |
| Claude Code | Anthropic Messages with the gateway origin, without the trailing `/v1` |
| Antigravity | Use `ask_cosmox` over MCP. Enable optional desktop picker sync separately under Connector → Apps. |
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

![Studio Lab with Smart, Compare, Local, Custom API and File agent modes](repo-assets/v5019/studio.png)

Start in **Smart** to match a prompt to a model or use **Compare** to evaluate answers side by side. Preview document text before sharing it. Each participating provider may count a separate request.

![Studio API playground with chat, embeddings, transcription and video options](repo-assets/v5019/playground.png)

Use **API playground** to try chat or embeddings through the local gateway. Transcription and video require a compatible endpoint that accepts browser requests and the provider’s own key. Those calls go directly to that provider and may incur charges. Stopping a local wait may leave an upstream job running.

Other Studio tabs help you browse the model catalog, review key limits, inspect reports and manage memory. Use **Local** or **Custom API** to configure a compatible endpoint. Start your local server first, check its URL and choose a model it actually serves. Mark tool and vision support only when the model supports those inputs.

## Work with Cosmox Agent

1. Open **Cosmox Agent** and install the optional Harness runtime if prompted. Select a trusted folder with **Browse**. The agent can run commands and change files with your Windows permissions.
2. Pick a model and send one task. Use **Activity** to review tool requests and results. Open **Diff** to inspect changes before committing.
3. Send follow-ups while the agent works to queue them. Use **Sessions** to reopen a saved conversation.

### Recover an interrupted agent task

A model can print a tool call without executing it. For example, a printed file path alone does not establish that the file was created. Check **Activity** and the workspace before repeating a command.

- Remove follow-ups that are no longer needed. **Clear all** discards pending prompts.
- When the agent is idle, choose **Resume queue** to run the remaining prompts in order. This does not retry the failed prompt.
- Save any pending prompts before stopping the agent, switching sessions or restarting Cosmox. The queue is held in memory.

## Work on a code project

![Code projects start screen with the Windows folder picker and path entry](repo-assets/v5019/projects.png)

Open a trusted folder. Ask for a plan, inspect the proposed edits in **Diffs**, and review commands before approving them. Use **Terminal** to run project tests and **Git** to check repository status. Project tools such as Git, npm, PHP and Composer must be available on your computer when the project needs them.

Use tasks to resume work, review the proposed plan, and switch between approval modes. Run checks in the terminal, inspect background jobs, compare changes and use checkpoints to recover work. Review commands before granting permission, especially when they can modify files or install dependencies.

**If a test times out**, expand the command to read its partial output. For Laravel, try a single test with `php artisan test --filter ExampleTest` and replace `ExampleTest` with your test name. After addressing the cause, rerun the full configured check. Changing only the verbosity may trigger duplicate-command protection.

**To restore a checkpoint**, save any open editor changes and stop active project tasks. Open **Code projects → Memory → File Checkpoints → Review restore**. Check which files will be replaced, recreated or removed before confirming. If a file changes after preview, review it again. To undo a restore, select the backup number shown after the operation. Checkpoints cover recorded files only. They cannot undo shell commands or database changes.

## Understand usage and troubleshoot

**Reading elapsed time.** If the first attempt times out after 20 seconds and the next row for the same request shows 28 seconds, the second attempt took about 8 seconds. The total wait was 28 seconds.

For eligible OpenAI-compatible streams, the first unpinned Auto attempt waits up to 20 seconds for initial progress. Auto Fast waits up to 10 seconds. Text, reasoning or tool updates reset the idle timer, which defaults to 45 seconds. These thresholds are not total response times.

![Usage dashboard with sample request totals, token counts and provider latency](repo-assets/v5019/usage.png)

Select a time range to compare requests, input and output tokens, and provider latency. Reference costs are estimates. For recent median latency, P95 and time to first streamed text, open **Gateway controls → Activity**. These session metrics cover up to 1,000 tracked calls.

![Request logs showing routed models, response status and latency](repo-assets/v5019/logs.png)

| Symptom | What to check |
| --- | --- |
| Client cannot connect | Confirm the gateway is online and copy its current URL again. Check whether your client expects the origin or the full `/v1` base URL. |
| Key check passes but chat fails | Verify the selected provider model. The local check does not contact the provider. |
| Provider returns 403 | Check model permissions for the selected provider account. |
| Provider returns 429 | Check cooldowns in Activity. Wait for the quota reset or choose a different eligible route. |
| Hermes returns 401 | Run **Connector → Hermes Agent → Check key**, sync settings, then fully exit Hermes and launch from Connector. Test in a new chat. |
| Slow response | Find the route in Request logs. Compare recent latency and try Fastest for the next request. |

## Personal levels and local reset

Choose **Set up my level** in the sidebar and enter a display name. Your level tracks token usage on this computer. Usage updates as requests finish.

![Personal level setup above the usage dashboard](repo-assets/v5019/levels.png)

Open **More tools → Database reset**. Choose usage history, personal progress, or both. Review your selection before confirming. Your name, chats, projects, API keys and settings stay intact. Resetting local history does not restore provider quotas.

![Database reset with separate choices for usage history and personal progress](repo-assets/v5019/reset.png)

## In-app guides and support

![Documentation topics and setup guidance](repo-assets/v5019/docs.png)

Open **Documentation** for provider setup, routing, coding clients and API examples. Use **About Us** beside the gateway status to find the developer profile, company links and support information.

![About Us page for Cosmox Multi LLM](repo-assets/v5019/about.png)

## Desktop controls and updates

Switch between light and dark themes from the toolbar. Open the notification bell to review recent notices. Keep the gateway running in the system tray when using external clients. Use the sidebar update control to check for a new Windows release. Save your work before letting the updater restart the app.

## Privacy, updates and source

The gateway runs locally. Cloud requests send the selected content to the chosen provider. Review files before sharing them and keep keys out of screenshots and issue reports. Provider terms, pricing and free limits can change.

The desktop updater checks the detached installer signature. For a manual download, compare the installer SHA-256 with the release notes.

The Windows release is distributed as an installer. The public source tree and GitHub-generated source archives do not contain the full desktop 5.0.0.51 implementation. See the [earlier source setup and provider reference](https://github.com/cosmoxorigin/cosmox-multi-llm/blob/c9e25f2f46ccaace338d0276de4fef15b22cbf1e/README.md), [contributing guide](CONTRIBUTING.md) and [license](LICENSE).
