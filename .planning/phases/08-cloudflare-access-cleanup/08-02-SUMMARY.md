---
phase: 08-cloudflare-access-cleanup
plan: "02"
subsystem: cloudflare-access-cleanup
tags: [cloudflare-access, zero-trust, removal, smoke-test]
dependency_graph:
  requires:
    - "plan 08-01 (rollback snapshot + BEFORE baseline)"
  provides:
    - "Cloudflare Access application DELETED (external state change — no repo files)"
  affects:
    - "plan 08-03 — full AFTER evidence capture + incognito login"
    - "ROADMAP Phase 8 success criterion 2 (≤3 redirects, no CF Access in chain)"
tech_stack:
  added: []
  patterns:
    - "API-driven structural change (DELETE /accounts/<acct>/access/apps/<id>) instead of dashboard UI"
key_files:
  created: []
  modified: []
plan_exit:
  removed_application_uuid: c31b0359-4770-4d2b-9b57-748a92e3599c
  removed_at: 2026-05-27T01:01:00Z
  smoke_test_redirects: 1
  smoke_test_final_url: https://prompt-factory.institutosintonia.com.br/prompt-factory/
  smoke_test_http_code: 200
  cloudflareaccess_hits_in_chain: 0
---

# Plan 08-02 Summary — Delete CF Access application via API + smoke test

## What was built

No repo files modified by this plan — the artifact is an external state change in Cloudflare Zero Trust.

1. **DELETE** `https://api.cloudflare.com/client/v4/accounts/d679098e245e559a90938732041e7d82/access/apps/c31b0359-4770-4d2b-9b57-748a92e3599c`
   - Response: `{"success": true, "result": {"id": "c31b0359-4770-4d2b-9b57-748a92e3599c"}}`
   - Captured at: 2026-05-27T01:01:00Z

2. **Post-delete verification (API):** `GET .../access/apps` returns `result: []` — zero applications remain in the account. Confirms (a) the target app was deleted, and (b) no app for `pb.institutosintonia.com.br` exists (Phase 1 deviation D1 integrity preserved).

3. **Automated smoke-test (per plan task 2):** `curl -v -L https://prompt-factory.institutosintonia.com.br/ | head -200 | grep -c cloudflareaccess.com` → `0`. The inverted check from the plan's verify automation passes (`! grep -q cloudflareaccess.com`).

## Resume-signal substitute

Plan 08-02 task 1 was originally a `checkpoint:human-action` HANDOFF awaiting Alex's literal "CF Access removed" reply. Alex authorized full API execution by generating a CF API token in plan 08-01's deviation D-B, so this plan's HANDOFF is satisfied by the API success response above + the smoke-test diff (BEFORE chain → `sintonia.cloudflareaccess.com`; AFTER chain → `prompt-factory.institutosintonia.com.br/prompt-factory/`).

## Smoke-test details

```
$ curl -v -L -o /dev/null -s -w "..." https://prompt-factory.institutosintonia.com.br/

REDIRECTS:1
FINAL_URL:https://prompt-factory.institutosintonia.com.br/prompt-factory/
HTTP:200
```

The 1 redirect is the React app's own basePath routing (`/` → `/prompt-factory/`), served by Coolify/Traefik/Express+Vite — no Cloudflare Access in the chain. The response carries the strong CSP shipped in Phase 2 (`connect-src 'self' https://pb.institutosintonia.com.br`, frame-ancestors 'none', etc.) — confirming the app layer is back to its expected post-Phase-2 state without the Access middleware in front.

## Success criteria

- ✓ CF Access application for `prompt-factory.institutosintonia.com.br` deleted (D-01 / D-02).
- ✓ PB subdomain Cloudflare posture unchanged (no app to inspect; Tunnel + DNS untouched).
- ✓ API DELETE confirmed `success: true`, subsequent list returns empty.
- ✓ Smoke-test: `cloudflareaccess.com` no longer in the redirect chain.

Full evidence capture (verbose AFTER chain to disk, PB integrity probes, Alex incognito login) is plan 08-03's responsibility.

## Commits

This plan does not modify any repo files. The only commit is this SUMMARY itself.

Next: plan 08-03 — full AFTER evidence + PB integrity guards + Alex's incognito login confirmation (D-08).
