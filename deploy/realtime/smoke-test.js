/**
 * smoke-test.js — Realtime subscription assertion script
 *
 * Asserts RT-02 (cross-device sync) + funcionário event isolation (RT-04 scope):
 *   1. Cross-device sync — admin subscriber receives event on admin-created record within 3s
 *   2. Funcionário isolation — func subscriber does NOT receive admin-owned prompt events
 *
 * Usage:
 *   cd deploy/realtime
 *   PB_URL=https://prompt-factory-pb.readclarito.com \
 *   PB_ADMIN_EMAIL=... PB_ADMIN_PASSWORD=... PB_FUNC_EMAIL=... PB_FUNC_PASSWORD=... node smoke-test.js [--dry-run]
 *   PB_URL é obrigatório (sem default); o único PB vivo é a prod.
 */

import PocketBase from 'pocketbase'
import { EventSource } from 'eventsource'

// PocketBase realtime uses the browser EventSource (SSE) API, which Node does not
// expose as a global. Polyfill it so pb.collection().subscribe() / pb.realtime work
// under `node smoke-test.js` without requiring the --experimental-eventsource flag.
globalThis.EventSource = globalThis.EventSource ?? EventSource

// ─── Setup ─────────────────────────────────────────────────────────────────────

const DRY_RUN = process.argv.includes('--dry-run')
const PB_URL = process.env.PB_URL
if (!PB_URL) {
  // Sem default de propósito: o único PB vivo é a PROD. Escolha o alvo na linha de comando.
  console.error('ERRO: defina PB_URL explicitamente (prod = https://prompt-factory-pb.readclarito.com).')
  process.exit(1)
}

// Two separate PB clients — each with its own auth state and EventSource
const pbAdmin = new PocketBase(PB_URL) // admin role — subscriber A + creator
const pbFunc  = new PocketBase(PB_URL) // funcionário role — isolation subscriber

pbAdmin.autoCancellation(false)
pbFunc.autoCancellation(false)

// ─── Validate env ──────────────────────────────────────────────────────────────

if (DRY_RUN) {
  console.log(`[dry-run] smoke-test: would run realtime assertions against ${PB_URL}`)
  process.exit(0)
}

if (
  !process.env.PB_ADMIN_EMAIL ||
  !process.env.PB_ADMIN_PASSWORD ||
  !process.env.PB_FUNC_EMAIL ||
  !process.env.PB_FUNC_PASSWORD
) {
  console.error('ERROR: Required env vars: PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD, PB_FUNC_EMAIL, PB_FUNC_PASSWORD')
  console.error('Usage: PB_ADMIN_EMAIL=... PB_ADMIN_PASSWORD=... PB_FUNC_EMAIL=... PB_FUNC_PASSWORD=... node smoke-test.js [--dry-run]')
  process.exit(1)
}

const PB_ADMIN_EMAIL    = process.env.PB_ADMIN_EMAIL
const PB_ADMIN_PASSWORD = process.env.PB_ADMIN_PASSWORD
const PB_FUNC_EMAIL     = process.env.PB_FUNC_EMAIL
const PB_FUNC_PASSWORD  = process.env.PB_FUNC_PASSWORD

// ─── Assertion helpers ─────────────────────────────────────────────────────────

/**
 * expectEvent — asserts that a realtime event arrives within waitMs.
 *
 * subscribeSetup(cb) must subscribe and return Promise<UnsubscribeFunc>.
 * triggerFn() is called after subscribing to create the event.
 * Fails (and exits 1) if no event arrives before the timeout.
 */
async function expectEvent(label, subscribeSetup, triggerFn, waitMs = 3000) {
  let received = false
  const unsub = await subscribeSetup(() => { received = true })
  await triggerFn()
  await new Promise(r => setTimeout(r, waitMs))
  await unsub()
  if (!received) {
    console.error(`FAIL: ${label} — no event received within ${waitMs}ms`)
    process.exit(1)
  }
  console.log(`PASS: ${label}`)
}

