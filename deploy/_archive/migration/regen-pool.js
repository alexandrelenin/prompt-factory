/**
 * regen-pool.js — Three-phase pool regen: backfill archetypes, regenerate pool, retire legacy
 *
 * Phase 1 — BACKFILL archetype on 11 active personas (idempotent: skip if already set)
 * Phase 2 — REGENERATE scenarios/outfits/speeches up to FLOORS per archetype
 *            (calls deployed APP_URL endpoints, not OpenAI directly)
 * Phase 3 — INACTIVATE Weuker legacy ONLY after every collection's floor is met
 *            (RESEARCH Pitfall 4: generate-new → verify floor → THEN retire)
 *
 * Safety:
 *   - DRY_RUN=true (--dry-run): prints "WOULD ..." for all 3 phases, writes nothing, calls no API
 *   - Max 3 rounds per archetype per collection to avoid infinite loop on API failure
 *   - Phase 3 never touches speeches whose speech_code starts with 'AI' (Phase 9 — keep active)
 *   - Saves WITHOUT owner (D-02 shared catalog), WITH archetype, WITH status:'active'
 *   - pb.autoCancellation(false) + requestKey:null on every create/update (Pitfall 2)
 *
 * Usage:
 *   cd deploy/_archive/migration
 *   node regen-pool.js --dry-run    # preview all 3 phases
 *   node regen-pool.js              # real run (~5-15 min)
 */

