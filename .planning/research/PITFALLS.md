# Pitfalls Research

**Domain:** PocketBase + React/Vite SPA migration from localStorage, self-hosted on Coolify behind Cloudflare
**Researched:** 2026-05-24
**Confidence:** HIGH (PocketBase rules, SQLite WAL, Cloudflare SSE buffering, reverse-proxy realtime — all from official docs / maintainer responses) / MEDIUM (Coolify volume quirks, specific Cloudflare Access loop modes)

---

## Critical Pitfalls

### Pitfall 1: Create rule allows the client to forge `owner`

**What goes wrong:**
A `funcionario` POSTs a `generated_prompts` record with `owner = "<alex_user_id>"` in the request body. Because the create rule only checked "user is authenticated" (`@request.auth.id != ""`), the record is created owned by Alex. Funcionário just escalated.

**Why it happens:**
Devs read PocketBase rules as "row-level filters" and write `@request.auth.id != ""` for create, forgetting that on **create** there is no row yet — `@request.data.*` is fully attacker-controlled.

**How to avoid:**
For every owned collection, the create rule MUST tie `owner` to the caller AND lock the field from being set by the client:

```
@request.auth.id != "" && @request.body.owner = @request.auth.id
```

For update, also block ownership transfer:

```
owner = @request.auth.id && @request.body.owner:isset = false
```

(In PB ≥0.23 the canonical field name is `@request.body.*`; older docs use `@request.data.*` — both are accepted aliases. Verify with `pb --version` on druska before writing rules.)

**Warning signs:**
- Rule reads only `@request.auth.id != ""` for create
- Test where funcionário posts `{owner: "<other_id>", ...}` succeeds
- Admin UI shows funcionário-created records whose `owner` matches the admin

**Phase to address:** API rules & roles phase. Add a smoke test per role per collection: "funcionário cannot create record owned by admin", "funcionário cannot reassign owner on update".

---

### Pitfall 2: List rule vs view rule mismatch (404 vs empty list confusion)

**What goes wrong:**
Dev sets `listRule = owner = @request.auth.id` but leaves `viewRule` empty (meaning admin-only). Funcionário lists his own prompts (works), then clicks one to see detail — gets 404. Looks like data loss. Dev panics, opens listRule to public.

**Why it happens:**
PocketBase has **five separate rules** per collection (list, view, create, update, delete). They are not implicitly linked. Empty rule = admin-only (NOT public). Public requires explicit empty-string `""` not `null`. The asymmetric response codes — 200 empty array for listRule, 404 for viewRule — disguise the real cause.

**How to avoid:**
- Treat the 5 rules as a matrix and fill all 5 explicitly per collection, even with the same expression.
- Standard pattern for owned collections:
  ```
  list:   owner = @request.auth.id
  view:   owner = @request.auth.id
  create: @request.auth.id != "" && @request.body.owner = @request.auth.id
  update: owner = @request.auth.id && @request.body.owner:isset = false
  delete: owner = @request.auth.id
  ```
- For admin-only catalogs (`pages`, `personas`, `scenarios` if seeds are shared), use `@request.auth.role = "admin"` on write rules and `@request.auth.id != ""` on read.

**Warning signs:**
- Any rule field shows "Admins only" in the dashboard when you intended "logged-in users"
- Manual test from a funcionário token: getList returns N items, but getOne on one of those IDs returns 404
- Cypress/playwright e2e that lists then views fails on the view step

**Phase to address:** API rules & roles phase. Have a rule matrix table in the milestone exit doc; export collections JSON and diff it.

---

### Pitfall 3: PocketBase realtime (SSE) silently buffered or killed by Cloudflare proxy

**What goes wrong:**
Production Queue subscribed to `generated_prompts` works locally. In production behind Cloudflare orange-cloud, `GET /api/realtime` returns 200 but no events ever arrive. No errors in the browser console. Devs assume "realtime is broken" and start polling.

**Why it happens:**
- PocketBase realtime is **SSE (Server-Sent Events)**, not WebSocket — this trips up devs and ops engineers expecting WS handshakes.
- Cloudflare proxies buffer `text/event-stream` responses (waiting ~100KB before flushing) and have a 100-second unresponsive-connection timeout.
- Coolify's bundled Traefik also needs to be set up correctly for streaming responses; some proxy configs strip the `Cache-Control: no-cache` PB needs.

**How to avoid:**
1. Add `X-Accel-Buffering: no` response header on PocketBase realtime responses (configurable via PocketBase JSVM `onRealtimeConnectRequest` hook or via Traefik middleware in Coolify).
2. In Cloudflare dashboard for the PB subdomain: enable "WebSockets" toggle (it also influences SSE proxying) AND consider a Configuration Rule disabling caching + setting `Origin Cache Control: off` for `/api/realtime`.
3. Test from CLI before declaring it works:
   ```bash
   curl -N -H "Authorization: $TOKEN" https://pb-..../api/realtime
   ```
   You should see `id:` / `event:` / `data:` chunks within ~2 seconds, not after 30s+ buffering.
4. Document fallback: if Cloudflare buffering proves unfixable, grey-cloud the `pb` subdomain (DNS-only) and let Traefik+Let's Encrypt handle TLS directly.

**Warning signs:**
- Realtime works locally, fails in prod
- First page in browser DevTools network tab shows `/api/realtime` as "pending" indefinitely
- Server-side PB logs show the connect, but client never receives `PB_CONNECT`
- Events arrive in batches after long pauses (smoking gun for buffering)

