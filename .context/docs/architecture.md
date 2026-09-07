---
type: doc
name: architecture
description: System architecture, layers, patterns, and design decisions
category: architecture
generated: 2026-07-22
status: filled
scaffoldVersion: "2.0.0"
---

## Architecture Notes

prompt-factory is a **client-heavy SPA** backed by two independent server processes: a **PocketBase** instance (the system of record) and a **small Express API** used only for AI generation and privileged reviewer/admin operations. The React frontend talks to PocketBase directly through the JS SDK for all CRUD, and only calls the Express API when it needs an AI provider or a server-side privileged action. This keeps the app simple: most screens are thin CRUD views over PocketBase collections, and the "smart" logic (prompt assembly) is pure JavaScript in `src/lib/`.

## System Architecture Overview

Three deployable units, loosely coupled:

1. **Frontend SPA** (`src/`) — React 18 + Vite, served as static files. Reads/writes PocketBase via `src/lib/pb.js`.
2. **PocketBase** (`deploy/pocketbase/`) — Go binary + SQLite; owns schema, auth, API rules, and realtime. Collections defined by migrations in `deploy/pocketbase/pb_migrations/`.
3. **Express API** (`api/server.js`) — stateless; fans out to AI providers (OpenAI-compatible), runs the reviewer/validation pass, and proxies a few PocketBase admin operations with a server-held admin token.

A typical read flows SPA → PocketBase (SDK). A generation flows SPA → Express API → AI provider → (validate/filter) → back to SPA → persisted to PocketBase.

## Architectural Layers

- **Controllers** — request handling & schema: `api/` (Express routes), `deploy/pocketbase/pb_migrations/` (collection/schema definitions).
- **Utils** — shared logic: `src/lib/` (prompt/image engines, storage wrapper, hooks, formatters) and `src/lib/__tests__/`.
- **Components** — UI & views: `src/pages/` (~19 screens) and `src/components/` (shared states/layout).
- **Generators** — content assembly living in pages + `src/lib/promptEngine.js` / `imageEngine.js`.

> Use `context({ action: "getMap", section: "all" })` for generated architecture and dependency summaries.

## Detected Design Patterns

| Pattern | Confidence | Locations | Description |
|---------|------------|-----------|-------------|
| Provider abstraction | High | `getActiveProvider`, `getProviderClient` @ `api/server.js:61,125` | Swappable AI provider client (OpenAI-compatible), selected at runtime. |
| Repository / data-access wrapper | High | `src/lib/storage.js` (`getCollection`/`addItem`/…) | Thin CRUD facade over the PB SDK; preserves the pre-migration localStorage API. |
| Validate-and-filter (guard) | High | `validateAndFilter*` @ `api/server.js:137-176`; `checkForbiddenWords` @ `src/lib/reviewerUtils.js:30` | AI output is validated/filtered before it is trusted or persisted. |
| React data hooks | High | `useCollection.js`, `usePaginatedCollection.js`, `realtime.js` | Encapsulate fetch/loading/error/realtime for collection screens. |
| Ownership injection | Medium | `injectOwner` @ `src/lib/storage.js:54` | Stamps the current user as owner on create for multi-user isolation. |

## Entry Points

- [`src/main.jsx`](../../src/main.jsx) — SPA bootstrap → `src/App.jsx` router.
- [`api/server.js`](../../api/server.js) — Express API process.
- PocketBase — runs from the deployed container; schema in [`deploy/pocketbase/pb_migrations/`](../../deploy/pocketbase/pb_migrations).

## Public API

| Symbol | Type | Location |
|--------|------|----------|
| `getCollection` / `getById` / `addItem` / `updateItem` / `deleteItem` | function | `src/lib/storage.js:62-87` |
| `buildPrompt` / `generateCaption` / `generateSlotPrompt` / `generateRandomPrompt` | function | `src/lib/promptEngine.js` |
| `buildImagePrompt` / `generateImageSlotPrompt` | function | `src/lib/imageEngine.js:5,60` |
| `exportAsMarkdown` / `exportAsJson` / `buildVideosJson` | function | `src/lib/exportUtils.js` |
| `useCollection` / `usePaginatedCollection` / `useRealtimeCollection` | hook | `src/lib/useCollection.js`, `usePaginatedCollection.js`, `realtime.js` |

## Internal System Boundaries

The **SPA never holds the PocketBase admin token** — privileged reads/writes (reviewer field patches, prompt-cache refresh) go through the Express API, which loads the admin token server-side (`getPbAdminToken` @ `api/server.js:730`). Per-user data isolation is enforced by **PocketBase API rules** on each collection, not by client-side filtering (`injectOwner` only stamps ownership; the rule enforces it).

## External Service Dependencies

- **AI providers** (OpenAI-compatible) via the `openai` SDK — auth by API key in `api/.env`; used for generation and the reviewer. Selected/rotated through the `AIProviders` collection.
- **PocketBase** — auth via user tokens (SPA) and an admin token (API); realtime over WebSocket.

## Key Decisions & Trade-offs

- **PocketBase over Supabase/custom Postgres** — single Go binary, built-in auth/realtime/admin UI, zero cost; accepted the pre-1.0 API-break risk by pinning the image tag. (See root `CLAUDE.md` for the full rationale.)
- **Keep `storage.js`'s public API stable** during the localStorage→PB migration, to minimize the diff across ~19 pages.
- **No client state library** (no Redux/Zustand/React Query) — `useState` + SDK + the custom hooks are enough for a CRUD app of this size.

## Diagrams

```mermaid
flowchart LR
  UI[React SPA<br/>src/] -->|SDK CRUD + realtime| PB[(PocketBase<br/>SQLite)]
  UI -->|generate / review| API[Express API<br/>api/server.js]
  API -->|OpenAI-compatible| AI[AI provider]
  API -->|admin token| PB
```

## Risks & Constraints

- PocketBase is pre-1.0 — never use the `latest` Docker tag; upgrade deliberately (pinned `0.38.2`).
- `getFullList` is used for small collections; anything that could grow large (e.g. queue history) should paginate (`usePaginatedCollection`).
- The Express API is a single process with no queue — batch AI generation is bounded by provider rate limits.

## Top Directories Snapshot

- `src/` — ~52 files (React app: `pages/`, `components/`, `lib/`).
- `deploy/` — ~85 files (PB migrations, one-off migration/seed scripts, role rules).
- `docs/` — ~12 files (specs, plans, handoff).
- `scripts/` — ~10 files (Python catalog import/measure tools).
- `api/` — ~5 files (Express service).

## Related Resources

- [project-overview.md](./project-overview.md) — what the app is and how to run it.
- [data-flow.md](./data-flow.md) — how data moves end to end.
- [security.md](./security.md) — auth, API rules, and the threat model.
