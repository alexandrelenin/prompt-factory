# Phase 8: Cloudflare Access Cleanup - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-26
**Phase:** 08-cloudflare-access-cleanup
**Areas discussed:** Phase trigger (deps deferral), SPEC §6.6 decision, post-removal /api/* exposure, rollback/snapshot, verification scope
**Mode:** discuss (default) — user accepted Claude's recommendations en bloc with "segue com as decisoes recomendadas sem tornar complex"

---

## Trigger decision (pre-discussion)

| Option | Description | Selected |
|--------|-------------|----------|
| Discuss Phase 8 agora mesmo (ignorar deps) | Roadmap marca deps Phases 3/4/5/7. User aceita risco: PB sem hardening completo de API rules (Phase 5) e sem restore drill (Phase 7). | ✓ |
| Só decisão SPEC §6.6 + execução manual no Cloudflare | Pular workflow GSD completo. | |
| Seguir ordem: Phase 3 primeiro | Manter dependências formais. | |

**User's choice:** "foi vc quem sugeriu logo apos fechar a 2. vc disse que resolveria a fricção de dois logins. se for diferente, me avisa"
**Notes:** Confirmed prior-session recommendation. Phase 8 only touches Cloudflare config (not PB API rules, not backup), so the formal dep on Phases 5/7 is conservative roadmap framing, not a hard blocker. Double-auth is the immediate pain.

---

## SPEC §6.6 — Keep vs Remove CF Access

| Option | Description | Selected |
|--------|-------------|----------|
| Remove CF Access from app hostname | PB auth becomes sole gate; double-auth eliminated; small exposure of /api/* | ✓ (Claude-recommended, user-confirmed) |
| Keep CF Access on `/_/*` path-scoped | Reduces double-auth but XHR through SSO redirects breaks /api/generate-* calls | |
| Keep as-is (status quo) | Defensive depth, but permanent friction | |

**User's choice:** Remove (D-01 in CONTEXT.md).
**Notes:** Plus cleanup the CF Access "application" entirely (D-02) — no orphan config.

---

## Post-removal exposure of `/api/*` (OpenAI proxy)

| Option | Description | Selected |
|--------|-------------|----------|
| Accept exposure v1 + monitor OpenAI usage | Zero code change, low traffic, OpenAI account has spending caps | ✓ |
| Add Express middleware validating PB token | ~30 lines in api/server.js, properly secures /api/* — but requires commits in `prompt-factory` repo | |
| Path-scoped CF Access on /api/* only | Would break SPA XHR (SSO redirect ≠ XHR-compatible) | |

**User's choice:** Accept v1 + monitor (D-05/D-06).
**Notes:** Express middleware captured as Deferred Idea; promote to follow-up phase if abuse appears in OpenAI dashboard within 7 days.

---

## Rollback / snapshot

| Option | Description | Selected |
|--------|-------------|----------|
| Screenshots of CF Access policy committed to repo | Manual, 5 min, sufficient for single-application recovery | ✓ |
| Zero Trust API export | Over-engineered for one app | |
| Comment in PROJECT.md only | Insufficient for actual recreation | |

**User's choice:** Screenshots (D-03/D-04).
**Notes:** `.planning/phases/08-cloudflare-access-cleanup/snapshots/` with the application page, policy detail page, and UUID.

---

## Verification scope

| Option | Description | Selected |
|--------|-------------|----------|
| curl -v -L (CFA-02 required) + 1 real browser login by Alex | Mandated check + minimal UX confirmation | ✓ |
| + Lighthouse + console audit + CSP re-verify | More thorough but redundant (CSP done Phase 2) | |
| curl only, no manual browser | CFA-02 satisfies the formal requirement but misses real UX confirmation | |

**User's choice:** curl + Alex browser check (D-07/D-08/D-09).
**Notes:** Before/after curl diff captured in a `08-CFA-REMOVAL-LOG.md` recommended (Claude's discretion).

---

## Claude's Discretion

- Exact wording of the PROJECT.md "Key Decisions" §6.6 update — Claude drafts during execution.
- File names + layout under `snapshots/` subdirectory.
- Whether to commit a `deploy/cloudflare-access/checks/` shell script for reusable verification (suggested optional).
- Whether to author `08-CFA-REMOVAL-LOG.md` separate from the per-plan SUMMARY (recommended).

## Deferred Ideas

- **Express middleware validating PB token on `/api/*`** — follow-up if OpenAI abuse appears post-removal. Belongs in a new phase, not here.
- **PB rate limiting on `/api/collections/users/auth-with-password`** — PB v0.38 supports it via admin UI Settings. Brute-force hardening, configured outside this phase.
- **Lighthouse / a11y / CSP regression automation** — out of scope for v1; future tooling phase.
