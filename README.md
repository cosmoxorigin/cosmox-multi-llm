<div align="center">

<a href="https://cosmoxorigin.com"><img src="https://cosmoxorigin.com/storage/media/p4rG7f0aGc8lpyVcn5OCnGTj8ecbrfYqnOPYKOur.webp" alt="CosmoX Origin" width="220"></a>

[![CI](https://github.com/cosmoxorigin/cosmox-multi-llm/actions/workflows/ci.yml/badge.svg)](https://github.com/cosmoxorigin/cosmox-multi-llm/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](#contributing)

# Cosmox Multi-LLM: Free OpenAI-Compatible LLM API Gateway for 15 Providers

**One endpoint. Fifteen free providers. 103 free models. Zero dollars.**

**15 providers · 103 models · ~1B tokens · $0**

Built by [Cosmox Origin](https://cosmoxorigin.com) — AI, startups, tech and business.

Cosmox Multi-LLM is a free LLM API gateway. It is a self-hosted, OpenAI-compatible multi-provider LLM gateway that puts the free tiers of 15 providers behind one `/v1/chat/completions` endpoint. It is a free AI API with a built-in LLM router: point any OpenAI client at it, and it picks the best available model, falls over when a provider rate-limits you, and tracks every key's usage so you stay under the free caps.

![Fallback chain with per-provider token budget](repo-assets/fallback-chain.png)

</div>

---

## Contents

- [Get running in 5 minutes](#get-running-in-5-minutes)
- [Why one endpoint](#why-one-endpoint)
- [Providers](#providers)
- [Use it with anything OpenAI-compatible](#use-it-with-anything-openai-compatible)
- [What you get](#what-you-get)
- [How the router works](#how-the-router-works)
- [Dashboard](#dashboard)
- [Limitations](#limitations)
- [FAQ](#faq)
- [Terms of Service review](#terms-of-service-review)
- [Contributing](#contributing)
- [Disclaimer](#disclaimer)
- [License](#license)

## Get running in 5 minutes

**Prerequisites:** Node.js 20+, npm, and a free API key from any provider below. No credit card anywhere.

```bash
git clone https://github.com/cosmoxorigin/cosmox-multi-llm.git
cd cosmox-multi-llm
npm install

# Encryption key for at-rest key storage
cp .env.example .env
node -e "console.log('ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))" >> .env

# Start server + dashboard together
npm run dev
```

Open http://localhost:5173. Add your provider keys on the **Keys** page, drag the **Fallback Chain** into the order you want, and copy the unified API key from the **Keys** page header. That one key is what your apps use.

First call, straight away:

```bash
curl http://localhost:3001/v1/chat/completions \
  -H "Authorization: Bearer cosmox-your-unified-key" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "auto",
    "messages": [{"role": "user", "content": "hi"}]
  }'
```

`model: "auto"` lets the router pick. Omit the `model` field entirely and it does the same thing. Name a model to pin it, for example `"gemini-3.5-flash"`. Ask for a model that is disabled or does not exist and the API returns a 400 telling you to use `auto` or check `/v1/models`.

Production build:

```bash
npm run build
node server/dist/index.js     # server + dashboard both served on :3001
```

## Why one endpoint

Every serious AI lab offers a free tier. Alone, each one is a toy: a few million tokens a month, a few thousand requests a day, then a wall. Stacked together they are real capacity. Stacking them by hand is the painful part.

| | 15 SDKs by hand | Cosmox Multi-LLM |
|---|---|---|
| Auth | 15 keys scattered through every app | 1 unified key (`cosmox-...`) |
| Rate limits | Your code tracks each provider's caps | Per-key RPM, RPD, TPM, TPD tracking built in |
| Failures | Your code retries, or the request dies | Router falls over automatically, up to 20 attempts |
| Switching models | Rewrite the call | Change one `model` string, or use `auto` |
| Visibility | Logs in 15 places | One dashboard: keys, chain, analytics, logs |

One honest note on totals. The catalog's per-model monthly budgets add up to roughly 1B tokens on paper. The usable total is far lower: budgets are shared inside each provider, and the strongest models hit their daily caps first. Treat the free tiers as generous prototyping capacity, not a production backend.

## Providers

Counts are from the catalog itself (seed audit, 30 Nov 2026). Every provider below has at least one enabled free model.

| Provider | Models | Highlights | Get a key |
|---|---|---|---|
| [Google](https://aistudio.google.com/app/apikey) | 10 | Gemini 4 Hydrogen, Gemini 3.5 Flash, Gemini 3.8 Flash | [AI Studio](https://aistudio.google.com/app/apikey) |
| [Cloudflare Workers AI](https://dash.cloudflare.com/) | 18 | DeepSeek V4.1 Flash, GLM-5.3, Kimi K2.6 | [Cloudflare dashboard](https://dash.cloudflare.com/) |
| [NVIDIA NIM](https://build.nvidia.com/) | 13 | Kimi K3.1 Pro, Nemotron 3 Ultra 550B, Mistral Large 4 | [NVIDIA Build](https://build.nvidia.com/) |
| [OpenRouter](https://openrouter.ai/keys) | 10 | Nemotron 3 Ultra (free), Particle-1 (free), ERNIE 5.5 Flash (free) | [OpenRouter keys](https://openrouter.ai/keys) |
| [Cohere](https://dashboard.cohere.com/api-keys) | 9 | Command A+, Command A Vision, North Mini Code | [Cohere dashboard](https://dashboard.cohere.com/api-keys) |
| [Kilo Gateway](https://api.kilo.ai/) | 9 | Nemotron 3 Ultra (free), Reflection Beam (free) | No key needed |
| [HuggingFace Router](https://huggingface.co/settings/tokens) | 8 | DeepSeek V4.1 Flash, GLM-5.3, GPT-OSS 120B | [HF tokens](https://huggingface.co/settings/tokens) |
| [Ollama Cloud](https://ollama.com/) | 8 | Qwen3-Coder 480B, GLM-4.7, GPT-OSS 120B | [Ollama](https://ollama.com/) |
| [Groq](https://console.groq.com/keys) | 4 | Qwen3.8 27B, GPT-OSS 120B, GPT-OSS 20B | [Groq console](https://console.groq.com/keys) |
| [LLM7](https://api.llm7.io/) | 3 | GPT-OSS 20B, Codestral, Mistral Nemo | No key needed |
| [OVHcloud AI](https://www.ovhcloud.com/en/public-cloud/ai-endpoints/) | 3 | Olala Mini, Olala Summarise, Olala Translate | No key needed |
| [Zhipu AI (Z.ai)](https://open.bigmodel.cn/) | 3 | GLM-4.7 Flash, GLM-4.6V Flash, GLM-4.5 Flash | [Zhipu platform](https://open.bigmodel.cn/) |
| [Cerebras](https://cloud.cerebras.ai/) | 2 | GPT-OSS 120B, Qwen3.8 27B | [Cerebras Cloud](https://cloud.cerebras.ai/) |
| [SambaNova](https://cloud.sambanova.ai/) | 2 | GPT-OSS 120B, Gemma 4 31B | [SambaNova Cloud](https://cloud.sambanova.ai/) |
| [Pollinations](https://pollinations.ai/) | 1 | GPT-OSS 20B | No key needed |

Retired, not in the count: **Mistral** (free API tier removed Nov 2026, 7 models disabled) and **GitHub Models** (retired 30 Jul 2026, 2 models disabled). **Gemini 2.5 Pro** is also disabled: Google moved Pro-class models off the free tier in practice.

Four providers work with no key at all: Kilo, LLM7, OVHcloud AI, and Pollinations. OVHcloud AI is the newest addition: three Olala models on an anonymous free tier (2 requests per minute per IP per model).

## Use it with anything OpenAI-compatible

Anything that speaks the OpenAI API works. Change `base_url`, keep the rest of your code.

**Python**

```python
from openai import OpenAI

client = OpenAI(
    base_url="http://localhost:3001/v1",
    api_key="cosmox-your-unified-key",
)

resp = client.chat.completions.create(
    model="auto",  # let the router pick; or pin one, e.g. "gemini-3.5-flash"
    messages=[{"role": "user", "content": "Summarise the fall of Rome in one sentence."}],
)
print(resp.choices[0].message.content)
print("Routed via:", resp.headers.get("x-routed-via"))
```

**Streaming**

```python
stream = client.chat.completions.create(
    model="auto",
    messages=[{"role": "user", "content": "Stream me a haiku about SQLite."}],
    stream=True,
)
for chunk in stream:
    print(chunk.choices[0].delta.content or "", end="", flush=True)
```

**Tool calling**

OpenAI-style `tools` and `tool_choice` work end to end. The assistant's `tool_calls` come back, you run the tool, and you feed the result back as a `tool` message.

```python
tools = [{
    "type": "function",
    "function": {
        "name": "get_weather",
        "description": "Get current weather for a city.",
        "parameters": {
            "type": "object",
            "properties": {"city": {"type": "string"}},
            "required": ["city"],
        },
    },
}]

first = client.chat.completions.create(
    model="auto",
    messages=[{"role": "user", "content": "What's the weather in Karachi?"}],
    tools=tools,
    tool_choice="required",
)
call = first.choices[0].message.tool_calls[0]

final = client.chat.completions.create(
    model="auto",
    messages=[
        {"role": "user", "content": "What's the weather in Karachi?"},
        first.choices[0].message,
        {"role": "tool", "tool_call_id": call.id, "content": '{"temp_c": 32, "cond": "sunny"}'},
    ],
    tools=tools,
)
print(final.choices[0].message.content)
```

Streaming works with tools too: you get `delta.tool_calls` chunks followed by a `finish_reason: "tool_calls"` close. OpenAI-compatible providers get the request passed through. Gemini requests are translated into Google's `functionDeclarations` / `functionResponse` shape and translated back.

Every response carries an `X-Routed-Via: <platform>/<model>` header so you can see which provider served each call. If the request fell over between providers, you also get `X-Fallback-Attempts: N`.

## What you get

- **Streaming and non-streaming.** Server-Sent Events for `stream: true`, JSON otherwise. Every provider adapter implements both.
- **Tool calling.** OpenAI-style tools round-trip across providers, including Gemini via translation.
- **Automatic fallover.** On a 429, 5xx, timeout, or a model that no longer exists upstream, the router puts that key on a short cooldown and retries the next model in your chain, up to 20 attempts per request.
- **Per-key rate tracking.** RPM, RPD, TPM, and TPD counters per platform, model, and key, so the router only picks keys that are under their caps.
- **Sticky sessions.** A multi-turn conversation stays on the same model for 30 minutes, so the model does not switch mid-conversation.
- **Encrypted key storage.** Provider keys are encrypted with AES-256-GCM before they touch SQLite and decrypted in memory just before a request.
- **One unified key.** Your apps authenticate with a single `cosmox-...` bearer token. Upstream provider keys never leave the server.
- **Health checks.** Periodic probes mark keys `healthy`, `rate_limited`, `invalid`, or `error`, and the router skips dead ones automatically.
- **Analytics.** Per-request logging with latency, token counts, success rate, and per-provider breakdowns.
- **Admin dashboard.** React + Vite UI for keys, fallback chain, analytics, logs, and a playground. Dark mode included.
- **Runs anywhere Node 20+ runs.** Windows, macOS, Linux, or a small ARM board.

## How the router works

```
OpenAI SDK / curl / any OpenAI client
        │  Bearer cosmox-...
        ▼
┌─────────────────────────┐
│  Express proxy (:3001)  │  /v1/chat/completions
└────────────┬────────────┘
             ▼
┌────────────────────────────────────────────────┐
│  Router                                        │
│   1. Pick the highest-priority model that       │
│      (a) has a healthy key and                  │
│      (b) is under all its rate limits.          │
│   2. Decrypt key, call the provider.            │
│   3. On 429/5xx/timeout: cooldown, retry next.  │
└────────────────────────────────────────────────┘
             │
   Google · Groq · Cerebras · OpenRouter · HF · …10 more
```

The moving parts, all in the repo:

- **Router** (`server/src/services/router.ts`), picks a model per request.
- **Rate-limit ledger** (`server/src/services/ratelimit.ts`), in-memory RPM/RPD/TPM/TPD counters backed by SQLite, with cooldowns on 429s.
- **Provider adapters** (`server/src/providers/*.ts`), one file per provider, implementing the `Provider` base class: `chatCompletion()` and `streamChatCompletion()`.
- **Health service** (`server/src/services/health.ts`), periodic probes keep key status fresh.
- **Dashboard** (`client/`), React + Vite + shadcn/ui admin surface.
- **Storage**: SQLite (`better-sqlite3`) with AES-256-GCM envelope encryption for keys.

### API endpoints

| Endpoint | What it does |
|---|---|
| `POST /v1/chat/completions` | OpenAI-compatible chat completions; `model="auto"` or omit `model` to auto-route |
| `GET /v1/models` | OpenAI-compatible list of enabled models |
| `GET /api/ping` | Health check, returns `{"status": "ok"}` |
| `GET /api/models` | Full catalog with limits, fallback priority, and key counts |
| `GET /api/keys` | Provider keys and their health status |
| `POST /api/keys` | Add a provider key |
| `DELETE /api/keys/:id` | Remove a provider key |
| `GET /api/fallback` | Fallback chain order |
| `PUT /api/fallback` | Reorder the fallback chain |
| `GET /api/analytics/summary` | Usage stats (also `/by-model`, `/by-platform`, `/timeline`, `/errors`, `/requests`) |
| `GET /api/health` | Per-key health status |
| `GET /api/settings/api-key` | View the unified key |
| `POST /api/settings/api-key/regenerate` | Regenerate the unified key |

## Dashboard

Five pages, one line each:

- **Playground.** Send a chat completion through the router and see which provider served it, with the model ID and latency on the message.
- **Keys.** Manage provider credentials and copy the unified API key. Each key shows a status dot and its last health check.
- **Fallback.** Drag the fallback chain into priority order and see each model's token budget.
- **Analytics.** Request volume, success rate, tokens in and out, average latency, and per-provider breakdowns over 24h, 7d, or 30d.
- **Logs.** Every request, filterable, with the route it took and any errors.

### Screenshots

**Keys**

![Keys page](repo-assets/keys.png)

**Playground**

![Playground page](repo-assets/playground.png)

**Analytics**

![Analytics page](repo-assets/analytics.png)

## Limitations

Stacking free tiers has real trade-offs. Be honest with yourself about them:

- **No frontier models.** The catalog tops out around Gemini 4 Hydrogen, Kimi K3.1 Pro, Nemotron 3 Ultra 550B, and DeepSeek V4.1 Flash. You will not get GPT-5 or Claude Opus class reasoning through this. For hard problems, pay for a real API.
- **Intelligence degrades as the day progresses.** The top-ranked models have the lowest daily caps. Once they hit their limits, the router falls down your priority chain to smaller, weaker models. Expect the endpoint to get dumber late in the day, then reset at UTC midnight.
- **Latency is highly variable.** Cerebras and Groq are extremely fast; others are not. You get whichever one is available.
- **Free tiers can change without notice.** Providers regularly tighten, loosen, or remove free tiers. When that happens you will see 429s or auth errors until the catalog is updated. Mistral removing its free tier in November 2026 is the latest example.
- **No SLA, by definition.** If you need reliability, use a paid provider with a contract.
- **Local-first.** There is no multi-tenant auth. Run this for yourself; do not expose it to the internet.

### Not supported

The scope is deliberately narrow. If a feature is not listed here and not above, assume it is not there yet.

- **Embeddings** (`/v1/embeddings`)
- **Image generation** (`/v1/images/*`)
- **Audio / speech** (`/v1/audio/*`)
- **Vision / multimodal inputs**: message content is text-only
- **Legacy completions** (`/v1/completions`), only the chat endpoint is implemented
- **Moderation** (`/v1/moderations`)
- **`n > 1`** (multiple completions per request)
- **Per-user billing / multi-tenant auth**: single-user by design

PRs that add any of these are very welcome. See [Contributing](#contributing).

## FAQ

**Is there really a free LLM API?**

Yes. Every provider in the catalog offers a free tier with no credit card required, and this gateway aggregates them into one free LLM API. The catch is in [Limitations](#limitations): free tiers have daily caps, and the strongest models run out first each day. On paper the catalog's per-model monthly budgets add up to roughly 1B tokens, but budgets are shared inside each provider, so the usable total is far lower.

**How do I use multiple LLM providers with one API key?**

Add each provider's free key on the dashboard **Keys** page, then point any OpenAI-compatible client at `http://localhost:3001/v1` with the single unified key (`cosmox-...`) from the **Keys** page header. Use `model="auto"` and the router picks the best available model, or name a model to pin it.

**Is Cosmox Multi-LLM OpenAI-compatible?**

Yes. `POST /v1/chat/completions` and `GET /v1/models` work with the official OpenAI SDKs and any OpenAI-compatible client (LangChain, LlamaIndex, Continue, Cursor, and others). Streaming (Server-Sent Events) and OpenAI-style tool calling work too, and every response carries an `X-Routed-Via` header showing which provider served it.

**What happens when a provider rate-limits me?**

The router falls over automatically. On a 429, 5xx, timeout, or a removed model it puts that key on a short cooldown and retries the next model in your fallback chain, up to 20 attempts per request. Reorder the chain on the dashboard **Fallback** page.

**Which models can I use for free?**

103 models across 15 providers, including Gemini 4 Hydrogen, GPT-OSS 120B, DeepSeek V4.1 Flash, Kimi K3.1 Pro, Nemotron 3 Ultra, Qwen3.8 27B, and GLM-5.3. See the [Providers](#providers) table for the full list. There are no frontier-class models: no GPT-5 or Claude Opus level reasoning on any free tier here.

**Do I need a credit card?**

No, not for the free tiers. Two things to know: NVIDIA NIM runs on a credit-based pool rather than a recurring monthly allowance, and the HuggingFace router carries a recurring $0.10 per month credit on its free tier, also with no card required.

**Can I use it with LangChain, Continue, or my own app?**

Yes. Anything that speaks the OpenAI API works: set `base_url` to your local proxy and use your unified key. That covers LangChain, LlamaIndex, Continue, Cursor, the official OpenAI SDKs, and plain curl.

**Is my API key safe?**

Your upstream provider keys are encrypted with AES-256-GCM before they touch SQLite, and decrypted in memory just before a request. Your apps only ever see the single unified `cosmox-...` key, never the upstream keys. The project is single-user by design: run it for yourself and do not expose it to the internet.

## Terms of Service review

A self-hosted, single-user, personal-use setup was re-reviewed against each provider's ToS (May 2026). Summary:

| Provider | Verdict | Notes |
|---|---|---|
| Google Gemini | ⚠️ Caution | March 2026 ToS narrows scope to *"professional or business purposes, not for consumer use"*, a self-hosted developer proxy is still defensible, but the clause is new. |
| Groq | ✅ Likely OK | GroqCloud Services Agreement permits Customer Application integration. |
| Cerebras | ✅ Likely OK | Permitted; explicitly forbids selling/transferring API keys. |
| OpenRouter | ✅ Likely OK | April 2026 ToS sharpens the no-resale / no-competing-service clause; private single-user proxy still fine. |
| SambaNova | ⚠️ Ambiguous | EULA §1.5(c) blocks resale and "service bureau" use; single-user with no third-party access is fine. |
| Cloudflare Workers AI | ⚠️ Ambiguous | No anti-proxy clause; covered by general Self-Serve Subscription Agreement. |
| NVIDIA NIM | ⚠️ Caution | Trial ToS §1.2 / §1.4: *"evaluation only, not production."* Enabled in the catalog (13 models on the current NIM list; the previous 13 were rotated out in Nov 2026). |
| Cohere | ❌ Avoid | Terms §14 still forbids *"personal, family or household purposes."* |
| Zhipu (open.bigmodel.cn) | ✅ Likely OK | Personal/non-commercial research carve-out still in the platform docs. |
| Z.ai (api.z.ai) | ⚠️ Caution | New row, Singapore entity (distinct from Zhipu CN). §III.3(l) anti-traffic-redirect clause could plausibly be read against a proxy; no explicit personal-use carve-out. |
| Ollama Cloud | ✅ Likely OK | New row, Free plan permits cloud-model access (1 concurrent, 5-hour session caps). No anti-proxy / anti-resale clauses found. |
| OVHcloud AI Endpoints | ⚠️ Caution | Anonymous free tier (2 RPM/IP/model). ToS not yet reviewed in depth; check the OVHcloud AI Endpoints terms before use. |

Rules of thumb that keep most providers happy: **one account per provider**, **no reselling**, **no sharing your endpoint with other humans**, **don't hammer a free tier as a paid production backend**. This is informational, not legal advice, read each provider's ToS and make your own call.

Not yet reviewed in depth: HuggingFace Router, Kilo Gateway, LLM7, and Pollinations. Check each provider's terms before use.

Removed since the April 2026 review: Moonshot and MiniMax direct integrations remain dropped (Moonshot: moved to paid only; MiniMax: models now come via NVIDIA NIM and HuggingFace). HuggingFace was re-added in V13 via the router. GitHub Models was retired entirely in July 2026, and Mistral removed its free API tier in November 2026; both providers were disabled in the catalog in V15.

## Contributing

Contributions, bug reports, and pull requests are welcome. See [CONTRIBUTING.md](./CONTRIBUTING.md) for the development setup, how to add a model or provider, and the PR rules, and [CHANGELOG.md](./CHANGELOG.md) for what changed in each release.

```bash
npm install
npm run dev      # server on :3001, dashboard on :5173 with HMR
npm test         # server vitest test suite
npm run build    # production build
```

## Disclaimer

**This project is for personal experimentation and learning, not production.** Free tiers exist so developers can prototype against them; they are not a stable, supported inference substrate and should not be treated as one. If you build something real on top of Cosmox Multi-LLM, swap in a paid API before you ship. Your relationship with each upstream provider is governed by the terms you accepted when you created your account, those terms still apply when the traffic is proxied through this project, and you are responsible for complying with them.

## License

[MIT](./LICENSE)
