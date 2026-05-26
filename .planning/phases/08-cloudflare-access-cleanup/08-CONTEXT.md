# Phase 8: Cloudflare Access Cleanup - Context

**Gathered:** 2026-05-26
**Status:** Ready for planning

<domain>
## Phase Boundary

Resolve the fate of the **Cloudflare Access SSO layer** that currently sits in front of `prompt-factory.institutosintonia.com.br` (the app subdomain, NOT the PB subdomain). Today every external request to the app hostname is intercepted by Cloudflare Access (`sintonia.cloudflareaccess.com`) BEFORE it reaches Coolify/Traefik/the React app, producing **double-auth**: CF Access SSO → PocketBase Login.

This phase decides SPEC §6.6, executes the resolution in Cloudflare Zero Trust, and verifies the result.

**In scope:**
- Decide keep-vs-remove (CFA-01).
- Capture rollback snapshot of current CF Access policy before any change.
- Execute the chosen path in Cloudflare Zero Trust admin (out-of-band from any code change — purely a Cloudflare-side operation).
- Verify the result with `curl -v -L` (CFA-02) and one real browser login (Alex).
- Update PROJECT.md Key Decisions table to mark §6.6 as Decided + Outcome.

**Out of scope (carried-over decisions, do NOT re-litigate):**
- PB subdomain (`pb.institutosintonia.com.br`) Access posture — already locked Phase 1 as no Access, Cloudflare Tunnel + DNS proxied (deviation D1 in 01-04-SUMMARY).
- Superuser MFA — explicitly deferred D-10 Phase 1.
- Adding any new auth layer (Express middleware validating PB tokens on `/api/*`) — captured as a Deferred Idea below; not implemented in this phase.

</domain>

<decisions>
## Implementation Decisions

### SPEC §6.6 — CF Access on app post-auth
- **D-01:** **REMOVE** Cloudflare Access from `prompt-factory.institutosintonia.com.br` entirely. PocketBase native auth (RequireAuth + Login from Phase 2, verified API-side in 02-03-SUMMARY) is the sole gate going forward. Rationale: app is single-tenant (Alex + funcionários), PB auth is fully functional, double-auth is permanent friction with no security upside that PB auth doesn't already provide for the protected data.
- **D-02:** Cleanup scope = **unbind from hostname AND delete the CF Access application** in Cloudflare Zero Trust. Reasoning: leaving a disabled application around is config debris; future funcionarios will use PB native auth, not SSO. Snapshot in D-04 preserves the recovery path if needed.

### Rollback / pre-change snapshot
- **D-03:** Before touching anything in Cloudflare Zero Trust, capture: (a) screenshot of the CF Access "Application" page for `prompt-factory.institutosintonia.com.br` showing policies, members, session duration; (b) screenshot of the policy detail page (rules + decision); (c) the application's UUID from the URL bar. Save all three under `.planning/phases/08-cloudflare-access-cleanup/snapshots/` and reference from the plan. This is the 5-min rollback artifact — if removal breaks something, Alex re-creates the app from these screenshots manually (~2 min in Zero Trust admin).
- **D-04:** No Zero Trust API export — manual screenshots are sufficient for this single application. Avoid over-engineering.

### Post-removal exposure of `/api/*` (OpenAI proxy on Express)
- **D-05:** **Accept exposure for v1 + monitor OpenAI usage.** After CF Access is removed, the Express endpoints `/api/generate-speeches` and `/api/generate-captions` become reachable by any unauthenticated client. Risk = OpenAI cost abuse if discovered. Mitigation v1: low traffic, undiscoverable URL, OpenAI account has spending caps. If abuse appears in usage dashboards within 7 days post-removal → escalate to follow-up phase (see Deferred Ideas: Express middleware validating PB token).
- **D-06:** Phase 8 makes ZERO code changes in the `prompt-factory` repo. All work is Cloudflare-side + documentation. If middleware becomes necessary, it's a separate phase.

### Verification
- **D-07:** CFA-02 verification = `curl -v -L https://prompt-factory.institutosintonia.com.br/` from a host outside the Sintonia SSO (e.g., from druska, or `curl` with no cookies from anywhere). Must terminate in ≤3 redirects, land on a page served by the React app (HTML containing `<div id="root">` or similar), and NOT contain `sintonia.cloudflareaccess.com` anywhere in the redirect chain. Run BEFORE and AFTER as a diff (before = chain hits CF Access; after = chain bypasses CF Access).
- **D-08:** Browser-side confirmation = Alex opens the app in a clean incognito window, sees the PocketBase `/login` page directly (no CF Access SSO challenge), logs in with `alexandre.lenin@gmail.com` + v1 password, lands on the dashboard. One manual check, no browser-mcp required. If this passes, Phase 8 ships.
- **D-09:** No additional verification (Lighthouse, CSP intact, console-clean) in this phase. CSP was verified in Phase 2 (02-03-SUMMARY); CF Access removal doesn't touch it.

### Funcionarios after removal
- **D-10:** Funcionarios provisioned via the PB `users` collection (Phase 5 hardens the roles model). They use the same `/login` page as Alex. **CF Access no longer involved in user provisioning** — this is precisely the simplification §6.6 enables.

