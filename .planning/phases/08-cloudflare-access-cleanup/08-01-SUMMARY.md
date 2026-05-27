---
phase: 08-cloudflare-access-cleanup
plan: "01"
subsystem: cloudflare-access-cleanup
tags: [cloudflare-access, zero-trust, rollback-snapshot, baseline-evidence]
dependency_graph:
  requires:
    - "phase 02 (frontend-auth) complete — PB native auth is the sole gate after removal"
  provides:
    - ".planning/phases/08-cloudflare-access-cleanup/snapshots/01-cf-access-application.json (full app metadata for rollback)"
    - ".planning/phases/08-cloudflare-access-cleanup/snapshots/02-cf-access-policies.json (policy export)"
    - ".planning/phases/08-cloudflare-access-cleanup/snapshots/03-application-uuid.txt (UUID + rollback command)"
    - ".planning/phases/08-cloudflare-access-cleanup/08-CFA-REMOVAL-LOG.md — BEFORE block (pre-change curl baseline)"
  affects:
    - "plan 08-02 — DELETE consumes the captured UUID"
    - "plan 08-03 — AFTER block diffs against this BEFORE block"
tech_stack:
  added:
    - "Cloudflare API token (~/.secrets/cloudflare-api.token) — Account → Access: Apps and Policies → Edit"
  patterns:
    - "API-captured JSON snapshot instead of manual PNG screenshots (deviation D-A; more precise for rollback)"
key_files:
  created:
    - .planning/phases/08-cloudflare-access-cleanup/snapshots/01-cf-access-application.json
    - .planning/phases/08-cloudflare-access-cleanup/snapshots/02-cf-access-policies.json
    - .planning/phases/08-cloudflare-access-cleanup/snapshots/03-application-uuid.txt
    - .planning/phases/08-cloudflare-access-cleanup/snapshots/.gitkeep
    - .planning/phases/08-cloudflare-access-cleanup/08-CFA-REMOVAL-LOG.md
  modified: []
plan_exit:
  application_uuid: c31b0359-4770-4d2b-9b57-748a92e3599c
  account_uuid: d679098e245e559a90938732041e7d82
  policy_uuid: 2815b646-fbb8-43e9-b0fb-70851d1c1fdf
  application_name: "Prompt Factory"
  hostname: prompt-factory.institutosintonia.com.br
  baseline_redirect_chain: "prompt-factory.* → 302 → sintonia.cloudflareaccess.com → 200 (CF Access login)"
  baseline_redirects_count: 1
---

# Plan 08-01 Summary — Capture pre-change snapshot + BEFORE baseline

## What was built

1. **`snapshots/01-cf-access-application.json`** — full Cloudflare Access application record (1.7 KB) for `prompt-factory.institutosintonia.com.br`. Captured via `GET /accounts/{acct}/access/apps/{id}`. Contains: app name "Prompt Factory", type `self_hosted`, AUD, session_duration 730h, `self_hosted_domains`, `destinations`, and inline policies.

2. **`snapshots/02-cf-access-policies.json`** — policy export (0.8 KB) via `GET /accounts/{acct}/access/apps/{id}/policies`. Single policy "Permitidos", decision=allow, include={email: alexandre.lenin@gmail.com}, precedence 1.

3. **`snapshots/03-application-uuid.txt`** — UUID + account UUID + capture method + rollback command (`curl POST ... --data @01-cf-access-application.json` with note about stripping read-only fields).

4. **`08-CFA-REMOVAL-LOG.md`** — BEFORE block (~130 lines): curl summary (REDIRECTS:1, FINAL_URL on `sintonia.cloudflareaccess.com`) + verbose chain showing the `302 Location: https://sintonia.cloudflareaccess.com/cdn-cgi/access/login/...` redirect with `www-authenticate: Cloudflare-Access` header, followed by the 200 HTML login page. AFTER block left as empty placeholder for plan 08-03.

## Deviation D-A — API capture instead of manual screenshots

Plan 08-01 originally specified 3 PNG screenshots taken manually in the Cloudflare Zero Trust dashboard:
- `01-cf-access-application.png`
- `02-cf-access-policy.png`
- `03-application-uuid.txt`

Alex authorized using API instead by generating a CF API token (`Account → Access: Apps and Policies → Edit`) saved at `~/.secrets/cloudflare-api.token`. API capture is strictly better for rollback:

| Aspect | PNG screenshot | API JSON capture |
|--------|---------------|------------------|
| Recreate by | manual re-entry from image | `POST` the JSON back |
| Fidelity | what's visible on screen | exact server state |
| Versionable | binary blob | text diff |
| Risk of typo on rollback | high | zero |

The plan's success criterion was "a rollback artifact exists" — both approaches satisfy it; JSON is the stronger artifact. The CFA-02 verification spec (D-07) is unchanged: still uses `curl -v -L` for redirect-chain evidence (BEFORE captured in 08-CFA-REMOVAL-LOG.md).

## Deviation D-B — Token added to `~/.secrets/`

New credential added to the secrets vault: `~/.secrets/cloudflare-api.token` (mode 600). README index entry to add in a follow-up doc commit:
```
| `cloudflare-api.token` | Token API Cloudflare (Account → Access: Apps and Policies → Edit) | `curl -H "Authorization: Bearer ..." https://api.cloudflare.com/client/v4/accounts/.../access/apps` |
```
(README update is doc-only; not blocking and not committed in this plan's commits — flagged here so Alex updates `~/.secrets/README.md` when convenient.)

## Discovered live state

- Account UUID: `d679098e245e559a90938732041e7d82` (Sintonia tenant — same account referenced in phase 1 `cloudflared` JSON).
- Only ONE Access application exists in this account: the one for `prompt-factory.institutosintonia.com.br`. **No row for `pb.institutosintonia.com.br`** — confirms Phase 1 deviation D1 integrity. The PB subdomain uses Cloudflare Tunnel + proxied DNS, not Access. Plan 08-02's "PB subdomain integrity check" is therefore vacuously satisfied at the API level (no app to inspect).
- The app's policy "Permitidos" (created 2026-05-22) is what produces the SSO challenge for Alex's daily browser flow.

## Success criteria

- ✓ Rollback artifact exists for the CF Access app (D-03 / D-04 satisfied — better than required: API JSON vs. PNG).
- ✓ Pre-change baseline of the redirect chain captured verbatim in 08-CFA-REMOVAL-LOG.md, references CF Access layer that will be removed (CFA-02 BEFORE).
- ✓ No change has been made to any Cloudflare Zero Trust resource yet.

## Commits

- `4b490de` feat(08-01): capture BEFORE baseline + create snapshots dir
- `e1fd9ca` feat(08-01): capture CF Access app + policies snapshot via API

Next: plan 08-02 — DELETE the application via `DELETE /accounts/{acct}/access/apps/{id}` + smoke-test the redirect chain.
