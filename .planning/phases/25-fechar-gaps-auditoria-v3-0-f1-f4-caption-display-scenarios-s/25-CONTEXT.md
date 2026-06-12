# Phase 25: Fechar gaps auditoria v3.0 (F1–F4) — Context

**Gathered:** 2026-06-12
**Status:** Ready for planning
**Source:** Synthesized from `.planning/v3.0-MILESTONE-AUDIT.md` (gsd-audit-milestone + gsd-integration-checker, findings independently re-verified against the live sibling repo)

<domain>
## Phase Boundary

Closure phase for the four findings from the v3.0 milestone audit. NOT new features — each fix
wires up a v3 capability whose producer/consumer seam was left incomplete. All code lives in the
**sibling repo** `/home/alex/projects/prompt-factory/` (React + Vite app + Express `api/server.js`),
NOT in `prompt-factory-db` (which holds `.planning/`, PB migrations, deploy scripts).

In scope: F1 (VAR-06 caption display), F2 (VAR-04 speaker writer), F3 (PROD-04 legacy status
cleanup), F4 (FIX-04 ConfirmModal in GeneratedPrompts).

Out of scope: OPS-06 (deferred v4), the missing aggregate VERIFICATION.md for phases 22/23/24
(paper-trail, handled separately), and any catalog re-tagging of `speaker` on the existing 456
scenarios (writer must EXIST; bulk backfill of speaker is optional and not required by VAR-04).
</domain>

<decisions>
## Implementation Decisions (locked — from audit findings, re-verified)

### F1 / VAR-06 — caption must be read back from PB, not parsed from final_prompt
- **Root cause:** `buildPrompt` (promptEngine.js:164–183) returns `{prompt, caption}` separately; v3
  `final_prompt` no longer embeds the legenda. Both generators save `caption` as a distinct
  `generated_prompts` field (BulkGenerator.jsx:380,495; PromptGenerator.jsx:200). But the operational
  surfaces still derive captions only via `extractCaption(p.final_prompt)` parsing legacy markers
  `**📱 LEGENDA PARA O REELS:**` / `**legenda_instagram:**` (ProductionQueue.jsx:332–351,354,419,434),
  which v3 prompts don't contain → returns null → "Copiar Legenda" button never renders (:752).
  GeneratedPrompts.jsx never references `caption` at all.
- **Decision:** ProductionQueue and GeneratedPrompts must read `generated_prompts.caption` directly.
  Keep `extractCaption(final_prompt)` ONLY as a fallback for legacy pre-v3 records that have no
  `caption` field but embed the legenda in the text. Precedence: `p.caption || extractCaption(p.final_prompt)`.
- The bulk-export path (formatPromptForExport / buildMarkdown copy-5) must also use the persisted
  `caption` with the same fallback so copied prompts carry the right legenda.

### F2 / VAR-04 — something must WRITE scenarios.speaker
- **Root cause:** Migration `1700000014_speaker_field.js` adds `scenarios.speaker (main|companion)`.
  Engine reads it (promptEngine.js:154 `scenario?.speaker === 'companion'`). NOTHING writes it:
  Scenarios.jsx form has no speaker field, `/api/generate-scenarios` schema (server.js:397–411) omits
  it, retag-scenarios.mjs backfills only scenario_type → `speakerIsCompanion` is always false →
  companion attribution is dead code.
- **Decision:** Add a `speaker` selector (main | companion) to the Scenarios.jsx create/edit modal,
  following the exact pattern already used for the `scenario_type` select added in Phase 20 (same
  form, same payload-build, same clean-payload discipline from Phase 24 FIX-03). Default `main`.
