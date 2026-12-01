# Security Policy

## Reporting a vulnerability

**Do not open a public issue for a security problem.**

Report it privately through a [GitHub Security Advisory](../../security/advisories/new) on this repository. Include:

- What the issue is and where it lives (file and line, if you know it).
- Steps to reproduce, with keys and tokens redacted.
- What you think the impact is.

We will confirm receipt, fix it, and credit you in the release notes unless you ask not to be named.

## What is in scope

- The gateway server (`server/`), including auth, key storage, routing, and rate limiting.
- The admin dashboard (`client/`).
- The docs site (`docs/`).

## Key handling

- Upstream provider keys are encrypted with AES-256-GCM before they touch SQLite and are decrypted in memory just before a request.
- The encryption key comes from `ENCRYPTION_KEY` in `.env`. Never commit `.env` or any key to the repo (`.gitignore` blocks `.env` and `*.db` files).
- If you rotate `ENCRYPTION_KEY`, previously stored provider keys can no longer be decrypted and must be re-entered on the dashboard Keys page.
- The unified API key (`cosmox-…`) is the only credential your apps should ever hold. Never share upstream provider keys with your apps, and never expose this gateway to the internet: it is single-user by design, with no multi-tenant auth.

## Out of scope

- Upstream providers' own services, free tiers, and terms of service.
- Anything that requires a provider account, a paid plan, or a third-party credential to reproduce.
- Social engineering, phishing, or physical access.
