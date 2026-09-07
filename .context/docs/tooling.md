---
type: doc
name: tooling
description: Scripts, IDE settings, automation, and developer productivity tips
category: tooling
generated: 2026-07-22
status: filled
scaffoldVersion: "2.0.0"
---

## Tooling & Productivity Guide

The toolchain is intentionally small: Vite for the frontend, plain Node for the API and tests, and a handful of Python scripts for bulk catalog work against PocketBase. There is no lint/format/pre-commit automation configured in the repo — consistency comes from matching the surrounding code. The one build gate is `npm run build`.

## Required Tooling

- **Node 20+** — runs both the frontend build (Vite) and the API (`node server.js`). npm is the package manager.
- **npm** — `npm install` at root (frontend) and inside `api/` (API deps).
- **Python 3** (with the `pocketbase`/`requests`-style client used by the scripts) — only needed to run the catalog importers in `scripts/` (`import-scenarios.py`, `import-outfits.py`, `import-image-catalog.py`, `backfill-catalog.py`, `measure-variety.py`, `provision-image-collections.py`).
- **PocketBase admin UI** — served by the deployed PB binary at `/_/`; this is where all schema/collection work happens (design in the UI, then export a migration).
- **Docker / Coolify** — deploy target; images are pinned (`coollabsio/pocketbase:0.38.2`). You don't build these locally for normal dev.

## Recommended Automation

- **Dev loop:** `npm run dev` (Vite `:5173`) in one terminal, `cd api && npm run dev` (`node --watch server.js`, Express `:3050`) in another.
- **Build:** `npm run build` → `dist/` (this is also the effective pre-deploy check).
- **Tests:** run the pure-logic suites directly — `for f in src/lib/__tests__/*.test.js; do node "$f" || break; done` (see [testing-strategy.md](./testing-strategy.md)).
- **Catalog scripts** read PocketBase credentials from the container env (`creds_from_container`), so run them where they can reach PB with admin creds — not with hardcoded secrets.
- **Schema changes:** edit in the PB admin UI, then `pocketbase migrate collections` to snapshot the schema into `deploy/pocketbase/pb_migrations/` so it's recoverable on rebuild.

## IDE / Editor Setup

- An editor with ESM + JSX awareness (VS Code or similar). Tailwind class autocompletion helps given the utility-first styling.
- No repo-committed workspace settings, EditorConfig, or lint config — respect existing formatting when editing.

## Productivity Tips

- To inspect real data, open the PB admin UI with the superuser creds noted in `~/.secrets/pb-superuser-{staging,prod}.env` (minting instructions in the project memory). External write API is Cloudflare-blocked — run privileged scripts on-host.
- Deploy is manual (Coolify API/UI, pull-HEAD) — the exact curl commands, tokens, and the webhook-race caveat live in the root `CLAUDE.md` and `docs/plans/HANDOFF.md`. Read those before promoting anything.
- Start each session at `docs/plans/HANDOFF.md` for current state and open threads.
