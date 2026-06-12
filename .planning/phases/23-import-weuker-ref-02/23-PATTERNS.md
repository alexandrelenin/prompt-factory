# Phase 23: Import Weuker (REF-02) - Pattern Map

**Mapped:** 2026-06-12
**Files analyzed:** 4 deliverables (1 doc + up to 3 controlled edits/imports)
**Analogs found:** 4 / 4 (all strong — this phase has a near-identical predecessor)

> **Phase nature: analysis + controlled import, NOT code creation.**
> This phase produces ONE document (`CONTENT-DIFF.md`) plus a small, gated set of data imports
> and (only if Alex approves) one additive edit to `api/server.js`. There are essentially **no new
> source files to create.** Every artifact has a direct, recent analog from the quick `260610-jg5`
> import (the previous Weuker import), which the planner should treat as the canonical template.
> The "patterns to copy from" here are *mechanisms* (diff method, dedup/import script, deploy flow),
> not class/component skeletons.

## File Classification

| Artifact (new/modified) | Role | Data Flow | Closest Analog | Match Quality |
|-------------------------|------|-----------|----------------|---------------|
| `.planning/phases/23-import-weuker-ref-02/CONTENT-DIFF.md` | doc (deliverable) | transform/analysis | `.planning/quick/260610-jg5-.../CONTENT-DIFF.md` | exact (same doc type, same author flow) |
| Import script (ephemeral python3, **not committed**) | utility/migration | batch + CRUD | `260610-jg5-PLAN-2.md` inline python3 (`pb_request` + normalize + dedup) | exact |
| Logic import → `prompt-factory/api/server.js` (only if approved: `commentFocus` / `PATRONES VIRALES`) | controller (Express) | request-response | `260610-jg5-PLAN-1.md` Task 2 (pegaMode added to `generateBatch` / `CANONICAL_EMOTIONS`) | exact |
| Deploy/verify of approved items | config/ops | event-driven (deploy) | `260610-jg5-PLAN-2.md` (PB import) + PLAN-1 checkpoint (Coolify deploy + smoke) | exact |

**No new committed source files.** The import is performed by a throwaway python3 script (the prior phase did not commit it either — `files_modified: []` in `260610-jg5-PLAN-2.md`). Code edits, if any, are **additive** edits to one existing file.

## Pattern Assignments

### `CONTENT-DIFF.md` (doc, transform/analysis)

**Analog:** `/home/alex/projects/prompt-factory-db/.planning/quick/260610-jg5-importar-melhorias-do-weuker-4-technical/CONTENT-DIFF.md`

Copy this document's structure verbatim and extend it with the per-item decision column required by D-04 (importar / adaptar / descartar + justificativa). The analog already provides:

**Counts table** (analog lines 7–14) — header pattern to reuse, add a `Decisão` column:
```markdown
| Collection | Total PB antes | Total Weuker | Únicos Weuker | Skipped | Importados | Total PB depois |
```

**Dedup criterion section** (analog lines 16–29) — the normalization rule is the canonical one to restate:
```text
1. unicodedata.normalize('NFKD', text).encode('ascii', 'ignore').decode()
2. re.sub(r'\s+', ' ', result).strip().lower()
Dedup field: speeches=speech_text, scenarios=scenario_description, outfits=outfit_description
```

**emotion_category mapping table** (analog lines 32–48) — 33 Weuker variants → 7 canonical PB. Reuse as-is; this mapping is already solved and committed.

**Sample-items tables** (analog lines 64–94) — show first-5 unique items per collection with truncated text.

**What Phase 23 ADDS to the analog format (per D-04/D-05):**
- A **Logic** section (RESEARCH.md table A): `commentFocus`, `PATRONES VIRALES`, scenario-via-transcription, `/api/import-competitor` — each with importar/adaptar/descartar + justificativa.
- A **niche filter** column for scenarios/speeches/outfits (D-02: Solange niche vs Weuker cowboy/rancho).
- A **competitor_refs** row that resolves to **zero new** (D-03 / RESEARCH §B).

---

### Import script (utility/migration, batch + CRUD) — ephemeral python3, NOT committed

**Analog:** `/home/alex/projects/prompt-factory-db/.planning/quick/260610-jg5-importar-melhorias-do-weuker-4-technical/260610-jg5-PLAN-2.md` (inline python3, lines 112–151)

