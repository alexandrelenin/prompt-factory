/**
 * storage.js — async PocketBase wrapper preserving the legacy public API.
 *
 * Phase 3 (DATA-01, DATA-02, DATA-03):
 *   - All five CRUD functions are async and forward to the PB SDK.
 *   - `setCollection` is REMOVED from the public API (former callers refactored
 *     to per-record add/update/delete). DATA-03.
 *   - `addItem` / `updateItem` auto-inject `owner = pb.authStore.record?.id` for
 *     collections in the OWNED set. DATA-02.
 *
 * Public API (DATA-01 — same NAMES as the legacy sync impl):
 *   getCollection(name, opts?) -> Promise<RecordModel[]>
 *   getById(name, id)          -> Promise<RecordModel>          // THROWS 404 if absent
 *   addItem(name, payload)     -> Promise<RecordModel>
 *   updateItem(name, id, patch)-> Promise<RecordModel>          // THROWS 404 if absent
 *   deleteItem(name, id)       -> Promise<boolean>
 *
 * Behavioral diff vs the legacy sync impl (callers must adapt):
 *   - getById previously returned `undefined` for missing → now THROWS
 *     ClientResponseError { status: 404 }.
 *   - updateItem previously returned `null` for missing → now THROWS 404.
 *   - getCollection previously returned `[]` on failure (try/catch swallow) →
 *     now propagates the SDK error so useCollection can render <ErrorState/>.
 *
 * Pitfall 1 (SDK auto-cancellation — the "Salvar Todos saves only 3" bug):
 *   The PB SDK auto-cancels in-flight requests that share a request key, and it
 *   derives that key from method+path when none is given. So firing N mutations
 *   at the SAME collection via `Promise.all` (e.g. saveAll) makes every create
 *   share one key and cancel its predecessor — only the last few survive.
 *   Mutations (create/update/delete) therefore pass `{ requestKey: null }`, which
 *   opts each call out of auto-cancellation so parallel writes all complete.
 *   Reads (getCollection/getById) keep the default — hooks manage their own
 *   cancellation via `requestKey` + `pb.cancelRequest()` (see useCollection.js).
 *
 * Pitfall 2 (lazy owner read):
 *   `pb.authStore.record?.id` is read INSIDE injectOwner(), per call.
 *   NEVER capture at module scope — auth state rotates (logout / login as a
 *   different user) and a captured ID would attribute writes to the wrong user.
 */
import pb from './pb'

// Collections that have an `owner` field per Phase 1 schema (SCHEMA-02..06).
// Intentional exclusions (DO NOT add):
//   - 'scenarios' is a SHARED catalog with NO owner field (SCHEMA-04 + Phase 1 D-08).
//   - 'users' IS the owner — injecting owner into a users record is meaningless.
//   - outfits and speeches: shared catalog filtered by archetype (D-02, Phase 10)
const OWNED = new Set([
  'pages',
  'personas',
  'technical_specs',
  'generated_prompts',
])

function injectOwner(name, payload) {
  if (!OWNED.has(name)) return payload
  // Lazy read — auth may rotate between calls. Never cache at module scope (Pitfall 2).
  const ownerId = pb.authStore.record?.id
  if (!ownerId) return payload // RequireAuth guarantees this is set; defensive only.
  return { ...payload, owner: ownerId }
}

export async function getCollection(name, opts = {}) {
  // `opts` is reserved for future `{filter, sort}` forwarding (D-06 escape hatch).
  // Phase 3 callers pass nothing; useCollection handles its own opts directly.
  return pb.collection(name).getFullList(opts)
}

export async function getById(name, id) {
  return pb.collection(name).getOne(id)
}

export async function addItem(name, payload) {
  // requestKey: null — opt out of SDK auto-cancellation so parallel saveAll() writes all complete (Pitfall 1).
  return pb.collection(name).create(injectOwner(name, payload), { requestKey: null })
}

export async function updateItem(name, id, patch) {
  // NEVER send owner on update: the Phase-5 update rule requires
  // `@request.body.owner:isset = false`, so any owner in the body (even the
  // same value) makes PocketBase answer 404. Caller-supplied owner is still
  // passed through so accidental reassignment fails loudly by design.
  const body = patch
  // requestKey: null — opt out of SDK auto-cancellation so parallel bulk updates all complete (Pitfall 1).
  return pb.collection(name).update(id, body, { requestKey: null })
}

export async function deleteItem(name, id) {
  // requestKey: null — opt out of SDK auto-cancellation so parallel bulk deletes all complete (Pitfall 1).
  return pb.collection(name).delete(id, { requestKey: null })
}
