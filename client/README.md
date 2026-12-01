# Cosmox Multi-LLM Dashboard: React Admin UI for the Free LLM API Gateway

The admin dashboard for [Cosmox Multi-LLM](../README.md), the free, self-hosted, OpenAI-compatible LLM API gateway. This folder is the React front end that manages the gateway: add provider API keys, reorder the fallback chain, test prompts in the playground, and inspect usage analytics. It talks to the gateway server on port 3001.

## What the LLM dashboard does

- **Playground**: send a chat completion through the LLM router and see which provider and model served it, with latency shown on the message.
- **Keys**: add, label, and health-check provider API keys across all 16 free LLM providers, and copy the single unified API key your apps connect with.
- **Fallback Chain**: drag to reorder the model fallback order the router follows when a provider rate-limits or fails.
- **Analytics**: request volume, success rate, tokens in and out, average latency, and per-provider breakdowns over 24h, 7d, and 30d windows.
- **Logs**: per-request log with latency, token counts, and errors.
- **Dark mode**: included.

## Tech stack

React 19 + Vite + TypeScript, Tailwind CSS 4, shadcn/ui components, TanStack Query for server state, Recharts for analytics charts, dnd-kit for drag-and-drop fallback ordering, and Lucide icons.

## How to run it

From the repo root, `npm run dev` starts the gateway server and this dashboard together: server on `:3001`, dashboard on `:5173` with hot reload. For a production build, `npm run build` compiles the server and the dashboard, and the server serves the built dashboard itself on `:3001`.

```bash
npm run dev      # from the repo root: server :3001 + dashboard :5173
npm run build    # production build (server + dashboard)
npm run lint     # eslint
```

The dashboard calls the gateway API on the same origin in production, and on `http://localhost:3001` during development.

## Full project docs

See the [root README](../README.md) for the full project: supported free LLM providers, quick start, API usage examples, and FAQ.
