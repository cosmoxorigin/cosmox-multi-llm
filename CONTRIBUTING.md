# Contributing to Cosmox Multi-LLM

Thanks for helping. This project is a self-hosted, single-user LLM gateway, so contributions that keep it small, verifiable, and free-tier honest are the ones that land.

## Development setup

Prerequisites: Node.js 20+, npm.

```bash
git clone https://github.com/cosmoxorigin/cosmox-multi-llm.git
cd cosmox-multi-llm
npm install

cp .env.example .env
# Generate the encryption key used for at-rest provider-key storage:
echo "ENCRYPTION_KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")" >> .env

npm run dev      # server on :3001, dashboard on :5173 with HMR
```

Production build:

```bash
npm run build
node server/dist/index.js     # server + dashboard both served on :3001
```

## Tests and checks

```bash
npm run test         # server vitest suite (the client has no test suite yet)
npm run test -w server
npm run lint -w client
npm run build        # server tsc + client tsc/vite build
```

Run all of these before opening a PR. A PR that breaks `tsc`, vitest, or the client build will not be merged.

## Adding a model

Models live in the catalog in `server/src/db/index.ts`. The rules are strict because a bad row breaks routing for everyone:

1. **Never edit the seed rows or an old migration.** Add a new migration function `migrateModelsV<N>(db)` at the end of the file and wire it into the migration list next to the previous one.
2. Use idempotent `INSERT OR IGNORE INTO models (...)` rows, plus a `fallback_config` row for each new model.
3. **Verify the `model_id` first** against the provider's own docs or a live models-list endpoint. Do not add a model you cannot verify, and do not re-enable a model that was disabled for a documented reason (free tier removed, model decommissioned, provider retired).
4. Set `intelligence_rank` / `speed_rank` on the same scale as the existing rows, and rate limits from the provider's published free-tier limits. If a limit is genuinely unknown, use a conservative value and say so in the migration comment.
5. Update the README provider table and the docs site counts (`docs/index.html`) to match the new totals, and run the seed audit to confirm the numbers (see below).
6. Date the migration comment (e.g. `V16 (Dec 2026)`).

Verify the catalog after your change:

```bash
npx tsx -e "import { initDb } from './server/src/db/index.ts'; const db = initDb('/tmp/audit.db'); const r = db.prepare(\"SELECT COUNT(*) c, SUM(enabled) e FROM models\").get(); console.log(r);"
```

## Adding a provider

A new provider touches five places; do all five or the provider will be half-wired:

1. `shared/types.ts` — add the platform to the `Platform` union.
2. `server/src/providers/index.ts` — register it. Use `OpenAICompatProvider` with a `baseUrl` for OpenAI-compatible APIs; write a dedicated provider class (like `GoogleProvider` or `CohereProvider`) only when the API shape differs.
3. `server/src/routes/keys.ts` — add the platform to the key allowlist.
4. `client/src/lib/platforms.ts` — add the dashboard entry (label, docs URL).
5. `README.md` — add the provider to the provider table and the Terms of Service review table.

Only add providers with a genuinely free tier that needs no credit card. Paid-only providers do not belong in this catalog.

## Pull requests

- Keep PRs small and focused: one provider, one feature, or one fix.
- Describe what you verified (model IDs, live endpoint, test output).
- Update the README and `docs/index.html` counts whenever the catalog changes.
- See the checklist in `.github/pull_request_template.md`.
- See [CHANGELOG.md](./CHANGELOG.md) for what changed in each release.

## Reporting bugs

Use the bug report template in `.github/ISSUE_TEMPLATE/bug_report.md`. Include the server log lines, the provider/model involved, and the request that failed (with keys redacted).
