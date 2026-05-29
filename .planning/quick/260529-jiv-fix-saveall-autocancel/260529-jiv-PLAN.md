---
quick_id: 260529-jiv
slug: fix-saveall-autocancel
date: 2026-05-29
type: hotfix
---

# Quick Task 260529-jiv: Fix "Salvar Todos" only saving ~3 of N records

<objective>
Data-loss bug in the prompt-factory app: generating prompts for all pages and clicking
"Salvar Todos" persisted only 3 of N records. Same class of bug affects bulk speech
save and the ProductionQueue bulk status update.
</objective>

<root_cause>
PocketBase SDK auto-cancellation. `storage.js` mutations (addItem/updateItem/deleteItem)
called `.create()/.update()/.delete()` WITHOUT a `requestKey`. The SDK derives the request
key from method+path when none is given, so N parallel `Promise.all` writes to the same
collection share one key and each new request cancels its predecessor — only the last few
survive. Confirmed in prod: exactly 3 generated_prompts saved for production_date 2026-05-30.
The pre-existing `storage.js` Pitfall 1 docstring wrongly claimed mutations were "not
cancellable" — that false premise is what let the bug ship.
</root_cause>

<fix>
Pass `{ requestKey: null }` as the options arg to `.create()`, `.update()`, `.delete()` in
`/home/alex/projects/prompt-factory/src/lib/storage.js` — opts mutations out of
auto-cancellation while leaving reads (hook-managed cancellation) untouched. Rewrote the
Pitfall 1 docstring to describe the real behavior. Did NOT disable autoCancellation globally
in pb.js (keeps reads cancellable). Fixes 4 call sites at once: BulkGenerator saveAll
(prompts), BulkGenerator + Speeches bulk speech save, ProductionQueue bulk update.
</fix>

<verification>
- node --input-type=module syntax check passes
- npm run build compiles
- Post-deploy: re-save all prompts for a day and confirm full count persists in prod PB
</verification>

<deploy>
Commit in prompt-factory repo → push to origin (alexandrelenin) → Coolify auto-deploys.
</deploy>
