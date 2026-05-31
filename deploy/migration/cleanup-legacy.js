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
 *   cd deploy/migration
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
const PB_URL = process.env.PB_URL ?? 'https://pb.institutosintonia.com.br'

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

  // ── 2. Construir filtro IN (PB 0.38 não tem operador IN nativo para listas) ──
  // Idempotência: filtra APENAS records com persona_id ainda igual a um dos IDs Weuker.
  // Records já limpos (persona_id='') não aparecem neste filtro.
  const idFilter = weukerIds.map(id => `persona_id = "${id}"`).join(' || ')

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
