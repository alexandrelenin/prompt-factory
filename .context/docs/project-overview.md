---
type: doc
name: project-overview
description: High-level overview of the project, its purpose, and key components
category: overview
generated: 2026-07-22
status: filled
scaffoldVersion: "2.0.0"
---

## Project Overview

**prompt-factory** is a React + Express app that generates **Veo3 video prompts** and **Spanish captions** for Instagram Reels, tuned for a "silver fox" mature-male persona targeting a female 40+ audience (the AdSense/Reels pipeline). It replaced browser `localStorage` persistence with **PocketBase** so the operator's data lives in a real database, syncs across devices, and supports multi-user login without mixing operations.

## Codebase Reference

> **Semantic Snapshot**: Run `context({ action: "getMap", section: "all" })` for the generated stack, architecture layers, key files, and dependency hotspots. It auto-refreshes on read.

## Quick Facts

- Root: `/home/alex/projects/prompt-factory`
- Languages: JavaScript (frontend + API), Python (catalog import scripts)
- Frontend entry: `src/main.jsx` (Vite dev server on `:5173`)
- API entry: `api/server.js` (Express on `:3050`)
- Backend: PocketBase (Go + SQLite), deployed as a separate container via Coolify
- Semantic snapshot: `context({ action: "getMap", section: "all" })`

## Entry Points

- [`src/main.jsx`](../../src/main.jsx) — React/Vite bootstrap; mounts `src/App.jsx` (router with ~19 pages).
- [`api/server.js`](../../api/server.js) — Express API: AI generation, reviewer, and PocketBase admin proxy. Started with `node server.js`.
- [`index.html`](../../index.html) — Vite HTML entry.

## Key Exports

- **Data layer** — [`src/lib/storage.js`](../../src/lib/storage.js): `getCollection`, `getById`, `addItem`, `updateItem`, `deleteItem` (a thin CRUD wrapper over PocketBase that preserves the original localStorage-era public API).
- **PB client** — [`src/lib/pb.js`](../../src/lib/pb.js): the single shared `PocketBase` instance (imported by 21 files — the most-imported module).
- **Prompt engine** — [`src/lib/promptEngine.js`](../../src/lib/promptEngine.js): `buildPrompt`, `generateCaption`, `generateSlotPrompt`, `generateRandomPrompt`, `buildCharacterPrompt`, `checkAlerts`.
- **Image engine** — [`src/lib/imageEngine.js`](../../src/lib/imageEngine.js): `buildImagePrompt`, `generateImageSlotPrompt` (the isolated `/imagens` feature).
- **Export** — [`src/lib/exportUtils.js`](../../src/lib/exportUtils.js): `exportAsMarkdown`, `exportAsJson`, `buildVideosJson`, `copyToClipboard`.
- **React data hooks** — `useCollection.js`, `usePaginatedCollection.js`, `realtime.js` (`useRealtimeCollection`).

## File Structure & Code Organization

- `src/` — React app (Vite). `src/pages/` holds ~19 screens; `src/components/` shared UI (LoadingState, ErrorState, EmptyState, Layout, RequireAuth); `src/lib/` the data layer, prompt/image engines, and hooks.
- `api/` — standalone Express service (`server.js` + its own `package.json`): AI provider calls, batch generation, the AI reviewer, and a PocketBase admin token proxy.
- `deploy/` — PocketBase migrations (`deploy/pocketbase/pb_migrations/`), one-off migration/seed scripts, and role rules.
- `scripts/` — Python utilities that import/measure the prompt catalog against PocketBase.
- `docs/` — project docs and plans (`docs/plans/`, including `HANDOFF.md`).
- Root docs: `README.md`, `SPEC.md`, `SECURITY.md`, `BACKLOG.md`, `CLAUDE.md`, `AGENTS.md`.

## Technology Stack Summary

Frontend is React 18 + Vite 6 + Tailwind 3, routed with react-router 6, talking to PocketBase through the official `pocketbase` JS SDK (0.27). The API is a small Node 20 + Express 4 service hardened with `helmet` and `cors`, using the `openai` SDK to reach OpenAI-compatible AI providers. There is no bundler/test-framework beyond Vite — tests are plain Node scripts (see [testing-strategy.md](./testing-strategy.md)).

## Core Framework Stack

- **UI / routing**: React 18, react-router-dom 6, lucide-react icons.
- **Build**: Vite 6, Tailwind 3 + PostCSS + autoprefixer.
- **Data**: PocketBase server (SQLite) + `pocketbase` SDK; realtime via the SDK's WebSocket subscriptions on the Production Queue.
- **API**: Express 4, `openai` SDK (OpenAI-compatible providers), `dotenv` config.

## Development Tools Overview

- `npm run dev` — Vite dev server (`:5173`).
- `cd api && node server.js` (or `npm run dev` inside `api/` for `--watch`) — Express API (`:3050`).
- `npm run build` — production bundle to `dist/`.
- PocketBase admin UI at the deployed PB host `/_/` — all schema work happens there. See [tooling.md](./tooling.md).

## Getting Started Checklist

1. `npm install` at the repo root (installs the frontend deps).
2. `cp api/env.example api/.env` and set `OPENAI_API_KEY` (and PB admin vars).
3. `cd api && npm install` to install the API deps.
4. Terminal 1: `npm run dev` (frontend on `:5173`).
5. Terminal 2: `cd api && node server.js` (API on `:3050`).
6. Verify by opening the app and generating a prompt; read [development-workflow.md](./development-workflow.md) next.

## Next Steps

The active roadmap and current deployment state live in `docs/plans/HANDOFF.md`. Staging is `staging-prompt-factory.readclarito.com` (druska/Coolify) and production is `prompt-factory.readclarito.com` (Contabo/Coolify). Staging deploys on push to `main`; prod is deployed manually via the Coolify API/UI (see [development-workflow.md](./development-workflow.md)).
