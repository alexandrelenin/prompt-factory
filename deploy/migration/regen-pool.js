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
 *   cd deploy/migration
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
const PB_URL = process.env.PB_URL ?? 'https://pb.institutosintonia.com.br'
const APP_URL = process.env.APP_URL ?? 'https://prompt-factory.institutosintonia.com.br'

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
      let count = existing.length

      if (count >= floor) {
        console.log(`  [skip] scenarios: ${count}/${floor} — floor met`)
        floorsMet[archetype].scenarios = true
      } else {
        const deficit = floor - count
        if (DRY_RUN) {
          console.log(`  [DRY RUN] WOULD generate ${deficit} scenarios for '${archetype}' (have ${count}/${floor})`)
          stats.scenarios_generated += deficit
          floorsMet[archetype].scenarios = true  // assume success in dry-run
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
              const payload = {
                scenario_code: s.scenario_code || `${archetype.slice(0,3).toUpperCase()}-S${count + 1}`,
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
      let count = existing.length

      if (count >= floor) {
        console.log(`  [skip] outfits: ${count}/${floor} — floor met`)
        floorsMet[archetype].outfits = true
      } else {
        const deficit = floor - count
        if (DRY_RUN) {
          console.log(`  [DRY RUN] WOULD generate ${deficit} outfits for '${archetype}' (have ${count}/${floor})`)
          stats.outfits_generated += deficit
          floorsMet[archetype].outfits = true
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
              const payload = {
                outfit_code: o.outfit_code || `${archetype.slice(0,3).toUpperCase()}-O${count + 1}`,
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
                console.log(`    [created] outfit '${o.outfit_code || payload.outfit_code}'`)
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
      let count = existing.length

      if (count >= floor) {
        console.log(`  [skip] speeches: ${count}/${floor} — floor met`)
        floorsMet[archetype].speeches = true
      } else {
        const deficit = floor - count
        if (DRY_RUN) {
          console.log(`  [DRY RUN] WOULD generate ${deficit} speeches for '${archetype}' (have ${count}/${floor})`)
          stats.speeches_generated += deficit
          floorsMet[archetype].speeches = true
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
              const payload = {
                speech_code: s.speech_code || `${archetype.slice(0,3).toUpperCase()}-SP${count + 1}`,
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
  // ═══════════════════════════════════════════════════════════════════════════

  console.log('════════════════════════════════════════════════════════════')
  console.log('PHASE 3 — Inactivate Weuker legacy (per-collection floor gate)')
  console.log('════════════════════════════════════════════════════════════')

  // Check floor status per collection across all archetypes
  const allArchetypes = Object.values(PERSONA_ARCHETYPES)
  const collectionFloorOk = {
    scenarios: allArchetypes.every(a => floorsMet[a]?.scenarios),
    outfits: allArchetypes.every(a => floorsMet[a]?.outfits),
    speeches: allArchetypes.every(a => floorsMet[a]?.speeches),
  }

  console.log(`Floor gate status:`)
  console.log(`  scenarios: ${collectionFloorOk.scenarios ? 'ALL MET — can retire legacy' : 'FAILED — skipping retirement'}`)
  console.log(`  outfits:   ${collectionFloorOk.outfits   ? 'ALL MET — can retire legacy' : 'FAILED — skipping retirement'}`)
  console.log(`  speeches:  ${collectionFloorOk.speeches  ? 'ALL MET — can retire legacy' : 'FAILED — skipping retirement'}`)
  console.log()

  // ── 3a. SCENARIOS legacy: no archetype, no persona_id, status=active ───────
  if (collectionFloorOk.scenarios) {
    const legacyScenarios = await pb.collection('scenarios').getFullList({
      filter: 'archetype = "" && persona_id = "" && status = "active"',
      requestKey: null,
    })
    console.log(`Legacy scenarios to retire: ${legacyScenarios.length}`)

    if (DRY_RUN) {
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
  if (collectionFloorOk.outfits) {
    const legacyOutfits = await pb.collection('outfits').getFullList({
      filter: 'archetype = "" && status = "active"',
      requestKey: null,
    })
    console.log(`Legacy outfits to retire: ${legacyOutfits.length}`)

    if (DRY_RUN) {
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

    if (DRY_RUN) {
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
