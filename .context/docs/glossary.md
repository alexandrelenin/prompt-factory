---
type: doc
name: glossary
description: Project terminology, type definitions, domain entities, and business rules
category: glossary
generated: 2026-07-22
status: filled
scaffoldVersion: "2.0.0"
---

## Glossary & Domain Concepts

prompt-factory produces short-form video prompts and captions for an Instagram Reels / AdSense pipeline. The recurring "character" is a **silver fox** — a mature, distinguished man — and the target audience is **women 40+**; captions are written in **Spanish**. The app is really a structured content catalog (personas, scenarios, outfits, speeches, slots) plus an engine that assembles those pieces into a **Veo3-style video prompt** and a matching caption. This glossary defines the domain entities and the terms that show up in the code.

## Type Definitions

The codebase is plain JavaScript — there are **no exported TypeScript types/interfaces**. Data shapes are defined by **PocketBase collections** (see `deploy/pocketbase/pb_migrations/`) and by the object literals the pages build. Treat the collection schemas in the PB admin UI as the canonical "types."

## Enumerations

No exported `enum`s (plain JS). Enumerated values are enforced as fixed sets in code and in `<select>` options:

- **`scenario_type`** — `solo` | `situational_character` | `vehicle` | `movement` (validated in `src/pages/Scenarios.jsx`; `VALID_SCENARIO_TYPES`).
- **`camera_type`** — `standard` | `companion` | `dialogue` | `walk` | `vehicle` (`src/pages/TechnicalSpecs.jsx`).
- **Formality order** — `FORMALITY_ORDER` in `src/lib/formality.js` (e.g. casual → … → formal → black-tie), used for band matching and adjacency.
- **`speaker`** — e.g. `main` | `companion` (drives which speech block `buildPrompt` emits).

## Core Terms

- **Persona** — the on-screen character definition (the silver fox and variants). Managed in `Personas.jsx`; rendered by `buildCharacterPrompt` / `personaText.js`.
- **Scenario** — a scene/situation the character is in; typed by `scenario_type`. Managed in `Scenarios.jsx`.
- **Outfit** — wardrobe, tagged with a formality level/band. `Outfits.jsx`, filtered via `src/lib/formality.js`.
- **Speech / Fala** — the spoken line(s); drawn from speech "pools" (`falaPool`, speech layers) in `promptEngine.js`. Managed in `Speeches.jsx`.
- **Slot** — a template position that gets filled from a pool to assemble a prompt; `generateSlotPrompt` / `deriveSlotBucket` / `getAdjacentBuckets` in `promptEngine.js`. Managed in `Slots.jsx`.
- **Bucket** — a grouping used to pick pool items with variety (adjacent buckets allow controlled substitution).
- **Formality band** — a set of acceptable formality levels (e.g. `"formal,black-tie"`); the pool accepts any level in the band, rotating among them (`filterByFormality`, `getAdjacentFormality`).
- **Technical Spec** — camera/technical config for a prompt; `camera_type`, `pickDefaultTechSpec`. Managed in `TechnicalSpecs.jsx`.
- **Prompt Generator / Bulk Generator** — screens that assemble single or batched prompts (`buildPrompt`, `generateRandomPrompt`, `generateBatch`).
- **Caption** — the Spanish caption paired with a prompt (`generateCaption`).
- **Reviewer** — the validation/moderation pass over AI output (`validateAndFilter*`, `checkForbiddenWords`, `reviewItem`); surfaced in `AIReviewer.jsx`.
- **Production Queue** — the live pipeline board of items being produced; realtime via `useRealtimeCollection` (`ProductionQueue.jsx`).
- **AI Provider** — a configurable OpenAI-compatible backend selected at runtime (`AIProviders.jsx`, `getActiveProvider`).
- **Image Studio / `/imagens`** — the isolated image-prompt feature (`imageEngine.js`, `ImageStudio.jsx`).
- **Export** — turning saved records into Markdown/JSON artifacts to paste into the video pipeline (`exportUtils.js`, `buildVideosJson`).

## Acronyms & Abbreviations

- **PB** — PocketBase (the backend / system of record).
- **Veo3** — the target text-to-video model whose prompt format the output is shaped for.
- **SPA** — Single Page Application (the React frontend).
- **Reels / AdSense pipeline** — the downstream Instagram short-video + monetization flow this tool feeds.

## Personas / Actors

- **Alex (operator/admin)** — owns the operation; creates/edits the catalog, generates prompts, and manages funcionários. Needs data to persist across devices and stay isolated from other operations.
- **Funcionário (staff)** — logs in to run day-to-day generation without seeing other operations' data.
- **End audience** (not a system user) — women 40+ who consume the resulting Reels; the content is authored for them.

## Domain Rules & Invariants

- Captions are **Spanish**; the persona is a **mature male ("silver fox")** — content generation is tuned to this and gated by forbidden-word checks.
- `scenario_type` and `camera_type` accept **only their fixed enumerated values**; AI-suggested values are validated against the allowed set before persistence (invalid → safe fallback like `solo`).
- Pools/buckets derive from PB-authenticated data — **no user input picks pool contents directly**; empty pools fall back gracefully.
- Per-user **data isolation is an invariant** (see [security.md](./security.md)): a record's owner is stamped on create and enforced by PB API rules.