### Claude's Discretion
- Exact wording of the PROJECT.md "Key Decisions" update for §6.6.
- File names + directory layout for the `snapshots/` subfolder.
- Whether to add a `08-CFA-REMOVAL-LOG.md` capturing before/after `curl` output verbatim (recommended — single source of truth for CFA-02 evidence).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope + requirements
- `.planning/ROADMAP.md` §"Phase 8: Cloudflare Access Cleanup" — goal, dependencies (1, 2, 5, 7 — note 5 and 7 deferred per Alex's explicit go-ahead 2026-05-26), 4 success criteria.
- `.planning/REQUIREMENTS.md` §"Cloudflare Access Cleanup" — CFA-01, CFA-02, CFA-03.
- `.planning/PROJECT.md` §"Key Decisions" row "Cloudflare Access no app pós-auth" — currently Pending (SPEC §6.6). Phase 8 must update Outcome column to "Decided 2026-05-26 — REMOVED (D-01)".
- `.planning/STATE.md` §"Pending Decisions" — same §6.6 row.

### Prior-phase context this phase relies on
- `.planning/phases/02-frontend-auth/02-03-SUMMARY.md` §"Known limitation — double-auth during v1 (CF Access + PocketBase login)" — exact description of the user flow being eliminated, including the 5 numbered steps Alex experiences today.
- `.planning/phases/01-pocketbase-deploy-schema-first-superuser/01-04-SUMMARY.md` §"phase_exit" + §"Deviations" — Cloudflare Tunnel setup on the PB subdomain (`cloudflare_tunnel_uuid: f24f5d99-8da6-4b6e-9163-f41d205915f4`), Coolify app UUID (`s85n1n1l759rw79ochoq813f`). Confirms that PB-side CF posture is independent from app-side and must NOT be touched.
- `.planning/phases/01-pocketbase-deploy-schema-first-superuser/01-CONTEXT.md` D-09/D-10/D-11 — superuser credentials model (1Password, no MFA, SSH recovery). Phase 8 inherits this — no new credentials.

### External infrastructure references (no code path in this repo)
- Cloudflare Zero Trust dashboard → Access → Applications → `prompt-factory.institutosintonia.com.br` — the artifact being modified.
- `prompt-factory` repo at `/home/alex/projects/prompt-factory/` — UNTOUCHED by this phase (no commits there). Only verification of running app behavior.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **`deploy/pocketbase/checks/01-health.sh`** — same shell-script pattern can be lifted into a `deploy/cloudflare-access/checks/01-no-sso-in-redirect-chain.sh` if a reusable check is wanted. Optional; ad-hoc `curl -v -L` is also fine for a one-shot phase.

### Established Patterns
- **Snapshots committed to repo under `.planning/phases/<N>/snapshots/`** — first time this project uses image snapshots; precedent set here. Keep file size small (compress PNGs).
- **PROJECT.md "Key Decisions" table is updated at phase boundaries** — Phase 1 did this for §6.1/§6.2/§6.3. Phase 8 does it for §6.6.
- **Out-of-band infra changes get a phase SUMMARY with `phase_exit` block + before/after evidence** — exactly the Phase 1 plan 01-04 pattern. Phase 8 plan should mirror that structure.

### Integration Points
- **None in code.** This phase's only "integration" is the change in user-experience: visiting `prompt-factory.institutosintonia.com.br` now lands on the PB `/login` directly. The React app code is unchanged.
- **Cloudflare Tunnel + DNS for `pb.institutosintonia.com.br` (Phase 1)** — must remain intact. Plan checklist must include "verify PB subdomain unaffected" as a guard against accidental cross-subdomain change in Zero Trust.

</code_context>

<specifics>
## Specific Ideas

- **One real browser login by Alex** is the chosen UX verification (D-08). No browser-mcp, no automation. Matches the credential-handling memory v1 stance (single-user, low ceremony).
- **No new credentials** introduced. Existing `alexandre.lenin@gmail.com` + v1 password in 1Password is what Alex types at `/login`.
- **The Sintonia SSO at `sintonia.cloudflareaccess.com` is not touched** — it continues to exist for other applications. Only the binding of THIS application to it is removed.

</specifics>

<deferred>
## Deferred Ideas

- **Express middleware validating PB token on `/api/*` (OpenAI proxy)** — ~30 lines in `api/server.js` of the `prompt-factory` repo. Validates `Authorization: Bearer <PB token>` by calling PB's `auth-refresh` server-side or verifying signature locally. Trigger condition: OpenAI usage dashboard shows abuse within 7 days post-removal. Belongs in a follow-up phase (Phase 9 or v2 milestone), NOT here, because Phase 8 makes no code changes.
- **Rate limiting on `/api/collections/users/auth-with-password`** — PB v0.38 supports per-route rate limits via admin UI Settings. Once the PB login page is publicly reachable (no CF Access SSO in front), it's a brute-force target. Configure rate limit (e.g., 5 attempts / 5 min / IP) in PB admin UI. Trivial config, but explicitly NOT in this phase — captured for a hardening pass.
- **Lighthouse / a11y / CSP regression suite** — would be nice to have automated. Out of scope for v1; defer to a tooling phase.

</deferred>

---

*Phase: 8-cloudflare-access-cleanup*
*Context gathered: 2026-05-26*