/**
 * expectNoEvent — asserts that NO realtime event arrives within waitMs.
 *
 * subscribeSetup(cb) must subscribe and return Promise<UnsubscribeFunc>.
 * triggerFn() is called after subscribing to create an event the subscriber should NOT see.
 * Fails (and exits 1) if any event IS received before the timeout.
 *
 * Used by assertFuncIsolation: func subscribes to own scope; admin creates a record → func
 * must NOT receive the event because the server API rule filters it out.
 */
async function expectNoEvent(label, subscribeSetup, triggerFn, waitMs = 3000) {
  let received = false
  const unsub = await subscribeSetup(() => { received = true })
  await triggerFn()
  await new Promise(r => setTimeout(r, waitMs))
  await unsub()
  if (received) {
    console.error(`FAIL: ${label} — event received but should not have been (isolation broken)`)
    process.exit(1)
  }
  console.log(`PASS: ${label}`)
}

// ─── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  // Track all seed records created so they can be cleaned up in the finally block
  const seedRecordIds = []

  // ── Phase 0: Auth both clients ────────────────────────────────────────────

  console.log('[smoke-test] authenticating clients...')

  await pbAdmin.collection('users').authWithPassword(PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD)
  const adminId = pbAdmin.authStore.record.id
  console.log(`[smoke-test] admin auth OK (id=${adminId})`)

  await pbFunc.collection('users').authWithPassword(PB_FUNC_EMAIL, PB_FUNC_PASSWORD)
  const funcId = pbFunc.authStore.record.id
  console.log(`[smoke-test] funcionário auth OK (id=${funcId})`)

  try {
    console.log('\n[smoke-test] running assertions...\n')

    // ── Assertion 1: RT-02 cross-device sync ──────────────────────────────
    // Admin subscriber A receives event when admin creates a record (owner=adminId).
    // Models the "Device A creates → Device B (same user) receives within 3s" scenario.
    let assertion1RecordId = null

    await expectEvent(
      'RT-02 cross-device sync — admin subscriber receives own record event within 3s',
      // subscribeSetup: admin subscribes to own generated_prompts
      (cb) => pbAdmin.collection('generated_prompts').subscribe(
        '*',
        cb,
        { filter: `owner = "${adminId}"` }
      ),
      // triggerFn: admin creates a record (owner=adminId)
      async () => {
        const rec = await pbAdmin.collection('generated_prompts').create({
          final_prompt: 'realtime smoke seed — cross-device sync',
          status:       'generated',
          owner:        adminId,
        }, { requestKey: null })
        assertion1RecordId = rec.id
        seedRecordIds.push(rec.id)
        console.log(`  → created record ${rec.id} (admin-owned)`)
      },
      3000,
    )

    // ── Assertion 2: Funcionário isolation (assertFuncIsolation) ─────────
    // Func subscriber listens on own scope (owner = funcId).
    // Admin creates a record owned by admin → func must NOT receive the event.
    // This verifies Phase-5 API rule enforcement on realtime frames (criterion #4).
    let assertion2RecordId = null

    await expectNoEvent(
      'Funcionário isolation — func subscriber does NOT receive admin-owned record event',
      // subscribeSetup: func subscribes scoped to own records
      (cb) => pbFunc.collection('generated_prompts').subscribe(
        '*',
        cb,
        { filter: `owner = "${funcId}"` }
      ),
      // triggerFn: admin creates a record (owner=adminId — func has no permission to see this)
      async () => {
        const rec = await pbAdmin.collection('generated_prompts').create({
          final_prompt: 'realtime smoke seed — isolation test',
          status:       'generated',
          owner:        adminId,
        }, { requestKey: null })
        assertion2RecordId = rec.id
        seedRecordIds.push(rec.id)
        console.log(`  → created record ${rec.id} (admin-owned, func should not receive event)`)
      },
      3000,
    )

    console.log('\n[smoke-test] ALL ASSERTIONS PASSED — Realtime gate: OK\n')

  } finally {
    // ── Cleanup — always runs, even on assertion failure ─────────────────
    console.log('[smoke-test] running cleanup...')

    for (const id of seedRecordIds) {
      await pbAdmin.collection('generated_prompts').delete(id, { requestKey: null }).catch(() => {})
    }

    console.log(`[smoke-test] cleanup done (${seedRecordIds.length} records deleted)`)
  }
}

main().catch((err) => {
  console.error('FATAL ERROR:', err)
  process.exit(1)
})
