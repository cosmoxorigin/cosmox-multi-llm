# Server

The Express API + gateway. Serves the OpenAI-compatible proxy on `:3001` and the dashboard static build from the same port in production.

## Run

```bash
npm run dev -w server     # tsx watch src/index.ts, port 3001
npm run build -w server   # tsc -> dist/
node server/dist/index.js # production server + dashboard on :3001
```

From the repo root, `npm run dev` starts the server and the Vite dashboard together, and `npm run build` builds both.

## Layout

- `src/index.ts` — entry point, reads `.env`, starts the server.
- `src/app.ts` — Express app: mounts the API routes, the `/v1` proxy, and the dashboard static files.
- `src/routes/` — API routes:
  - `proxy.ts` — `POST /v1/chat/completions`, `GET /v1/models` (OpenAI-compatible, with `auto` model routing).
  - `keys.ts` — provider key CRUD and the unified API key.
  - `models.ts` — `GET /api/models`, the catalog with availability info.
  - `fallback.ts` — fallback chain ordering.
  - `analytics.ts` — request logs and usage stats.
  - `health.ts` — key health status and probes.
  - `settings.ts` — server settings.
- `src/services/` — `router.ts` (model picking, sticky sessions, retries), `ratelimit.ts` (RPM/RPD/TPM/TPD counters and cooldowns), `health.ts` (periodic key probes).
- `src/providers/` — one adapter per provider (`google.ts`, `cohere.ts`, `cloudflare.ts`, `openai-compat.ts` for the OpenAI-compatible ones), registered in `index.ts`.
- `src/db/index.ts` — SQLite catalog (models, fallback chain, keys, settings) with the seed and migrations V10–V15. Never edit seed rows or old migrations; add a new migration for catalog changes (see [CONTRIBUTING.md](../../CONTRIBUTING.md)).
- `src/lib/` — `crypto.ts` (AES-256-GCM key encryption), `content.ts`.
- `src/scripts/test-all-models.ts` — live probe helper for the catalog.
- `src/__tests__/` — vitest suite (`npm run test -w server`).

## Config

See `../.env.example`: `ENCRYPTION_KEY` (64-char hex, required) and `PORT` (default 3001). The SQLite database lives in `server/data/cosmox.db` (gitignored).
