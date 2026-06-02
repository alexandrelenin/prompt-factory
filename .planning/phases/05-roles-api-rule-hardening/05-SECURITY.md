---
phase: 05-roles-api-rule-hardening
audited: 2026-06-01
auditor: gsd-security-auditor
asvs_level: 1
block_on: high
register_authored_at_plan_time: true
threats_total: 17
threats_closed: 17
threats_open: 0
status: SECURED
---

# Phase 5 — Roles API Rule Hardening: Security Audit

Every threat in the plan-time register was verified against the implemented mitigation
surface. Implementation files were treated as READ-ONLY; this audit produced no code
changes. Verification used direct grep / programmatic diff against the cited files, not
documentation or stated intent.

## Mitigation surface verified

- `deploy/roles/rules.js` — single RULES constant (source of truth), 9 collections × 5 slots
- `deploy/pocketbase/pb_migrations/1700000004_api_rules.js` — verbatim mirror of RULES
- `deploy/pocketbase/pb_migrations/1700000005_active_optional.js` — `users.active` required→false (fail-closed default preserved)
- `deploy/roles/apply-rules.js` — superuser-authed dry-run-first applier
- `deploy/roles/smoke-test.js` — per-role live-prod assertions with try/finally cleanup
- `deploy/roles/RUNBOOK.md`, `05-ROLES-GATE.md` — operator + evidence docs

**Verbatim-match check (T-05-08):** programmatically diffed every rule string in
`rules.js` against `1700000004_api_rules.js` — zero mismatches, all strings present.

## Threat Verification

| Threat ID | Category | Disposition | Status | Evidence |
|-----------|----------|-------------|--------|----------|
| T-05-01 | Tampering | mitigate | CLOSED | `rules.js:14,21,28,35` createRule contains `@request.body.owner = @request.auth.id` on all 4 owned collections; mirrored `1700000004_api_rules.js:31,38,45,52`; live-proven `smoke-test.js:149-156` (forge → 400, ROLES-GATE line 87) |
| T-05-02 | Tampering | mitigate | CLOSED | `rules.js:15,22,29,36` updateRule contains `@request.body.owner:isset = false`; mirrored `1700000004_api_rules.js:32,39,46,53`; live-proven `smoke-test.js:170-176` (reassign → 404, ROLES-GATE line 89) |
| T-05-03 | Info Disclosure | mitigate | CLOSED | catalog list/view = `@request.auth.active = true` only, writes admin-only `rules.js:42-67`; mirrored `1700000004_api_rules.js:58-85`; live-proven `smoke-test.js:248-270` (list non-empty, create → 400) |
| T-05-04 | Info Disclosure | mitigate | CLOSED | owned list/view = `(@request.auth.role = "admin" \|\| owner = @request.auth.id)` `rules.js:12-13,19-20,26-27,33-34`; live-proven isolation `smoke-test.js:272-281` (admin record invisible to funcionário, ROLES-GATE line 99) |
| T-05-05 | Elevation | mitigate | CLOSED | `rules.js:74` users.createRule = `@request.auth.active = true && @request.auth.role = "admin"` (no public signup); mirrored `1700000004_api_rules.js:91` |
| T-05-06 | Broken Access | mitigate | CLOSED | `@request.auth.active = true` present on every one of 45 rule slots (`rules.js:9-78`, mirror `:26-95`); `1700000005_active_optional.js` keeps fail-closed default (active unset → no access); live-proven lockout `smoke-test.js:206-240` |
| T-05-07 | Elevation | mitigate | CLOSED | `rules.js:75` users.updateRule self arm = `id = @request.auth.id && @request.body.role:isset = false && @request.body.active:isset = false`; mirror `1700000004_api_rules.js:92`; now live-proven `smoke-test.js:186-204` (role→admin and active→true both rejected; benign name edit allowed) — closes review WR-02 |
| T-05-08 | Tampering | mitigate | CLOSED | single RULES const `rules.js:9` imported by `apply-rules.js:2`; migration inlines verbatim copy with D-11 sync comment `1700000004_api_rules.js:25`; programmatic diff this audit = zero mismatches |
| T-05-09 | Tampering | mitigate | CLOSED | `smoke-test.js:285` try/finally deletes temp func + seed records via pbSuper (`:289-297`) — runs even on assertion failure |
| T-05-10 | Info Disclosure | mitigate | CLOSED | unique tag `smoke-test-func-${Date.now()}@example.com` `smoke-test.js:99`; cleanup in finally `:285-300` |
| T-05-11 | Elevation | accept | CLOSED | Layout.jsx adminOnly is client-side UX only; real enforcement is the server-side rule matrix (verified above). Acceptance documented `05-02-SUMMARY.md:35`, D-12. Disposition sound: hiding nav items is defense-in-depth, not the control. See Accepted Risks. |
| T-05-12 | Broken Access | mitigate | CLOSED | rules evaluated fresh per-request server-side (`@request.auth.active`); live-proven `smoke-test.js:213-234` uses a stale token after deactivation → write 400 / read 404 / empty list (ROLES-GATE lines 92-94) |
| T-05-13 | Tampering | mitigate | CLOSED | `apply-rules.js:4,12-19` dry-run-first; human-verify checkpoint with "aprovado" before real apply documented `05-ROLES-GATE.md:14`, `05-03-SUMMARY.md:25` |
| T-05-14 | Info Disclosure | mitigate | CLOSED | `05-ROLES-GATE.md` captures script output only; prod superuser/admin creds stay in gitignored `deploy/roles/.env` (`git check-ignore` → ignored, file present on disk only). No prod credential strings in the evidence file (only the documented test-account password, covered by T-05-16). |
| T-05-15 | Broken Access | mitigate | CLOSED | `smoke-test.js` asserts against live prod `https://pb.institutosintonia.com.br` with real role tokens (`:21,111-132`); 12/12 PASS captured verbatim `05-ROLES-GATE.md:75-105` |
| T-05-16 | Elevation | accept | CLOSED | `test-func@institutosintonia.com.br` is a documented test account; deactivate via `/_/` when done. Documented `05-ROLES-GATE.md:118-124`. Disposition sound. See Accepted Risks. |
| T-05-SC | Tampering | accept | CLOSED | `deploy/roles/package.json:11-12` single dep `pocketbase@^0.27.0` (pre-verified), no new packages, no `postinstall` script. Disposition sound. See Accepted Risks. |

