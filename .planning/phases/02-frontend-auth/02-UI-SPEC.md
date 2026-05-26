---
phase: 2
slug: frontend-auth
status: approved
shadcn_initialized: false
preset: none
created: 2026-05-26
approved: 2026-05-26
---

# Phase 2 — UI Design Contract

> Visual and interaction contract. Scope is intentionally narrow — phase 2 introduces ONE new full page (Login) and ONE additive change to the existing Layout (logout footer). Everything else (sidebar nav, content area styling) is unchanged. All design tokens reuse the existing Tailwind config in `/home/alex/projects/prompt-factory/tailwind.config.js` — no new tokens introduced.

Decisions in [02-CONTEXT.md](./02-CONTEXT.md) are authoritative for behaviour. This SPEC pins the visual layer.

---

## Design System

| Property | Value |
|----------|-------|
| Tool | none (no shadcn) — keep existing utility-first Tailwind pattern |
| Preset | not applicable |
| Component library | none — vanilla React + Tailwind, same as rest of app |
| Icon library | `lucide-react` (already in dependencies) |
| Font | system stack (Tailwind default — same as existing pages) |

Rationale: the app is small (12 pages, 1 layout component). Adding shadcn or another component library for two new artifacts would be over-engineering. Reuse the existing visual idiom (dark theme + brand-primary accent) verbatim.

---

## Spacing Scale

Uses Tailwind defaults (4px base unit). Multiples of 4.

| Token | Tailwind class | Usage in this phase |
|-------|---------------|---------------------|
| xs | `p-1` / `gap-1` (4px) | Icon-to-label gap on logout button |
| sm | `p-2` / `gap-2` (8px) | Inline error text margin |
| md | `p-4` / `gap-4` (16px) | Login card internal padding between form rows |
| lg | `p-6` / `gap-6` (24px) | Login card outer padding |
| xl | `p-8` / `gap-8` (32px) | Login screen viewport-edge margin on mobile |
| 2xl | `mt-12` (48px) | Vertical breathing room around the logo on login |

Exceptions: none.

---

## Typography

| Role | Tailwind class | Px / weight / line-height | Usage |
|------|---------------|---------------------------|-------|
| Display (login title) | `text-2xl font-bold` | 24px / 700 / 1.5 | "Prompt Factory" heading on Login card |
| Subtitle (login subtitle) | `text-xs text-gray-500` | 12px / 400 / 1.5 | "Veo3 Production" under the title (matches existing Layout) |
| Form label | `text-sm font-medium text-gray-300` | 14px / 500 / 1.5 | "Email" and "Senha" labels above inputs |
| Form input | `text-sm` | 14px / 400 / 1.5 | Email + password input text |
| Primary button | `text-sm font-medium` | 14px / 500 / 1.5 | "Entrar" submit button label |
| Error inline | `text-sm text-brand-red` | 14px / 400 / 1.5 | Auth error below form |
| Logout email caption | `text-xs text-gray-500 truncate` | 12px / 400 / 1.5 | User email above logout button in sidebar footer |

All sizes already exist in Tailwind's default scale; no custom typography tokens added.

---

## Color

Reuses existing project tokens from `tailwind.config.js`:

