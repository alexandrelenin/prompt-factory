// Pool e usage do bundle da página (plano 011).
// ⚠️ A regra de eligiblePool é CÓPIA da de generateSlotPrompt (src/lib/promptEngine.js,
// "1. Filtro archetype+fallback"). O motor não importa em Node (pb.js usa import.meta.env),
// então a API mantém a cópia. Mudou a regra lá? Mude aqui também.
const isCompanion = s => !!s?.speech_role

export function eligiblePool({ page, persona, scenarios, outfits, speeches, technicalSpecs }) {
  const arch = persona.archetype || ''
  const pick = list => {
    const match = list.filter(x => x.archetype === arch && x.status === 'active')
    const tag = match.length && arch ? 'archetype' : 'generic'
    return (match.length ? match : list.filter(x => !x.archetype && x.status === 'active')).map(x => ({ ...x, match: tag }))
  }
  const ok = s => s.language === page.language && s.status === 'active'
  const seen = new Set()
  const general = [
    ...speeches.filter(s => ok(s) && !isCompanion(s) && s.archetype === arch).map(s => ({ ...s, match: arch ? 'archetype' : 'generic' })),
    ...speeches.filter(s => ok(s) && !isCompanion(s) && !s.archetype).map(s => ({ ...s, match: 'generic' })),
  ].filter(s => !seen.has(s.id) && seen.add(s.id))
  return {
    scenarios: pick(scenarios),
    outfits: pick(outfits),
    speeches: general,
    companion_speeches: speeches.filter(s => ok(s) && isCompanion(s)),
    technical_specs: technicalSpecs.filter(t => t.status === 'active'),
  }
}

const cut = s => { const t = (s || '').trim(); return t.length > 80 ? t.slice(0, 80) + '…' : t }
export const KINDS = {
  scenarios: { rel: 'scenario_id', collection: 'scenarios', code: r => r.scenario_code, name: r => r.scenario_name },
  outfits: { rel: 'outfit_id', collection: 'outfits', code: r => r.outfit_code, name: r => cut(r.outfit_description) },
  speeches: { rel: 'speech_id', collection: 'speeches', code: r => r.speech_code, name: r => cut(r.speech_text) },
  technical_specs: { rel: 'technical_id', collection: 'technical_specs', code: r => r.name, name: r => r.name },
}

// rows = generated_prompts da página; known[kind] = Map id→registro; inPool[kind] = Set de ids.
export function usageOf(rows, known, inPool) {
  const out = {}
  for (const [kind, cfg] of Object.entries(KINDS)) {
    const counts = new Map()
    for (const row of rows) if (row[cfg.rel]) counts.set(row[cfg.rel], (counts.get(row[cfg.rel]) || 0) + 1)
    out[kind] = [...counts].map(([id, count]) => {
      const r = known[kind].get(id)
      return { id, code: r ? cfg.code(r) ?? null : null, name: r ? cfg.name(r) ?? null : null, count, in_pool: inPool[kind].has(id) }
    }).sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
  }
  return out
}