- **Decision:** `/api/generate-scenarios` SHOULD also emit `speaker` in its json_schema so AI-generated
  situational scenarios can set companion where appropriate — but the manual selector is the
  must-have; the API emission is the secondary deliverable. Keep the Structured Outputs json_schema
  valid (don't break scenario_type emission from Phase 20).
- No bulk backfill of speaker on existing scenarios is required for VAR-04 to be satisfied (a writer
  existing + one companion scenario being creatable end-to-end is the bar).

### F3 / PROD-04 — purge legacy status from the two remaining surfaces
- **Root cause:** Migration `1700000012` canonicalized the enum (generated/video_ready/posted/rejected)
  and deferred frontend cleanup. ProductionQueue is fully canonical (STATUS_FLOW :46–50). But
  PromptGenerator.jsx:231 writes `status:'used'` (legacy); GeneratedPrompts.jsx still defines legacy
  in STATUS_COLORS (:11–17), filter dropdown (:115–122), per-row "Marcar usado" (:181), and view-modal
  status `<select>` (:213–218). A `'used'` record falls through ProductionQueue's STATUS_FLOW to the
  default `generated` badge → mis-counted.
- **Decision:** Replace every legacy value (`draft`/`approved`/`used`) in PromptGenerator.jsx and
  GeneratedPrompts.jsx with the canonical enum. Map intent: "marcar usado/postado" → `posted`;
  any draft-like initial state → `generated`. Status colors, filters, and selects must list only the
  4 canonical values. Use the SAME canonical labels/colors already used by ProductionQueue for
  consistency (reuse its STATUS_FLOW / label map if practical).

### F4 / FIX-04 — ConfirmModal in GeneratedPrompts delete
- **Root cause:** GeneratedPrompts.jsx:75 uses native `confirm('Deletar este prompt?')`. Phase 24's
  `useConfirm`/`ConfirmModal` foundation (built in 24-01) was applied to Personas/Pages/Slots/Outfits
  but this screen was missed.
- **Decision:** Replace the native `confirm()` with `useConfirm`/`ConfirmModal` exactly as the Phase 24
  screens did (same hook, same modal component, same styling). No new component — reuse the foundation.

### Claude's Discretion
- Exact placement of the speaker select in the Scenarios modal; label wording (pt-BR, e.g. "Quem fala").
- Whether F1's fallback lives in a small helper (`getCaption(p)`) shared by Queue + GeneratedPrompts.
- Plan/wave decomposition. These are independent fixes across mostly disjoint files; F1 touches
  ProductionQueue+GeneratedPrompts, F3 touches PromptGenerator+GeneratedPrompts, F4 touches
  GeneratedPrompts — GeneratedPrompts.jsx is shared by F1/F3/F4, so sequence those edits to avoid
  clobber (or do them in one plan).
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Audit + state
- `.planning/v3.0-MILESTONE-AUDIT.md` — F1–F4 with file:line evidence (source of truth for this phase)
- `.planning/STATE.md` — Engine Architecture + Key Files carry-forward

### App code (sibling repo `/home/alex/projects/prompt-factory/`)
- `src/lib/promptEngine.js` — `buildPrompt` returns `{prompt,caption}` (:164–183); engine reads `scenario.speaker` (:154)
- `src/pages/ProductionQueue.jsx` — `extractCaption` (:332–351), copy-5 (`copyDayN` :469), "Copiar Legenda" (:752), canonical STATUS_FLOW (:46–50)
- `src/pages/GeneratedPrompts.jsx` — native `confirm()` (:75), legacy STATUS_COLORS (:11–17), filter (:115–122), "Marcar usado" (:181), view-modal select (:213–218); does NOT read `caption`
- `src/pages/PromptGenerator.jsx` — `handleMarkUsed` writes `status:'used'` (:231); saves `caption` (:200)
- `src/pages/Scenarios.jsx` — has `scenario_type` select (Phase 20 pattern); NO speaker field
- `api/server.js` — `/api/generate-scenarios` json_schema (:397–411); Bearer middleware `requireAuth` (:42–56)
- Phase 24 ConfirmModal foundation — `useConfirm` hook + `ConfirmModal` component (created in 24-01; reused by Personas/Pages/Slots/Outfits)

### Schema/migrations (this repo)
- `deploy/pocketbase/pb_migrations/` — `generated_prompts.caption` (mig 11), `scenarios.speaker` (mig 14), canonical status enum (mig 12)
</canonical_refs>

<specifics>
## Specific Ideas
- Caption read precedence everywhere: `p.caption || extractCaption(p.final_prompt) || ''`.
- Canonical status enum: `generated | video_ready | posted | rejected`. No `draft|approved|used`.
- Speaker enum: `main | companion`, default `main`.
- Reuse, don't rebuild: ConfirmModal/useConfirm from Phase 24; STATUS_FLOW from ProductionQueue.
- Deploy: prompt-factory app → Coolify (uuid nlcuerhphhsx5colix4qteam) via push/API; watch bundle hash after deploy (stale-asset gotcha).
</specifics>

<deferred>
## Deferred Ideas
- Bulk backfill of `scenarios.speaker` across existing 456 scenarios (optional; not required for VAR-04).
- Aggregate VERIFICATION.md for phases 22/23/24 (paper-trail; close via /gsd:verify-work separately).
- Driving the pending Phase 19/20 human UATs (do after F1/F2 land, since 20's companion test depends on F2).
</deferred>

---

*Phase: 25-fechar-gaps-auditoria-v3-0*
*Context synthesized: 2026-06-12 from v3.0-MILESTONE-AUDIT.md*
