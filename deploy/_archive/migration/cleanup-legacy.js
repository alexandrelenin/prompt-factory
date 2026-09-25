/**
 * cleanup-legacy.js — One-shot script: desvincular e inativar assets das personas americanas (D-06)
 *
 * Executa APENAS o Passo A: scenarios e outfits ligados às 10 personas americanas
 * inativas têm persona_id zerado (string vazia) e status marcado como 'inactive'.
 *
 * Passo B (inativação do legado genérico Weuker) é escopo do plan 10-06 — NÃO incluído aqui.
 *
 * Idempotência: o filtro busca persona_id IN weukerIds — records já limpos têm
 * persona_id='' e não mais aparecem no resultado. Segunda execução: 0 atualizações.
 *
 * Usage:
 *   cd deploy/_archive/migration
 *   node cleanup-legacy.js --dry-run    # preview sem escrever
 *   node cleanup-legacy.js              # execução real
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
// CR-01: destructive writes require an explicit --confirm flag, separate from
// dry-run. Without --confirm a non-dry run refuses to write (safe-by-default).
const CONFIRM = process.argv.includes('--confirm')
const PB_URL = process.env.PB_URL
if (!PB_URL) {
  // Sem default de propósito: o único PB vivo é a PROD. Escolha o alvo na linha de comando.
  console.error('ERRO: defina PB_URL explicitamente (prod = https://prompt-factory-pb.readclarito.com).')
  process.exit(1)
}

// CR-01: count assertion. The operator must declare how many legacy personas
// are expected (EXPECTED_LEGACY_COUNT). If the resolved set differs, the script
// refuses to write — this prevents an over-broad selection (a persona that is
// merely inactive for an unrelated reason) from being silently retired.
const EXPECTED_LEGACY_COUNT = process.env.EXPECTED_LEGACY_COUNT
  ? Number(process.env.EXPECTED_LEGACY_COUNT)
  : null

const pb = new PocketBase(PB_URL)
pb.autoCancellation(false) // CRÍTICO: sem isso loops sequenciais cancelam chamadas anteriores

// ─── Env guard ────────────────────────────────────────────────────────────────

if (!process.env.PB_EMAIL || !process.env.PB_PASSWORD) {
  console.error('ERROR: PB_EMAIL and PB_PASSWORD environment variables are required.')
  console.error('Usage: PB_EMAIL=alex@... PB_PASSWORD=... node cleanup-legacy.js [--dry-run]')
  process.exit(1)
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  const runAt = new Date().toISOString()
  console.log(DRY_RUN ? 'DRY RUN — no writes will be performed' : 'REAL RUN — writing to PocketBase')
  console.log(`PB URL: ${PB_URL}`)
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

  // ── 1. Buscar personas inativas (Weuker americanas — marcadas inactive em B-01) ──
  // CR-01: selecting purely by status="inactive" is NOT proof of legacy identity.
  // Any persona inactive for an unrelated reason (paused, draft, soft-delete)
  // would have its assets irreversibly unlinked. Until a real identity predicate
  // exists, this run is gated by: (a) --confirm, (b) EXPECTED_LEGACY_COUNT count
  // assertion, (c) human review of the printed names below.
  //
  // TODO(alex): set the explicit legacy persona allowlist. Replace the
  // status-only selection with an identity predicate, e.g.:
  //   const LEGACY_PERSONA_CODES = ['...real codes...']
  //   weukerPersonas = weukerPersonas.filter(p => LEGACY_PERSONA_CODES.includes(p.persona_code))
  // and assert weukerPersonas.length === LEGACY_PERSONA_CODES.length.
  const weukerPersonas = await pb.collection('personas')
    .getFullList({ filter: 'status = "inactive"', requestKey: null })

  console.log(`Personas inactive encontradas: ${weukerPersonas.length}`)
  if (weukerPersonas.length === 0) {
    console.log('Nenhuma persona inactive encontrada — nada a fazer.')
    process.exit(0)
  }

  const weukerIds = weukerPersonas.map(p => p.id)
  console.log('IDs:', weukerIds.join(', '))
  console.log()

  // CR-01: print resolved personas for human review (names/codes), so the
  // operator can confirm the destructive target set before any write.
  console.log('Personas resolvidas para retirada (revisar antes de --confirm):')
  for (const p of weukerPersonas) {
    console.log(`  - ${p.persona_code ?? '(sem code)'} | ${p.persona_name ?? '(sem nome)'} | id=${p.id}`)
  }
  console.log()

  // CR-01: count assertion — refuse to write if the resolved set does not match
  // the operator's declared expectation.
  if (EXPECTED_LEGACY_COUNT !== null && weukerPersonas.length !== EXPECTED_LEGACY_COUNT) {
    console.error(
      `ERROR: Refusing to run — expected ${EXPECTED_LEGACY_COUNT} legacy personas ` +
      `(EXPECTED_LEGACY_COUNT), resolved ${weukerPersonas.length}.`
    )
    console.error('Adjust EXPECTED_LEGACY_COUNT or fix the selection predicate, then re-run.')
    process.exit(1)
  }

  // CR-01: safe-by-default — a non-dry run must be explicitly confirmed AND must
  // declare an expected count. This prevents accidental destructive execution.
  if (!DRY_RUN) {
    if (EXPECTED_LEGACY_COUNT === null) {
      console.error('ERROR: real run requires EXPECTED_LEGACY_COUNT to be set (count assertion guard).')
      console.error('Run with --dry-run first, then set EXPECTED_LEGACY_COUNT=<n> and pass --confirm.')
      process.exit(1)
    }
    if (!CONFIRM) {
      console.error('ERROR: destructive run requires the --confirm flag (separate from --dry-run).')
      console.error('Review the resolved personas above, then re-run with --confirm.')
      process.exit(1)
    }
  }

  // ── 2. Construir filtro IN (PB 0.38 não tem operador IN nativo para listas) ──
  // Idempotência: filtra APENAS records com persona_id ainda igual a um dos IDs Weuker.
  // Records já limpos (persona_id='') não aparecem neste filtro.
  // WR-01: parameterized filter — pb.filter() escapes each value, avoiding
  // filter-string injection if an id ever becomes data-derived.
  const idFilter = weukerIds
    .map(id => pb.filter('persona_id = {:id}', { id }))
    .join(' || ')

  // ── 3. Buscar scenarios vinculados ──────────────────────────────────────────
  const scenarios = await pb.collection('scenarios')
    .getFullList({ filter: idFilter, requestKey: null })
  console.log(`Scenarios vinculados encontrados: ${scenarios.length}`)

  // ── 4. Buscar outfits vinculados ────────────────────────────────────────────
  const outfits = await pb.collection('outfits')
    .getFullList({ filter: idFilter, requestKey: null })
  console.log(`Outfits vinculados encontrados: ${outfits.length}`)
  console.log()

  // ── Audit log structure ─────────────────────────────────────────────────────
  const stats = {
    ran_at: runAt,
    dry_run: DRY_RUN,
    pb_url: PB_URL,
    weuker_personas_found: weukerPersonas.length,
    scenarios_found: scenarios.length,
    outfits_found: outfits.length,
    scenarios_updated: 0,
    outfits_updated: 0,
    errors: [],
    completed_at: null,
  }

  // WR-03 (decision): PocketBase has no multi-record transaction over REST, so
  // scenarios and outfits are updated in separate per-item loops with no rollback.
  // This is accepted intentionally: the recovery model is idempotent re-run — the
  // idFilter only matches records still linked to a Weuker persona_id, so a run
  // interrupted mid-way is completed by simply re-running. Re-running is the
  // documented recovery procedure. Scenarios are updated before outfits; both are
  // equally destructive, so ordering does not change the blast radius here.
  // ── 5. Atualizar scenarios ──────────────────────────────────────────────────
  for (const scenario of scenarios) {
    if (DRY_RUN) {
      console.log(`  [DRY RUN] WOULD update scenario ${scenario.id} (${scenario.scenario_name ?? scenario.scenario_code})`)
      stats.scenarios_updated++
    } else {
      try {
        await pb.collection('scenarios').update(
          scenario.id,
          { persona_id: '', status: 'inactive' },
          { requestKey: null }
        )
        console.log(`  [updated] scenario ${scenario.id} (${scenario.scenario_name ?? scenario.scenario_code})`)
        stats.scenarios_updated++
      } catch (err) {
        const msg = `scenario ${scenario.id}: ${err.message}`
        console.error(`  [ERROR] ${msg}`)
        stats.errors.push(msg)
      }
    }
  }

  // ── 6. Atualizar outfits ────────────────────────────────────────────────────
  for (const outfit of outfits) {
    if (DRY_RUN) {
      console.log(`  [DRY RUN] WOULD update outfit ${outfit.id} (${outfit.outfit_code ?? outfit.outfit_description?.slice(0, 40)})`)
      stats.outfits_updated++
    } else {
      try {
        await pb.collection('outfits').update(
          outfit.id,
          { persona_id: '', status: 'inactive' },
          { requestKey: null }
        )
        console.log(`  [updated] outfit ${outfit.id} (${outfit.outfit_code})`)
        stats.outfits_updated++
      } catch (err) {
        const msg = `outfit ${outfit.id}: ${err.message}`
        console.error(`  [ERROR] ${msg}`)
        stats.errors.push(msg)
      }
    }
  }

  console.log()

  // ── 7. Resumo ───────────────────────────────────────────────────────────────
  console.log(`Scenarios atualizados: ${stats.scenarios_updated} | Outfits atualizados: ${stats.outfits_updated} | dry_run: ${DRY_RUN}`)
  if (stats.errors.length > 0) {
    console.error(`Erros: ${stats.errors.length}`)
    for (const e of stats.errors) console.error(`  - ${e}`)
  }

  // ── 8. Audit log ────────────────────────────────────────────────────────────
  stats.completed_at = new Date().toISOString()
  const logPath = join(__dir, `cleanup-log-${Date.now()}.json`)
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
