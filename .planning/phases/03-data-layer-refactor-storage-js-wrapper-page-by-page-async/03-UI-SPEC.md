---
phase: 3
slug: data-layer-refactor-storage-js-wrapper-page-by-page-async
status: draft
shadcn_initialized: false
preset: none
created: 2026-05-26
---

# Phase 3 — UI Design Contract

> Visual and interaction contract for the storage.js async refactor + per-page loading/error/empty states.
> The app is already styled — this phase introduces NEW UI states (loading, error, empty, error-boundary fallback) that must match the existing dark Tailwind system. No greenfield design; every token below is harvested from the live codebase at `/home/alex/projects/prompt-factory/`.

---

## Design System

| Property | Value |
|----------|-------|
| Tool | none (custom Tailwind layer — shadcn not adopted; 13 pages already built against `index.css` component classes) |
| Preset | not applicable |
| Component library | none (Tailwind utilities + handcrafted `@layer components` in `src/index.css`) |
| Icon library | `lucide-react@^0.468.0` (already a dependency) |
| Font | system default (no custom `font-family` in `tailwind.config.js` or `index.css`) — Tailwind's default stack: `ui-sans-serif, system-ui, …` |

**Rationale for "no shadcn":** the app has a complete dark-themed visual language in `src/index.css` (`.card`, `.btn-primary`, `.btn-secondary`, `.btn-danger`, `.btn-success`, `.input-field`, `.select-field`, `.label`) and Tailwind color tokens (`dark.900–300`, `brand.{primary,secondary,accent,green,red,yellow,orange}`) already used in every page. Introducing shadcn now would fork the design system mid-migration. Phase 3 is a data-layer refactor, not a UI rebuild — reuse the existing classes.

---

## Spacing Scale

Tailwind's default scale is already in use (`p-3`, `p-5`, `p-6`, `gap-2`, `gap-3`, `gap-4`, `mb-6`, etc.). All values are multiples of 4.

| Token | Value | Usage in this phase |
|-------|-------|---------------------|
| xs | 4px (`gap-1`, `p-1`) | Icon-to-text gap inside status pills, tight inline elements |
| sm | 8px (`gap-2`, `p-2`) | Loading spinner gap from label, button icon spacing |
| md | 16px (`p-4`, `mb-4`) | Default vertical rhythm inside loading/error cards |
| lg | 24px (`p-6`, `mb-6`) | Page-level padding (already used in `Layout.jsx` `<div className="p-6">`); error/empty card outer padding |
| xl | 32px (`py-8`) | Empty-state vertical padding inside `.card text-center py-12` (existing pattern uses `py-12` = 48px, kept as-is) |
| 2xl | 48px (`py-12`) | Existing empty-state card vertical padding — DO NOT shrink |
| 3xl | 64px (`py-16`) | Reserved for ErrorBoundary full-page fallback only |

**Exceptions:**
- ErrorBoundary fallback uses `min-h-screen` with `py-16` outer + `p-8` inner (off-scale +0px deviations not permitted; both are multiples of 4).
- Tailwind's `w-4.5 h-4.5` (18px) appearing in `Layout.jsx` nav icons is an existing exception — do NOT use 18px for any new icon; use `w-4` (16px) or `w-5` (20px).

---

## Typography

Pre-existing system from `index.css` + page-level usage. Phase 3 must reuse these — no new sizes.

| Role | Size | Weight | Line Height | Usage in this phase |
|------|------|--------|-------------|---------------------|
| Caption | 12px (`text-xs`) | 500 (`font-medium`) where labeled, otherwise 400 | 1rem (16px, Tailwind default) | Loading sub-text ("Carregando…"), error detail under headline, empty-state body copy |
| Body | 14px (`text-sm`) | 400 (`font-normal`) default; 500 (`font-medium`) for buttons/labels | 1.25rem (20px, Tailwind default for `text-sm`) | Error message body, empty-state primary line, loading status text |
| Heading | 18px (`text-lg`) | 700 (`font-bold`) | 1.75rem (28px, Tailwind default for `text-lg`) | Error card title ("Não foi possível carregar"), ErrorBoundary fallback heading |
| Page title | 24px (`text-2xl`) | 700 (`font-bold`) | 2rem (32px, Tailwind default for `text-2xl`) | Existing page-level h1 — NOT modified by this phase, but referenced so loading states preserve the layout |

**Total declared: 4 sizes, 2 weights** (400 and 500/700 — Tailwind treats `font-medium` 500 and `font-bold` 700 as separate utilities but they are the only two weight families used in the codebase; counting as the canonical "regular + strong" pair).

