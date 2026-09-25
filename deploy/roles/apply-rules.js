import PocketBase from 'pocketbase'
import { RULES } from './rules.js'

const DRY_RUN = process.argv.includes('--dry-run')

const PB_URL = process.env.PB_URL
if (!PB_URL) {
  // Sem default de propósito: o único PB vivo é a PROD. Escolha o alvo na linha de comando.
  console.error('ERRO: defina PB_URL explicitamente (prod = https://prompt-factory-pb.readclarito.com).')
  process.exit(1)
}

const pb = new PocketBase(PB_URL)
pb.autoCancellation(false)

async function main() {
  if (DRY_RUN) {
    console.log('[dry-run] no changes will be written')
    for (const [name, r] of Object.entries(RULES)) {
      console.log(`[dry-run] ${name}:`)
      console.log(JSON.stringify(r, null, 2))
    }
    return
  }

  // Env validation — only required for real apply (not dry-run)
  if (!process.env.PB_SUPERUSER_EMAIL || !process.env.PB_SUPERUSER_PASSWORD) {
    console.error('ERROR: PB_SUPERUSER_EMAIL and PB_SUPERUSER_PASSWORD must be set for a real apply. Use --dry-run to preview without credentials.')
    console.error('Usage: PB_SUPERUSER_EMAIL=... PB_SUPERUSER_PASSWORD=... node apply-rules.js [--dry-run]')
    process.exit(1)
  }

  // CRITICAL: pb.collections.update() requires _superusers auth. Users-collection admin token → 403.
  await pb.collection('_superusers').authWithPassword(
    process.env.PB_SUPERUSER_EMAIL,
    process.env.PB_SUPERUSER_PASSWORD
  )

  for (const [name, r] of Object.entries(RULES)) {
    await pb.collections.update(name, {
      listRule:   r.listRule   ?? null,
      viewRule:   r.viewRule   ?? null,
      createRule: r.createRule ?? null,
      updateRule: r.updateRule ?? null,
      deleteRule: r.deleteRule ?? null,
    }, { requestKey: null })
    console.log(`[apply-rules] applied to ${name}`)
  }

  console.log('[apply-rules] all done.')
}

main().catch((err) => {
  console.error('FATAL ERROR:', err)
  process.exit(1)
})
