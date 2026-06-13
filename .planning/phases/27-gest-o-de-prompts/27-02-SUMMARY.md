---
phase: 27-gest-o-de-prompts
plan: 02
subsystem: ui
tags: [react, pocketbase, ai-prompts, vite, lucide-react]

requires:
  - phase: 27-01
    provides: getSystemPrompt() cache + Express reads ai_prompts from PB

provides:
  - Page /ai-prompts listing 5 editable AI prompts with inline textarea
  - Route wiring in App.jsx for /ai-prompts
  - Nav item "Prompts IA" (adminOnly) in Layout.jsx

affects: [28-AIProviders, 29-ExportTemplates, 30-AIReviewer]

tech-stack:
  added: []
  patterns: [per-card saving/restoring state, stale-while-revalidate UI (optimistic localContents), window.confirm for destructive restore]

key-files:
  created:
    - /home/alex/projects/prompt-factory/src/pages/AIPrompts.jsx
  modified:
    - /home/alex/projects/prompt-factory/src/App.jsx
    - /home/alex/projects/prompt-factory/src/components/Layout.jsx

key-decisions:
  - "localContents initialized lazily via useEffect on data arrival — avoids overwriting user edits on refetch"
  - "window.confirm used for Restore (no useConfirm import) — per plan spec"
  - "Bot icon chosen from lucide-react (confirmed available in node_modules)"
  - "Checkpoint human-verify pending — deploy to staging and visual verification not yet done"

patterns-established:
  - "Per-card state maps { [id]: T } pattern for saving/inlineErrors/localContents"

requirements-completed: [PROMPT-01, PROMPT-02, PROMPT-04]

duration: 10min
completed: 2026-06-13
---

# Phase 27 Plan 02: AIPrompts.jsx + Route + Nav Summary

**AIPrompts.jsx page created with 5 editable ai_prompts cards (inline textarea, Salvar + Restaurar Padrão), route /ai-prompts wired in App.jsx, and nav item "Prompts IA" (adminOnly) added to Layout.jsx — pending staging deploy + visual verification**

## Performance

- **Duration:** ~10 min
- **Started:** 2026-06-13T15:30:00Z
- **Completed:** 2026-06-13T15:39:09Z
- **Tasks:** 2 of 3 (Task 3 is checkpoint:human-verify — pending)
- **Files modified:** 3

## Accomplishments

- Created `src/pages/AIPrompts.jsx` (137 lines) — lists ai_prompts records with editable inline textareas, per-card Salvar + Restaurar Padrão buttons, spinner states, inline error display
- Added `/ai-prompts` route to `App.jsx` with lazy import of AIPrompts component
- Added `Bot` icon + nav item `{ path: '/ai-prompts', label: 'Prompts IA', adminOnly: true }` to `Layout.jsx`

## Task Commits

| Task | Name | Repo | Hash | Type |
|------|------|------|------|------|
| 1 | Create AIPrompts.jsx | prompt-factory | `329fd8f` | feat |
| 2 | Wire route + nav | prompt-factory | `7bf2042` | feat |
| 3 | Checkpoint human-verify | — | pending deploy | — |

## Files Created/Modified

- `/home/alex/projects/prompt-factory/src/pages/AIPrompts.jsx` — New page: useCollection('ai_prompts'), per-card localContents/saving/inlineErrors state, handleSave + handleRestore, renders cards with textarea + buttons
- `/home/alex/projects/prompt-factory/src/App.jsx` — Added `import AIPrompts` + `<Route path="/ai-prompts" element={<AIPrompts />} />`
- `/home/alex/projects/prompt-factory/src/components/Layout.jsx` — Added `Bot` to lucide-react imports + nav item for /ai-prompts

## Decisions Made

- `localContents` is initialized via `useEffect` on `data`, only setting keys not already present — this prevents a refetch from clobbering user edits in progress
- `window.confirm` used for Restore confirmation (per plan; no useConfirm import needed)
- `Bot` icon selected (confirmed present in `node_modules/lucide-react/dist/esm/icons/bot.js`)
- Textarea `value = localContents[rec.id] ?? ''` and `placeholder = rec.default_content` — after Restore, textarea is blank but shows factory text as placeholder, exactly per plan spec

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None. The page reads live data from PB collection `ai_prompts`. The `content` and `default_content` fields were seeded in Phase 26 — no placeholder data.

## Threat Flags

- **T-27-04 (mitigated):** `adminOnly: true` on nav item + PB API rule `Update = @request.auth.role = 'admin'` (Phase 26) — a funcionário who navigates directly can view cards but any save attempt returns 403 from PB.

## Checkpoint Pending — Task 3: human-verify

**Status:** Not started — requires deploy to staging + manual verification

**Deploy trigger:** Push main branch to origin → Coolify auto-deploys to druska staging

**Verification steps (from plan):**
1. Push to main → Coolify deploys to `https://prompt-factory.institutosintonia.com.br/prompt-factory/`
2. Log in as admin — verify "Prompts IA" appears in sidebar
3. Navigate to `/ai-prompts` — verify 5 cards with prompt_label + textarea + placeholder
4. Edit "Falas (speeches)" text → Salvar → confirm success
5. Wait ~60s → generate 1 fala → confirm new text is used (check Express logs)
6. Click "Restaurar Padrão" → confirm dialog → textarea goes blank
7. Wait ~60s → generate → confirm factory text is back
8. Verify veo3_template card is editable like the others

**Resume signal:** "aprovado" or description of issues found

## Self-Check: PASSED

- [x] `/home/alex/projects/prompt-factory/src/pages/AIPrompts.jsx` exists (137 lines)
- [x] Commit `329fd8f` exists in prompt-factory repo
- [x] Commit `7bf2042` exists in prompt-factory repo
- [x] All verification checks passed (imports, references, content: '' in handleRestore)

## Post-execution fix + staging verification (orchestrator, 2026-06-13)

**Schema-field deviation (real bug, fixed):** Plans 27-01/27-02 assumed PB fields
`prompt_key`/`prompt_label`, but the Phase 26 `ai_prompts` collection actually uses
`key`/`label`. Without the fix the server-side cache Map was keyed by `undefined`
(PB edits never applied — always fell back to `*_FACTORY`) and the UI rendered blank
label/badge. Fixed `server.js` (`map.set(rec.key, …)`) and `AIPrompts.jsx`
(`rec.label`/`rec.key`) — commit `1923a4e` in prompt-factory repo.

**Staging URL:** correct host is `staging-prompt-factory.readclarito.com` (druska),
not `prompt-factory.institutosintonia.com.br` (that is prod/Contabo).

**Verified at staging (Claude-driven, admin login smoke@example.com):**
- Nav "Prompts IA" visible for admin, hidden for funcionário (test-func@…) — role gate OK
- 5 cards render with label + key badge + textarea + Salvar/Restaurar (schema fix confirmed)
- Save round-trip: edited veo3_template → persisted to PB → reloaded → restored clean
- No console errors; fresh bundle served post-deploy
- Back-end `key`-cache + TTL 60s + factory fallback verified in code

**Remaining (deferred, not blocking — Alex approved closing):** full E2E generation test
(edit speeches → wait 60s → generate → confirm new text in output) costs an OpenAI call.

---
*Phase: 27-gest-o-de-prompts*
*Completed: 2026-06-13 (checkpoint approved by Alex)*