## Accepted Risks Log

- **T-05-11 — Layout.jsx adminOnly is UX-only.** Client-side nav hiding can be bypassed in
  the browser; this is acceptable because every collection is protected server-side by the
  rule matrix (T-05-01..T-05-07, all verified CLOSED). The client hiding is cosmetic
  defense-in-depth, not the access control. Documented in 05-02-SUMMARY.md (D-12).
- **T-05-16 — `test-func@institutosintonia.com.br` persists in prod.** A real, documented
  test funcionário account left active for criterion-#5 browser verification. Accepted on
  condition it is deactivated via `/_/` when no longer needed (RUNBOOK §3 procedure exists).
  Documented in 05-ROLES-GATE.md.
- **T-05-SC — npm installs in deploy/roles.** Only `pocketbase@0.27.0` (pre-verified pin),
  no new packages, no postinstall hooks. Operator-side tooling, not deployed. Confirmed
  against package.json.

## Unregistered Flags

None. Both 05-01-SUMMARY.md and 05-02-SUMMARY.md `## Threat Flags` sections declare "None"
(operator-side tooling only, no new network endpoints / auth paths / schema attack surface);
05-03-SUMMARY.md introduces no new surface beyond the registered schema relaxation
(`1700000005`, mapped to T-05-06's fail-closed analysis). No new attack surface appeared
during implementation that lacks a threat mapping.

## Cross-reference with code review (05-REVIEW.md)

The standard code review raised 4 warnings; their security relevance was confirmed during
this audit:

- **WR-02 (T-05-07 untested):** RESOLVED before this audit — commit 6ad1367 added the two
  self-elevation assertions (`smoke-test.js:186-204`), now live-proven. This is the reason
  T-05-07 is CLOSED rather than mitigation-present-but-unverified.
- **WR-01 (hand-duplicated matrix, no CI drift guard):** T-05-08 mitigation (single source +
  sync comment + verbatim copy) is present and the two files match verbatim TODAY (diffed
  this audit). The residual risk is *future* drift with no automated guard. Not a current
  open threat — the declared T-05-08 mitigation exists. Recommend (non-blocking) adding the
  `check-sync.js` guard from WR-01 to harden durability.
- **WR-03 (reassign assertion accepts bare 404):** T-05-02 mitigation is present in the rule
  and the rule itself is correct (verified in `rules.js`). The assertion-strength concern is
  a test-quality note, not an absent mitigation. Non-blocking.
- **WR-04 (admin createRule has no body validation):** T-05-05 (no public signup) is fully
  mitigated — createRule is admin-only. The "compromised admin creates hidden second admin"
  scenario is NOT in the Phase 5 register, so it is out of scope for this disposition-based
  audit. Flagging it here so it can be registered if desired in a future phase; it is not a
  gap against any declared Phase 5 threat.

## Verdict

17/17 threats CLOSED (14 mitigate verified in-code + live-proven, 3 accept with sound
documented rationale). No BLOCKER-level gaps. No unregistered flags. Under
`block_on: high`, the phase ships.

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-06-01 | 17 | 17 | 0 | gsd-security-auditor |

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log (T-05-11, T-05-16, T-05-SC)
- [x] `threats_open: 0` confirmed
- [x] `status: SECURED` set in frontmatter

**Approval:** verified 2026-06-01
