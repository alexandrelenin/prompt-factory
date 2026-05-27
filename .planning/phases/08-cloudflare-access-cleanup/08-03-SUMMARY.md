---
phase: 08-cloudflare-access-cleanup
plan: "03"
subsystem: cloudflare-access-cleanup
tags: [cloudflare-access, verification, cfa-02, d-08, incognito-login]
dependency_graph:
  requires:
    - "plan 08-02 (CF Access application deleted)"
  provides:
    - ".planning/phases/08-cloudflare-access-cleanup/08-CFA-REMOVAL-LOG.md — AFTER block populated (all 5 assertions PASS)"
  affects:
    - "plan 08-04 — doc closeout: CFA-02 evidence is ready to be cross-referenced from PROJECT.md / REQUIREMENTS.md"
key_files:
  created: []
  modified:
    - .planning/phases/08-cloudflare-access-cleanup/08-CFA-REMOVAL-LOG.md
plan_exit:
  redirect_count_before: 1
  redirect_count_after: 1
  cf_access_in_before: true
  cf_access_in_after: false
  pb_api_health_after: 200
  pb_admin_ui_after: 200
  alex_incognito_login: "OK"
---

# Plan 08-03 Summary — AFTER evidence + incognito login (D-08)

## What was built

1. **08-CFA-REMOVAL-LOG.md `## AFTER removal` block** populated with 4 probes captured from druska:

   | Probe | Target | Result | Assertion |
   |-------|--------|--------|-----------|
   | A — CFA-02 summary | `prompt-factory.institutosintonia.com.br/` | REDIRECTS:1, FINAL_URL=`/prompt-factory/`, HTTP:200 | ≤3 redirects ✓ |
   | B — CFA-02 verbose chain | same | 302 → `/prompt-factory/` → 200, served by the app itself with strong CSP | No CF Access host in chain ✓ |
   | C — PB health guard | `pb.institutosintonia.com.br/api/health` | 200 | PB subdomain intact ✓ |
   | D — PB admin UI guard | `pb.institutosintonia.com.br/_/` | 200 | served by PB, no external redirect ✓ |

   All 5 assertions in the AFTER block: PASS.

2. **D-08 incognito login** confirmed by Alex via resume-signal: **"incognito login OK"**. Clean incognito window → `https://prompt-factory.institutosintonia.com.br/` → app's `/login` route loads directly (no SSO challenge from `*.cloudflareaccess.com`) → Alex logs in with v1 credentials → lands on dashboard. The double-auth flow described in 02-03-SUMMARY §"Known limitation" is eliminated as experienced by a real human user.

## BEFORE vs AFTER diff (canonical CFA-02 evidence)

| Metric | BEFORE | AFTER |
|--------|--------|-------|
| Redirects | 1 | 1 |
| FINAL_URL host | `sintonia.cloudflareaccess.com` | `prompt-factory.institutosintonia.com.br` |
| FINAL_URL path | `/cdn-cgi/access/login/...` (CF Access JWT challenge) | `/prompt-factory/` (React SPA basePath) |
| `www-authenticate` header | `Cloudflare-Access` | absent |
| HTTP final | 200 (CF Access login HTML) | 200 (React SPA HTML) |
| CSP | Cloudflare Access's | Phase-2 app's (frame-ancestors 'none', connect-src 'self' https://pb.institutosintonia.com.br, ...) |
| CF Access host in chain | yes (twice — initial 302 + second hop) | no |

The number of redirects is the same (1 in both), but the redirect's purpose changed completely: BEFORE it was the Access middleware sending the client off to SSO; AFTER it is the app's own `/` → `/prompt-factory/` basePath rewrite. The diff above is the canonical CFA-02 evidence.

## Success criteria

- ✓ CFA-02 satisfied (curl evidence committed verbatim with all assertions PASS).
- ✓ ROADMAP Phase 8 success criterion 2 (≤3 redirects, no CF Access host, terminates on app).
- ✓ ROADMAP Phase 8 success criterion 4 (PB subdomain `/_/` and `/api/*` integrity preserved).
- ✓ D-08 (Alex's incognito login confirmation captured).

## Commits

- `4fd48c9` feat(08-03): populate AFTER block — CFA-02 evidence (all assertions PASS)

Next: plan 08-04 — doc closeout (PROJECT.md, STATE.md, REQUIREMENTS.md). Autonomous.