**PB request helper + superuser auth** (analog lines 112–133) — copy this exact shape, including the browser User-Agent (Cloudflare 403s default urllib UA — memory `prod_pb_api_cloudflare_ua`):
```python
import urllib.request, urllib.parse, json, re, unicodedata
PB = 'https://pb.institutosintonia.com.br'
UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/125 Safari/537.36'

def pb_request(method, path, body=None, token=None):
    url = PB + path
    data = json.dumps(body).encode() if body else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header('Content-Type', 'application/json')
    req.add_header('User-Agent', UA)          # MANDATORY — Cloudflare blocks default UA
    if token: req.add_header('Authorization', token)   # no "Bearer" prefix
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read())

auth = pb_request('POST', '/api/collections/_superusers/auth-with-password',
                  {'identity': IDENTITY, 'password': PASSWORD})
token = auth['token']
```
Credentials: memory `prod_pb_admin_credentials` (`alexandre.lenin@gmail.com` superuser). Auth endpoint `/api/collections/_superusers/auth-with-password` (PB 0.38+).

**Dedup-by-normalized-text** (analog lines 185–193, CONTENT-DIFF lines 18–29) — build a set of normalized PB texts, import only items whose normalized key is absent:
```python
def normalize_text(t):
    t = unicodedata.normalize('NFKD', t).encode('ascii', 'ignore').decode()
    return re.sub(r'\s+', ' ', t).strip().lower()
# GET paginated (perPage=200, loop pages) → set of normalized keys per collection
```

**CRUD field maps per collection** (analog PLAN-2 lines 71–78):
```text
speeches:  speech_text, speech_code(=WK{N}), language='Spanish', emotion_category(mapped),
           intensity_level, engagement_goal, target_audience='Mujeres 40+', status='active'
scenarios: scenario_name, scenario_description, environment_type, time_of_day, status='active'
outfits:   outfit_code(=WKO{N}), outfit_description, dress_code, status='active'
```

**Serial POST with rate-limit delay** (analog line 206): `for`-loop, `time.sleep(0.05)` between POSTs.

