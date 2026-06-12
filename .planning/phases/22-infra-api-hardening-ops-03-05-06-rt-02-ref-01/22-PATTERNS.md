# Phase 22: Infra + API Hardening (OPS-03/05/06, RT-02, REF-01) - Pattern Map

**Mapped:** 2026-06-12
**Files analyzed:** 11 (created/modified)
**Analogs found:** 10 / 11 (1 has no in-repo analog — see No Analog Found)

> Two-repo phase. App code lives in `/home/alex/projects/prompt-factory/`; infra/deploy scripts live in `/home/alex/projects/prompt-factory-db/`. Line numbers below are from the files as read on 2026-06-12.

## File Classification

| New/Modified File | Repo | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|------|-----------|----------------|---------------|
| `api/server.js` → `/api/generate-captions` handler | prompt-factory | route handler | request-response (transform) | `api/server.js` `/api/generate-speeches` (l.140-243) | exact (same file) |
| `api/server.js` → `/api/generate-scenarios` handler | prompt-factory | route handler | request-response (transform) | `api/server.js` `/api/generate-speeches` (l.140-243) | exact (same file) |
| `api/server.js` → `/api/generate-outfits` handler | prompt-factory | route handler | request-response (transform) | `api/server.js` `/api/generate-speeches` (l.140-243) | exact (same file) |
| `api/server.js` → `requireAuth` middleware | prompt-factory | middleware | request-response | `cron-backup.sh` auth (PB auth + UA header, l.53-67) | role-match |
| `src/pages/{PromptGenerator,BulkGenerator,Scenarios,Outfits,Speeches}.jsx` (5 fetch call-sites) | prompt-factory | component (fetch site) | request-response | `PromptGenerator.jsx` l.125-129 fetch shape + `pb.js` token | exact (in-repo) |
| `deploy/backup/offsite-rsync.sh` (NEW) | prompt-factory-db | script (host) | file-I/O / batch | `deploy/backup/cron-backup.sh` | role-match |
| `deploy/backup/pf-backup-offsite.{service,timer}` (NEW) | prompt-factory-db | config (systemd) | event-driven (scheduled) | RESEARCH Pattern 3 (no in-repo unit) | no analog |
| `deploy/refresh/refresh-style-guide.js` (NEW) | prompt-factory-db | script (cron) | transform / pub→file | `deploy/migration/distill-style-guide.js` | exact |
| `deploy/refresh/refresh-style-guide` cron/timer (NEW) | prompt-factory-db | config (cron) | event-driven (scheduled) | crontab line in `cron-backup.sh` header (l.11) | role-match |
| `competitor-style-guide.json` (regenerated) | prompt-factory | data artifact | file output | written by `distill-style-guide.js` (l.247-260) | exact |
| OPS-06: move `.planning/` (spike) | both | tooling | — | none (filesystem move) | no analog |

## Pattern Assignments

### `/api/generate-captions`, `/api/generate-scenarios`, `/api/generate-outfits` (route handler, transform) — OPS-05 D-11

**Analog:** `api/server.js` `/api/generate-speeches` (`generateBatch`, l.140-200; handler l.203-243). This is the ONLY endpoint in the file already using `json_schema strict`. The 3 target endpoints (l.256-291 captions, l.317-365 scenarios, l.369-404 outfits) still use the regex `content.match(/\[[\s\S]*\]/)` + `JSON.parse` pattern to be replaced.

**Structured Outputs pattern to copy** (from l.148-185):
```javascript
response_format: {
  type: 'json_schema',
  json_schema: {
    name: 'captions_batch',
    strict: true,
    schema: {
      type: 'object',
      properties: {
        captions: {                 // ROOT MUST BE OBJECT — strict rejects top-level array
          type: 'array',
          items: {
            type: 'object',
            properties: { hook: { type: 'string' }, cta: { type: 'string' }, hashtags: { type: 'string' } },
            required: ['hook', 'cta', 'hashtags'],
            additionalProperties: false,
          },
        },
      },
      required: ['captions'],
      additionalProperties: false,
    },
  },
},
```

