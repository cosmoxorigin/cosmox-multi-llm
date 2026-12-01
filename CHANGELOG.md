# Changelog

All notable changes to Cosmox Multi-LLM are listed here. Dates are in IST (Asia/Kolkata).

## [Unreleased]

## 2026-11-30 — V15 catalog refresh and docs redesign

### Added

- 61 new free models across the catalog, verified against provider docs and live models-list endpoints.
- New provider: OVHcloud AI Endpoints (3 models, anonymous free tier, no key required).
- New models include Gemini 4 Hydrogen (Google), Kimi K3.1 Pro and Nemotron 3 Ultra 550B (NVIDIA), DeepSeek V4.1 Flash and GLM-5.3 (Cloudflare, HuggingFace), and 7 new OpenRouter free models.
- Docs site redesigned: light professional theme (cream, orange accents), improved copy, responsive layout verified at 360px / 768px / 1200px.
- GitHub Pages enabled (`/docs`), repo About description and 20 topics set.

### Changed

- Catalog totals are now 103 enabled models across 15 providers, about 250M free tokens per month (was 98 models, 16 providers, about 1B tokens per month).
- The 1B tokens-per-month claim is retired: Mistral alone contributed about 1B a month before removing its free API tier.
- README rewritten SEO-friendly: keyword-rich headings, 8-question FAQ, provider table updated to the V15 catalog.

### Removed

- 56 dead catalog rows disabled (not deleted, re-enable is one UPDATE away): all 7 Mistral rows (free API tier removed November 2026), both GitHub Models rows (GitHub Models retired 30 July 2026), 18 OpenRouter `:free` rows, 13 rotated-out NVIDIA rows, and decommissioned Groq, SambaNova, Kilo, and LLM7 rows.
- Licensed Gotham font files are not shipped in the public repo; the docs site uses Google Fonts (Montserrat) instead.

## 2026-11-30 — Initial release

- First public release of Cosmox Multi-LLM: self-hosted, OpenAI-compatible LLM API gateway.
- 16 providers, 98 enabled models, about 1B free tokens per month at launch.
- OpenAI-compatible `POST /v1/chat/completions` and `GET /v1/models`, streaming, tool calling, automatic fallback (up to 20 attempts), sticky sessions (30 minutes), per-key rate tracking, AES-256-GCM encrypted key storage, single unified API key.
- React + Vite admin dashboard: Keys, Fallback Chain, Playground, Analytics, Logs, dark mode.
- SQLite catalog with seed and migrations V10–V14.