**Phase to address:** Deploy phase (must verify before realtime phase begins). Don't merge the realtime feature without a curl-based proof that SSE streams flush within 2s.

---

### Pitfall 4: Admin UI (`/_/`) left publicly reachable after first deploy

**What goes wrong:**
PocketBase serves the admin SPA at `/_/`. If the first superuser is never created (or the server is briefly restarted with empty `pb_data` after a botched volume mount), anyone visiting `/_/` is presented with a "create first superuser" form — **public account takeover**. This is the historic CVE-2024-31218 surface.

**Why it happens:**
- PocketBase intentionally allows first-superuser creation via unauthenticated `/_/` visit OR API call — convenient for first-time setup, dangerous if forgotten.
- A Coolify volume permission bug (see Pitfall 9) can cause PB to start with an empty `pb_data` after restart, re-arming the trap.
- Devs assume "I'll set the password later" — meanwhile the URL is on the public internet.

**How to avoid:**
1. **First boot:** create the superuser via `pocketbase superuser create alex@... <password>` inside the container shell, BEFORE exposing the subdomain publicly. Coolify lets you launch the container without the domain attached on first deploy.
2. **In production:** put `/_/` behind Cloudflare Access (Zero Trust application scoped to the `/_/*` path on `pb-promptfactory....`). Keep `/api/*` open so the SPA can hit it without going through Access.
3. Enable PocketBase v0.38+ **superuser IP allowlist** in Settings → restrict to Alex's home/office IPs + druska's own IP for cron jobs.
4. Enable MFA/OTP on the `_superusers` collection.
5. Health-check that asserts a superuser exists: `curl https://pb-.../api/health` AND a deploy-time script that fails if `_superusers` collection has 0 rows.

**Warning signs:**
- After restart, `/_/` shows the "create first superuser" form
- `_superusers` collection empty in admin UI
- Cloudflare Access logs show requests to `/_/` from random IPs

**Phase to address:** Deploy phase (first boot hardening). Mandatory gate before any DNS record points at the container.

---

### Pitfall 5: Auth token in `localStorage` (default PB `LocalAuthStore`) is XSS-exfiltratable

**What goes wrong:**
PocketBase JS SDK's default `LocalAuthStore` saves the JWT in `localStorage`. Any XSS — including from a future markdown-render feature, a compromised npm dependency, or a stored prompt that contains `<img onerror>` — exfiltrates Alex's admin token. Attacker has full admin until token expiry (default 14 days).

