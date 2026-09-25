---
type: doc
name: development-workflow
description: Day-to-day engineering processes, branching, and contribution guidelines
category: workflow
generated: 2026-07-22
status: filled
scaffoldVersion: "2.0.0"
---

## Development Workflow

Work is done in small, atomic commits — pointed fixes without ceremony, no large bundles (a stated project constraint). Most changes touch `src/pages/` (a screen) or `src/lib/` (engine/util) plus, occasionally, a PocketBase migration under `deploy/pocketbase/pb_migrations/`. Schema changes are designed in the **PocketBase admin UI** first, then exported as a migration so they're recoverable on rebuild. Feature planning lives in `docs/plans/` (superpowers-style plans); the older GSD `.planning/` archive is read-only and not extended.

## Branching & Releases

- **Trunk-based on `main`.** Push to `main` is the mainline; branch for isolation when a change needs it.
- **Tags don't gate prod.** Coolify ignores tags, but `.github/workflows/release.yml` still calls the prod deploy API on every `v*` tag push (secrets of unknown state) — don't push tags without checking.
- **Two remotes may exist:** `origin` (`alexandrelenin/prompt-factory`, Alex's repo) and optionally `weuker` (`YesMonetize/prompt-factory`, read-only reference — imported manually via cherry-pick, never auto-synced).
- **Deploy (as of 2026-09-25):**
  - **Staging** — druska/Coolify → `staging-prompt-factory.readclarito.com`. **A push to `main` deploys it** (via a GitHub App, invisible in `gh api .../hooks`). Push OR API, never both in the same cycle.
  - **Production** — Contabo/Coolify → `prompt-factory.readclarito.com`. Deploy manually via the Coolify API/UI; it pulls the current `main` HEAD.
  - **Direction:** work directly in prod, with a push to `main` deploying prod. **Not implemented yet** — see TODO-DEPLOY-01 in the root `CLAUDE.md`.
  - > The root `CLAUDE.md` and `docs/ESTADO.md` §6 hold the exact deploy commands, tokens, and the race caveat.

## Local Development

```
- Install (frontend): npm install
- Install (API):       cd api && npm install
- Configure API:       cp api/env.example api/.env   # set OPENAI_API_KEY + PB admin vars
- Run frontend:        npm run dev          # Vite on :5173
- Run API:             cd api && node server.js   # Express on :3050  (npm run dev for --watch)
- Build:               npm run build        # → dist/
- Test:                node src/lib/__tests__/<file>.test.js   # plain Node, no framework
```

## Code Review Expectations

- Keep the diff small and scoped; prefer one concern per commit.
- Any change that touches auth, API rules, or an AI prompt should confirm the reviewer/validation guards still run (`validateAndFilter*`, `checkForbiddenWords`).
- **Validation before external exposure** is mandatory: anything touching Coolify, subdomains, Cloudflare Access, or public exposure needs Alex's explicit approval first (project constraint).
- `AGENTS.md` at the repo root has agent-collaboration notes; `SECURITY.md` documents the current threat model status.

## Onboarding Tasks

Start by reading `docs/plans/HANDOFF.md` (current state, what's live, open threads, how to deploy), then `README.md` and root `CLAUDE.md`. A good first change is a self-contained page tweak under `src/pages/` verified locally with `npm run dev`. To inspect real data, use the PocketBase admin UI (superuser access notes live in `~/.secrets/pb-superuser-*.env`).
