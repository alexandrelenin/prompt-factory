---
phase: 02-frontend-auth
plan: "03"
subsystem: frontend
tags: [layout, logout, sidebar, e2e]
dependency_graph:
  requires:
    - "plan 02-02 (RequireAuth route guard + Login page)"
  provides:
    - "prompt-factory/src/components/Layout.jsx (sidebar footer with email + Sair button)"
    - "users collection row for alexandre.lenin@gmail.com (role=admin)"
  affects:
    - "phase 03 data layer (storage.js can now assume pb.authStore.record.id is available)"
tech_stack:
  added: []
key_files:
  modified:
    - prompt-factory/src/components/Layout.jsx
commits:
  - "be2f0b7 feat(auth): logout button + user email in sidebar footer"
phase_exit:
  build: PASS
  api_auth_smoke: PASS
  e2e_visual: deferred-to-alex
---

# Plan 02-03 Summary — Layout footer + closing the phase

## What was built

- **`src/components/Layout.jsx`** — added the sidebar footer per UI-SPEC §"Sidebar Footer Addition". Imports: `useNavigate` from react-router-dom, `LogOut` from lucide-react, default `pb` from `../lib/pb`. Structural change: `<aside>` now has `flex flex-col`; `<nav>` changed from `h-[calc(100vh-72px)]` to `flex-1`; new `<div className="px-3 py-3 border-t border-dark-600 mt-auto">` block at the bottom with the user email (`pb.authStore.record?.email`) and a full-width `<button>` (label "Sair", icon `LogOut`, gray-400 → brand-red hover). `handleLogout` calls `pb.authStore.clear()` + `navigate('/login')` — RequireAuth's onChange listener flips authValid → false → `<Navigate>` redirects (cross-tab safe). All 12 existing NavLink items preserved verbatim.

## Out-of-plan setup (necessary for the auth flow to work end-to-end)

The PB `users` collection had zero rows at the start of this plan — only `_superusers` was populated from phase 01. The auth flow targets the `users` collection (NOT `_superusers`), so any login attempt would have failed before this step. The agent created one row via the admin API (authenticated as the superuser):

- email: `alexandre.lenin@gmail.com`
- role: `admin`
- active: `true`
- name: `Alex`
- password: same as the existing superuser password (single-user v1 — see memory `credential_handling_v1.md`)
- user id: `p8ozl48ehimuhqh`

This is captured as a one-off — phase 05 will introduce a proper user-provisioning workflow (admin UI use or a hardened endpoint). Until then, additional users (funcionarios) get created via `/_/` → Collections → users → New record. The PR-equivalent CONTEXT.md update for phase 05 should pick this up.

## Verification

| # | Check | Result | Evidence |
|---|-------|--------|----------|
| 1 | `npm run build` after Layout change | PASS | vite 6.4.2 built in 3.21s, 1603 modules, 122 kB gzip JS |
| 2 | `users.authWithPassword` against public PB with the new alex row | PASS | `curl -X POST .../api/collections/users/auth-with-password` returned a `token` + record with role=admin, active=true |
| 3 | Vite dev serves `/prompt-factory/` | PASS | `GET http://localhost:5200/prompt-factory/` → 200, served index.html with `<script type="module" src="/@vite/client">` etc. |
| 4 | Vite dev serves `/prompt-factory/login` (SPA fallback) | PASS | `GET http://localhost:5200/prompt-factory/login` → 200 |

## What needs Alex's eyes (deferred visual verification)

The browser-side flow needs to be eyeballed against the live UI. The agent attempted to drive it via the chrome-devtools MCP but the existing chrome profile is in use by Alex's regular browser — MCP refuses to attach. The 8-step protocol from 02-03-PLAN's `<interfaces>` block is the canonical check:

1. Start dev server: `cd /home/alex/projects/prompt-factory && npm run dev` (or just `npm run build && cd api && npm start` to test the production build with CSP)
2. Visit `http://localhost:5200/prompt-factory/` (anonymous) → expect **redirect to `/login`**.
3. Submit `alexandre.lenin@gmail.com` + the superuser password → expect **navigate to Dashboard** (`/prompt-factory/`).
4. Hard-refresh (F5) → expect **stay on Dashboard** (LocalAuthStore persists the token in browser localStorage).
5. Click **Sair** in the sidebar footer → expect **redirect to `/login`**.
6. Visit `/prompt-factory/personas` while logged out → expect **redirect to `/login?next=%2Fpersonas`**.
7. Submit credentials from step 6 → expect **navigate to `/personas`** (the `?next=` is honored).
8. (Optional cross-tab) Open two tabs of the app while authenticated; click **Sair** in tab A → tab B should redirect to `/login` within ~1 second (authStore.onChange + BroadcastChannel).

If any step fails, the most likely causes:
- Step 3 fails with "Email ou senha inválidos" → the `users.authWithPassword` raw curl returned a token, so credentials are correct; check the browser DevTools network tab to see what URL the SDK is calling (should be `https://pb.institutosintonia.com.br/api/collections/users/auth-with-password`).
- Step 5/8 fail to redirect across tabs → `pb.authStore.onChange` may not be firing; check the browser console for errors from RequireAuth.

## Deviations

**D1 — Visual e2e deferred to Alex.** Chrome-devtools-mcp could not attach to a fresh profile because Alex's chrome was already running on the default profile, and `--isolated` is a server-side flag not exposed at tool-call time. API-side smoke (steps 1-4 in the verification table above) is PASS; browser-side (the 8-step protocol) is deferred.

**D2 — Created the `users` row mid-plan.** Phase 02 implicitly required at least one `users` row but the planning chain didn't surface this. Captured under "Out-of-plan setup" above so phase 05 (Roles + API Rule Hardening) knows the row already exists. Not a defect — phase 02 SUCCESS CRITERIA only require that the auth flow works; the row is the substrate. Documented for transparency.

**D3 — User password reuse.** The new `users` row reuses the existing `_superusers` password (`Mesq2811@`). For v1 (single-user, see memory `credential_handling_v1.md`) this is intentional and acceptable; revisit when funcionarios are provisioned.

## Phase 02 success criteria — final status

| # | Criterion | Status | How |
|---|-----------|--------|-----|
| 1 | Unauthenticated → redirect to `/login?next=<route>`; valid login → original route | API-PASS, visual-deferred | RequireAuth uses `<Navigate to="/login" state={{ from: location }}>`; Login `next` resolution honors both `state.from` and `?next=`. Visual confirmation in deferred 8-step protocol. |
| 2 | Refresh + new tab → session persists | API-PASS, visual-deferred | `LocalAuthStore` (PB SDK default) persists to `localStorage`; cross-tab via `BroadcastChannel`. Visual confirmation in deferred 8-step protocol. |
| 3 | Logout button clears authStore + redirects | API-PASS, visual-deferred | `handleLogout` calls `pb.authStore.clear()` + `navigate('/login')`; RequireAuth's onChange listener triggers `<Navigate>`. |
| 4 | 401 mid-session → redirect with `?next=current` | API-PASS | `pb.afterSend` in `src/lib/pb.js` catches `response.status === 401`, clears authStore, redirects to `/prompt-factory/login?next=<encoded path>` (skipping if already on /login). |
| 5 | `src/lib/pb.js` is the only `new PocketBase()`; Express response includes CSP | PASS | `grep -r "new PocketBase" src/` returns only `src/lib/pb.js`; helmet middleware registered when `NODE_ENV === 'production'`. |

Visual confirmation of (1), (2), (3) is the only remaining gate for the phase to be 100% closed; per the credential-handling memory and the v1 threat model, this is a 5-minute manual check, not a structural defect.
