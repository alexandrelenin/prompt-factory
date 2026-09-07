---
type: doc
name: security
description: Security policies, authentication, secrets management, and compliance requirements
category: security
generated: 2026-07-22
status: filled
scaffoldVersion: "2.0.0"
---

## Security & Compliance Notes

The security posture rests on three guardrails: **PocketBase API rules** enforce per-user data isolation server-side; the **Express API holds all privileged credentials** (AI keys, PB admin token) so the browser never sees them; and **AI output is validated/filtered** before it is trusted or persisted. A standing project rule requires **explicit approval from Alex before any external exposure** — Coolify actions, new subdomains, Cloudflare Access changes, or making anything public. The repo's `SECURITY.md` (root) tracks the formal threat model status per phase.

## Authentication & Authorization

- **End-user auth** is PocketBase's `users` collection. The SPA logs in via the JS SDK (`Login.jsx` → `pb.authStore`); the token is kept in `localStorage` and auto-synced across tabs. `RequireAuth.jsx` gates routes.
- **Authorization** is enforced by **PocketBase API rules per collection**, not client code. `injectOwner` (`src/lib/storage.js:54`) stamps the owner on create; the collection rule is what actually restricts reads/writes to that owner — client-side filtering is never trusted.
- **Roles**: a binary `admin` / `funcionario` model via a field on the user record. Superusers (`_superusers`) bypass all API rules and are reserved for emergency admin-UI access — **not** Alex's daily login.
- **API auth**: the Express API validates requests (`requireAuth` @ `api/server.js:108`) and performs privileged PB writes with a server-held admin token (`getPbAdminToken` @ `api/server.js:730`), never exposing it to the client.

## Secrets & Sensitive Data

- **AI provider keys** live in `api/.env` (from `api/env.example`), loaded via `dotenv` — server-side only, never bundled into the frontend.
- **PB admin credentials** are held by the API process / container env. The Python catalog scripts read creds from the container env (`creds_from_container`), and `deploy/` migration scripts read `PB_ADMIN_EMAIL` / `PB_ADMIN_PASSWORD` from env with a guard that exits if unset — **no hardcoded credentials** (verified in root `SECURITY.md`, T-20-04-01).
- **Superuser env files** for the running instances are stored outside the repo at `~/.secrets/pb-superuser-{staging,prod}.env`.
- **Data at rest**: PocketBase SQLite in the `pb_data` volume is the entire backup surface. PB's `--encryptionEnv` is intentionally deferred (not used in v1).
- Never commit `.env`, tokens, or the `~/.secrets/*` files.

## Compliance & Policies

- **Data isolation** — one operator's data (Alex) must never mix with another operation's (per the project's core constraint); enforced by API rules + ownership.
- **Content guardrails** — generated copy passes forbidden-word checks (`checkForbiddenWords` @ `src/lib/reviewerUtils.js:30` and server-side `checkForbiddenWordsServer` @ `api/server.js:776`) and per-type validators (`validateAndFilter*`) before persistence.
- **External-exposure approval** — mandatory human sign-off (Alex) before Coolify/subdomain/Cloudflare/public changes.
- No formal regulatory regime (GDPR/SOC2/HIPAA) applies to this internal tool.

## Incident Response

There is no formal on-call rotation — this is a single-operator internal tool. If the AI reviewer or a validator regresses, disable the affected generation path and fall back to manual review. For a data issue, the `pb_data` volume is the recovery point (restore from the nightly copy). Deploy/rollback is via the Coolify UI/API per resource; see [development-workflow.md](./development-workflow.md) and the root `CLAUDE.md` for the exact recovery commands and the known webhook-duplication hazard.
