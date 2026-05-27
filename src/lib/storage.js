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
 * Legacy helpers (Phase 4 will remove once migration eliminates callers):
 *   generateId(), isSeeded(), markSeeded()
 *
 * Behavioral diff vs the legacy sync impl (callers must adapt):
 *   - getById previously returned `undefined` for missing → now THROWS
 *     ClientResponseError { status: 404 }.
 *   - updateItem previously returned `null` for missing → now THROWS 404.
 *   - getCollection previously returned `[]` on failure (try/catch swallow) →
 *     now propagates the SDK error so useCollection can render <ErrorState/>.
 *
 * Pitfall 1 (SDK signal-override — see useCollection.js JSDoc):
 *   This module NEVER passes an abort-signal option to PB SDK calls. Hooks
 *   handle cancellation via `requestKey` + `pb.cancelRequest()`. Storage
 *   mutation calls (create/update/delete) are short-lived and not cancellable.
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
const OWNED = new Set([
  'pages',
  'personas',
  'outfits',
  'technical_specs',
  'speeches',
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
  return pb.collection(name).create(injectOwner(name, payload))
}

export async function updateItem(name, id, patch) {
  // For updates, only auto-inject owner if the caller did NOT supply one.
  // The Phase-5 update rule rejects owner reassignment anyway — desired failure
  // mode if a page passes `{ owner: ... }` accidentally.
  const body =
    OWNED.has(name) && !('owner' in patch) ? injectOwner(name, patch) : patch
  return pb.collection(name).update(id, body)
}

export async function deleteItem(name, id) {
  return pb.collection(name).delete(id)
}

// ─── Legacy helpers — KEPT this phase, REMOVED in Phase 4 ─────────────────────
// These remain because removing them is conditional on Phase 4 grep proving
// zero live callers. Phase 3 only ships the wrapper.

export function generateId() {
  // TODO(phase-4): remove after migration script lands. PB assigns 15-char IDs
  // server-side; client-generated IDs become incorrect once writes go through PB.
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 9)
}

export function isSeeded() {
  // TODO(phase-4): remove after migration script lands. localStorage-only flag.
  return localStorage.getItem('pf_seeded') === 'true'
}

export function markSeeded() {
  // TODO(phase-4): remove after migration script lands. localStorage-only flag.
  localStorage.setItem('pf_seeded', 'true')
}
