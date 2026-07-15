# Feature Research

**Domain:** Single-tenant PocketBase-backed multi-user content-management SPA (Alex + 1-4 funcionários)
**Researched:** 2026-05-24
**Confidence:** HIGH (scope is small, constraints are explicit in SPEC §3/§4, PocketBase capabilities are well-documented)

## Scope Note

This research deliberately **excludes** the existing CRUD UI features (pages/personas/scenarios/outfits/technical_specs/speeches/generated_prompts + Production Queue + Production Calendar) — they already exist in `prompt-factory/` and migrate as-is. Focus here is on the **new layer** that PocketBase introduces: auth, sessions, roles, multi-device sync, admin operations, and data lifecycle.

## Feature Landscape

### Table Stakes (Users Expect These)

Features the operation cannot function without. Missing any of these = broken product for Alex + funcionário.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Login screen (email + password) | SPEC §3.1 explicit; without it the app is unusable post-migration | LOW | PocketBase JS SDK: `pb.collection('users').authWithPassword(email, password)`. Single form, no OAuth (SPEC §4). |
| Persistent session across reloads | Funcionário shouldn't re-login every tab open; PB stores token in `authStore` (localStorage by default) | LOW | Built-in to PB SDK. Just don't clear it. Token TTL configured in PB admin (default ~1 week). |
| Logout button | Obvious affordance; required to switch users on shared device or end session | LOW | `pb.authStore.clear()` + redirect to `/login`. Place in Layout header. |
| RequireAuth route wrapper | Prevent unauthenticated access to app routes; redirect to `/login` if no valid session | LOW | React Router wrapper checking `pb.authStore.isValid`. ~15 lines. |
| Role enforcement server-side (API rules) | The only enforcement that actually matters; client checks are UX only | MEDIUM | Per-collection API rules in PB admin: `@request.auth.role = "admin"` or `owner.id = @request.auth.id`. SPEC §5.3 defines exact matrix. |
| Role-aware UI (hide what user can't do) | Funcionário shouldn't see "Delete persona" button if API will reject it — bad UX otherwise | LOW | Read `pb.authStore.model.role` in components, conditional render. |
| Admin creates funcionário accounts | SPEC §3 says "Alex contrata funcionário" — admin needs a way to provision users. PocketBase admin UI handles this natively. | LOW | Use built-in PB admin UI (`/_/`) to create users + set role field. No custom screen needed for v1. |
| Session expiry handling | Token expires → 401 from PB → app must redirect to login, not crash | LOW | PB SDK throws ClientResponseError with status 401. Global handler in storage wrapper. |
| Multi-device read sync (eventual) | SPEC §3 "Sem sync entre devices do mesmo usuário" is item #4 of pain points. Fetch-on-mount is enough for most pages. | LOW | Already implicit in the storage refactor — every page reads from PB on mount = always sees latest. |
| Per-user data scoping (`owner` filter) | Funcionário must only see their own `generated_prompts`. Without this, multi-user is meaningless. | MEDIUM | API rule on `generated_prompts`: `owner = @request.auth.id` (for funcionario). Admin sees all. Need correct rule for both roles. |
| Loading states on async data | Pages were sync (localStorage); now every read is a network call. Without spinners/skeletons the UI looks broken. | MEDIUM | Touch all ~15 pages. Pattern: `const [data, loading] = useAsync(...)`. Repetitive but mechanical. |
| Error states on async failures | Network drops, PB down, 401 — UI must communicate, not show stale or empty data | MEDIUM | Same scope as loading states. Toast + retry button pattern. |
| Migration script (one-shot import) | Alex has ~10 prompts + 160 scenarios + personas + pages in localStorage. Lose them = lose months of seed work. SPEC §5.5. | MEDIUM | `/admin/migrate` route, reads `pf_*` keys, batch POST to PB. Disable after success. Run once on Alex's main browser. |
| Backup of `/pb_data` | Data lives in 1 SQLite file. No backup = SPOF on Coolify volume. SPEC §5.1 + §6.5. | MEDIUM | Cron + rsync OR PB built-in `pb backup` command + scp to laptop. Frequency: daily minimum. |

### Differentiators (Worth Doing if Cheap)

Features that materially improve the operation beyond bare-minimum function. Some come almost free with PocketBase.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Realtime Production Queue | SPEC §3 explicit pain: "mudou status num device, quer ver no outro em real time". This is THE differentiator vs localStorage. Free with PB. | LOW | `pb.collection('generated_prompts').subscribe('*', callback)`. Wire into ProductionQueue.jsx only. Other pages stay fetch-on-mount. |
| Active/inactive user flag (`active` boolean on `users`) | Funcionário leaves → Alex disables instead of deletes (keeps audit trail of who created what). SPEC §5.2 already includes this field. | LOW | Field is in schema. Add API rule check: `@request.auth.active = true` on all collections. Toggle via PB admin UI. |
| Password change for self | Funcionário forgets password → admin resets in PB admin UI is enough. But "change my password" in app is a 1-form add. | LOW | `pb.collection('users').update(id, { password, passwordConfirm, oldPassword })`. One small page. |
| Password reset by admin | Funcionário locked out → Alex resets via PB admin UI. **Already exists in PocketBase admin UI — zero work.** | LOW | Document for Alex: "Open `/_/`, edit user, set new password". No app code needed. |
| "Created by" display on shared lists | If admin can see funcionário's prompts (or shared scenarios), showing who made what aids coordination | LOW | `expand=owner` on PB query, show `owner.name` in lists. Only on screens where admin views funcionário data. |
| Optimistic UI on writes (Production Queue) | Click "mark as posted" → instant UI change → roll back if PB rejects. Feels native, hides latency. | MEDIUM | Local state update before await; revert + toast on error. Worth it on the Queue (frequent status changes), skip elsewhere. |
| Realtime invalidation on background changes | If admin edits a scenario while funcionário has it open, funcionário sees update without refresh | MEDIUM | Generalize the Queue subscribe pattern to other collections. **Skip in v1** — fetch-on-mount + manual refresh is fine for 2-5 users. |
| Visible "last sync" / connection indicator | Confidence that data is fresh; flags when WS dropped | LOW | Small dot in header: green (WS connected), yellow (polling), red (offline). PB SDK exposes WS state. |
| Data export (admin) | "Download all my data as JSON" — disaster recovery, future migration, peace of mind | LOW | PocketBase admin UI exports collections to JSON/CSV natively. **Already exists — zero work.** Document for Alex. |
| Bulk import for seeds | If "seeds per-user fork" decision (SPEC §6.3) lands as fork: need way to populate new funcionário with starter scenarios | LOW | PB admin UI bulk import from JSON works, OR migration script can be re-used. Defer until decision is made. |

### Anti-Features (Deliberately NOT in v1)

Features that look reasonable but are explicitly out-of-scope per SPEC §4 or would inflate v1 without proportional value for a 2-5 user internal tool.

| Feature | Why Tempting | Why Not in v1 | Alternative |
|---------|--------------|---------------|-------------|
| OAuth (Google/GitHub login) | Modern apps "should" have it; PB supports it natively | SPEC §4 excludes it. 2-5 internal users — email/password is enough. OAuth adds external provider config + redirect URI maintenance with no security gain at this scale. | Email/password only. Revisit if external collaborators appear. |
| 2FA / TOTP | "Security best practice" | SPEC §4 excludes it. Threat model is "Alex's funcionário accidentally sees wrong page" not "nation-state attacker". Cloudflare Access (if kept) is already a layer. | Trust password + Coolify network isolation. Revisit if data sensitivity rises. |
| Self-service signup | Standard SaaS UX | This is a closed internal tool. Public signup = invitation for abuse + spam accounts. Single-tenant by design (SPEC §3, §4). | Admin creates users via PB admin UI. |
| Email invite flow with magic link | Smoother onboarding than "Alex sends password over WhatsApp" | Pure UX polish for an onboarding event that happens 1-3 times total. PB supports email but requires SMTP config — extra ops surface. | Admin creates user with temp password, hands off in person/Signal. Funcionário changes password on first login. |
| Email-based password reset (self-serve) | "Forgot password" is table stakes in B2C | Requires SMTP setup. For 2-5 users, "ping Alex on WhatsApp, he resets in admin UI in 30s" is faster and has zero infra. | Admin-driven reset via PB admin UI (free). |
| Dedicated audit UI / activity log screen | "Compliance" / "see who did what" | SPEC §4 excludes it. PocketBase already logs all writes server-side. Building a UI to display them = significant work for a problem that doesn't exist (no compliance requirement, 2-5 trusted users). | PB admin UI shows logs. Query SQLite directly if forensics needed. |
| Multi-tenancy (multiple "Alex"s isolated) | Could let Weuker onboard, future-proofing | SPEC §3, §4 explicitly exclude. Weuker has separate operation. Multi-tenancy would force RLS-style filtering everywhere, inflating every API rule + every query. | Single-tenant. Spin up second PB instance if Weuker ever joins. |
| Public API / API keys for external integration | "Open up the platform" | SPEC §4 excludes. No third-party consumers exist or are planned. Operation is internal. | PocketBase REST API is there if needed later — it's authenticated, not public. |
| Granular permissions beyond admin/funcionario | "Maybe we want a 'viewer' role, or per-collection roles" | SPEC §3 says exactly two roles. Adding a third before there's a real need = speculative complexity. | Two roles. Add more only when a real user role appears. |
| Offline mode / PWA / service worker caching | "What if internet drops?" | Adds significant complexity (conflict resolution, queue replay, stale data). Operation is non-realtime-critical — if PB is down for 5 min, Alex waits 5 min. | Show clear "offline" state, disable writes. Don't try to mask outages. |
| Conflict resolution UI (e.g. "your version vs theirs") | Multi-device editing could collide | Two users editing the same `generated_prompt` field at the same second is vanishingly rare in this operation. PB uses last-write-wins via `updated` timestamp; that's fine here. | Last-write-wins. Surface `updated` timestamps so a user can see if something changed under them. |
| In-app user management UI (admin's own page to CRUD users) | "Alex shouldn't need to go to a separate admin URL" | PocketBase admin UI at `/_/` does exactly this for free. Rebuilding it in-app = duplication. | Bookmark `/_/` for Alex. Document the workflow. |
| Notifications (email/push when status changes) | "Tell funcionário when admin assigns a new prompt" | No request for this. Production Queue is the single coordination surface. Adds SMTP/push infra. | Realtime queue + in-person/Signal communication. |
| Profile pictures / user avatars | Visual polish | Zero operational value at 2-5 users who know each other. | Display `name` text. |
| Granular per-field permissions | "Funcionário can read persona but not see `internal_notes` field" | API rules at field level exist in PB but adding them = many more rules to maintain. SPEC §5.3 is collection-level, simpler. | Collection-level rules. If a sensitive field appears, hide via separate collection or skip in v1. |

## Feature Dependencies

```
[Schema in PB w/ owner field]
    └──required-by──> [API rules per collection]
                          └──required-by──> [Role enforcement]
                          └──required-by──> [Per-user data scoping]

[Login screen] ── required-by ──> [RequireAuth wrapper]
    └──required-by──> [Session persistence]
                          └──required-by──> [Logout button (meaningful)]

[storage.js wrapper rewrite (PB SDK)]
    └──required-by──> [Loading states everywhere]
    └──required-by──> [Error states everywhere]
    └──required-by──> [Migration script]
    └──required-by──> [Realtime queue subscription]

[Active/inactive flag]
    └──enhances──> [Role enforcement]  (block inactive users from API)

[Optimistic UI]
    └──depends-on──> [Realtime subscription]  (revert path needs server confirmation)

[Backup]
    └──independent──> (orthogonal — server-side ops, no app code)
```

### Dependency Notes

- **Schema + API rules must precede frontend auth work.** If frontend ships before rules are in place, every user is effectively admin and the data model is wrong from day one.
- **storage.js wrapper is the chokepoint.** Every page reads/writes through it; the wrapper must exist and handle async/error/auth-expired before the page-by-page refactor begins.
- **Migration script depends on the wrapper being functional** (it uses the same SDK calls). Run it AFTER Alex's first login as admin, so `owner` field gets filled correctly.
- **Realtime is independent of role enforcement** but only useful AFTER per-user scoping works (otherwise a funcionário's WS would fire on admin's writes — leaky).
- **Backup is orthogonal** to all frontend work. Can be set up first or last, but should ship in v1.

## MVP Definition

### Launch With (v1) — Table Stakes Only

The minimum where Alex + 1 funcionário can use the system in place of localStorage without losing capability or trust:

- [ ] Schema deployed in PocketBase with `owner` on all data collections + `role`/`active` on users
- [ ] API rules enforcing admin (all) vs funcionario (read catalog, CRUD own prompts) per SPEC §5.3
- [ ] Login screen (`/login`) with email + password
- [ ] RequireAuth wrapper on all app routes
- [ ] Session persistence (default PB SDK behavior, don't break it)
- [ ] Logout button in Layout
- [ ] storage.js rewritten as PB SDK wrapper, same public API
- [ ] Loading + error states on all ~15 affected pages
- [ ] 401 handler → redirect to `/login` (don't crash)
- [ ] Role-aware UI hiding (don't show buttons funcionario can't use)
- [ ] Migration script at `/admin/migrate` for Alex's localStorage data
- [ ] PocketBase admin UI access documented for Alex (create funcionário, reset password, view data)
- [ ] Backup of `/pb_data` automated (cron + rsync or `pb backup` + scp)
- [ ] Active/inactive flag enforced (inactive user can't log in or all API rules check `auth.active`)

### Add If Cheap In v1 (low-effort differentiators)

These are small enough to fold into v1 if the implementation phase has slack:

- [ ] Realtime subscription on Production Queue (`generated_prompts`)
- [ ] "Last sync" / WS connection indicator in header
- [ ] Self-service password change page
- [ ] `owner.name` shown on lists when admin views shared/funcionário data

### Add After v1 Lands

Triggered by observed need, not speculation:

- [ ] Optimistic UI on Production Queue status updates — add if funcionário complains about latency
- [ ] Generalize realtime to other collections — add if "stale data" complaints arise
- [ ] Bulk re-seed for new funcionário — add when second funcionário onboards (and only if per-user seeds was the decision)

### Future Consideration (v2+) — Likely Never

These belong to a different product (multi-tenant SaaS), not Alex's internal tool. Track only if scope fundamentally changes:

- [ ] OAuth — only if external collaborator joins
- [ ] 2FA — only if data sensitivity rises (e.g., billing data added)
- [ ] Email-based password reset — only if user count exceeds ~10 and admin reset becomes a bottleneck
- [ ] Audit UI — only if a compliance requirement appears
- [ ] Multi-tenancy — only if operation merges with Weuker's (currently excluded)
- [ ] Public API — only if a third-party integration requirement appears
- [ ] PWA / offline — only if operation moves to flaky-network environments

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Login + RequireAuth + Logout | HIGH | LOW | P1 |
| storage.js → PB SDK wrapper | HIGH | MEDIUM | P1 |
| API rules per SPEC §5.3 | HIGH | MEDIUM | P1 |
| Loading + error states on pages | HIGH | MEDIUM (high volume, low per-page) | P1 |
| Migration script | HIGH | MEDIUM | P1 |
| Backup automation | HIGH | LOW | P1 |
| Active flag enforcement | HIGH (security) | LOW | P1 |
| 401 → redirect handler | HIGH (won't crash) | LOW | P1 |
| Role-aware UI hiding | MEDIUM | LOW | P1 |
| Realtime Production Queue | MEDIUM-HIGH | LOW | P2 |
| Self-service password change | LOW | LOW | P2 |
| Last-sync indicator | LOW | LOW | P2 |
| Optimistic UI on Queue | MEDIUM | MEDIUM | P3 |
| Realtime everywhere | LOW (already fetch-on-mount works) | MEDIUM | P3 |
| OAuth / 2FA / email reset / audit UI / multi-tenancy / public API | N/A | HIGH | Excluded (SPEC §4) |

**Priority key:**
- P1: Must ship in v1. Operation broken without it.
- P2: Should ship in v1 if implementation has slack — high value-to-cost ratio.
- P3: Defer; revisit only after v1 lands and a real need surfaces.

## Notes on Specific PocketBase Capabilities Used

Verified from PocketBase docs (https://pocketbase.io/docs/) — these are the building blocks the features above rely on; no custom engineering needed:

| Capability | Used By | Notes |
|------------|---------|-------|
| `authWithPassword` | Login | SDK method, native |
| `authStore.isValid` / `model` / `clear` | RequireAuth, Logout, role checks | Token stored in localStorage by default |
| API rules with `@request.auth.id` / `@request.auth.role` | Per-user scoping, role enforcement | Set per-collection in admin UI; expressions are PB's own DSL |
| `subscribe()` / `unsubscribe()` | Realtime Queue | WebSocket auto-reconnects |
| Built-in admin UI at `/_/` | Admin creates users, resets passwords, edits data, exports JSON | Zero app code |
| `pb backup` CLI + admin UI Backups page | Backup automation | Native; produces zip of SQLite + uploads |
| Users collection extensible with custom fields | `role`, `active`, `name` | SPEC §5.2 already plans this |

## Open Questions (Tie Back to SPEC §6 Pending Decisions)

These features depend on decisions Alex hasn't made yet — flagged for REQUIREMENTS.md:

- **§6.3 Seeds (shared vs per-user fork):** If shared, no `owner` on scenarios — affects API rules and migration script. If per-user, need bulk-import-on-user-creation feature.
- **§6.4 Funcionario can create prompts:** Determines whether `generated_prompts` create rule for funcionario is `owner = @request.auth.id` (yes) or `false` for funcionario (no, only update). Affects role-aware UI hiding.
- **§6.2/§6.6 Cloudflare Access:** If kept in front of app, login screen UX has two layers (Access challenge → PB login). Worth flagging in UX expectations; no code change.

## Sources

- SPEC.md §3 (Goal v1), §4 (Out of scope), §5.2 (schema), §5.3 (roles/permissions), §5.4 (refactor), §5.5 (migration), §5.6 (realtime), §6 (pending decisions) — HIGH confidence (project's own ground truth)
- PROJECT.md Active requirements + Key Decisions — HIGH confidence (project's own ground truth)
- PocketBase docs https://pocketbase.io/docs/ (auth, API rules, realtime, backups) — HIGH confidence
- PocketBase JS SDK https://github.com/pocketbase/js-sdk — HIGH confidence
- Domain-pattern knowledge: small internal-tool SaaS conventions (admin-creates-users, no self-signup, admin-driven password reset) — MEDIUM confidence (industry pattern, not formally cited)

---
*Feature research for: single-tenant PocketBase-backed multi-user content-management SPA*
*Researched: 2026-05-24*
