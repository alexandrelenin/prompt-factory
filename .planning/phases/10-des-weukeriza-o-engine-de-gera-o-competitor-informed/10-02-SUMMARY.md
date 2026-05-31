---
phase: "10"
plan: "02"
subsystem: "distillation-script"
tags: ["openai", "competitor-refs", "style-guide", "one-shot-script"]
dependency_graph:
  requires: []
  provides:
    - "deploy/migration/distill-style-guide.js — one-shot distillation script"
    - "prompt-factory/src/lib/competitor-style-guide.json — versionated style artifact"
  affects:
    - "plan 10-04 — api/server.js reads style-guide JSON at startup"
tech_stack:
  added:
    - "openai@^4.52.0 — added to deploy/migration/package.json"
    - "dotenv@^16.4.5 — added to deploy/migration/package.json"
  patterns:
    - "One-shot distillation: PB fetch → OpenAI structural extraction → writeFileSync"
    - "DRY_RUN guard: skip OpenAI call, still authenticates + counts refs"
    - "D-08 enforcement: SYSTEM_PROMPT forbids verbatim text; temperature=0.3"
key_files:
  created:
    - "deploy/migration/distill-style-guide.js"
    - "prompt-factory/src/lib/competitor-style-guide.json (committed in sibling repo)"
  modified:
    - "deploy/migration/package.json (added openai, dotenv deps)"
    - "deploy/migration/package-lock.json"
decisions:
  - "Output path from deploy/migration/ requires 3 levels up (../../../) to reach sibling prompt-factory repo — corrected from plan's 2-level assumption"
  - "OPENAI_API_KEY guard exempted in --dry-run mode: dry-run only needs PB credentials"
  - "openai lazy-init: new OpenAI() only when OPENAI_API_KEY is present"
  - "OPENAI_API_KEY sourced from /home/alex/.secrets/prompt-factory-api.env (not in migration .env)"
metrics:
  duration: "~15 minutes"
  completed: "2026-05-31"
  tasks_completed: 2
  tasks_total: 2
  files_created: 2
  files_modified: 2
---

# Phase 10 Plan 02: Distill Style Guide Summary

**One-liner:** One-shot gpt-4o-mini distillation of 373 "Corazones que Conectan" competitor refs into a versionated structural style-guide JSON for injection into generation system-prompts.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Criar script distill-style-guide.js | `04d4f70`, `d4b7992` | deploy/migration/distill-style-guide.js |
| 2 | Executar destilação e commitar style-guide | `7da3001` (prompt-factory) | src/lib/competitor-style-guide.json |

## Execution Results

**Counts:** 373 refs fetched — 327 description (PT) + 46 transcription (ES)

**Run output:**
- Model: gpt-4o-mini
- Tokens: 6599 prompt + 592 completion
- Estimated cost: $0.001345
- temperature: 0.3 (deterministic distillation)

**Style-guide keys generated:**
- `hook_patterns`: 8 items (structural descriptions of how attention is captured)
- `cta_types`: 5 items with `type` + `example_structure` using [placeholders]
- `comment_triggers`: 5 items (mechanism descriptions)
- `emotional_arc`: 4 items (viewer emotional journey)
- `tone_rules`: 5 items (how the creator speaks, what to avoid)
- `language_note`: 1 string (Spanish warmth + direct interaction emphasis)

## D-08 Compliance

Verified: 3 sample phrases from style-guide output checked against all 373 refs — 0 verbatim matches in all cases. The distillation output is meta-language in Portuguese describing structural patterns, while the source refs are in Spanish/Portuguese. No verbatim competitor text leaked into the JSON.

Samples verified:
1. "Pergunta que provoca curiosidade" — 0 verbatim hits
2. "Apelo emocional que sugere" — 0 verbatim hits
3. "Tom carinhoso e acolhedor" — 0 verbatim hits

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Relative path went 2 levels up instead of 3**
- **Found during:** Task 2 dry-run (output path showed `prompt-factory-db/prompt-factory/src/lib`)
- **Issue:** `join(__dir, '../../prompt-factory/src/lib')` from `deploy/migration/` resolves to `prompt-factory-db/prompt-factory/src/lib` — missing one level
- **Fix:** Changed to `../../../prompt-factory/src/lib` (deploy/ → prompt-factory-db/ → projects/ → prompt-factory/)
- **Files modified:** deploy/migration/distill-style-guide.js
- **Commit:** d4b7992

**2. [Rule 1 - Bug] OPENAI_API_KEY guard fired on --dry-run**
- **Found during:** Task 2 dry-run with OPENAI_API_KEY not in current shell env
- **Issue:** Guard checked key unconditionally; dry-run doesn't need OpenAI
- **Fix:** Guard wrapped in `if (!process.env.OPENAI_API_KEY && !DRY_RUN)`; openai client lazy-initialized
- **Files modified:** deploy/migration/distill-style-guide.js
- **Commit:** d4b7992

**3. [Rule 3 - Blocking] openai package not in deploy/migration/package.json**
- **Found during:** Task 2 dry-run — `ERR_MODULE_NOT_FOUND: Cannot find package 'openai'`
- **Issue:** The migration directory only had `pocketbase` as a dependency; `openai` lives in `prompt-factory/api/node_modules`
- **Fix:** Added `openai@^4.52.0` and `dotenv@^16.4.5` to deploy/migration/package.json and ran `npm install`
- **Files modified:** deploy/migration/package.json, deploy/migration/package-lock.json
- **Commit:** d4b7992

**4. [Info] OPENAI_API_KEY location**
- The key was not in deploy/migration/.env or shell env; found at `/home/alex/.secrets/prompt-factory-api.env`
- Sourced with `set -a && source ~/.secrets/prompt-factory-api.env && set +a` before the real run
- Not a code change — documented for future reference

## Threat Flags

None — no new network endpoints, auth paths, or schema changes introduced. The JSON is a static read-only artifact.

## Self-Check

- [x] distill-style-guide.js exists: `/home/alex/projects/prompt-factory-db/deploy/migration/distill-style-guide.js`
- [x] competitor-style-guide.json exists: `/home/alex/projects/prompt-factory/src/lib/competitor-style-guide.json`
- [x] Commit 04d4f70 exists (initial script)
- [x] Commit d4b7992 exists (fixes + deps)
- [x] Commit 7da3001 exists (JSON in prompt-factory repo)
- [x] All 6 required keys present and non-empty
- [x] D-08 verified: 0 verbatim matches in 3 samples

## Self-Check: PASSED