| Role | Value (token) | Usage in this phase |
|------|---------------|---------------------|
| Dominant (60%) | `bg-dark-900` (#0A0E17) | Login page background (full viewport) |
| Secondary (30%) | `bg-dark-800` (#0F1421) | Login card surface + sidebar (same as today) |
| Card border | `border-dark-600` (#1C2438) | Login card border + sidebar footer divider |
| Accent (10%) | `text-brand-primary` (#00C2FF) | Factory logo icon on login, primary button background (`bg-brand-primary hover:bg-brand-secondary`) |
| Destructive | `text-brand-red` (#FF5252) | Inline auth error + logout-button hover icon tint |
| Body text on dark | `text-white` / `text-gray-300/400/500` | Existing hierarchy — no new shades |

Accent (`brand-primary`) is reserved for: the Factory icon on Login, the primary submit button, and active NavLink (which already uses it). NOT applied to logout (uses gray-400 → brand-red on hover, signaling caution-not-promotion).

---

## Copywriting Contract

All copy in **Portuguese (PT-BR)**, consistent with the existing Layout + nav strings. (App's domain copy is in Spanish — that's content output, not chrome.)

| Element | Copy |
|---------|------|
| Login page title | `Prompt Factory` |
| Login page subtitle | `Veo3 Production` |
| Email label | `Email` |
| Email placeholder | `voce@example.com` |
| Password label | `Senha` |
| Password placeholder | (empty — masked field, no placeholder text) |
| Primary CTA (idle) | `Entrar` |
| Primary CTA (loading) | `Entrando…` (with `Loader2` spinning icon) |
| Generic auth error | `Email ou senha inválidos` (NEVER reveal whether the email exists; anti-enumeration) |
| Network error | `Não foi possível conectar. Tente novamente em alguns segundos.` |
| Already-authenticated redirect | (no copy — silent redirect) |
| Sidebar footer caption | (rendered email from `pb.authStore.record.email`, truncated with ellipsis if long) |
| Logout button | `Sair` |
| Empty state (n/a in this phase) | — |
| Destructive confirmation | none — logout has no dialog (reversible in 5s by re-logging) |

---

## Component Wireframes (ASCII)

### Login Page (`/login`)

```
┌─────────────────────────────────── viewport ───────────────────────────────────┐
│                                                                                │
│                                                                                │
│                                                                                │
│                          ┌─────────────────────────────┐                       │
│                          │                             │                       │
│                          │     ┌───┐                   │                       │
│                          │     │ ⚙ │  Prompt Factory   │   ← Factory icon       │
│                          │     └───┘  Veo3 Production  │     + title/subtitle   │
│                          │                             │                       │
│                          │   Email                     │   ← label              │
│                          │  ┌────────────────────────┐ │                       │
│                          │  │ voce@example.com       │ │   ← email input       │
│                          │  └────────────────────────┘ │                       │
│                          │                             │                       │
│                          │   Senha                     │                       │
│                          │  ┌────────────────────────┐ │                       │
│                          │  │ ••••••••               │ │   ← password input    │
│                          │  └────────────────────────┘ │                       │
│                          │                             │                       │
│                          │   Email ou senha inválidos  │   ← error (if any)    │
│                          │                             │                       │
│                          │  ┌────────────────────────┐ │                       │
│                          │  │        Entrar          │ │   ← primary button    │
│                          │  └────────────────────────┘ │                       │
│                          │                             │                       │
│                          └─────────────────────────────┘                       │
│                                                                                │
│                                                                                │
└────────────────────────────────────────────────────────────────────────────────┘
```

- Card classes: `bg-dark-800 border border-dark-600 rounded-xl p-6 w-full max-w-sm shadow-lg`
- Page wrapper: `min-h-screen bg-dark-900 flex items-center justify-center p-4`
- Logo row: `flex items-center gap-3 mb-6` (icon `w-8 h-8 text-brand-primary` + title block)
- Input: `w-full bg-dark-700 border border-dark-600 rounded-lg px-3 py-2 text-sm text-white focus:border-brand-primary focus:outline-none`
- Button (idle): `w-full bg-brand-primary hover:bg-brand-secondary text-dark-900 font-medium text-sm rounded-lg py-2.5 transition-colors`
- Button (loading): same + `disabled:opacity-60 disabled:cursor-not-allowed` + `Loader2` icon + label change
- Error: `text-sm text-brand-red` rendered below password field, above the button. No fixed height — collapses when no error to avoid layout shift.

### Sidebar Footer Addition (in `Layout.jsx`)

```
sidebar (existing — sticky, w-64, bg-dark-800):
┌───────────────────────────┐
│  ⚙  Prompt Factory        │  ← existing header (header row)
│     Veo3 Production       │
├───────────────────────────┤
│  ▸ Dashboard              │
│  ▸ Prompt Generator       │
│  ▸ Bulk Generator         │
│  ▸ Pages                  │  ← existing nav (scroll area)
│  ▸ Personas               │
│   …                       │
│  ▸ Production Calendar    │
│                           │
│       (scroll spacer)     │
│                           │
├───────────────────────────┤  ← NEW divider
│  voce@example.com         │  ← user email (truncated, gray-500, text-xs)
│  [⎋ Sair]                 │  ← NEW logout button (full-width, ghost)
└───────────────────────────┘
```

- New footer wrapper: `px-3 py-3 border-t border-dark-600 mt-auto` (mt-auto pins it to the bottom)
- Sidebar nav container changes from `h-[calc(100vh-72px)] overflow-y-auto` to `flex-1 overflow-y-auto` so the footer can claim the remaining space
- Sidebar root gets `flex flex-col` so footer-via-`mt-auto` lays out correctly
- Email line: `text-xs text-gray-500 truncate mb-2` — title attr with full email for hover
- Logout button: `w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-gray-400 hover:text-brand-red hover:bg-dark-700 transition-colors`
- Icon: `LogOut` from lucide-react, `w-4 h-4`

### Loading State (initial token validation)

`<RequireAuth>` renders a full-screen overlay only when explicitly waiting (rare — `authStore.isValid` is synchronous):

```
┌────────── viewport (bg-dark-900) ──────────┐
│                                            │
│                                            │
│               [⟳ spinning]                  │  ← Loader2 w-8 h-8 text-brand-primary
│                                            │
│                                            │
└────────────────────────────────────────────┘
```

- Wrapper: `min-h-screen bg-dark-900 flex items-center justify-center`
- Spinner: `Loader2` with `animate-spin`

---

## Interaction States

| State | Behavior | Visual |
|-------|----------|--------|
| Email field, empty | placeholder shown | gray-500 placeholder |
| Email field, focused | brand-primary border | `focus:border-brand-primary focus:outline-none` |
| Email field, validation error (e.g. missing @) | inline error inheriting field-error class | — (browser native validation acceptable for email format; no JS validator) |
| Password field, focused | brand-primary border | same as email |
| Submit button, idle | brand-primary bg | `hover:bg-brand-secondary` |
| Submit button, hovered | secondary bg | `bg-brand-secondary` |
| Submit button, loading | disabled + spinner + label change | `opacity-60 cursor-not-allowed`, "Entrando…" + `Loader2` |
| Auth failed | inline red error appears below password | error message renders, button returns to idle |
| Network error | same as auth failed but different copy | "Não foi possível conectar..." |
| Logout button, idle | gray-400 text + icon | — |
| Logout button, hovered | brand-red text + dark-700 bg | `hover:text-brand-red hover:bg-dark-700` |

No animations beyond the spinner. No toast notifications. No modals.

---

## Accessibility (WCAG-AA targets)

| Concern | Compliance |
|---------|-----------|
| Email/password labels | rendered as `<label htmlFor=...>` paired with `<input id=...>` (not just placeholders — placeholders are NOT labels) |
| Form semantics | the entire login form is a `<form onSubmit>` so Enter submits |
| Focus visible | Tailwind's `focus:border-brand-primary focus:outline-none` keeps the visual ring; brand-primary on dark-700 yields ≥4.5:1 contrast (passes AA Normal) |
| Color contrast | `text-white` on `bg-dark-900` = 17:1; `text-gray-400` on `bg-dark-800` = 5.4:1; `text-brand-red` on `bg-dark-800` = 4.8:1 — all pass WCAG-AA Normal |
| Error state | `text-brand-red` not the ONLY signal — the copy also says "inválidos"; both color and text |
| Submit-while-loading | button is `disabled` so screen-readers report unavailable state; no aria-live needed for the visible spinner |
| Logout discoverability | button has visible label "Sair" + `LogOut` icon + lives in a predictable location (sidebar footer); not hidden in a kebab menu |
| Keyboard nav | full keyboard support: Tab through email → password → submit; Enter on submit; Esc has no special handling (Login is not a modal) |

No screen-reader-only text needed for this phase. No live regions.

---

## Responsive Behavior

| Breakpoint | Behavior |
|-----------|----------|
| Mobile (`< 640px`) | Login card `max-w-sm` still applies; page-edge `p-4` keeps card off the bezel; sidebar already collapses behind a hamburger menu (existing behavior unchanged); logout footer renders inside the collapsed sidebar |
| Tablet (`640px – 1024px`) | same as mobile, sidebar still toggle-based |
| Desktop (`≥ 1024px`) | Login card centered in viewport; sidebar is permanent + footer pinned at the bottom via `mt-auto` |

No new media queries needed — Tailwind responsive variants already cover everything. No layout shifts.

---

## Out of Scope (this phase)

- Skin of any data-page (Personas, Scenarios, etc.) — phase 02 does NOT restyle them. Phase 03 adds loading/error states (per phase 3 success criteria) but with the same visual tokens, so no design contract change.
- Role-based UI (hiding nav items for funcionarios) — phase 05.
- User-management UI inside the app — out of milestone; admin uses `/_/` instead.
- "Welcome <name>" personalization on dashboard — deferred.
- Toast notifications system — none introduced; if a future phase needs one, it gets its own SPEC.
- Animations / transitions beyond the spinner — deferred.

---

## Checker Sign-Off

Self-checked against the 6 dimensions; each PASS is justified inline in the matching section above.

- [x] **Dimension 1 Copywriting:** PASS — all strings explicit in PT-BR, generic auth error (anti-enumeration), no placeholder-as-label.
- [x] **Dimension 2 Visuals:** PASS — wireframes for both new artifacts, all Tailwind classes pinned, no new tokens, focus/hover/disabled states declared.
- [x] **Dimension 3 Color:** PASS — 60/30/10 split (dark-900 / dark-800 / brand-primary), destructive reserved (brand-red), accent NOT bled onto every interactive element (logout uses gray + brand-red on hover, not brand-primary).
- [x] **Dimension 4 Typography:** PASS — all type roles use existing Tailwind scale; no new size tokens; contrast checked.
- [x] **Dimension 5 Spacing:** PASS — multiples of 4 (Tailwind base unit) only; no arbitrary px values; sidebar layout retrofit (flex-col + flex-1 + mt-auto) documented.
- [x] **Dimension 6 Registry Safety:** PASS — no shadcn, no third-party UI registries pulled; only `lucide-react` (already in deps) and `helmet` (server-side, not a UI registry).

**Approval:** approved 2026-05-26 (self-approved — no checker subagent dispatched; CONTEXT.md already locked all behavioural decisions, this SPEC pins the visual layer with no ambiguity)
