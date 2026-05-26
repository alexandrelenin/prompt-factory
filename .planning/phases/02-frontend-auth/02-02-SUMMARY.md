---
phase: 02-frontend-auth
plan: "02"
subsystem: frontend
tags: [react-router, auth, login, requireauth]
dependency_graph:
  requires:
    - "plan 02-01 (pb.js singleton)"
  provides:
    - "prompt-factory/src/pages/Login.jsx"
    - "prompt-factory/src/components/RequireAuth.jsx"
    - "prompt-factory/src/App.jsx (route tree with /login top-level + RequireAuth wrapping Layout)"
  affects:
    - "plan 02-03 (Layout logout button — uses the same authStore subscription pattern)"
tech_stack:
  added: []
key_files:
  created:
    - prompt-factory/src/pages/Login.jsx
    - prompt-factory/src/components/RequireAuth.jsx
  modified:
    - prompt-factory/src/App.jsx
commits:
  - "44a5467 feat(auth): login page + RequireAuth route guard"
---

# Plan 02-02 Summary — Login + RequireAuth + routing

## What was built

- **`src/pages/Login.jsx`** — dark-themed login card per UI-SPEC §"Login Page". Fields: email + senha; submit calls `pb.collection('users').authWithPassword`; on success `navigate(next, { replace: true })`; on 400 shows the anti-enumeration error "Email ou senha inválidos"; on anything else shows "Não foi possível conectar...". Loading state: button disabled + Loader2 spinner + label "Entrando…". If `pb.authStore.isValid` on mount → `<Navigate to={next} replace />` (already-authenticated users never see the form). `next` resolution: `location.state.from` (React Router idiomatic) → `?next=` (URL deep-link) → `/` (Dashboard fallback). `autoComplete="email"` and `autoComplete="current-password"` added for browser password-manager UX.
- **`src/components/RequireAuth.jsx`** — wrapper component. State `authValid` initialized from `pb.authStore.isValid`. Subscribes to `pb.authStore.onChange` to re-render on cross-tab / in-tab auth changes. Second effect sets a 30-min `setInterval` calling `pb.collection('users').authRefresh()` with `.catch(() => {})` — failures fall through to the next user-triggered 401 in pb.js's afterSend. Renders `<Outlet/>` when authenticated, `<Navigate to="/login" state={{ from: location }} replace />` otherwise.
- **`src/App.jsx`** — `/login` added as a top-level route; the existing 12-route Layout group is now nested inside `<Route element={<RequireAuth />}>`. All 12 leaf routes preserved verbatim. `seedDatabase()`/`expandDatabase()` `useEffect` intact (phase 02 keeps localStorage untouched; phase 03 refactors).

## Verification

- `npm run build` → succeeded (3.27s, 1603 modules transformed, 122 kB gzipped JS).
- Tail of the modified files inspected; no behavior regression on existing routes (the only route-tree change is the wrapping group).

## Deviations

None. `onChange` subscription used without `fireImmediately` (default false) since the component initializes its own state from `authStore.isValid`. If a future test reveals a missed initial sync, switch to `onChange(cb, true)`.
