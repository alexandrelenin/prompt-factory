# Stack Research

**Domain:** Self-hosted PocketBase (BaaS over SQLite) backend for an existing React+Vite SPA, deployed via Coolify
**Researched:** 2026-05-24
**Confidence:** HIGH

## Executive Recommendation

Use the current PocketBase v0.38.x stable line with the matching JS SDK v0.27.x. On Coolify, deploy via the **coollabsio/pocketbase** image (Coolify-maintained, auto-rebuilt daily against upstream releases, healthcheck baked in). On the React side, **the official `pocketbase` JS SDK is sufficient by itself** for v1 — its `LocalAuthStore` persists auth in `localStorage` with cross-tab sync, and `subscribe()` handles realtime. Skip TanStack Query, Zustand, SWR, and similar for now: this app has ~15 pages and the existing `storage.js` API is synchronous-shaped; the SDK's promise-returning collection methods drop in cleanly. Wrap the SDK in a thin `src/lib/pb.js` + keep `src/lib/storage.js` as the same-shaped facade (now async).

Single most important rule: **PocketBase API rules are NOT Postgres RLS.** Don't import Supabase thinking. Rules are simple filter expressions per collection (List/View/Create/Update/Delete), evaluated as record filters — design around `@request.auth.id` and a `role` field on `users`, with `owner` relations on owned collections.

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| **PocketBase** (server) | **0.38.2** (latest stable, May 2026) | Backend: auth, collections (SQLite), realtime WS, admin UI, file storage | Single Go binary, zero external deps. v0.38 ships rate limiting, IP whitelisting for superusers, realtime connection timeouts, and the new mainline (post v0.23 API break). Not yet 1.0 — backward-compat not guaranteed across minor versions, so pin the image tag. |
| **pocketbase** (JS SDK) | **0.27.0** (May 2026) | Frontend client: REST + WS + auth store | Official SDK from the PocketBase author. v0.27 is the matching SDK line for server v0.38.x (post-v0.23 API changes are reflected). `LocalAuthStore` is the default in browsers — uses `localStorage` and auto-syncs across tabs. No alternative is competitive. |
| **coollabsio/pocketbase** (Docker image) | tag matches PB version (use `0.38.2`) | Container image used by Coolify's PocketBase service template | Coolify-maintained, ARM + AMD multi-arch, alpine base, auto-rebuilt daily against upstream PocketBase since their v0.31.0 (one-step deploy from Coolify's service catalog). Built-in healthcheck on `/api/health`. Avoids the "no official PB Docker image" problem cleanly. |
| **Coolify** (already running on druska) | Whatever druska runs | Reverse proxy (Traefik), TLS via Let's Encrypt, volume management, healthcheck wiring | Already the host's deploy tool — use its native "PocketBase" service template rather than rolling a custom Dockerfile. |

### Supporting Libraries (Frontend)

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| **pocketbase** | ^0.27.0 | The SDK above — only runtime dep being added | Always. This is the entire client. |
| (intentionally nothing else) | — | — | See "What NOT to Use" — no TanStack Query, no Zustand, no SWR for v1. The PB SDK + React state is sufficient for a 15-page CRUD app with realtime on one screen. |

