---
quick_id: 260529-jiv
slug: fix-saveall-autocancel
date: 2026-05-29
status: complete
commit: a178219
repo: prompt-factory (sibling)
---

# Quick Task 260529-jiv Summary

**Fixed a PocketBase SDK auto-cancellation data-loss bug: "Salvar Todos" now persists all records, not ~3.**

## What was wrong
`storage.js` mutations called `.create()/.update()/.delete()` with no `requestKey`. The PB SDK
derives a request key from method+path when none is given, so N parallel `Promise.all` writes
to the same collection shared one key and each cancelled its predecessor. Confirmed in prod:
only 3 of N generated_prompts saved for 2026-05-30. The `storage.js` Pitfall 1 docstring had
the wrong premise ("mutations not cancellable"), which is how the bug shipped.

## Fix
Passed `{ requestKey: null }` to `.create()`, `.update()`, `.delete()` in
`prompt-factory/src/lib/storage.js`, and rewrote the Pitfall 1 docstring to describe the real
behavior. Reads untouched (hooks manage their own cancellation). Did NOT globally disable
autoCancellation in pb.js. One change fixes 4 call sites: BulkGenerator saveAll (prompts),
BulkGenerator + Speeches bulk speech save, ProductionQueue bulk status update.

## Verification
- `node --input-type=module` syntax check: pass
- `npm run build` (vite, 1608 modules): pass
- Code committed `a178219` and pushed to origin/alexandrelenin → Coolify auto-deploy.
- **Pending user re-test:** generate + "Salvar Todos" for a day and confirm the full count
  persists in prod PB. The records lost on 2026-05-30 were not saved (only 3) and must be
  re-generated/re-saved.

## Notes
- Cross-repo: code change is in the sibling `prompt-factory` repo; this tracking lives in
  `prompt-factory-db`.
- Same SDK landmine as the Phase 4 migration script (which used `pb.autoCancellation(false)`
  globally because it is a standalone batch script). The app uses the surgical per-request
  `requestKey: null` instead to keep read cancellation intact.