**Refusal/truncation guard to copy** (from l.179-185 — replaces the `if (!jsonMatch) return res.status(500)...` regex check at l.275/344/390):
```javascript
const choice = completion.choices[0]
if (choice.message.refusal || choice.finish_reason !== 'stop') {
  throw new Error(`refused/truncated: refusal=${choice.message.refusal}, finish_reason=${choice.finish_reason}`)
}
const result = JSON.parse(choice.message.content)   // no regex
```

**Response-shape contract (PRESERVE — do NOT change the frontend):**
- captions handler keeps `res.json({ captions: result.captions, usage })` (frontend reads `data.captions` — PromptGenerator l.131, BulkGenerator l.521 area)
- scenarios handler keeps `res.json({ scenarios: result.scenarios, usage })`
- outfits handler keeps `res.json({ items: result.items, usage })` — note current outfits returns `items:` (l.393), so the schema root key for outfits should map to `items`.

**Domain-validation note (carry over per-endpoint enums):** scenarios already has `VALID_SCENARIO_TYPES` (l.315) and an `enum` could move into the schema (like `emotion_category: { enum: CANONICAL_EMOTIONS }` at l.162). Outfits has a 4-value `dress_code`; encode as `enum` in the schema. Keep the existing `usage`/`estimated_cost` block (l.231-238 / l.281-285 / l.354-359 / l.392-398) unchanged.

---

### `requireAuth` Bearer middleware in `api/server.js` (middleware) — OPS-05 D-08/D-10

**Analog:** the PB-auth + WAF-UA pattern proven in `deploy/backup/cron-backup.sh` l.53-67 (curl to PB with explicit headers), adapted to an Express middleware. RESEARCH Pattern 2 gives the target shape.