**Known gotchas already discovered (analog SUMMARY lines 50–62) — apply directly:**
- `technical_specs` and `outfits` POST require an `owner` field (HTTP 400 without it): `owner: 'p8ozl48ehimuhqh'`.
- `scenarios` POST must **omit** `owner` (field not in that collection's schema).
- Also from memory `pb_filter_and_update_gotchas`: never inject `owner` into PB **update** bodies (404); date-equality filters return 0 silently — use day ranges.

---

### Logic import → `/home/alex/projects/prompt-factory/api/server.js` (controller, request-response) — ONLY if Alex approves

**Analog:** `260610-jg5-PLAN-1.md` Task 2 (lines 172–238) — the exact precedent for adding a Weuker copywriting technique to Alex's `generateBatch`.

**Insertion points verified in the live file** (`/home/alex/projects/prompt-factory/api/server.js`):
| Anchor | Line | Role for this phase |
|--------|------|---------------------|
| `const CANONICAL_EMOTIONS = [` | 38 | extend ONLY if a new emotion is needed (pegaMode added `'pega'` here last time) |
| `const SYSTEM_PROMPT = ` | 79 | where `commentFocus` / `PATRONES VIRALES` blocks would be **appended** |
| `CALL TO ACTION EMBUTIDO (campo cta_type)` | 107–109 | **DO NOT REMOVE** — Alex's Phase-19 `cta_type` block; import must be additive |
| `async function generateBatch(...pegaMode = false)` | 118 | precedent: optional flag param + instruction-string injected into userPrompt |
| `enum: CANONICAL_EMOTIONS` / `cta_type` enum | 162, 165, 167 | strict json_schema — any new category must be added to enum or it's rejected |
| `app.post('/api/generate-speeches'`| 203 | handler destructures the new flag from `req.body` |

**Additive-instruction pattern** (from PLAN-1 Task 2, lines 189–197) — the canonical way to add a technique without regressing:
```js
// 1. optional flag param on generateBatch (default false)
// 2. const xInstruction = flag ? `\n\n<block>` : ''
// 3. inject ${xInstruction} into the userPrompt template string
// 4. destructure flag from req.body in the route handler
```

**CRITICAL anti-regression (RESEARCH Pitfall 3, lines 210–214):** Alex's `SYSTEM_PROMPT` has `cta_type` (SPK-05, Phase 19); Weuker's does NOT. Keyword grep confirms it: Alex `cta_type`=5 / `commentFocus`=0; Weuker `cta_type`=0 / `commentFocus`=5. **Append** Weuker blocks; never overwrite the prompt. Warning sign: a diff that removes `cta_type` or `CALL TO ACTION EMBUTIDO` lines.

> Per RESEARCH Anti-Patterns (line 170): logic goes in `api/server.js` (generation), **NOT** in `promptEngine.js` (which assembles the Veo3 prompt from already-generated data). Touching `promptEngine.js` risks the v2/v3 coherence from Phases 19–21.

---

### Deploy + verify of approved items (config/ops, event-driven)

**Analogs:** `260610-jg5-PLAN-2.md` (PB data deploy) + `260610-jg5-PLAN-1.md` checkpoint (lines 241–258, app deploy + smoke).

**Two distinct deploy paths — match to what was approved:**

1. **Content only (scenarios/speeches/outfits)** → PB prod via SDK/admin. **No app redeploy** (RESEARCH Runtime State, line 189). Verify in browser that imported items appear (smoke user `smoke@example.com` / `SmokeTest2026!`, memory `reference_smoke_test_user`).

2. **Logic (`server.js` edit)** → push to `origin/main` (remote **alexandrelenin**, NEVER weuker — PLAN-1 line 51), Coolify auto-deploy (app uuid `nlcuerhphhsx5colix4qteam`, memory `prompt_factory_app_deploy`). Watch container image tag = commit sha; hard-reload to dodge stale bundle (memory `coolify_swap_stale_assets`). Smoke: POST `/api/generate-speeches` and inspect output.

**Verification driven by Claude** (memory `feedback_drive_verification_yourself`): drive chrome-devtools-mcp; only ask Alex to approve filled results.

## Shared Patterns

### Diff method — server.js + userdata, NOT git
**Source:** RESEARCH §"Pattern 1" (lines 142–152) + Pitfall 1 (lines 198–202)
**Apply to:** CONTENT-DIFF.md generation
`weuker/main` remote is frozen at `75c54e7` (pre-baseline) — `git diff` returns garbage. Diff = grep feature keywords across the two `server.js` files + python3 `len()` inventory of `u-admin.json`. **Verified this session** — keyword grep result:
```
ALEX:   commentFocus=0  PATRONES=0  import-competitor=0   cta_type=5  CANONICAL_EMOTIONS=4
WEUKER: commentFocus=5  PATRONES=1  import-competitor=1   cta_type=0  CANONICAL_EMOTIONS=0
```
This confirms RESEARCH table A exactly: 3 logic candidates Alex lacks; `cta_type` is Alex-ahead (preserve).

### Weuker artifact access (read-only, via SSH)
**Source:** RESEARCH Environment (lines 253–265) + `/tmp/weuker-23/server.js` (already copied this session, 33KB)
**Apply to:** any re-collection of Weuker source
```bash
sshpass -p "$(head -1 ~/.secrets/yesbooster-server.env)" ssh root@207.180.234.253
# scp ONE file at a time (multi-file scp aborts if one path fails)
```
Re-confirm `server.js` / `u-admin.json` mtimes at execution start (RESEARCH "Valid until": Weuker may rebuild).

### Cleanup of copied operational data
**Source:** RESEARCH Anti-Patterns (line 169) + Security (line 300) + constraint "Operação Alex apenas"
**Apply to:** end of phase
`u-admin.json` and the Weuker bundle contain Weuker operational data — delete after analysis (`/tmp/weuker-23/server.js` is the only legible-source remnant). Do NOT leave them on disk; do NOT import Weuker personas (B-01 originality constraint).

### Niche filter (Solange)
**Source:** D-02 + RESEARCH Pitfall 2 (lines 204–208)
**Apply to:** every content item (scenarios/speeches/outfits)
Discard items keyed to Weuker niche (warning signs: `scenario_name` containing "rancho"/"cowboy"/"haras"; `persona_id` → Weuker persona). Adapt, don't copy raw. Expect "descartar" to be the majority decision.

## No Analog Found

None. Every Phase 23 artifact maps to the `260610-jg5` predecessor import. This is the rare case where the previous phase is a near-exact template; the planner should lean on it heavily rather than inventing structure.

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| — | — | — | All artifacts have exact analogs |

## Metadata

**Analog search scope:**
- `.planning/quick/260610-jg5-.../` (CONTENT-DIFF.md, PLAN-1, PLAN-2, both SUMMARYs) — the predecessor import
- `/home/alex/projects/prompt-factory/api/server.js` (Alex destination — line anchors + keyword grep)
- `/tmp/weuker-23/server.js` (Weuker source — keyword grep)
- `.planning/quick/20260530-modal-importar-concorrente/` (ImportCompetitorModal analog for `/api/import-competitor` candidate)
- Project memories: `prod_pb_admin_credentials`, `prod_pb_api_cloudflare_ua`, `pb_filter_and_update_gotchas`, `prompt_factory_app_deploy`, `coolify_swap_stale_assets`, `reference_smoke_test_user`, `feedback_drive_verification_yourself`

**Files scanned:** 6 planning docs + 2 server.js + memories
**Pattern extraction date:** 2026-06-12
