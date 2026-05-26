---
phase: 02-frontend-auth
plan: "01"
subsystem: frontend
tags: [pocketbase, auth, helmet, csp, singleton]
dependency_graph:
  requires:
    - "phase 01 complete (public PB at https://pb.institutosintonia.com.br)"
  provides:
    - "prompt-factory/src/lib/pb.js (singleton + afterSend 401 interceptor)"
    - "prompt-factory/api/server.js (helmet CSP middleware, production-only)"
    - "prompt-factory/.env.example"
  affects:
    - "plan 02-02 (Login + RequireAuth import pb singleton)"
    - "plan 02-03 (Layout footer imports pb singleton for authStore.record.email)"
    - "phase 03 data layer (every storage.js callsite will go through pb)"
tech_stack:
  added:
    - "pocketbase@0.27.0 (frontend dep)"
    - "helmet@8.2.0 (api dep)"
key_files:
  created:
    - prompt-factory/src/lib/pb.js
    - prompt-factory/.env.example
  modified:
    - prompt-factory/api/server.js
    - prompt-factory/package.json
    - prompt-factory/api/package.json
commits:
  - "a016b1e feat(auth): pb.js singleton + helmet CSP foundation"
---

# Plan 02-01 Summary — pb.js singleton + helmet CSP foundation

## What was built

- `prompt-factory/src/lib/pb.js` — the single shared PocketBase client (AUTH-06). Reads `VITE_PB_URL` (default `https://pb.institutosintonia.com.br`). Registers a `pb.afterSend` interceptor that clears the authStore and redirects to `/prompt-factory/login?next=…` on any 401 (skips the redirect when already on `/login` to avoid a loop).
- `prompt-factory/api/server.js` — adds `helmet` middleware behind `if (process.env.NODE_ENV === 'production')`. CSP directives: `default-src 'self'`, `connect-src 'self' https://pb.institutosintonia.com.br`, `script-src 'self'`, `style-src 'self' 'unsafe-inline'`, `img-src 'self' data:`, `font-src 'self' data:`, `frame-ancestors 'none'`. Dev mode skips it (Vite HMR needs `unsafe-eval`).
- `prompt-factory/.env.example` — documents `VITE_PB_URL` (the actual `.env` is gitignored).
- Dependencies: `pocketbase@^0.27.0` in frontend, `helmet@^8` in backend. Installed cleanly.

## Verification

- `npm run build` in `/home/alex/projects/prompt-factory` → succeeded (vite 6.4.2 produced `dist/` in 3.68s).
- `node --check api/server.js` → exit 0.
- `helmet` and `pocketbase` resolvable in their respective `node_modules`.

## Deviations

None.
