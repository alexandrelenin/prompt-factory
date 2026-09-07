---
type: doc
name: data-flow
description: How data moves through the system and external integrations
category: data-flow
generated: 2026-07-22
status: filled
scaffoldVersion: "2.0.0"
---

## Data Flow & Integrations

Data enters prompt-factory three ways: **manual CRUD** from the operator (personas, scenarios, outfits, slots, speeches, etc.), **AI generation** (batch/random prompt and caption creation via the Express API), and **catalog imports** (Python scripts that bulk-load the prompt catalog into PocketBase). Everything ends up in **PocketBase collections**, which are the single source of truth. It exits as exported Markdown/JSON prompts (`exportUtils.js`) that the operator pastes into the video/caption pipeline.

## Module Dependencies

- `src/pages/**` → `src/lib/storage.js`, `src/lib/useCollection.js`, `src/lib/pb.js` (CRUD + fetching)
- `src/pages/PromptGenerator.jsx`, `BulkGenerator.jsx` → `src/lib/promptEngine.js` (assembly)
- `src/pages/ImageStudio.jsx` → `src/lib/imageEngine.js`
- `src/lib/storage.js` → `src/lib/pb.js` (+ `pbError.js` for error mapping)
- `src/pages/ProductionQueue.jsx` → `src/lib/realtime.js` (`useRealtimeCollection`)
- `api/server.js` → `openai` SDK + PocketBase admin token
- `scripts/*.py` → PocketBase REST (credentials pulled from the container env)

## Service Layer

- [`src/lib/storage.js`](../../src/lib/storage.js) — CRUD facade: `getCollection`, `getById`, `addItem`, `updateItem`, `deleteItem` (+ `injectOwner`).
- [`src/lib/pb.js`](../../src/lib/pb.js) — the shared PocketBase client instance.
- [`src/lib/useCollection.js`](../../src/lib/useCollection.js) / [`usePaginatedCollection.js`](../../src/lib/usePaginatedCollection.js) — fetch/loading/error hooks.
- [`src/lib/realtime.js`](../../src/lib/realtime.js) — `useRealtimeCollection` (WebSocket subscription).
- [`api/server.js`](../../api/server.js) — `generateBatch`, `reviewItem`, `getProviderClient`, `getPbAdminToken`, `refreshPromptCache`.

## High-level Flow

1. **Operator edits catalog** → page calls `addItem/updateItem` → PocketBase persists → `useCollection` re-reads.
2. **Operator generates** → page calls Express API → `getProviderClient` picks the active provider → `generateBatch` calls the model → `validateAndFilter*` + `checkForbiddenWords` clean the output → result returned to the page → operator saves it back into PocketBase.
3. **Production Queue** → `useRealtimeCollection` subscribes so status changes appear live across devices.
4. **Export** → `exportAsMarkdown` / `buildVideosJson` turn saved records into the final artifacts the operator copies out.

```mermaid
flowchart LR
  Op[Operator] --> Pg[Page]
  Pg -->|CRUD| PB[(PocketBase)]
  Pg -->|generate| API[Express API]
  API --> AI[AI provider]
  API -->|validate/filter| Pg
  Pg -->|save result| PB
  PB -->|realtime| Queue[Production Queue]
```

## Internal Movement

Modules collaborate through **PocketBase as the shared store** — there is no queue or event bus. Cross-device consistency on the one live screen (Production Queue) is achieved with PB's realtime subscriptions; everywhere else is request/response CRUD.

## External Integrations

- **AI provider (OpenAI-compatible)** — purpose: generate prompts/captions and run the reviewer. Auth: API key in `api/.env`. Payload: chat/completions (structured output when the provider supports it — see `inferStructuredOutputSupport`). Failure: individual items in a batch fail independently (allSettled-style counting), not the whole batch.
- **PocketBase** — purpose: persistence, auth, realtime. Auth: user token (SPA) / admin token (API). Failure: `pbError.js` normalizes SDK errors for the UI.

## Observability & Failure Modes

The Express API records generation attempts (`record` @ `api/server.js:79`) and estimates cost (`estimatedCost` @ `api/server.js:1171`). Batch generation isolates per-item failures and reports counts rather than silently dropping them. Forbidden-word and validation guards run both client-side (`reviewerUtils.js`) and server-side (`checkForbiddenWordsServer`) so a bad AI response can't slip through one layer.