import PocketBase from 'pocketbase'
import { writeFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { config } from 'dotenv'

// ─── Setup ────────────────────────────────────────────────────────────────────

const __dir = dirname(fileURLToPath(import.meta.url))
config({ path: join(__dir, '.env') })

const DRY_RUN = process.argv.includes('--dry-run')
// CR-02: Phase 3 is destructive (retires legacy scenarios/outfits/speeches).
// A real run requires --confirm, separate from --dry-run (safe-by-default).
const CONFIRM = process.argv.includes('--confirm')
const PB_URL = process.env.PB_URL
if (!PB_URL) {
  // Sem default de propósito: o único PB vivo é a PROD. Escolha o alvo na linha de comando.
  console.error('ERRO: defina PB_URL explicitamente (prod = https://prompt-factory-pb.readclarito.com).')
  process.exit(1)
}
const APP_URL = process.env.APP_URL ?? 'https://prompt-factory.readclarito.com'

// CR-02: count-assertion guards for Phase 3 legacy retirement. The operator
// declares how many legacy records are expected per collection; if the resolved
// set differs, the script refuses to retire (prevents over-broad deletion of
// active records that merely lack an archetype). Unset = no real retirement.
const EXPECTED_LEGACY = {
  scenarios: process.env.EXPECTED_LEGACY_SCENARIOS ? Number(process.env.EXPECTED_LEGACY_SCENARIOS) : null,
  outfits: process.env.EXPECTED_LEGACY_OUTFITS ? Number(process.env.EXPECTED_LEGACY_OUTFITS) : null,
  speeches: process.env.EXPECTED_LEGACY_SPEECHES ? Number(process.env.EXPECTED_LEGACY_SPEECHES) : null,
}

const pb = new PocketBase(PB_URL)
pb.autoCancellation(false) // CRITICAL: prevents autocancellation in sequential loops (Pitfall 2)

// ─── Constants ────────────────────────────────────────────────────────────────

/** Map of persona_code → archetype slug (source: RESEARCH.md §2 + seed-personas.mjs) */
const PERSONA_ARCHETYPES = {
  'P01': 'rancheiro',    // Mateo
  'P02': 'magnata',      // Lorenzo
  'P03': 'capitao',      // Bruno
  'P04': 'medico',       // Daniel
  'P05': 'vinhateiro',   // Thiago
  'P06': 'escritor',     // Otávio
  'P07': 'bombeiro',     // Rafael
  'P08': 'chef',         // Emilio
  'P09': 'musico',       // Andrés
  'P10': 'carpinteiro',  // Joaquín
  'P11': 'arquiteto',    // Víctor
}

/** Pool floors per collection (D-09: scenarios 8–12, outfits 4–6, speeches 20–30) */
const FLOORS = {
  scenarios: 10,   // D-09 midpoint
  outfits: 5,      // D-09 midpoint
  speeches: 25,    // D-09 midpoint
}

/** Max items per API call (avoids oversized requests / token limits) */
const BATCH_SIZE = {
  scenarios: 8,    // per PLAN.md interfaces
  outfits: 5,      // per PLAN.md interfaces
  speeches: 10,    // per PLAN.md interfaces
}

/** Max regen rounds per archetype per collection before giving up */
const MAX_ROUNDS = 3

// ─── Env guard ────────────────────────────────────────────────────────────────

if (!process.env.PB_EMAIL || !process.env.PB_PASSWORD) {
  console.error('ERROR: PB_EMAIL and PB_PASSWORD environment variables are required.')
  console.error('Usage: PB_EMAIL=alex@... PB_PASSWORD=... node regen-pool.js [--dry-run]')
  process.exit(1)
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * CR-02 item 2: count-assertion guard for destructive Phase 3 retirement.
 * Returns true if it is safe to proceed with retiring `resolved` records for
 * `collection`. Returns false (and records an error) when the operator declared
 * an expected count that does not match, or did not declare one at all for a
 * real run. Dry-run callers bypass this (they never pass through here).
 */
/**
 * CR-02 item 3: stable, collision-free code generation. Generated fallback codes
 * previously used `count + 1`, which collides across rounds/archetypes whose
 * first-3-letter prefixes match. This finds the next free numeric suffix for a
 * given prefix against a live Set of already-used codes (seeded from existing
 * records and updated as we create). `usedCodes` is mutated to reserve the code.
 */
function nextFreeCode(prefix, usedCodes) {
  let n = 1
  let code = `${prefix}${n}`
  while (usedCodes.has(code)) {
    n++
    code = `${prefix}${n}`
  }
  usedCodes.add(code)
  return code
}

function assertExpectedLegacy(collection, resolved, stats) {
  const expected = EXPECTED_LEGACY[collection]
  if (expected === null) {
    const msg = `Phase 3: refusing to retire ${collection} — EXPECTED_LEGACY_${collection.toUpperCase()} not set (count-assertion guard).`
    console.error(`  [SKIP] ${msg}`)
    stats.errors.push(msg)
    return false
  }
  if (resolved !== expected) {
    const msg = `Phase 3: refusing to retire ${collection} — expected ${expected}, resolved ${resolved} (count mismatch).`
    console.error(`  [SKIP] ${msg}`)
    stats.errors.push(msg)
    return false
  }
  return true
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  const runAt = new Date().toISOString()
  console.log(DRY_RUN ? 'DRY RUN — no writes will be performed' : 'REAL RUN — writing to PocketBase and calling APP endpoints')
  console.log(`PB URL:  ${PB_URL}`)
  console.log(`APP URL: ${APP_URL}`)
  console.log()

  // ── Auth ──────────────────────────────────────────────────────────────────
  try {
    await pb.collection('users').authWithPassword(
      process.env.PB_EMAIL,
      process.env.PB_PASSWORD
    )
    console.log(`Authenticated as ${process.env.PB_EMAIL}`)
  } catch (err) {
    console.error('ERROR: Authentication failed:', err.message)
    process.exit(1)
  }
  console.log()

  // ── Audit log structure ───────────────────────────────────────────────────
  const stats = {
    ran_at: runAt,
    dry_run: DRY_RUN,
    pb_url: PB_URL,
    app_url: APP_URL,
    completed_at: null,
    personas_backfilled: 0,
    personas_skipped: 0,
    scenarios_generated: 0,
    outfits_generated: 0,
    speeches_generated: 0,
    scenarios_retired: 0,
    outfits_retired: 0,
    speeches_retired: 0,
    floor_failures: [],  // archetypes that didn't reach floor (blocking Phase 3 retirement)
    errors: [],
    estimated_cost_usd: 0,
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PHASE 1 — BACKFILL archetype on 11 active personas (idempotent)
  // ═══════════════════════════════════════════════════════════════════════════

  console.log('════════════════════════════════════════════════════════════')
  console.log('PHASE 1 — Backfill archetype on personas')
  console.log('════════════════════════════════════════════════════════════')

  for (const [personaCode, archetype] of Object.entries(PERSONA_ARCHETYPES)) {
    let persona
    try {
      persona = await pb.collection('personas').getFirstListItem(
        // WR-01: parameterized filter to avoid injection on interpolated values
        pb.filter('persona_code = {:code} && status = "active"', { code: personaCode }),
        { requestKey: null }
      )
    } catch (err) {
      if (err?.status === 404) {
        console.log(`  [WARN] Persona ${personaCode} not found or inactive — skipping`)
        stats.errors.push(`Phase 1: persona ${personaCode} not found`)
        continue
      }
      throw err
    }

    // Idempotency: skip if already set correctly
    if (persona.archetype === archetype) {
      console.log(`  [skip] ${personaCode} (${persona.persona_name}): archetype already = '${archetype}'`)
      stats.personas_skipped++
      continue
    }

    if (DRY_RUN) {
      console.log(`  [DRY RUN] WOULD update ${personaCode} (${persona.persona_name}): archetype '' → '${archetype}'`)
      stats.personas_backfilled++
    } else {
      try {
        await pb.collection('personas').update(
          persona.id,
          { archetype },
          { requestKey: null }
        )
        console.log(`  [updated] ${personaCode} (${persona.persona_name}): archetype → '${archetype}'`)
        stats.personas_backfilled++
      } catch (err) {
        const msg = `Phase 1: update ${personaCode} failed: ${err.message}`
        console.error(`  [ERROR] ${msg}`)
        stats.errors.push(msg)
      }
    }
  }

  console.log()
  console.log(`Phase 1 done. Backfilled: ${stats.personas_backfilled}, Skipped: ${stats.personas_skipped}`)
  console.log()

  // ═══════════════════════════════════════════════════════════════════════════
  // PHASE 2 — REGENERATE pool per archetype up to FLOORS
  // Order: scenarios → outfits → speeches (complete all collections for each archetype)
  // ═══════════════════════════════════════════════════════════════════════════

  console.log('════════════════════════════════════════════════════════════')
  console.log('PHASE 2 — Regenerate pool per archetype')
  console.log('════════════════════════════════════════════════════════════')
  console.log(`Floors: scenarios=${FLOORS.scenarios}, outfits=${FLOORS.outfits}, speeches=${FLOORS.speeches}`)
  console.log(`Batch sizes: scenarios=${BATCH_SIZE.scenarios}, outfits=${BATCH_SIZE.outfits}, speeches=${BATCH_SIZE.speeches}`)
  console.log()

  // Track floor status per archetype — needed for Phase 3 gating
  const floorsMet = {}  // { archetype: { scenarios: bool, outfits: bool, speeches: bool } }

  for (const [personaCode, archetype] of Object.entries(PERSONA_ARCHETYPES)) {
    console.log(`── Archetype: ${archetype} (${personaCode}) ──`)
    floorsMet[archetype] = { scenarios: false, outfits: false, speeches: false }

    // ── 2a. SCENARIOS ───────────────────────────────────────────────────────
    {
      const collection = 'scenarios'
      const floor = FLOORS[collection]
      const batchSize = BATCH_SIZE[collection]

      const existing = await pb.collection(collection).getFullList({
        // WR-01: parameterized filter to avoid injection on interpolated archetype
        filter: pb.filter('archetype = {:a} && status = "active"', { a: archetype }),
        requestKey: null,
      })
      const existingNames = existing.map(s => s.scenario_name).filter(Boolean)
      // CR-02 item 3: seed used codes from ALL existing records (active+inactive)
      // so generated fallback codes never collide with an existing unique code.
      const allScenarios = await pb.collection(collection).getFullList({ requestKey: null })
      const usedScenarioCodes = new Set(allScenarios.map(s => s.scenario_code).filter(Boolean))
      const scenarioPrefix = `${archetype.slice(0, 3).toUpperCase()}-S`
      let count = existing.length

      if (count >= floor) {
        console.log(`  [skip] scenarios: ${count}/${floor} — floor met`)
        floorsMet[archetype].scenarios = true
      } else {
        const deficit = floor - count
        if (DRY_RUN) {
          // CR-02 item 1: do NOT fake floorsMet=true. Dry-run cannot prove that
          // real generation will reach the floor (the API may fail). Report the
          // simulated target honestly; floorsMet stays false so the Phase 3
          // preview shows "WOULD retire only if floors met", not a guarantee.
          console.log(`  [DRY RUN] WOULD generate ${deficit} scenarios for '${archetype}' (have ${count}/${floor}; floor unproven until real run)`)
          stats.scenarios_generated += deficit
        } else {
          let rounds = 0
          while (count < floor && rounds < MAX_ROUNDS) {
            rounds++
            const needed = floor - count
            const quantity = Math.min(batchSize, needed)
            console.log(`  [regen] scenarios round ${rounds}: requesting ${quantity} for '${archetype}' (have ${count}/${floor})`)

            let generated = []
            try {
              const res = await fetch(`${APP_URL}/api/generate-scenarios`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ quantity, archetype, existingScenarios: existingNames }),
              })
              if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`)
              const data = await res.json()
              generated = data.scenarios ?? data.items ?? []
              if (data.usage?.estimated_cost) {
                stats.estimated_cost_usd += parseFloat(data.usage.estimated_cost)
              }
            } catch (err) {
              const msg = `Phase 2: scenarios ${archetype} round ${rounds}: ${err.message}`
              console.error(`  [ERROR] ${msg}`)
              stats.errors.push(msg)
              break
            }

            for (const s of generated) {
              // CR-02 item 3: prefer the model code if it's free; otherwise (or
              // on collision) allocate a guaranteed-unique fallback code.
              let scenarioCode = s.scenario_code
              if (!scenarioCode || usedScenarioCodes.has(scenarioCode)) {
                if (scenarioCode && usedScenarioCodes.has(scenarioCode)) {
                  console.log(`    [dedup] scenario_code '${scenarioCode}' already used — allocating new code`)
                }
                scenarioCode = nextFreeCode(scenarioPrefix, usedScenarioCodes)
              } else {
                usedScenarioCodes.add(scenarioCode)
              }
              const payload = {
                scenario_code: scenarioCode,
                scenario_name: s.scenario_name,
                scenario_description: s.scenario_description,
                environment_type: s.environment_type || 'outdoor',
                time_of_day: s.time_of_day || 'day',
                visual_mood: s.visual_mood || '',
                archetype,
                status: 'active',
                // NO owner — shared catalog (D-02)
                // NO persona_id — shared catalog (D-02)
              }
              try {
                await pb.collection(collection).create(payload, { requestKey: null })
                stats.scenarios_generated++
                count++
                existingNames.push(s.scenario_name)
                console.log(`    [created] scenario '${s.scenario_name}'`)
              } catch (err) {
                const msg = `Phase 2: create scenario '${s.scenario_name}': ${err.message}`
                console.error(`    [ERROR] ${msg}`)
                stats.errors.push(msg)
              }
            }
          }

          if (count >= floor) {
            floorsMet[archetype].scenarios = true
            console.log(`  [ok] scenarios floor met: ${count}/${floor}`)
          } else {
            console.log(`  [WARN] scenarios floor NOT met after ${MAX_ROUNDS} rounds: ${count}/${floor}`)
            stats.floor_failures.push(`${archetype}/scenarios: ${count}/${floor}`)
          }
        }
      }
    }

    // ── 2b. OUTFITS ─────────────────────────────────────────────────────────
    {
      const collection = 'outfits'
      const floor = FLOORS[collection]
      const batchSize = BATCH_SIZE[collection]

      const existing = await pb.collection(collection).getFullList({
        // WR-01: parameterized filter to avoid injection on interpolated archetype
        filter: pb.filter('archetype = {:a} && status = "active"', { a: archetype }),
        requestKey: null,
      })
      const existingDescriptions = existing.map(o => o.outfit_description).filter(Boolean)
      // CR-02 item 3: seed used outfit codes from ALL existing records.
      const allOutfits = await pb.collection(collection).getFullList({ requestKey: null })
      const usedOutfitCodes = new Set(allOutfits.map(o => o.outfit_code).filter(Boolean))
      const outfitPrefix = `${archetype.slice(0, 3).toUpperCase()}-O`
      let count = existing.length

      if (count >= floor) {
        console.log(`  [skip] outfits: ${count}/${floor} — floor met`)
        floorsMet[archetype].outfits = true
      } else {
        const deficit = floor - count
        if (DRY_RUN) {
          // CR-02 item 1: do NOT fake floorsMet=true (floor unproven in dry-run).
          console.log(`  [DRY RUN] WOULD generate ${deficit} outfits for '${archetype}' (have ${count}/${floor}; floor unproven until real run)`)
          stats.outfits_generated += deficit
        } else {
          let rounds = 0
          while (count < floor && rounds < MAX_ROUNDS) {
            rounds++
            const needed = floor - count
            const quantity = Math.min(batchSize, needed)
            console.log(`  [regen] outfits round ${rounds}: requesting ${quantity} for '${archetype}' (have ${count}/${floor})`)

            let generated = []
            try {
              const res = await fetch(`${APP_URL}/api/generate-outfits`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ quantity, archetype, existingOutfits: existingDescriptions }),
              })
              if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`)
              const data = await res.json()
              generated = data.items ?? []
              if (data.usage?.estimated_cost) {
                stats.estimated_cost_usd += parseFloat(data.usage.estimated_cost)
              }
            } catch (err) {
              const msg = `Phase 2: outfits ${archetype} round ${rounds}: ${err.message}`
              console.error(`  [ERROR] ${msg}`)
              stats.errors.push(msg)
              break
            }

            for (const o of generated) {
              // CR-02 item 3: collision-free outfit_code.
              let outfitCode = o.outfit_code
              if (!outfitCode || usedOutfitCodes.has(outfitCode)) {
                if (outfitCode && usedOutfitCodes.has(outfitCode)) {
                  console.log(`    [dedup] outfit_code '${outfitCode}' already used — allocating new code`)
                }
                outfitCode = nextFreeCode(outfitPrefix, usedOutfitCodes)
              } else {
                usedOutfitCodes.add(outfitCode)
              }
              const payload = {
                outfit_code: outfitCode,
                outfit_description: o.outfit_description,
                color_palette: o.color_palette || '',
                style: o.style || '',
                archetype,
                status: 'active',
                // NO owner — shared catalog (D-02)
                // NO persona_id — shared catalog (D-02)
              }
              try {
                await pb.collection(collection).create(payload, { requestKey: null })
                stats.outfits_generated++
                count++
                existingDescriptions.push(o.outfit_description)
                console.log(`    [created] outfit '${payload.outfit_code}'`)
              } catch (err) {
                const msg = `Phase 2: create outfit: ${err.message}`
                console.error(`    [ERROR] ${msg}`)
                stats.errors.push(msg)
              }
            }
          }

          if (count >= floor) {
            floorsMet[archetype].outfits = true
            console.log(`  [ok] outfits floor met: ${count}/${floor}`)
          } else {
            console.log(`  [WARN] outfits floor NOT met after ${MAX_ROUNDS} rounds: ${count}/${floor}`)
            stats.floor_failures.push(`${archetype}/outfits: ${count}/${floor}`)
          }
        }
      }
    }

    // ── 2c. SPEECHES ────────────────────────────────────────────────────────
    {
      const collection = 'speeches'
      const floor = FLOORS[collection]
      const batchSize = BATCH_SIZE[collection]

      const existing = await pb.collection(collection).getFullList({
        // WR-01: parameterized filter to avoid injection on interpolated archetype
        filter: pb.filter('archetype = {:a} && status = "active"', { a: archetype }),
        requestKey: null,
      })
      const existingTexts = existing.map(s => s.speech_text).filter(Boolean)
      // CR-02 item 3: seed used speech codes from ALL existing records.
      const allSpeeches = await pb.collection(collection).getFullList({ requestKey: null })
      const usedSpeechCodes = new Set(allSpeeches.map(s => s.speech_code).filter(Boolean))
      const speechPrefix = `${archetype.slice(0, 3).toUpperCase()}-SP`
      let count = existing.length

      if (count >= floor) {
        console.log(`  [skip] speeches: ${count}/${floor} — floor met`)
        floorsMet[archetype].speeches = true
      } else {
        const deficit = floor - count
        if (DRY_RUN) {
          // CR-02 item 1: do NOT fake floorsMet=true (floor unproven in dry-run).
          console.log(`  [DRY RUN] WOULD generate ${deficit} speeches for '${archetype}' (have ${count}/${floor}; floor unproven until real run)`)
          stats.speeches_generated += deficit
        } else {
          let rounds = 0
          while (count < floor && rounds < MAX_ROUNDS) {
            rounds++
            const needed = floor - count
            const quantity = Math.min(batchSize, needed)
            console.log(`  [regen] speeches round ${rounds}: requesting ${quantity} for '${archetype}' (have ${count}/${floor})`)

            let generated = []
            try {
              const res = await fetch(`${APP_URL}/api/generate-speeches`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  quantity,
                  archetype,
                  existingSpeeches: existingTexts.slice(-50),  // last 50 for dedup context
                }),
              })
              if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`)
              const data = await res.json()
              // Endpoint returns { speeches: [...] } or { items: [...] }
              generated = data.speeches ?? data.items ?? []
              if (data.usage?.estimated_cost) {
                stats.estimated_cost_usd += parseFloat(data.usage.estimated_cost)
              }
            } catch (err) {
              const msg = `Phase 2: speeches ${archetype} round ${rounds}: ${err.message}`
              console.error(`  [ERROR] ${msg}`)
              stats.errors.push(msg)
              break
            }

            for (const s of generated) {
              // CR-02 item 3: collision-free speech_code. Note: a generated
              // fallback uses the archetype prefix (never starts with 'AI'), so
              // it can't accidentally trip the Phase 3 AI-protection heuristic.
              let speechCode = s.speech_code
              if (!speechCode || usedSpeechCodes.has(speechCode)) {
                if (speechCode && usedSpeechCodes.has(speechCode)) {
                  console.log(`    [dedup] speech_code '${speechCode}' already used — allocating new code`)
                }
                speechCode = nextFreeCode(speechPrefix, usedSpeechCodes)
              } else {
                usedSpeechCodes.add(speechCode)
              }
              const payload = {
                speech_code: speechCode,
                speech_text: s.speech_text,
                language: s.language || 'es',
                emotion_category: s.emotion_category || '',
                intensity_level: s.intensity_level || '',
                engagement_goal: s.engagement_goal || '',
                target_audience: s.target_audience || '',
                archetype,
                status: 'active',
                // NO owner — shared catalog (D-02)
              }
              try {
                await pb.collection(collection).create(payload, { requestKey: null })
                stats.speeches_generated++
                count++
                existingTexts.push(s.speech_text)
                console.log(`    [created] speech '${payload.speech_code}'`)
              } catch (err) {
                const msg = `Phase 2: create speech: ${err.message}`
                console.error(`    [ERROR] ${msg}`)
                stats.errors.push(msg)
              }
            }
          }

          if (count >= floor) {
            floorsMet[archetype].speeches = true
            console.log(`  [ok] speeches floor met: ${count}/${floor}`)
          } else {
            console.log(`  [WARN] speeches floor NOT met after ${MAX_ROUNDS} rounds: ${count}/${floor}`)
            stats.floor_failures.push(`${archetype}/speeches: ${count}/${floor}`)
          }
        }
      }
    }

    console.log()
  }

  console.log(`Phase 2 done. Generated: ${stats.scenarios_generated} scenarios, ${stats.outfits_generated} outfits, ${stats.speeches_generated} speeches`)
  if (stats.floor_failures.length > 0) {
    console.log(`Floor failures: ${stats.floor_failures.join(', ')}`)
  }
  console.log()

  // ═══════════════════════════════════════════════════════════════════════════
  // PHASE 3 — INACTIVATE Weuker legacy (ONLY after floors are met)
  // CRITICAL ORDER (RESEARCH Pitfall 4): Phase 3 must NOT run before floors are verified.
  // Per-collection: only retire if ALL archetypes met that collection's floor.
  //
  // WR-03 (decision): retirement updates scenarios → outfits → speeches in
  // separate per-item loops with no cross-collection transaction (PocketBase has
  // none over REST). Accepted intentionally: each retire query re-resolves the
  // legacy set + re-checks the floor gate, so an interrupted run is recovered by
  // re-running. Re-run is the documented recovery procedure. The floor gate is the
  // most destructive precondition and is evaluated first.
  // ═══════════════════════════════════════════════════════════════════════════

  console.log('════════════════════════════════════════════════════════════')
  console.log('PHASE 3 — Inactivate Weuker legacy (per-collection floor gate)')
  console.log('════════════════════════════════════════════════════════════')

  // Check floor status per collection across all archetypes.
  // WR-07 (decision): the gate is intentionally GLOBAL per collection — legacy is
  // retired only if EVERY archetype met that collection's floor. A finer
  // per-archetype gate is possible but rejected here: against a destructive
  // retirement, conservative-global is the safer default (one failed archetype
  // blocks retirement for all, rather than partially retiring legacy while some
  // archetypes are under-stocked). Paired with the honest dry-run floor reporting
  // (CR-02 item 1), the preview no longer over-promises, so the global gate is
  // accepted as-is.
  const allArchetypes = Object.values(PERSONA_ARCHETYPES)
  const collectionFloorOk = {
    scenarios: allArchetypes.every(a => floorsMet[a]?.scenarios),
    outfits: allArchetypes.every(a => floorsMet[a]?.outfits),
    speeches: allArchetypes.every(a => floorsMet[a]?.speeches),
  }

  console.log(`Floor gate status:`)
  console.log(`  scenarios: ${collectionFloorOk.scenarios ? 'ALL MET — can retire legacy' : 'NOT MET — skipping retirement'}`)
  console.log(`  outfits:   ${collectionFloorOk.outfits   ? 'ALL MET — can retire legacy' : 'NOT MET — skipping retirement'}`)
  console.log(`  speeches:  ${collectionFloorOk.speeches  ? 'ALL MET — can retire legacy' : 'NOT MET — skipping retirement'}`)
  if (DRY_RUN) {
    // CR-02 item 1: in dry-run, floorsMet is NOT faked. Any archetype needing
    // generation reports floor-not-met, so the gate honestly says retirement
    // WOULD happen only if a real run reaches every floor. The retire previews
    // below still run (showing the candidate set) but with this caveat.
    console.log('  (dry-run: floor status reflects CURRENT counts only — a real run may or may not reach floors)')
  }
  console.log()

  // CR-02 item 2: a real Phase 3 retirement is destructive and requires --confirm.
  if (!DRY_RUN && !CONFIRM) {
    console.error('ERROR: Phase 3 legacy retirement requires the --confirm flag (separate from --dry-run).')
    console.error('Review the dry-run retirement preview first, then re-run with --confirm.')
    process.exit(1)
  }

  // ── 3a. SCENARIOS legacy: no archetype, no persona_id, status=active ───────
  // CR-02 item 2: selection by empty-string filter is NOT proof of legacy
  // identity — an active scenario that merely lacks an archetype (e.g. mid-edit)
  // would be deactivated. Until a real identity predicate exists, retirement is
  // gated by --confirm + the EXPECTED_LEGACY_SCENARIOS count assertion.
  // TODO(alex): set the explicit legacy persona allowlist / origin predicate and
  // filter legacyScenarios on it instead of relying on empty archetype+persona_id.
  if (collectionFloorOk.scenarios) {
    const legacyScenarios = await pb.collection('scenarios').getFullList({
      filter: 'archetype = "" && persona_id = "" && status = "active"',
      requestKey: null,
    })
    console.log(`Legacy scenarios to retire: ${legacyScenarios.length}`)

    if (!DRY_RUN && !assertExpectedLegacy('scenarios', legacyScenarios.length, stats)) {
      // count mismatch — skip destructive write for this collection
    } else if (DRY_RUN) {
      console.log(`  [DRY RUN] WOULD inactivate ${legacyScenarios.length} legacy scenarios (no archetype, no persona_id, active)`)
      stats.scenarios_retired = legacyScenarios.length
    } else {
      for (const s of legacyScenarios) {
        try {
          await pb.collection('scenarios').update(s.id, { status: 'inactive' }, { requestKey: null })
          stats.scenarios_retired++
        } catch (err) {
          const msg = `Phase 3: retire scenario ${s.id}: ${err.message}`
          console.error(`  [ERROR] ${msg}`)
          stats.errors.push(msg)
        }
      }
      console.log(`  [done] Retired ${stats.scenarios_retired} legacy scenarios`)
    }
  } else {
    console.log(`  [SKIP] scenarios: floor not met for all archetypes — legacy NOT retired (Pitfall 4 guard)`)
  }
  console.log()

  // ── 3b. OUTFITS legacy: no archetype, status=active ─────────────────────
  // CR-02 item 2: empty-archetype is not proof of legacy identity — gated by
  // --confirm + EXPECTED_LEGACY_OUTFITS count assertion.
  // TODO(alex): replace empty-archetype selection with an explicit origin/allowlist predicate.
  if (collectionFloorOk.outfits) {
    const legacyOutfits = await pb.collection('outfits').getFullList({
      filter: 'archetype = "" && status = "active"',
      requestKey: null,
    })
    console.log(`Legacy outfits to retire: ${legacyOutfits.length}`)

    if (!DRY_RUN && !assertExpectedLegacy('outfits', legacyOutfits.length, stats)) {
      // count mismatch — skip destructive write for this collection
    } else if (DRY_RUN) {
      console.log(`  [DRY RUN] WOULD inactivate ${legacyOutfits.length} legacy outfits (no archetype, active)`)
      stats.outfits_retired = legacyOutfits.length
    } else {
      for (const o of legacyOutfits) {
        try {
          await pb.collection('outfits').update(o.id, { status: 'inactive' }, { requestKey: null })
          stats.outfits_retired++
        } catch (err) {
          const msg = `Phase 3: retire outfit ${o.id}: ${err.message}`
          console.error(`  [ERROR] ${msg}`)
          stats.errors.push(msg)
        }
      }
      console.log(`  [done] Retired ${stats.outfits_retired} legacy outfits`)
    }
  } else {
    console.log(`  [SKIP] outfits: floor not met for all archetypes — legacy NOT retired (Pitfall 4 guard)`)
  }
  console.log()

  // ── 3c. SPEECHES legacy: no archetype, status=active, speech_code NOT 'AI*'
  //   Most restrictive query: active + empty archetype + speech_code doesn't start with 'AI'
  //   Phase 9 speeches (AI593–597, AI700–701) must STAY active — never touch them.
  if (collectionFloorOk.speeches) {
    // Fetch all active speeches with no archetype
    const candidateSpeeches = await pb.collection('speeches').getFullList({
      filter: 'archetype = "" && status = "active"',
      requestKey: null,
    })
    // Client-side filter: exclude any with speech_code starting with 'AI' (Phase 9 protection)
    const legacySpeeches = candidateSpeeches.filter(s => {
      if (!s.speech_code) return true   // null code = legacy Weuker, safe to retire
      return !s.speech_code.startsWith('AI')  // keep AI* codes active
    })
    const aiProtected = candidateSpeeches.length - legacySpeeches.length

    console.log(`Candidate speeches (no archetype, active): ${candidateSpeeches.length}`)
    console.log(`  AI-protected (speech_code starts with 'AI'): ${aiProtected} — KEEPING active`)
    console.log(`  Legacy to retire: ${legacySpeeches.length}`)

    // CR-02 item 2: gated by --confirm + EXPECTED_LEGACY_SPEECHES count assertion.
    // TODO(alex): replace empty-archetype + AI-prefix heuristic with an explicit origin predicate.
    if (!DRY_RUN && !assertExpectedLegacy('speeches', legacySpeeches.length, stats)) {
      // count mismatch — skip destructive write for this collection
    } else if (DRY_RUN) {
      console.log(`  [DRY RUN] WOULD inactivate ${legacySpeeches.length} legacy speeches (AI-protected: ${aiProtected} kept active)`)
      stats.speeches_retired = legacySpeeches.length
    } else {
      for (const s of legacySpeeches) {
        try {
          await pb.collection('speeches').update(s.id, { status: 'inactive' }, { requestKey: null })
          stats.speeches_retired++
        } catch (err) {
          const msg = `Phase 3: retire speech ${s.id}: ${err.message}`
          console.error(`  [ERROR] ${msg}`)
          stats.errors.push(msg)
        }
      }
      console.log(`  [done] Retired ${stats.speeches_retired} legacy speeches (${aiProtected} AI speeches preserved)`)
    }
  } else {
    console.log(`  [SKIP] speeches: floor not met for all archetypes — legacy NOT retired (Pitfall 4 guard)`)
  }
  console.log()

  // ═══════════════════════════════════════════════════════════════════════════
  // Summary + Audit log
  // ═══════════════════════════════════════════════════════════════════════════

  console.log('════════════════════════════════════════════════════════════')
  console.log('SUMMARY')
  console.log('════════════════════════════════════════════════════════════')
  console.log(`Phase 1 — Personas backfilled: ${stats.personas_backfilled}, skipped: ${stats.personas_skipped}`)
  console.log(`Phase 2 — Generated: ${stats.scenarios_generated} scenarios, ${stats.outfits_generated} outfits, ${stats.speeches_generated} speeches`)
  console.log(`Phase 3 — Retired: ${stats.scenarios_retired} scenarios, ${stats.outfits_retired} outfits, ${stats.speeches_retired} speeches`)
  if (stats.estimated_cost_usd > 0) {
    console.log(`Estimated OpenAI cost: $${stats.estimated_cost_usd.toFixed(6)}`)
  }
  if (stats.errors.length > 0) {
    console.log(`Errors (${stats.errors.length}):`)
    for (const e of stats.errors) console.error(`  - ${e}`)
  } else {
    console.log('Errors: 0')
  }
  if (DRY_RUN) {
    console.log()
    console.log('DRY RUN complete — no writes were performed.')
  }

  stats.completed_at = new Date().toISOString()
  const logPath = join(__dir, `regen-pool-log-${Date.now()}.json`)
  writeFileSync(logPath, JSON.stringify(stats, null, 2))
  console.log(`Audit log written to: ${logPath}`)

  if (stats.errors.length > 0) {
    process.exit(1)
  }
}

main().catch((err) => {
  console.error('FATAL ERROR:', err)
  process.exit(1)
})