**Existing deps that stay unchanged:** `react@18`, `react-dom@18`, `react-router-dom@6`, `lucide-react`, `date-fns`, `uuid`, `vite@6`, `tailwindcss@3`. None conflict with the SDK; the SDK has no peer-dependency requirements (it's framework-agnostic).

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| PocketBase admin UI | Schema editing, manual data inspection, user creation, API rules editor | Served by the same binary at `/_/`. This is where Alex creates collections and adds funcionários. **All schema work happens here, not in code** — PocketBase has migration files but for v1 it's faster to design in the UI and export the migration as a snapshot. |
| `pocketbase migrate collections` | Export current schema as a JSON migration | Run once schema stabilizes to commit the schema to the repo (recoverable on rebuild). |
| Coolify "PocketBase" service template | One-click app creation with sane defaults | Confirm the image tag is pinned (don't use `latest`). |

## Installation

```bash
# Frontend (in /home/alex/projects/prompt-factory/)
npm install pocketbase@^0.27.0

# Backend: nothing to install — Coolify pulls coollabsio/pocketbase:0.38.2
# (or use the Coolify PocketBase service template from the UI)
```

## Coolify Deploy Pattern

This is the prescriptive deploy recipe. **Do not change these defaults without reason.**

### Image
- **Image:** `ghcr.io/coollabsio/pocketbase:0.38.2` (pin the tag — do NOT use `latest`)
- **Base:** alpine, runs `pocketbase serve --http=0.0.0.0:8080`

### Ports
- **Container port:** `8080` (this is what the coollabsio image listens on — note: differs from PB's own example which uses 8090)
- **Host port:** managed by Coolify Traefik — don't bind a host port; let Coolify route the subdomain.

### Volume
- **Mount:** `/app/pb_data` → named Coolify volume (e.g. `pb-promptfactory-data`)
- **Why named (not bind):** named volumes back up cleanly with `docker volume`, perform better than bind mounts on Linux, and survive container recreation without permission churn.
- **Contents:** SQLite DB (`data.db`), uploads, logs, backups subdir.
- **Single mount only.** Do not mount `/pb/pb_public` unless you're serving custom static files — not needed for this project.

### Environment Variables
- **None required for basic operation.**
- **Optional `GOMEMLIMIT=512MiB`** if the VPS is memory-constrained (druska likely isn't, so skip).
- **Optional encryption-at-rest:** set a 32-char env var (e.g. `PB_ENCRYPTION_KEY`) and add `--encryptionEnv=PB_ENCRYPTION_KEY` to the command. Adds complexity — defer to a later phase; not needed for v1.

### Healthcheck
- **Endpoint:** `GET /api/health` on port 8080
- The coollabsio image bakes this in: 30s interval, 5s timeout, 5s startup grace, 3 retries.
- Coolify will surface red/green based on it — no extra config needed.

### Domain / TLS
- **Subdomain:** decide between `pb-promptfactory.institutosintonia.com.br` (project-scoped) vs `pb.institutosintonia.com.br` (reusable for other PB projects later). SPEC §6.1 lists this as Pending. Recommendation: project-scoped is safer (avoids forced multi-tenancy if Alex spins up another PB instance).
- **TLS:** Coolify's Traefik handles Let's Encrypt automatically. Do NOT use PocketBase's own `--http` + autocert flags — when behind a proxy, PB should serve plain HTTP on 8080 and the proxy terminates TLS.
- **Proxy headers:** in Coolify, ensure `X-Forwarded-For` and `X-Real-IP` are passed (Traefik does this by default). On the PB side, configure "User IP proxy headers" in the admin UI's Settings → Application so rate limits and IP whitelisting see real client IPs, not the Traefik container IP.

### Cloudflare Access
- SPEC §6.2 is Pending. Recommendation: **do not put Access in front of the API path** (`/api/*`) — it would block the SPA's calls or force double-auth. If you want Access on the admin UI (`/_/`), configure it as a path-scoped Access policy on Cloudflare, not on the whole hostname. Simpler v1: skip Access entirely on the PB hostname and rely on PB's native auth + the new (v0.38) superuser IP whitelist + MFA on the `_superusers` collection.

### Backup
- The `pb_data` volume IS the entire backup surface (SQLite + uploads + logs).
- For v1: nightly `rsync` of the Coolify named volume to a second location (laptop or another VPS). PocketBase's built-in zip backup is fine for <2GB datasets — this project will stay there for years.
- **Don't** rely on snapshotting while writes happen — either use PB's admin UI backup (which uses SQLite's online backup API) or `sqlite3 .backup` for consistency.

## React-Side Architecture (Companion Libs)

### Why nothing beyond the SDK

The PB JS SDK gives you:
- `pb.authStore` — auth state with `localStorage` persistence + cross-tab `BroadcastChannel` sync + `onChange(callback)` listener for React effects.
- `pb.collection(name).getFullList({ filter })` — replaces `storage.getCollection()` 1:1.
- `pb.collection(name).create() / update() / delete()` — replaces `addItem / updateItem / deleteItem`.
- `pb.collection(name).subscribe('*' | recordId, callback)` — WebSocket realtime for the Production Queue.
- Built-in request cancellation per-method (auto-cancels duplicate in-flight requests with the same key — saves you from manually managing AbortControllers in `useEffect`).

For 15 pages of basic CRUD, this is enough. Adding TanStack Query would force a parallel cache layer that PocketBase's realtime already invalidates — you'd be writing more code, not less.

### The minimal React pattern

```js
// src/lib/pb.js — single shared instance (CRITICAL: don't construct PocketBase per render)
import PocketBase from 'pocketbase'
export const pb = new PocketBase(import.meta.env.VITE_PB_URL)
// LocalAuthStore is the default in browsers — auth survives reloads + syncs across tabs

// src/lib/storage.js — keep the same exported API, change implementation
import { pb } from './pb'
export async function getCollection(key) {
  return pb.collection(key).getFullList({ sort: '-created' })
  // API rules enforce per-user filtering server-side; no need to filter by owner in JS
}
export async function addItem(key, item) {
  return pb.collection(key).create(item)
}
export async function updateItem(key, id, updates) {
  return pb.collection(key).update(id, updates)
}
export async function deleteItem(key, id) {
  await pb.collection(key).delete(id)
}
// generateId() becomes obsolete — PB generates IDs server-side
// isSeeded() / markSeeded() move to a flag in localStorage or a settings collection
```

```js
// src/components/RequireAuth.jsx — auth gate
import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { pb } from '../lib/pb'

export function RequireAuth({ children }) {
  const [authed, setAuthed] = useState(pb.authStore.isValid)
  useEffect(() => {
    return pb.authStore.onChange(() => setAuthed(pb.authStore.isValid))
  }, [])
  return authed ? children : <Navigate to="/login" replace />
}
```

```js
// ProductionQueue.jsx realtime — the ONE place realtime matters in v1
useEffect(() => {
  let cancelled = false
  pb.collection('generated_prompts').getFullList({ sort: '-created' })
    .then(rows => !cancelled && setPrompts(rows))

  pb.collection('generated_prompts').subscribe('*', (e) => {
    // e.action: 'create' | 'update' | 'delete', e.record: full record
    setPrompts(prev => applyChange(prev, e))
  })
  return () => {
    cancelled = true
    pb.collection('generated_prompts').unsubscribe('*')
  }
}, [])
```

## API Rules Model (per SPEC §5.3)

PocketBase API rules are filter expressions evaluated server-side. They are NOT Postgres RLS and NOT code — just one expression per operation per collection.

```
// users collection - admin role check helper used everywhere
// (PocketBase doesn't have functions/macros; you repeat the expression)

// Owned collections (generated_prompts):
// List/View rule:   @request.auth.id != "" && (@request.auth.role = "admin" || owner = @request.auth.id)
// Create rule:      @request.auth.id != "" && (@request.auth.role = "admin" || owner = @request.auth.id)
// Update rule:      @request.auth.id != "" && (@request.auth.role = "admin" || owner = @request.auth.id)
// Delete rule:      @request.auth.id != "" && (@request.auth.role = "admin" || owner = @request.auth.id)

// Catalog collections (pages, personas, scenarios, outfits, technical_specs, speeches):
// List/View rule:   @request.auth.id != ""  (any logged-in user reads)
// Create/Update/Delete rule: @request.auth.role = "admin"  (only admin writes catalog)
```

**Critical:** Superusers (the `_superusers` collection, formerly "admins") bypass ALL API rules. Don't put Alex's daily account there — create a regular `users` record with `role = "admin"` for the app, and reserve `_superusers` strictly for emergency admin UI access.

## Version Compatibility

| Package | Compatible With | Notes |
|---------|-----------------|-------|
| pocketbase@0.27.0 (JS SDK) | pocketbase server 0.23.0+ | Post-v0.23 is the current API line. SDK 0.27 specifically pairs with server v0.38.x — both lines move together. Avoid mixing across the v0.23 break. |
| pocketbase server 0.38.2 | Coolify (any current) | Image port 8080; no Coolify version constraint. |
| pocketbase server 0.38.2 | React 18 / React 19 | SDK is framework-agnostic; React version doesn't matter. |
| pocketbase server 0.38.2 | Vite 6 | Works via the standard `import PocketBase from 'pocketbase'`. Use `import.meta.env.VITE_PB_URL` for the base URL. |

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| Coolify "PocketBase" service template using coollabsio/pocketbase | Custom Dockerfile from PocketBase docs example | Only if you need a non-standard build (e.g. Go plugins, JSVM hooks bundled in). For this project: never. |
| coollabsio/pocketbase image | muchobien/pocketbase-docker | muchobien's image is well-maintained but Coolify already runs coollabsio's — staying on Coolify's recommended path avoids friction. |
| PocketBase JS SDK only | + @tanstack/react-query | Use react-query if/when you outgrow ~30 collections, need optimistic mutations with rollback across multiple screens, or want background refetch on window focus. Not v1. |
| PocketBase JS SDK only | + Zustand / Jotai | Use a state lib if auth + global app state grows beyond what `useState` + `authStore.onChange` handles. Not v1. |
| `users` collection with `role` text field | A separate `roles` collection with FK | Use a relation when you need many-to-many roles or per-role metadata. For admin/funcionario binary: a `select` field on `users` is correct. |
| LocalAuthStore (default) | AsyncAuthStore | AsyncAuthStore is for React Native / non-browser environments. SPAs use the default. |

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| Supabase / Postgres + RLS thinking | PB API rules are filter strings, not SQL policies. Trying to model RLS-style policies leads to over-engineering and confusion (e.g. "policies for each operation in a SECURITY DEFINER function" has no PB equivalent). | One filter expression per List/View/Create/Update/Delete slot, evaluated as a record filter. |
| `latest` Docker tag for PocketBase | PB is pre-1.0; minor versions (e.g. v0.23 → v0.24) have broken APIs before. An unattended `latest` pull can take the app down. | Pin a specific tag (`coollabsio/pocketbase:0.38.2`). Upgrade explicitly. |
| Putting Alex's daily login in `_superusers` | Superusers bypass ALL API rules — you can't test role enforcement as Alex. Also, leaked superuser credentials = full data exfiltration. | Two `users` records: `alex@...` with `role=admin` (daily use, exercised through API rules) and a separate superuser only for emergency admin UI access. |
| Constructing `new PocketBase()` inside components | Each instance has its own authStore — `onChange` won't fire across instances, auth state diverges. | Single instance in `src/lib/pb.js`, imported everywhere. |
| `--http` + autocert flags on PB while behind Traefik | Double TLS termination, certificate conflicts, port confusion. | PB serves plain HTTP on 8080; Coolify's Traefik terminates TLS. |
| Bind-mounting `/app/pb_data` to a host directory | Permission churn on container recreation, weaker backup story. | Coolify named volume. |
| Filtering by `owner` in client-side JS | Bypassable, leaks data on any rule misconfiguration, duplicates server work. | Set the API rule on the collection; the SDK request will return only authorized records. |
| PB's built-in `--encryptionEnv` for v1 | Adds an extra failure mode (lose the key = lose settings/OAuth secrets). | Skip for v1. Revisit if adding OAuth or storing third-party tokens. |
| Subscribing in `useEffect` without `unsubscribe` in cleanup | Memory leaks + duplicate handlers on hot reload. | Always return `() => pb.collection(x).unsubscribe(topic)` from the effect. |
| Calling `getFullList` for collections that could grow large | Loads everything into memory; fine for ~160 scenarios, bad if a collection ever exceeds ~5k rows. | For Production Queue history etc., use `getList(page, perPage, opts)` with pagination. v1 is small enough this isn't critical, but flag it. |

## Stack Patterns by Variant

**If schema turns out to need a non-trivial business rule (e.g. "funcionário may only post on pages they're assigned to"):**
- Add a JSVM hook (`pb_hooks/main.pb.js`) that runs on `onRecordBeforeCreate` for the relevant collection.
- Hooks live in a directory mounted into the container at `/pb/pb_hooks`. Add a second volume mount in Coolify if/when this is needed.
- Not needed for v1's role model — API rules alone cover SPEC §5.3.

**If realtime turns out to be flaky over Cloudflare:**
- Cloudflare Free tier proxies WebSockets but with idle timeouts (~100s). PocketBase v0.38 has its own 5-min idle timeout + 30-min max timeout — the SDK auto-reconnects.
- If issues: serve PB on a "grey-clouded" DNS record (proxy off) or use Cloudflare Tunnel.

**If/when adding a second project to the same PocketBase:**
- Use a single PB instance with collection-prefix conventions (`pf_pages`, `pf_personas` etc.) and a project-scoped subdomain alias. Or: spin up a second instance — SQLite is cheap. The latter is cleaner for clear blast-radius separation.

## Sources

- `/pocketbase/pocketbase` (Context7) — confirmed library, versions v0.28.4 / v0.29.0 / v0.30.2 / v0.35.0 listed in Context7's index
- `/pocketbase/js-sdk` (Context7) — confirmed v0.26.2 indexed (latest npm v0.27.0 per GitHub releases)
- https://github.com/pocketbase/pocketbase/releases — v0.38.2 (May 22, 2026) confirmed latest stable; HIGH confidence
- https://github.com/pocketbase/js-sdk/releases — v0.27.0 (May 24) confirmed latest SDK; HIGH confidence
- https://pocketbase.io/docs/going-to-production/ — official Docker pattern, volume path `/app/pb_data`, port 8080, proxy header config; HIGH confidence
- https://github.com/coollabsio/pocketbase — Coolify-maintained image, alpine base, port 8080, daily auto-builds since v0.31.0, healthcheck on `/api/health`; HIGH confidence
- https://github.com/coollabsio/pocketbase/blob/main/Dockerfile — `ARG PB_VERSION`, alpine:latest base, `ENTRYPOINT ["/app/pocketbase","serve","--http=0.0.0.0:8080"]`, healthcheck configured; HIGH confidence
- https://coolify.io/docs/services/pocketbase — Coolify lists PB as a one-click service; MEDIUM confidence (page is a stub; details cross-verified from coollabsio repo)
- https://pocketbase.io/docs/api-rules-and-filters/ — confirmed filter expression model with `@request.auth.*`; HIGH confidence
- https://pocketbase.io/docs/authentication/ — confirmed `_superusers` collection bypasses API rules; HIGH confidence
- https://github.com/pocketbase/js-sdk README — confirmed `LocalAuthStore` is default with cross-tab sync; `AsyncAuthStore` is for RN; HIGH confidence
- PocketBase community discussions (#861, #3262, #3514) — confirmed authStore `onChange` doesn't fire on backend changes; need separate `subscribeOne` for live user-record updates; MEDIUM confidence

---
*Stack research for: self-hosted PocketBase + React+Vite SPA on Coolify*
*Researched: 2026-05-24*
