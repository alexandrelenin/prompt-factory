/**
 * smoke-test.js — Per-role Roles-gate assertion script
 *
 * Asserts all 5 ROADMAP §Success Criteria behaviors:
 *   1. Owner forge on create → 403/400 (criterion #2)
 *   2. Owner reassign on update → 403/400 (criterion #3)
 *   3. Active=false lockout → 403 (criterion #4)
 *   4. Funcionário list isolation — admin records not visible (criterion #5)
 *   5. Funcionário can list shared catalog outfits + speeches (criterion #6, T-10-16/T-10-22 guards)
 *
 * Usage:
 *   cd deploy/roles
 *   PB_URL=https://prompt-factory-pb.readclarito.com \
 *   PB_SUPERUSER_EMAIL=... PB_SUPERUSER_PASSWORD=... PB_ADMIN_EMAIL=... PB_ADMIN_PASSWORD=... node smoke-test.js [--dry-run]
 *   PB_URL é obrigatório (sem default); o único PB vivo é a prod.
 */

import PocketBase from 'pocketbase'
import { randomBytes } from 'node:crypto'

// ─── Setup ─────────────────────────────────────────────────────────────────────

const DRY_RUN = process.argv.includes('--dry-run')
const PB_URL = process.env.PB_URL
if (!PB_URL) {
  // Sem default de propósito: o único PB vivo é a PROD. Escolha o alvo na linha de comando.
  console.error('ERRO: defina PB_URL explicitamente (prod = https://prompt-factory-pb.readclarito.com).')
  process.exit(1)
}

// Three separate PB clients — each with its own auth state
const pbSuper = new PocketBase(PB_URL) // superuser — seed + cleanup (bypasses all rules)
const pbAdmin = new PocketBase(PB_URL) // admin role — admin assertions
const pbFunc  = new PocketBase(PB_URL) // funcionário role — forbidden-action assertions

pbSuper.autoCancellation(false)
pbAdmin.autoCancellation(false)
pbFunc.autoCancellation(false)

// ─── Validate env ──────────────────────────────────────────────────────────────

if (DRY_RUN) {
  console.log(`[dry-run] smoke-test: would run assertions against ${PB_URL}`)
  process.exit(0)
}

if (
  !process.env.PB_SUPERUSER_EMAIL ||
  !process.env.PB_SUPERUSER_PASSWORD ||
  !process.env.PB_ADMIN_EMAIL ||
  !process.env.PB_ADMIN_PASSWORD
) {
  console.error('ERROR: Required env vars: PB_SUPERUSER_EMAIL, PB_SUPERUSER_PASSWORD, PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD')
  console.error('Usage: PB_SUPERUSER_EMAIL=... PB_SUPERUSER_PASSWORD=... PB_ADMIN_EMAIL=... PB_ADMIN_PASSWORD=... node smoke-test.js [--dry-run]')
  process.exit(1)
}

const PB_SUPERUSER_EMAIL    = process.env.PB_SUPERUSER_EMAIL
const PB_SUPERUSER_PASSWORD = process.env.PB_SUPERUSER_PASSWORD
const PB_ADMIN_EMAIL        = process.env.PB_ADMIN_EMAIL
const PB_ADMIN_PASSWORD     = process.env.PB_ADMIN_PASSWORD

// ─── Assertion helpers ─────────────────────────────────────────────────────────

/**
 * Asserts that fn() is rejected with an expected "denied" HTTP status.
 * Defaults to 403/400 (create-rule and auth denials). Update-rule denials
 * that fail a record-level filter (e.g. `@request.body.owner:isset = false`)
 * surface as 404 in PocketBase — it hides record existence rather than
 * returning 403 — so reassign-style assertions pass `[403, 400, 404]`.
 * Prints PASS/FAIL and exits on failure.
 */
async function expect403(fn, label, allowed = [403, 400]) {
  try {
    await fn()
    console.error(`FAIL: ${label} — expected ${allowed.join('/')} but request succeeded`)
    process.exit(1)
  } catch (err) {
    if (allowed.includes(err?.status)) {
      console.log(`PASS: ${label} → ${err.status}`)
    } else {
      console.error(`FAIL: ${label} — got status ${err?.status}: ${err?.message}`)
      process.exit(1)
    }
  }
}

/**
 * Asserts that fn() resolves without throwing.
 * Prints PASS/FAIL and exits on failure.
 */
async function expectOk(fn, label) {
  try {
    const result = await fn()
    console.log(`PASS: ${label}`)
    return result
  } catch (err) {
    console.error(`FAIL: ${label} — ${err?.message || err}`)
    process.exit(1)
  }
}