**Line-height rationale:** Tailwind's defaults (`leading-normal` = 1.5 on body, `leading-tight` ≈ 1.25 on headings) are already in effect via the Tailwind preset — no overrides. Body copy in error/empty states must remain at the default `leading-normal` (1.5) for readability.

---

## Color

Pre-existing palette from `tailwind.config.js`. All Phase-3 new UI states must draw from this palette — no new hex values.

| Role | Value | Usage |
|------|-------|-------|
| Dominant (60%) | `#0A0E17` (`bg-dark-900`) | Page background — body `@apply bg-dark-900` in `index.css` |
| Secondary (30%) | `#0F1421` (`bg-dark-800`) + `#151B2B` (`bg-dark-700`) | Cards (`.card` = `bg-dark-800`), input surfaces (`bg-dark-700`), sidebar (`bg-dark-800`) |
| Accent (10%) | `#00C2FF` (`brand-primary`) | Reserved-for list below |
| Destructive | `#FF5252` (`brand-red`) | Error state icons + headings; destructive buttons (`.btn-danger`); ErrorBoundary fallback icon |

**Accent (`brand-primary`) reserved for:**
- Primary CTAs on this phase: "Tentar novamente" (retry button on error state)
- Loader2 spinner color (`text-brand-primary animate-spin`) on inline loading states
- Active-route nav highlight in sidebar (existing, unchanged)
- Focus rings on inputs (existing `.input-field`, unchanged)
- "PRÓXIMO" badge in ProductionQueue (existing, unchanged)

**Accent NOT used for:** error icons (use `brand-red`), empty-state icons (use `text-gray-500` or `text-gray-400`), success confirmations (use `brand-green` `#00E676`), warning states like video_ready (use `brand-yellow` `#FFD740`).

**Phase-3-specific semantic mapping for new states:**

| State | Container | Icon color | Text color |
|-------|-----------|------------|------------|
| Loading (inline, in-card) | parent card's `bg-dark-800` (no extra container) | `text-brand-primary` on `Loader2` | `text-gray-400` for "Carregando…" |
| Loading (full-page initial) | `bg-dark-900` (page background) | `text-brand-primary` | `text-gray-400` |
| Error (recoverable, in-card) | `bg-dark-800 border border-brand-red/30` | `text-brand-red` on `AlertCircle` | `text-white` heading, `text-gray-400` body |
| Error (ErrorBoundary fallback) | `bg-dark-900 min-h-screen` | `text-brand-red` on `AlertOctagon` | `text-white` heading, `text-gray-400` body |
| Empty | `bg-dark-800` (`.card`) | `text-gray-500` on collection-specific icon | `text-gray-500` (matches existing ProductionQueue empty-state) |

---

## Copywriting Contract

Tone: Portuguese (Brazilian), pragmatic, no apology theatre. Mirrors the existing app voice ("Sair", "Copiar Próximo Prompt", "Gerencie o fluxo: Prompt → Veo3 → Postado", "Email ou senha inválidos").

### Per-state copy

| Element | Copy |
|---------|------|
| Loading indicator (inline) | `Carregando…` (lowercase ellipsis character `…`, not three dots) |
| Loading indicator (initial page fetch) | `Carregando {collection_label}…` — e.g. `Carregando personas…`, `Carregando prompts…` |
| Empty state heading | `Nenhum {item_singular} ainda` — e.g. `Nenhuma persona ainda`, `Nenhum prompt salvo` |
| Empty state body (with CTA action) | `Crie {item_singular_a} pelo botão "{cta_label}" acima.` — e.g. `Crie uma persona pelo botão "Nova Persona" acima.` |
| Empty state body (ProductionQueue, no inline create) | `Gere prompts no Bulk Generator e salve para vê-los aqui.` (matches existing wording in ProductionQueue line 242) |
| Error state heading | `Não foi possível carregar` |
| Error state body | `{specific_reason}. Verifique sua conexão e tente novamente.` Where `specific_reason` is one of: `O servidor demorou muito para responder`, `Sem conexão com o servidor`, `Você não tem permissão para ver esses dados` (for 403), `Sua sessão expirou` (for 401 — but 401 redirects via AUTH-04, so this rarely renders) |
| Primary CTA on error state | `Tentar novamente` |
| ErrorBoundary fallback heading | `Algo deu errado nesta tela` |
| ErrorBoundary fallback body | `O erro foi registrado. Recarregue a página ou volte para o início.` |
| ErrorBoundary fallback primary CTA | `Recarregar página` |
| ErrorBoundary fallback secondary CTA | `Voltar para o Dashboard` |
| Mutation in flight (button label) | `{verb}…` — e.g. `Salvando…`, `Deletando…`, `Atualizando…` (matches existing Login.jsx pattern `Entrando…`) |
| Mutation failure (toast/inline) | `Não foi possível {verb_infinitive}. Tente novamente.` — e.g. `Não foi possível salvar. Tente novamente.` |