**Why it happens:**
- The PB team explicitly chose localStorage and documents the XSS risk on the official discussion (#248). The argument "we don't load external JS" doesn't hold once your app does.
- React's JSX escapes by default, but `dangerouslySetInnerHTML`, `target="_blank"` without `rel="noopener"`, third-party markdown libs, etc., reintroduce XSS.
- Admin tokens are long-lived; impact window is large.

**How to avoid:**
1. **Short term (v1):** accept localStorage but shrink the blast radius:
   - Set short auth token duration in PB Settings (e.g., 1 hour for admins) and rely on auto-refresh in `pb.authStore.onChange` + `pb.collection('users').authRefresh()`.
   - Audit every `dangerouslySetInnerHTML` call (grep the repo). Currently zero in `storage.js`; verify in `pages/*`.
   - Set strict CSP header from Express: `default-src 'self'; script-src 'self'; img-src 'self' data: https:;` — blocks exfiltration channel.
2. **Stronger (v2):** swap `LocalAuthStore` for a custom in-memory store + httpOnly cookie path. PB SDK exposes `loadFromCookie()`/`exportToCookie()`; pair with a tiny Express endpoint that sets the cookie. Adds CSRF concern → require `SameSite=Lax` (sufficient for same-origin SPA).
3. Never grant a `funcionario` token the same TTL as `admin`. Different role → different `authToken.duration` if PB supports per-collection (it does via `_authOrigins` collection settings + custom JS hook).

**Warning signs:**
- Browser DevTools → Application → Local Storage shows `pocketbase_auth` with a JWT visible
- Any new dependency that renders user-controlled HTML (markdown, rich text editors) lands without CSP review
- CSP header missing in response from `prompt-factory.institutosintonia.com.br`

**Phase to address:** Auth phase. Locked CSP + short admin TTL must ship with the login screen — not retrofitted later.

---

### Pitfall 6: Schema renames silently break the running SPA (no client/server contract)

**What goes wrong:**
Alex renames `generated_prompts.final_prompt` → `prompt_text` in the PB admin UI. Build/deploy of frontend not yet done. Funcionário's browser still has the old SPA cached; every list call returns rows where `record.final_prompt` is `undefined`. Production Queue displays blank rows. Looks like data loss.

**Why it happens:**
- PocketBase exposes a single JSON shape; renames cascade only to records, not to client code. No TypeScript types are auto-regenerated.
- The PB Admin UI lets you rename fields freely — no warning that clients will break.
- A `PATCH /api/collections/<id>` actually replaces the collection definition (per PB discussion #6838), making "small rename" indistinguishable from "wipe the schema".

**How to avoid:**
1. **All schema changes go through migration files** (`pb_migrations/*.js`) committed to git — never via the admin UI in production. The admin UI auto-creates migration files locally for dev; commit them, ship together with the frontend change.
2. Use [`pocketbase-typegen`](https://github.com/patmood/pocketbase-typegen) (or equivalent) in the build pipeline so any rename causes a TypeScript compile error in the SPA — discovered at build, not at runtime.
3. Renames done in two phases: (a) add new field, dual-write from client, backfill old→new; (b) deploy frontend reading the new field; (c) drop old field. Never do (a)+(c) atomically while clients are connected.
4. Cache-bust the SPA on schema changes (Vite handles via content hash, but verify `index.html` has `Cache-Control: no-cache` from Express).

**Warning signs:**
- Schema diff between dev and prod (compare `pb_data/data.db` schemas)
- Frontend silently rendering `undefined` (empty cells, blank chips)
- A migration file appears in dev but isn't committed

**Phase to address:** Schema phase (Phase 1). Establish migration-files-only policy from day one. Decide BEFORE the migration script runs whether you accept field renames after launch (probably no for v1).

---

### Pitfall 7: Migration script runs twice → duplicate records

**What goes wrong:**
Alex runs `/admin/migrate` from his laptop. Mid-batch his network drops, half the records imported. He retries. Now 80 scenarios are duplicated. He runs it from his PC too because "the laptop didn't finish". 320 scenarios.

**Why it happens:**
- `storage.js`'s `generateId()` is `Date.now().toString(36) + Math.random()` — non-deterministic, so re-running creates new IDs each time, defeating "skip if exists".
- The SPEC mentions `markSeeded()` but stores the flag in localStorage — the same localStorage that's being migrated! Cleared cache = flag gone = re-run.
- Partial failures (network drop, PB validation error on row 47) leave the dataset in an inconsistent state with no resume.

**How to avoid:**
1. **Idempotency keys:** For each source record, derive a stable `legacy_id` from its localStorage ID and store it as a unique field in the PB collection. Migration script does `upsert by legacy_id`, not blind insert. PB doesn't have native upsert in batch — implement client-side: `getFirstListItem("legacy_id='X'")` → if exists, update; else create.
2. **Server-side migration, not client-side:** Run the migration as a Node script reading a JSON export of Alex's localStorage (export once via DevTools → `Object.entries(localStorage)`), pushing through the PB admin token. Removes "which browser do I run it from" question entirely.
3. **Per-collection migration_log collection:** record each completed import (`{collection: "scenarios", source_count: 160, imported_count: 160, completed_at: ...}`). Migration script refuses to run for any collection that already has a log entry, unless `--force-resume` flag passed.
4. **Transactional batches:** PB v0.22+ has `/api/batch` (must be enabled in Settings → Application). Per-collection batch wrapped in a transaction means partial failures roll back cleanly.
5. **Dry-run mode:** flag that logs "would import N records" without writing.

**Warning signs:**
- After migration, `pb_data` size > expected (e.g., 320 scenarios instead of 160)
- Duplicate `name`/`code` values in collections
- No idempotency key field on collections

**Phase to address:** Data migration phase. Decision needed up front: client-side `/admin/migrate` page (simple, dangerous) vs server-side one-shot script (a bit more work, much safer). Recommend the latter.

---

### Pitfall 8: Realtime subscription leak on React hot reload + page navigation

**What goes wrong:**
ProductionQueue subscribes to `generated_prompts` on mount. Alex hot-reloads while developing → component re-mounts → second subscription. Repeat 20×. In production, navigating between ProductionQueue → Calendar → ProductionQueue without proper cleanup stacks subscriptions. Eventually a single status change fires 20 callbacks, each triggering a setState, app freezes.

**Why it happens:**
- PB SDK's `subscribe` returns a Promise of an unsubscribe fn — easy to get wrong in `useEffect` cleanup because async cleanup is awkward.
- React 18 Strict Mode double-invokes effects in dev — silently doubles subscriptions if cleanup is buggy.
- Vite HMR doesn't unmount components cleanly when only the parent module changes.

**How to avoid:**
1. **Canonical pattern:**
   ```javascript
   useEffect(() => {
     let cancelled = false;
     const unsubPromise = pb.collection('generated_prompts')
       .subscribe('*', (e) => {
         if (cancelled) return;
         // handle e.action / e.record
       }, { filter: `owner = "${pb.authStore.model.id}"` });

     return () => {
       cancelled = true;
       unsubPromise.then(unsub => unsub()).catch(() => {});
     };
   }, [/* deps that should re-subscribe — usually empty or [userId] */]);
   ```
2. **Test under Strict Mode in dev** (Vite + React 18 default). If subscriptions double, cleanup is wrong.
3. **DevTools sanity check:** open Network tab → Filter → EventStream → should see exactly ONE `/api/realtime` connection per tab, even after navigating.
4. **Custom hook `useRealtimeCollection(name, filter)`** that encapsulates the pattern — prevents per-page reinvention of the bug.

**Warning signs:**
- Network tab shows multiple `/api/realtime` connections per tab
- Console shows the same record update logged 2× / 4× / 8× (powers of 2 from Strict Mode + bug)
- After 5 minutes of dev work the page feels sluggish

**Phase to address:** Realtime phase. Implement `useRealtimeCollection` hook first, use it everywhere — don't let pages do raw `subscribe()` calls.

---

### Pitfall 9: Coolify volume permission mismatch → SQLite read-only or "database disk image is malformed"

**What goes wrong:**
PB container starts as UID 1000, but the Coolify-managed volume is owned by root (UID 0). PB can read but not write → silently logs to stderr, all writes return 500. OR: PB starts with `chown` failing, writes proceed against an empty in-memory copy, next restart loses data.

**Why it happens:**
- Coolify mounts `/app` and persistent storage paths with whatever ownership the host has. The official PocketBase Docker image runs as non-root.
- Coolify issue #5337 documents that pointing persistent storage at a specific SQLite file (not a directory) breaks the page entirely.
- After a volume migration / rename in Coolify, the new mount may have different ownership.

**How to avoid:**
1. **Mount the DIRECTORY, not the file:** persistent storage path = `/app/pb_data` (or `/app/pb_data`), never `/app/pb_data/data.db`.
2. **Dockerfile sets explicit user:**
   ```dockerfile
   RUN adduser -D -u 1000 pb
   USER pb
   ```
   And in Coolify's "Custom startup command" or post-deploy hook: `chown -R 1000:1000 /app/pb_data` running as root before dropping privileges (or use an init container pattern).
3. **Healthcheck that actually writes:** Coolify default healthcheck hits `/api/health` — which is read-only. Write a custom healthcheck that does a no-op write to a `_healthcheck` collection. Otherwise read-only-mode FS issues won't trip the healthcheck.
4. **Pre-deploy script:** `docker exec <container> ls -la /app/pb_data && sqlite3 /app/pb_data/data.db "PRAGMA integrity_check;"` — runs once after deploy, fails the deploy on `not ok`.

**Warning signs:**
- PB logs: `unable to open database file` or `attempt to write a readonly database`
- `/api/health` returns 200 but every write to `/api/collections/.../records` returns 500
- After redeploy: data missing OR `data.db` size shrunk
- Volume listed in Coolify UI shows different ownership than the running container's user

**Phase to address:** Deploy phase. Validate with a write-healthcheck before declaring deploy done. Document the volume path & ownership in the deploy runbook.

---

### Pitfall 10: SQLite hot backup via raw `cp` corrupts in WAL mode

**What goes wrong:**
Backup cron does `cp /app/pb_data/data.db /backup/$(date).db` (or rsyncs the directory). WAL mode means writes might be in `data.db-wal` but not yet checkpointed into `data.db`. The copy is either inconsistent (missing recent writes) or worse — the backup file fails `PRAGMA integrity_check` when restored.

**Why it happens:**
- PocketBase defaults to WAL mode for concurrent reads + writes. The DB is actually 2-3 files: `data.db`, `data.db-wal`, `data.db-shm`.
- A naive `cp data.db` (without copying `-wal` and `-shm` atomically) produces a torn read.
- Even copying all three needs filesystem snapshot semantics or a brief checkpoint+lock — `cp` alone is racy.

**How to avoid:**
1. **Use PocketBase's built-in backup API:** `POST /api/backups` (admin token) — creates a self-contained zip via SQLite's online backup API. Schedule via cron calling curl with a stored admin token. This is the only officially correct path.
2. **OR** `sqlite3 /app/pb_data/data.db ".backup /backup/data-$(date).db"` (uses SQLite's backup API directly). Safe under WAL.
3. **OR** `VACUUM INTO '/backup/data-$(date).db'` — transactional snapshot, but blocks writers for the duration (small DB: fine).
4. **Never** `cp` / `rsync` the live `data.db` file unless PB is stopped first.
5. **Restore drill before declaring backup done:** every backup mechanism must be tested by restoring to a scratch container and running `PRAGMA integrity_check`. Untested backup = no backup.
6. Encrypt and rsync the resulting zip off-host (to Alex's laptop or to S3-compatible storage). Coolify backups alone are not enough — host loss = total loss.

**Warning signs:**
- Backup script uses `cp`, `rsync`, `tar` directly on `pb_data/`
- Backup file `data.db-wal` is much larger than `data.db` (means checkpoint not happening) — actual indicator of corrupted-on-restore backups
- Restore test never performed

**Phase to address:** Ops phase (Phase 7). Backup must be implemented AND restored to a scratch instance before Phase 7 closes. Define RPO (recovery point objective — how much data loss is acceptable, e.g., "≤24h") and RTO (recovery time, e.g., "≤1h to fresh container").

---

### Pitfall 11: Cloudflare Access redirect loop after enabling native PB auth

**What goes wrong:**
Today the app is behind Cloudflare Access. SPEC §6.6 says "maybe remove Access after PB auth is live." Alex flips Access off → app exposes login page (fine). But: if Access stays on the PB subdomain AND the SPA tries to hit `https://pb-.../api/...` from inside an Access-protected SPA on a different subdomain, cookies don't cross domains → infinite re-auth → ERR_TOO_MANY_REDIRECTS.

**Why it happens:**
- Cloudflare Access sets a session cookie scoped to its own domain (`*.cloudflareaccess.com`) AND the app domain — if those don't match (cross-subdomain SPA → API call), the Access redirect fails and loops.
- Mixing Access (gateway auth) with PB auth (app-level) doubles the auth state machine — easy to leave one inconsistent.
- SPEC §6.2 names the conflict explicitly but doesn't decide it.

**How to avoid:**
1. **Decide §6.2 explicitly before Phase 2:** recommendation is hybrid → Access ONLY on `/_/*` (admin UI), `/api/*` open (so the SPA can hit it cleanly with just PB auth). This keeps `/_/` private and the API public.
2. Configure the Cloudflare Access "application" path to `/_/*` only, NOT the whole hostname.
3. If choosing "Access in front of everything," ensure SPA and API are on the same hostname (e.g., reverse-proxy `/pb-api/` through the app subdomain) so Access cookies cover both.
4. Test the redirect chain with `curl -v -L` from a non-authenticated client — count redirects, must terminate within 3.

**Warning signs:**
- Browser shows `ERR_TOO_MANY_REDIRECTS` after login
- Cloudflare Access logs show repeated 302s for the same session
- `/api/realtime` works via direct hit but not from the SPA (Access intercepting the SSE)

**Phase to address:** Deploy / Auth phase. Decision §6.2 must be resolved with documented Cloudflare config screenshots BEFORE Phase 2 ships.

---

### Pitfall 12: PB rate limiter blocks the SPA's burst of initial requests

**What goes wrong:**
Alex enables the v0.23+ built-in rate limiter with defaults (e.g., 60/min). The SPA on first load fetches 8 collections in parallel + auth refresh + realtime connect = ~10 requests. Funcionário + Alex + a hot-reload session in dev = bursts exceed 60/min → 429 errors → blank pages.

**Why it happens:**
- Default rate limits are tuned for adversarial traffic, not for a chatty SPA's initial paint.
- Coolify might also add its own Traefik-level rate limit.
- All requests share the same client IP from Cloudflare unless the X-Forwarded-For header is honored — and PB needs the "User IP proxy headers" setting to actually rate-limit per real client.

**How to avoid:**
1. Set PB's "User IP proxy headers" to `CF-Connecting-IP, X-Forwarded-For` (Cloudflare's canonical header is `CF-Connecting-IP`). Otherwise all your users look like one IP (Cloudflare's edge) and any limit affects everyone collectively.
2. Tune rate limits per route: relaxed for `/api/collections/.../records*` (200/min), strict for `/api/collections/users/auth-with-password` (10/min — abuse target).
3. Reduce SPA initial request count: bundle initial reads into a single `?expand=` query when relations are needed, or use `getFullList` with a higher batchSize for small collections.
4. Set CSP `report-uri` so 429s on assets are detected.

**Warning signs:**
- 429 responses in browser network tab during first load
- PB logs show rate-limited requests from the Cloudflare edge IP (not user IPs) — proves user-IP headers misconfigured
- Two different users sharing the same rate-limit bucket

**Phase to address:** Deploy phase. Set "User IP proxy headers" on day one; revisit rate limits after measuring Phase 3 traffic.

---

### Pitfall 13: Async refactor leaves loading flicker / "missing data" race conditions

**What goes wrong:**
`storage.js` `getCollection()` was synchronous → pages render immediately with `[]` or data. Replacing with async → first render returns `undefined`, code that does `prompts.filter(...)` crashes, or shows "0 results" momentarily before data arrives. Worse: `ProductionQueue.jsx` (acknowledged most complex) has interdependent loads (prompts → pages → personas) and race-conditions if not orchestrated.

**Why it happens:**
- The current API contract is sync; ~15 callers assume the return value is the collection now, not a Promise.
- Wrapping the API to "look sync" (`useSyncExternalStore` with initial `[]`) hides the real loading state and leads to "0 prompts" flash on every navigation.
- Multiple async calls in `useEffect` without cleanup → if user navigates away mid-fetch, stale `setState` fires after unmount → React warns "can't update unmounted component."

**How to avoid:**
1. **Don't pretend it's sync.** Embrace async at the type level:
   - Replace `getCollection` (sync, returns array) with `useCollection(name, filter)` (custom hook returning `{data, loading, error, refetch}`).
   - Pages render explicit loading skeletons; no `[]` fallback.
2. **AbortController in every fetch** + `useEffect` cleanup that aborts:
   ```javascript
   useEffect(() => {
     const ctrl = new AbortController();
     pb.collection(name).getFullList({ signal: ctrl.signal })
       .then(setData).catch(e => { if (!ctrl.signal.aborted) setError(e); });
     return () => ctrl.abort();
   }, [name]);
   ```
3. **Add a top-level `<ErrorBoundary>`** around each route. Vite/React 18 doesn't catch async errors automatically; pair with `react-error-boundary` library OR roll your own.
4. **Consider a data-fetching lib** (TanStack Query / SWR) — they solve loading, error, cache invalidation, request dedup. Adds a dependency but eliminates 80% of the bespoke async pitfalls. SPEC says "keep API surface" — that's about `storage.js`'s shape, doesn't preclude an internal cache layer.
5. Test each refactored page with **slow 3G throttling** in DevTools — exposes flicker and order-of-arrival bugs.

**Warning signs:**
- "Cannot read property 'filter' of undefined" in production Sentry / console
- React warning "Can't perform a state update on an unmounted component"
- 0-results flash followed by data appearing 200ms later
- Different page-load orders produce different bug repros

**Phase to address:** Data layer refactor phase (Phase 3). ProductionQueue.jsx is the canary — refactor it first, document the pattern, then apply mechanically to the other 14 pages.

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Skip writing API rule tests, rely on "I'll test by clicking" | Saves a day in Phase 5 | First role bug = data leak between admin/funcionario, possibly silent for weeks | Never — write at least 1 per-role smoke test per collection |
| Run `/admin/migrate` from the browser instead of server-side Node script | Easier to build (one page in the SPA) | Idempotency depends on localStorage flag; partial-failure recovery is manual | Acceptable IF migration runs exactly once on a single browser with full Alex supervision; otherwise upgrade to server-side |
| Use admin token from frontend `.env` for "convenience" | Skips role design for a sprint | Token leakage = total compromise; can never roll back without rotating | Never — admin tokens stay server-side only |
| Skip the migration files, edit schema via Admin UI in prod | Faster iteration in early dev | Dev/prod drift; no rollback; manual changes shadow migration files | Acceptable in Phase 1 ONLY before any user data exists; lock the policy by Phase 4 |
| Default 14-day auth token lifetime | No refresh logic needed | Stolen token = 2-week window | Acceptable for `funcionario` if MFA is on admin; reduce admin to ≤1h |
| Direct `cp` of `pb_data` for backup | One-line cron | Corrupted backups, discovered only at restore | Never — use PB's `/api/backups` or `sqlite3 .backup` |
| Skip CSP header | One less config | Any future XSS = admin token exfiltration | Never in production |
| Single Coolify volume, no off-host backup | Coolify "just works" | Druska host loss = data loss | Acceptable for ≤72h between off-host syncs; never as steady state |

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| Cloudflare → PB realtime (SSE) | Assuming WebSocket toggle is enough; not setting `X-Accel-Buffering: no` | Enable WS toggle, set the header, disable caching on `/api/realtime`, test with `curl -N` |
| Cloudflare → PB rate limiting | Limit applies to CF edge IP (single bucket) | Configure PB's "User IP proxy headers" to `CF-Connecting-IP, X-Forwarded-For` |
| Coolify → PB volume | Mount path points at a file, or wrong UID ownership | Mount the `/app/pb_data` directory; ensure UID matches container user; verify with write-healthcheck |
| Cloudflare Access → PB Admin UI | Putting Access on entire hostname → SPA can't reach API | Scope Access "application" to `/_/*` path only |
| PB JS SDK → React Strict Mode | `subscribe()` called twice in dev → silently doubled in prod | Use a custom `useRealtimeCollection` hook with proper async cleanup; test under Strict Mode |
| Express OpenAI server ↔ PB | Two separate auth domains (Express has none, PB has its own) | If Express must call PB, store a service-account admin token in Express env; never share user tokens |
| PB JS SDK `authStore` ↔ multiple tabs | Default LocalAuthStore syncs across tabs — login in tab A logs in tab B, logout in A logs out B | Document this behavior to users; or use `onChange` listener to react |

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| `getFullList` on a growing collection without filter | Slowly increasing page load until timeout | Always filter by `owner`; paginate `generated_prompts` once > 500 records | ~1k records / months of usage |
| Realtime subscribed to `*` (whole collection) | All clients receive all events; bandwidth scales O(users × events) | Subscribe with `filter: 'owner = "<id>"'` so PB sends only relevant events server-side | 3+ active funcionários or 5k events/day |
| N+1 on relation expand | One list call → N detail calls for related fields | Use `?expand=persona_id,scenario_id` to fetch in one round-trip | First time a page renders 50+ prompts |
| SQLite single-writer contention | Writes start blocking on busy realtime | WAL mode is already on; keep transactions short; avoid long-running writes during peak | 10+ writes/sec concurrent (unlikely for this app) |
| Backup blocking writers | Daily backup window causes 30s of API timeouts | Use PB's `/api/backups` (uses SQLite online backup API, non-blocking) instead of `VACUUM INTO` | DB > 50MB AND backup runs during user activity |
| Vite bundle bloat from PB SDK | First-paint slow | PB SDK is ~30kb gzipped — fine; but don't import all of `pocketbase/cjs` accidentally | Always — measure with `vite build --report` |

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| `/_/` admin UI publicly reachable with no first superuser | Public account creation (CVE-2024-31218 surface) | Create superuser BEFORE attaching domain; gate `/_/*` behind Cloudflare Access in prod |
| Admin token stored in localStorage with 14-day TTL | XSS → 14 days of admin access | Short admin TTL (≤1h) + auto-refresh + CSP; ideally httpOnly cookie store |
| `funcionario` role enforced only in UI ("hide the buttons") | Role bypass via direct API call | Enforce in API rules, not in React routing — server is the source of truth |
| `owner` settable by client on create/update | Privilege escalation between users | Rule must use `@request.body.owner = @request.auth.id` on create, `:isset = false` on update |
| Migration script logged with full record bodies | PII / prompts in CI logs | Log only IDs and counts, never full record contents |
| OpenAI API key in `.env` shipped to client | Quota theft | Already protected — Express server holds key; verify no `VITE_OPENAI_*` env vars exist |
| No CSP on app responses | XSS exfiltration channel open | Set `Content-Security-Policy: default-src 'self'; script-src 'self'; ...` from Express |
| Open CORS on PB | Anyone's webpage can use a stolen token | PB defaults to permissive CORS; restrict via Settings → `allowed origins` to your app's domain |
| Funcionário can DELETE — no audit trail | Disgruntled employee wipes prompts | PB logs activity in `_logs`; consider soft-delete (status flag) for `generated_prompts` so recovery is trivial |
| Backups stored on the same druska host | Host compromise = backups gone | Sync to Alex's laptop OR an S3-compatible bucket with append-only credentials |

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Loading flicker on every page navigation | App feels slow/janky | Optimistic UI for known data + skeleton screens for unknowns; cache via TanStack Query |
| "Logged out" with no error after token expiry mid-session | User loses work; confused | Catch 401 globally; show toast "session expired"; redirect to login preserving the return URL |
| Realtime updates clobber the user's in-progress edit | User's typing disappears | On realtime event, if the record is currently being edited locally, queue the update and prompt "remote changed, refresh?" |
| Migration page reachable after first run | Alex accidentally re-runs migration → duplicates | Hide the page once `migration_log` shows completion; require typing "MIGRATE" + admin password to re-enable |
| Funcionário sees admin-only collections as "empty" not "forbidden" | Funcionário thinks data is missing | Use distinct empty-state copy: "You don't have permission to view this list" vs "No items yet" |
| Status changes in Production Queue not reflected on Calendar | Multi-page inconsistency | Realtime subscribe on both, OR invalidate cache on mutation (TanStack Query handles this) |
| No logout button | Funcionário shares device, next user is still logged in | Logout button in Layout (already in active requirements — verify exists in Phase 2) |
| Login error messages reveal whether email exists | User enumeration | Use generic "Invalid email or password" — PB does this by default; verify in custom error handlers |

## "Looks Done But Isn't" Checklist

- [ ] **API rules:** All 5 rules (list/view/create/update/delete) explicitly set per collection — verify with `pb.collections.getOne(name)` exported JSON; no rule should be `null` unless intentionally admin-only.
- [ ] **Realtime in prod:** `curl -N -H "Authorization: ..." https://pb-.../api/realtime` returns event chunks within 2 seconds — proves Cloudflare isn't buffering.
- [ ] **Admin UI gated:** unauthenticated curl to `https://pb-.../_/` returns Cloudflare Access challenge, not the PB admin login form.
- [ ] **First superuser exists:** `pocketbase superuser list` (via container exec) returns Alex's account; not the "create first" form.
- [ ] **Backup tested:** at least one backup file restored to a scratch container, `PRAGMA integrity_check` returns `ok`, app boots and lists data.
- [ ] **Migration idempotent:** dry-run, then full run, then re-run with no new data — should be a no-op (counts unchanged).
- [ ] **CSP header set:** `curl -I https://prompt-factory.../` includes `Content-Security-Policy` and it actually restricts script sources.
- [ ] **Funcionário cannot forge owner:** automated test — funcionário token creates record with `{owner: "<admin_id>"}` → must fail with 403.
- [ ] **Subscription cleanup:** open the app, navigate ProductionQueue → Calendar → ProductionQueue 5×, verify exactly ONE `/api/realtime` connection in DevTools.
- [ ] **Volume permissions correct:** writes survive a container restart (write a row, restart container, row still there).
- [ ] **Rate limit per-user not per-edge-IP:** PB logs show user IPs (CF-Connecting-IP), not all requests from the same Cloudflare edge IP.
- [ ] **Token TTL appropriate:** admin token TTL ≤ 1h; verify in PB Settings → Auth → Token duration.
- [ ] **OpenAI key not leaked to client:** `grep -r "OPENAI" prompt-factory/dist/` returns nothing.
- [ ] **All ~15 pages handle loading state:** no `prompts.filter is not a function` errors under slow 3G throttling.
- [ ] **Error boundary catches:** intentionally throw in a page component → boundary renders fallback, not white screen.
- [ ] **Schema in git:** `pb_migrations/` committed; the migration files match what `data.db` actually contains in prod.

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Client forged owner field, contaminated records | MEDIUM | 1. Tighten rule (see Pitfall 1); 2. SQL query to find records where `owner` doesn't match a plausible creator (e.g., funcionário-created prompts owned by admin); 3. Reassign via admin UI or migration script |
| Realtime not flowing due to CF buffering | LOW | Toggle WebSockets on in CF, set X-Accel-Buffering header, or grey-cloud the subdomain temporarily while debugging |
| Public superuser creation form exposed | HIGH | Immediately create a superuser (race the attacker); rotate all tokens; audit `_logs` for unauthorized API calls; consider full data restore from before exposure |
| Migration created duplicates | MEDIUM | SQL: `DELETE FROM <collection> WHERE id IN (SELECT id FROM ... GROUP BY legacy_id HAVING COUNT(*) > 1 EXCEPT MIN(created))`; or restore from pre-migration backup and re-run with idempotency keys |
| SQLite corrupted from `cp` backup | HIGH | Restore from a different (correct) backup if exists; otherwise `sqlite3 data.db ".recover"` recovers what it can; partial data loss expected |
| Realtime subscription leak crashed app in prod | LOW | Restart the container (clears all subs); push a hotfix with proper cleanup; advise users to hard-reload |
| Volume permission issue → read-only DB | LOW | `docker exec --user root <ctr> chown -R 1000:1000 /app/pb_data`; restart container |
| Cloudflare Access redirect loop | LOW | Clear cookies, narrow Access "application" path to `/_/*` only |
| Stolen admin token | HIGH | PB Settings → "Rotate auth secret" invalidates all tokens; force re-login for everyone; check IP allowlist; enable MFA if not on |
| Wrong schema deployed (renamed field broke clients) | MEDIUM | Re-add old field as a duplicate, dual-write from a hotfix; deploy correct frontend; then drop the duplicate after a cooldown |

## Pitfall-to-Phase Mapping

Suggested phase names assume the SPEC §8 ordering (deploy → auth → data layer → migration → roles → realtime → ops). Adjust to whatever phase names the roadmapper chooses.

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| 1. Client forges `owner` | Phase 5 (roles & API rules) | Automated test: funcionário POST with foreign owner → 403 |
| 2. List vs view rule mismatch | Phase 5 | Export collections JSON; assert all 5 rules set per owned collection |
| 3. Cloudflare SSE buffering | Phase 1 (deploy) — must validate before Phase 6 | `curl -N` shows event chunks within 2s |
| 4. Public admin UI exposure | Phase 1 (deploy) | Unauth curl to `/_/` returns CF Access challenge; superuser created before DNS attached |
| 5. Token in localStorage | Phase 2 (auth) | CSP header present; admin TTL ≤ 1h; documented decision in Key Decisions |
| 6. Schema rename breaks SPA | Phase 1 + ongoing | `pb_migrations/` committed; CI fails if schema drift detected |
| 7. Migration runs twice | Phase 4 (data migration) | Re-run is no-op; `legacy_id` unique constraint; `migration_log` collection |
| 8. Realtime subscription leak | Phase 6 (realtime) | DevTools shows exactly 1 `/api/realtime` per tab after navigation |
| 9. Coolify volume perms | Phase 1 | Write-healthcheck passes; data survives container restart |
| 10. SQLite WAL backup corruption | Phase 7 (ops/backup) | Restore drill: backup → scratch container → integrity_check ok |
| 11. CF Access redirect loop | Phase 1 + Phase 2 | Decision §6.2 documented; curl -L terminates in ≤3 redirects |
| 12. Rate limiter blocks SPA | Phase 1 | "User IP proxy headers" set; first-load doesn't 429 |
| 13. Async refactor races | Phase 3 (data layer) | ProductionQueue passes slow-3G test; no "undefined.filter" errors |

## Sources

**HIGH confidence (official docs / maintainer responses):**
- [PocketBase API rules and filters](https://pocketbase.io/docs/api-rules-and-filters/)
- [PocketBase Going to production](https://pocketbase.io/docs/going-to-production/)
- [PocketBase Authentication](https://pocketbase.io/docs/authentication/)
- [PocketBase API Realtime](https://pocketbase.io/docs/api-realtime/)
- [PocketBase JS migrations](https://pocketbase.io/docs/js-migrations/)
- [PocketBase JS SDK README — realtime patterns](https://github.com/pocketbase/js-sdk)
- [GitHub #248 — Why authStore uses localStorage](https://github.com/pocketbase/pocketbase/discussions/248)
- [GitHub #488 — Realtime fails behind nginx proxy](https://github.com/pocketbase/pocketbase/issues/488)
- [GitHub #4099 — Realtime connection not working behind reverse proxy](https://github.com/pocketbase/pocketbase/issues/4099)
- [GitHub #1720 — Cancel subscription in React useEffect](https://github.com/pocketbase/pocketbase/discussions/1720)
- [GitHub #2481 — Create record owned by a user](https://github.com/pocketbase/pocketbase/discussions/2481)
- [GitHub #2702 — API rule problem with @request.auth.id](https://github.com/pocketbase/pocketbase/discussions/2702)
- [GitHub #3162 — API rules cheat sheet](https://github.com/pocketbase/pocketbase/discussions/3162)
- [GitHub #3297 — Security risk from exposing PocketBase directly](https://github.com/pocketbase/pocketbase/discussions/3297)
- [GitHub #3701 — list vs view rule difference](https://github.com/pocketbase/pocketbase/discussions/3701)
- [GitHub #4805 — API rules with @request.data](https://github.com/pocketbase/pocketbase/discussions/4805)
- [GitHub #5814 — First superuser creation security](https://github.com/pocketbase/pocketbase/discussions/5814)
- [GitHub #6838 — PATCH collection replaces definition](https://github.com/pocketbase/pocketbase/discussions/6838)
- [SQLite Write-Ahead Logging](https://sqlite.org/wal.html)
- [SQLite How to Corrupt a Database](https://www.sqlite.org/howtocorrupt.html)
- [Cloudflare Agents docs — HTTP and SSE](https://developers.cloudflare.com/agents/api-reference/http-sse/)
- [Cloudflare community — SSE buffering](https://community.cloudflare.com/t/cloudflare-buffering-sse-streams/506921)
- [Cloudflare SSL/TLS — too many redirects](https://developers.cloudflare.com/ssl/troubleshooting/too-many-redirects/)
- [Coolify Docs — PocketBase](https://coolify.io/docs/services/pocketbase)
- [Coolify Docs — Persistent storage](https://coolify.io/docs/knowledge-base/persistent-storage)
- [Coolify Issue #5337 — file persistent storage breaks](https://github.com/coollabsio/coolify/issues/5337)
- [PocketBase JS SDK — DeepWiki AuthStore](https://deepwiki.com/pocketbase/js-sdk/3.2-authentication-and-authstore)

**MEDIUM confidence (community articles, blog posts):**
- [JWT Storage in React: localStorage vs Cookies](https://cybersierra.co/blog/react-jwt-storage-guide/)
- [Backup strategies for SQLite in production](https://oldmoe.blog/2024/04/30/backup-strategies-for-sqlite-in-production/)
- [PocketBase API Rules — DEV Community](https://dev.to/victorioberra/pocketbase-api-rules-1mj)
- [pocketbase-import third-party tool](https://github.com/michal-kapala/pocketbase-import)

---
*Pitfalls research for: PocketBase + React/Vite + Coolify + Cloudflare migration (prompt-factory-db)*
*Researched: 2026-05-24*