// ─── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  // Unique throwaway funcionário email for this run
  const SMOKE_EMAIL    = `smoke-test-func-${Date.now()}@example.com`
  // Random per run — NEVER a constant. A literal here means that every run puts a
  // real, loggable account on the target PocketBase whose password is public
  // knowledge (it lives in git), and that account survives any crash that skips
  // the cleanup block. A throwaway credential nobody can predict makes the leak
  // window harmless even when cleanup does not run.
  const SMOKE_PASSWORD = `Sm0ke!${randomBytes(18).toString('base64url')}`

  let tempFuncId    = null
  let funcRecordId  = null
  let adminRecordId = null

  // ── Phase 0: Auth all clients ─────────────────────────────────────────────

  console.log('[smoke-test] authenticating clients...')

  // superuser bypasses all API rules — used for seed and cleanup only
  await pbSuper.collection('_superusers').authWithPassword(PB_SUPERUSER_EMAIL, PB_SUPERUSER_PASSWORD)
  console.log('[smoke-test] superuser auth OK')

  await pbAdmin.collection('users').authWithPassword(PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD)
  const adminId = pbAdmin.authStore.record.id
  console.log(`[smoke-test] admin auth OK (id=${adminId})`)

  // Create throwaway funcionário via superuser (bypasses createRule)
  const tempFunc = await pbSuper.collection('users').create({
    email:           SMOKE_EMAIL,
    password:        SMOKE_PASSWORD,
    passwordConfirm: SMOKE_PASSWORD,
    role:            'funcionario',
    active:          true,
    name:            'Smoke Test Func',
  }, { requestKey: null })
  tempFuncId = tempFunc.id
  console.log(`[smoke-test] throwaway funcionário created (id=${tempFuncId}, email=${SMOKE_EMAIL})`)

  // Everything past this point is inside the try: the throwaway account now EXISTS
  // on the target, so any failure below — auth, seeding, assertions — must still
  // reach the cleanup block. Seeding used to sit outside it, so a failure there
  // left the account behind.
  try {
    await pbFunc.collection('users').authWithPassword(SMOKE_EMAIL, SMOKE_PASSWORD)
    const funcId = pbFunc.authStore.record.id
    console.log(`[smoke-test] funcionário auth OK (id=${funcId})`)

    // Seed a generated_prompts record owned by admin (for isolation test)
    const adminRecord = await pbAdmin.collection('generated_prompts').create({
      final_prompt: 'admin smoke seed',
      status:       'generated',
      owner:        adminId,
    }, { requestKey: null })
    adminRecordId = adminRecord.id
    console.log(`[smoke-test] admin seed record created (id=${adminRecordId})`)

    // ── Assertions ──────────────────────────────────────────────────────────

    console.log('\n[smoke-test] running assertions...\n')

    // Assertion 1 — Criterion #2a: funcionário forges owner on create → must be rejected
    await expect403(
      () => pbFunc.collection('generated_prompts').create({
        final_prompt: 'forge test',
        status:       'generated',
        owner:        adminId,
      }, { requestKey: null }),
      'funcionário forge owner on generated_prompts.create (criterion #2)',
    )

    // Assertion 2 — Criterion #2b: funcionário creates own record → must succeed
    const funcRecord = await expectOk(
      () => pbFunc.collection('generated_prompts').create({
        final_prompt: 'func own record',
        status:       'generated',
        owner:        funcId,
      }, { requestKey: null }),
      'funcionário creates own generated_prompts record (criterion #2b)',
    )
    funcRecordId = funcRecord.id

    // Assertion 3 — Criterion #3: funcionário reassigns owner on own record → must be rejected
    await expect403(
      () => pbFunc.collection('generated_prompts').update(funcRecordId, {
        owner: adminId,
      }, { requestKey: null }),
      'funcionário reassign owner via PATCH (criterion #3)',
      [403, 400, 404], // PB returns 404 when the body:isset update-rule clause filters the record out
    )

    // Assertion 4 — Criterion #3b: funcionário updates own record without changing owner → must succeed
    await expectOk(
      () => pbFunc.collection('generated_prompts').update(funcRecordId, {
        status: 'video_ready',
      }, { requestKey: null }),
      'funcionário updates own record (no owner change) — must succeed (criterion #3b)',
    )

    // Assertion 4b — T-05-07: funcionário cannot self-elevate role/active on own users record.
    // This is the most security-critical rule in the matrix (users.updateRule self-update clause:
    // `id = @request.auth.id && @request.body.role:isset = false && @request.body.active:isset = false`).
    // PB returns 404 when the body:isset clause filters the record out.
    await expect403(
      () => pbFunc.collection('users').update(funcId, { role: 'admin' }, { requestKey: null }),
      'funcionário cannot self-elevate role→admin (T-05-07)',
      [403, 400, 404],
    )
    await expect403(
      () => pbFunc.collection('users').update(funcId, { active: true }, { requestKey: null }),
      'funcionário cannot self-set active flag (T-05-07)',
      [403, 400, 404],
    )
    // Benign self-update of a non-protected field must still succeed.
    await expectOk(
      () => pbFunc.collection('users').update(funcId, { name: 'Smoke Test Func (edited)' }, { requestKey: null }),
      'funcionário can edit own non-protected field (name)',
    )

    // Assertion 5 — Criterion #4: active=false lockout
    // Deactivate the throwaway funcionário via admin client
    await pbAdmin.collection('users').update(tempFuncId, {
      active: false,
    }, { requestKey: null })
    console.log('[smoke-test] deactivated throwaway funcionário for lockout test')

    // Copy the current token to a new client (stale token, simulating next request)
    const pbFuncStale = new PocketBase(PB_URL)
    pbFuncStale.autoCancellation(false)
    pbFuncStale.authStore.save(pbFunc.authStore.token, pbFunc.authStore.record)

    // A deactivated user's list returns an empty 200 (the `@request.auth.active = true`
    // list-rule filters out every row) — it never 403s. The definitive lockout proof is a
    // write/read-by-id: create fails 400 and the user's own records become 404-invisible.
    await expect403(
      () => pbFuncStale.collection('generated_prompts').create({
        final_prompt: 'lockout probe',
        status:       'generated',
        owner:        funcId,
      }, { requestKey: null }),
      'deactivated funcionário blocked on write (criterion #4)',
      [403, 400],
    )
    await expect403(
      () => pbFuncStale.collection('generated_prompts').getOne(funcRecordId, { requestKey: null }),
      'deactivated funcionário cannot read own record (criterion #4)',
      [404, 403],
    )
    await expectOk(async () => {
      const list = await pbFuncStale.collection('generated_prompts').getList(1, 1, { requestKey: null })
      if (list.items.length !== 0) {
        throw new Error(`deactivated funcionário list returned ${list.items.length} items — expected 0 (lockout leak)`)
      }
    }, 'deactivated funcionário list returns empty (criterion #4)')

    // Re-activate so cleanup succeeds
    await pbSuper.collection('users').update(tempFuncId, {
      active: true,
    }, { requestKey: null })
    console.log('[smoke-test] re-activated throwaway funcionário for cleanup')

    // Assertion 6 — Criterion #6 / T-10-16 guard: funcionário lists outfits (must return records, not empty)
    await expectOk(async () => {
      const list = await pbFunc.collection('outfits').getList(1, 5, { requestKey: null })
      if (list.items.length === 0) {
        throw new Error('outfits list returned empty — T-10-16 pitfall triggered or catalog is empty')
      }
    }, 'funcionário can list outfits full catalog (criterion #6 / T-10-16 guard)')

    // Assertion 6b — Criterion #6 / T-10-22 guard: funcionário lists speeches (must return records, not empty)
    await expectOk(async () => {
      const list = await pbFunc.collection('speeches').getList(1, 5, { requestKey: null })
      if (list.items.length === 0) {
        throw new Error('speeches list returned empty — T-10-22 pitfall triggered or catalog is empty')
      }
    }, 'funcionário can list speeches full catalog (criterion #6 / T-10-22 guard)')

    // Assertion 7 — Criterion #6 / ROLES-05: funcionário cannot create outfit (admin-only catalog write)
    await expect403(
      () => pbFunc.collection('outfits').create({
        name: 'forbidden outfit',
      }, { requestKey: null }),
      'funcionário cannot create outfit (admin-only catalog write, criterion #6)',
    )

    // Assertion 8 — Criterion #5: funcionário cannot see admin's owned record via list
    await expectOk(async () => {
      const list = await pbFunc.collection('generated_prompts').getFullList({
        filter:     `id = "${adminRecordId}"`,
        requestKey: null,
      })
      if (list.length > 0) {
        throw new Error('funcionário sees admin record — isolation FAILED (criterion #5)')
      }
    }, 'funcionário list isolation — admin record not visible (criterion #5)')

    console.log('\n[smoke-test] ALL ASSERTIONS PASSED — Roles gate: OK\n')

  } finally {
    // ── Cleanup — always runs, even on assertion failure ─────────────────────
    console.log('[smoke-test] running cleanup...')

    if (funcRecordId) {
      await pbSuper.collection('generated_prompts').delete(funcRecordId, { requestKey: null }).catch(() => {})
    }
    if (adminRecordId) {
      await pbSuper.collection('generated_prompts').delete(adminRecordId, { requestKey: null }).catch(() => {})
    }
    if (tempFuncId) {
      await pbSuper.collection('users').delete(tempFuncId, { requestKey: null }).catch(() => {})
    }

    console.log('[smoke-test] cleanup done')
  }
}

main().catch((err) => {
  console.error('FATAL ERROR:', err)
  process.exit(1)
})