### Destructive actions in this phase

The refactor does not introduce new destructive actions, but it changes the UX of the existing one: `deleteItem` is now async and can fail server-side.

| Action | Confirmation approach | Failure copy |
|--------|----------------------|--------------|
| Delete a record (existing `confirm('Deletar esta persona?')` pattern in pages) | Keep the existing native `window.confirm()` for v1 — Alex explicitly favors "operações pequenas, sem cerimônia" (CLAUDE.md). Do NOT introduce a custom modal in this phase. | On rejection from PB (e.g. 403 due to API rule, network failure): inline error below the row using existing `.text-brand-red` class — `Não foi possível deletar. Tente novamente.` Re-fetch the collection after error to ensure UI matches server truth. |

### Copy NOT to use (anti-patterns)

- ❌ "Oops!", "Algo errado!" — pretendendo amizade. Existing app does not use this register.
- ❌ "Loading...", "Error", "No data" — English. App is fully Portuguese.
- ❌ "Tente mais tarde" sem indicar o que fazer agora. Sempre acoplar a uma ação (Tentar novamente, Recarregar, Voltar).
- ❌ Stack traces no fallback de produção. ErrorBoundary loga via `console.error` mas exibe somente a copy contratada acima.

---

## Component Inventory (state components introduced in this phase)

These are NEW components that Phase 3 must add to keep the contract DRY. They live in `src/components/` alongside the existing `Layout.jsx` and `RequireAuth.jsx`.

| Component | Purpose | Existing class reuse |
|-----------|---------|---------------------|
| `<LoadingState label="…" />` | Inline spinner + label, used inside any page that's fetching | uses `Loader2` from `lucide-react`, `text-brand-primary animate-spin`, `text-gray-400 text-sm` |
| `<ErrorState message="…" onRetry={fn} />` | Recoverable error card with retry button | renders inside `.card`, uses `AlertCircle` icon (`text-brand-red`), `.btn-primary` for retry |
| `<EmptyState icon={Icon} heading="…" body="…" />` | Standard empty-state card matching existing ProductionQueue pattern | uses `.card text-center py-12` (current pattern) + `text-gray-500` |
| `<ErrorBoundary>` (class component) | Top-level React error boundary, wraps the routed Outlet inside `Layout.jsx` | renders ErrorBoundary fallback using `min-h-screen bg-dark-900` + `.btn-primary`/`.btn-secondary` |

These four components are mandatory consumption points for the Phase-3 contract — pages may not roll their own loading/error/empty markup.

---

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| shadcn official | none — shadcn not initialized for this project | not applicable |
| third-party | none declared | not applicable |

No third-party registries used. No vetting gate required.

---

## Page-by-Page State Coverage Checklist

The contract requires every page that consumes `storage.js` to render all four states. Reference list (consumers detected in `src/pages/`):

| Page | Loading | Error | Empty | ErrorBoundary covered |
|------|:-:|:-:|:-:|:-:|
| Dashboard.jsx | required | required | n/a (computes from other collections) | yes (global) |
| PromptGenerator.jsx | required | required | n/a (form, not list) | yes (global) |
| BulkGenerator.jsx | required | required | n/a | yes (global) |
| Pages.jsx | required | required | required | yes (global) |
| Personas.jsx | required | required | required | yes (global) |
| Scenarios.jsx | required | required | required | yes (global) |
| Speeches.jsx | required | required | required | yes (global) |
| Outfits.jsx | required | required | required | yes (global) |
| TechnicalSpecs.jsx | required | required | required | yes (global) |
| GeneratedPrompts.jsx | required | required | required | yes (global) |
| ProductionCalendar.jsx | required | required | required | yes (global) |
| ProductionQueue.jsx (canary) | required | required | required (existing copy preserved) | yes (global) |

Login.jsx is excluded — it pre-dates this phase and already has its own submission-loading + error UX (kept as-is).

---

## Checker Sign-Off

- [ ] Dimension 1 Copywriting: PASS
- [ ] Dimension 2 Visuals: PASS
- [ ] Dimension 3 Color: PASS
- [ ] Dimension 4 Typography: PASS
- [ ] Dimension 5 Spacing: PASS
- [ ] Dimension 6 Registry Safety: PASS

**Approval:** pending