**Pattern to implement** (validate the user's existing PB JWT, do NOT mint a new secret):
```javascript
async function requireAuth(req, res, next) {
  const auth = req.get('authorization') || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null
  if (!token) return res.status(401).json({ error: 'unauthorized' })
  try {
    const r = await fetch(`${PB_URL}/api/collections/users/auth-refresh`, {
      method: 'POST',
      headers: { 'Authorization': token, 'User-Agent': 'prompt-factory-api/1.0' }, // UA: avoid Cloudflare WAF 403
    })
    if (!r.ok) return res.status(401).json({ error: 'unauthorized' })
    next()
  } catch {
    return res.status(401).json({ error: 'unauthorized' })
  }
}
```

**Wiring:** apply to the 3 IA endpoints + `/api/generate-speeches`, NOT to `/api/health` (l.407) or the static SPA routes (l.412-417). `PB_URL` constant: the CSP block (l.24) and cron-backup (l.36) both hardcode `https://pb.institutosintonia.com.br` — reuse via env or a top-of-file const.

**Critical gotchas:**
- **WAF UA (memory `prod_pb_api_cloudflare_ua`):** PB behind Cloudflare 403s default lib UAs. ALWAYS set `User-Agent` on server-side PB calls (matches cron-backup which uses curl, whose UA passes).
- **PB `auth-refresh` shape (A3, RESEARCH l.392):** confirm POST vs the SDK method and `Authorization: <token>` (no `Bearer ` prefix — PB takes the raw token, see cron-backup l.65 `-H "Authorization: ${TOKEN}"`). Fallback: authenticated `getOne` on the user record.

---

### Frontend fetch call-sites (component) — OPS-05 Pitfall 1 (Phase 21 coordination)

**Analog:** the existing fetch shape in `PromptGenerator.jsx` l.125-129; the token source is `pb.authStore.token` from `src/lib/pb.js` (default export, l.35).

**Current shape (5 sites, NONE send Authorization):**
```javascript
// PromptGenerator.jsx l.125-129 (captions) — also BulkGenerator l.225 (speeches) + l.521 (captions),
// Scenarios.jsx l.92-94, Outfits.jsx l.87-89, Speeches.jsx l.63-65
const res = await fetch(`${API_URL}/api/generate-captions`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ ... }),
})
```

**Edit to apply to ALL 5 sites** (add Bearer using the shared client; `pb` import already present in some pages — verify each):
```javascript
import pb from '../lib/pb'   // BulkGenerator already imports storage from ../lib; add pb where missing
...
headers: {
  'Content-Type': 'application/json',
  'Authorization': 'Bearer ' + pb.authStore.token,
},
```

**Deploy ordering (Pitfall 1, RESEARCH l.292-296):** the caption path is LIVE from Phase 21 and currently sends no auth. Ship frontend (with Bearer headers) **before or together with** the backend middleware, never the middleware alone — otherwise every live legenda generation 401s. `pb.js` already has a 401 interceptor that redirects to login (l.27-34), so a missed header would bounce users to login.

---

### `deploy/backup/offsite-rsync.sh` (NEW script, host) — OPS-03 D-01/D-02/D-03

**Analog:** `deploy/backup/cron-backup.sh` — copy its entire scaffolding: `set -euo pipefail` (l.34), the `PB_URL`/`PB_EMAIL`/`PB_PASSWORD_FILE` block (l.36-39), the password-file guard (l.47-50), the auth curl (l.53-56), and the timestamped `tee -a` logging convention (l.48, l.70, l.82).

**Auth pattern to reuse** (cron-backup l.53-56 — superuser auth, token kept in shell var, never echoed):
```bash
TOKEN=$(curl -sf -X POST "${PB_URL}/api/collections/_superusers/auth-with-password" \
  -H 'Content-Type: application/json' \
  -d "{\"identity\":\"${PB_EMAIL}\",\"password\":\"$(cat "${PB_PASSWORD_FILE}")\"}" \
  | grep -oE '"token":"[^"]+"' | head -1 | cut -d'"' -f4)
```

**NEW steps not in the analog** (cron-backup explicitly defers these — see its l.18-28 NOTE and l.88-90):
1. Get a file token, then download the zip (A2 — confirm exact 0.38 form: file-token vs direct Authorization). RESEARCH l.359-363 skeleton:
   ```bash
   FILETOKEN=$(curl -sf -X POST "$PB_URL/api/files/token" -H "Authorization: $TOKEN" \
     | grep -oE '"token":"[^"]+"' | cut -d'"' -f4)
   curl -sf "$PB_URL/api/backups/$KEY?token=$FILETOKEN" -o "/tmp/$KEY"
   ```
2. `rsync -a --partial "/tmp/$KEY" "<artur-host>:<dest>/daily/"` — **host/path BLOCKED on Alex confirmation** (`artur` offline 60d; `artur-1` 100.117.92.47 active but host key not accepted; SSH key druska→artur does NOT exist — A1/A4, RESEARCH l.298-302, l.328-337).
3. Retention 7 daily + 4 weekly rotation (Claude's discretion, D-03). The analog only sketches `find "$LOG_DIR" -name "pb_daily_*.zip" -mtime +7 -delete` (l.90) as a TODO.

**Anti-patterns (from RUNBOOK, cited in RESEARCH l.256-262):** never snapshot live `data.db` (D-01); never fire two PB backups in the same minute (PB serializes → 400); the off-site timer must run AFTER cron-backup's 03:30 (use 04:00, RESEARCH l.241).

---

### `pf-backup-offsite.service` / `.timer` (NEW systemd) — OPS-03 D-02/D-04

**Analog:** NONE in repo (existing backup uses crontab, see cron-backup.sh header l.11). Use RESEARCH Pattern 3 (l.233-254) verbatim as the template:
```ini
# pf-backup-offsite.timer
[Timer]
OnCalendar=*-*-* 04:00:00
Persistent=true        # covers missed runs (D-04)
[Install]
WantedBy=timers.target
```
```ini
# pf-backup-offsite.service
[Service]
Type=oneshot
ExecStart=/path/to/deploy/backup/offsite-rsync.sh
```
**D-04 verification:** `systemctl status pf-backup-offsite.timer` (last/next run) + `journalctl -u pf-backup-offsite` (result).

---

### `deploy/refresh/refresh-style-guide.js` (NEW cron script) — REF-01 D-12

**Analog:** `deploy/migration/distill-style-guide.js` — reuse ~90% directly. This script already does PB auth, fetches `competitor_refs`, distills via gpt-4o-mini, validates required keys, writes the JSON with `generated_at`, and has WR-02 cost caps.

**Reuse blocks (by responsibility):**
- env/`.env` load + PB client + `pb.autoCancellation(false)` — l.16-42 (the `autoCancellation(false)` at l.42 is critical for the `getFullList` loop).
- **Server-to-server auth (D-09 — NO user JWT):** l.46-50 env guard + l.102-105 `pb.collection('users').authWithPassword(PB_EMAIL, PB_PASSWORD)`. NOTE: the catalog crons (`deploy/pocketbase/catalog-generation/*.js` l.52/56/59) use `_superusers` auth instead — pick per the API rule needs; either is a server-side credential, not a user JWT.
- fetch refs: l.114 `getFullList({ requestKey: null })`.
- WR-02 cost caps: `capRefs` + total-char budget + `MAX_PROMPT_TOKENS` guard — l.31-39, l.140-213.
- OpenAI call with `response_format: { type: 'json_object' }`, `temperature: 0.3` — l.215-227.
- required-keys validation — l.240-244.
- **`generated_at` timestamp + write** — l.247-260:
  ```javascript
  const styleGuide = { generated_at: new Date().toISOString().split('T')[0], source: `... (${allRefs.length} refs)`, ...parsed, _usage: {...} }
  writeFileSync(OUTPUT_PATH, JSON.stringify(styleGuide, null, 2))
  ```

**REQUIRED CHANGES for cron-friendliness (vs the one-shot original):**
1. **Logging (D-12):** print/append the `generated_at` + ref count to a log file each run (the original only `console.log`s — wrap to a log path like cron-backup does with `tee -a`).
2. **Output propagation (A5, CRITICAL — RESEARCH l.286-288, Pitfall 5 l.315-318):** `distill-style-guide.js` writes to `prompt-factory/src/lib/competitor-style-guide.json` (l.64-65) BUT `server.js` loads the guide ONCE at boot from inside the prod image (l.64-71). A cron that only rewrites the repo file does NOT affect the running container. **The plan must choose a propagation mechanism:** (a) cron commits+pushes JSON → Coolify rebuild (needs Alex approval per CLAUDE.md + watch stale-asset swap), (b) write to the volume/path the container reads + restart, or (c) make `server.js` read the guide per-request. Document the decision.
3. **OPENAI_API_KEY server-side (RESEARCH l.332):** provide via local `.env` like the original (l.23) — do not commit.

---

### `refresh-style-guide` schedule (NEW cron/timer) — REF-01 D-12

**Analog:** the crontab install line documented in `cron-backup.sh` header (l.11). D-12 only requires "cron" + weekly cadence; RESEARCH (l.94) suggests reusing systemd timer for consistent observability. Either crontab or a `.timer` (mirror Pattern 3 with `OnCalendar=weekly`).

---

## Shared Patterns

### Cloudflare WAF User-Agent (server-side PB calls)
**Source:** memory `prod_pb_api_cloudflare_ua`; cron-backup.sh uses curl (passes).
**Apply to:** `requireAuth` middleware fetch, `refresh-style-guide.js` (if its fetch ever 403s), `offsite-rsync.sh` download. Always send an explicit `User-Agent` header on any server-to-server call to `pb.institutosintonia.com.br`. RESEARCH Pitfall 3 (l.304-308).

### PB superuser auth from a host script
**Source:** `cron-backup.sh` l.53-56 (curl `_superusers/auth-with-password`) and `distill-style-guide.js` l.102-105 (SDK `authWithPassword`).
**Apply to:** `offsite-rsync.sh` (curl form), `refresh-style-guide.js` (SDK form). Read the password from `~/.secrets/pb-promptfactory-superuser` (chmod 600), never echo the token, never commit credentials.

### Structured Outputs over regex parsing
**Source:** `api/server.js` `/api/generate-speeches` (l.148-185).
**Apply to:** all 3 migrated endpoints. Object root only (strict rejects top-level arrays); guard on `refusal`/`finish_reason !== 'stop'`; keep `usage`/`estimated_cost` blocks.

### Cost/token caps for OpenAI batch jobs (WR-02)
**Source:** `distill-style-guide.js` l.31-39, l.140-213.
**Apply to:** `refresh-style-guide.js` (inherits it). Keeps competitor_refs growth from blowing the context window / cost.

### Timestamped append-only run log (`tee -a`)
**Source:** `cron-backup.sh` (PASS/FAIL/VERIFIED lines, l.48/70/82).
**Apply to:** `offsite-rsync.sh`, `refresh-style-guide.js` logging.

### Approval gate before external infra changes
**Source:** CLAUDE.md (prompt-factory-db) + RESEARCH l.343-345.
**Apply to:** RT-02 (any Cloudflare compression/HTTP3/grey-cloud change) and any Coolify redeploy. Requires explicit Alex approval BEFORE acting.

## No Analog Found

| File / Task | Role | Data Flow | Reason — planner should use RESEARCH instead |
|------|------|-----------|--------|
| RT-02 Cloudflare fix (compression rule / `disableChunkedEncoding` / HTTP/3 off / grey-cloud) | infra config | streaming (SSE) | **No code change** — the app side (`src/lib/realtime.js`, `ProductionQueue.jsx`) is already correct (Phase 6/18). Fix is dashboard/cloudflared config only; follow D-05 sequence, stop at first fix, Alex-approval-gated. RESEARCH l.135-139, l.369-373. Verify via `realtime.js` SSE consumer (read: `src/lib/realtime.js` l.39-77). |
| `pf-backup-offsite.{service,timer}` | systemd config | event-driven | No systemd unit exists in repo (backup uses crontab). Use RESEARCH Pattern 3 template. |
| OPS-06 move `.planning/` (spike) | tooling | — | Filesystem move + GSD tooling reconfig; no runtime analog. D-13: spike first, defer to v4 if friction high. `prompt-factory` has a GitHub remote; `prompt-factory-db` has none. RESEARCH l.70. |

## Metadata

**Analog search scope:**
- `/home/alex/projects/prompt-factory/api/` (server.js — read in full, 422 lines)
- `/home/alex/projects/prompt-factory/src/pages/` (5 fetch call-sites), `src/lib/pb.js`, `src/lib/realtime.js`
- `/home/alex/projects/prompt-factory-db/deploy/backup/` (cron-backup.sh, RUNBOOK)
- `/home/alex/projects/prompt-factory-db/deploy/migration/` (distill-style-guide.js)
- `/home/alex/projects/prompt-factory-db/deploy/pocketbase/catalog-generation/` (server-to-server auth analog)

**Files scanned:** ~10 source files read; deploy tree + page call-sites grepped.
**Pattern extraction date:** 2026-06-12

**Open dependencies blocking planning (carry into plans):**
- A1/A4: `artur` host + SSH key (OPS-03) — Alex confirmation required before the unit can be planned.
- A2: exact PB 0.38 `/api/backups/{key}` download form (file-token vs Authorization).
- A3: PB `auth-refresh` method/header for the middleware.
- A5: style-guide propagation mechanism to the prod container (REF-01).
- RT-02 + Coolify: Alex approval gate (CLAUDE.md).
