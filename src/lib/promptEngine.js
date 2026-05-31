import { getCollection } from './storage'

export function buildPrompt({ persona, scenario, speech, outfit, technicalSpec }) {
  const personaDescription = [
    persona.appearance,
    persona.hair,
    persona.beard,
    persona.eyes,
    persona.body,
    persona.skin_texture
  ].filter(Boolean).join(' ')

  const prompt = `# Prompt Veo3 — ${persona.persona_name} | ${scenario.scenario_name}

**persona_id:** ${persona.persona_code}
**tipo:** solo

**persona:** ${personaDescription}

**cenario:** ${scenario.scenario_description}, wearing ${outfit.outfit_description}

**idioma:** ${speech.language}

**fala:**
"${speech.speech_text}"

---

**technical_specifications:**
${technicalSpec.technical_text}

---

**negative_rules:** ${persona.negative_rules}

---

**📱 LEGENDA PARA O REELS:**
[Legenda gerada com IA — usar BulkGenerator com IA ativada]`

  return prompt
}

export function getSlotConfig() {
  return [
    { slot: '08:00', label: '08:00 — leve/conexão', intensities: [1, 2], categories: ['conexão emocional', 'vulnerabilidade'] },
    { slot: '11:30', label: '11:30 — curiosidade/comentário', intensities: [2], categories: ['curiosidade', 'pergunta direta'] },
    { slot: '14:00', label: '14:00 — emocional', intensities: [2, 3], categories: ['conexão emocional', 'romance', 'nostalgia'] },
    { slot: '16:30', label: '16:30 — romântico', intensities: [2, 3], categories: ['romance', 'sedução leve'] },
    { slot: '20:00', label: '20:00 — mais forte/sedutor', intensities: [3, 4], categories: ['sedução leve', 'romance'] }
  ]
}

export function validatePromptSelection({ persona, scenario, speech, outfit, technicalSpec }) {
  const errors = []
  if (!persona) errors.push('Persona é obrigatória')
  if (!scenario) errors.push('Cenário é obrigatório')
  if (!speech) errors.push('Fala é obrigatória')
  if (!outfit) errors.push('Roupa é obrigatória')
  if (!technicalSpec) errors.push('Technical specifications é obrigatória')
  return errors
}

export async function checkAlerts({ pageId, speechId, scenarioId, slotIntensity, speechIntensity }) {
  const alerts = []
  const prompts = await getCollection('generated_prompts')
  const now = new Date()
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  const today = now.toISOString().split('T')[0]

  const recentPagePrompts = prompts.filter(p =>
    p.page_id === pageId &&
    new Date(p.production_date) >= sevenDaysAgo
  )

  const speechUsedRecently = recentPagePrompts.some(p => p.speech_id === speechId)
  if (speechUsedRecently) {
    alerts.push({ type: 'warning', message: '⚠️ Esta fala já foi usada nesta página nos últimos 7 dias' })
  }

  const scenarioUsedToday = prompts.filter(p =>
    p.page_id === pageId &&
    p.scenario_id === scenarioId &&
    p.production_date === today
  ).length
  if (scenarioUsedToday >= 2) {
    alerts.push({ type: 'warning', message: '⚠️ Este cenário já foi usado 2+ vezes hoje nesta página' })
  }

  if (slotIntensity && speechIntensity && !slotIntensity.includes(speechIntensity)) {
    alerts.push({ type: 'info', message: `ℹ️ Intensidade ${speechIntensity} não é ideal para este slot (recomendado: ${slotIntensity.join(', ')})` })
  }

  return alerts
}

export async function generateRandomPrompt(pageId) {
  const pages = await getCollection('pages')
  const page = pages.find(p => p.id === pageId)
  if (!page) return null

  const personas = await getCollection('personas')
  const scenarios = await getCollection('scenarios')
  const speeches = await getCollection('speeches')
  const outfits = await getCollection('outfits')
  const technicalSpecs = await getCollection('technical_specs')
  const prompts = await getCollection('generated_prompts')

  const persona = personas.find(p => p.id === page.persona_id)
  if (!persona) return null

  // Catálogo compartilhado: filtra por archetype (D-02, Phase 10). Fallback para itens sem archetype (transição).
  const matchScenarios = scenarios.filter(s => s.archetype === persona.archetype && s.status === 'active')
  const fallbackScenarios = scenarios.filter(s => !s.archetype && s.status === 'active')
  const pageScenarios = matchScenarios.length > 0 ? matchScenarios : fallbackScenarios
  const pageSpeaches = speeches.filter(s => s.language === page.language && s.status === 'active')
  const matchOutfits = outfits.filter(o => o.archetype === persona.archetype && o.status === 'active')
  const fallbackOutfits = outfits.filter(o => !o.archetype && o.status === 'active')
  const pageOutfits = matchOutfits.length > 0 ? matchOutfits : fallbackOutfits
  const activeTechSpec = technicalSpecs.find(t => t.status === 'active')

  if (!pageScenarios.length || !pageSpeaches.length || !pageOutfits.length || !activeTechSpec) return null

  const now = new Date()
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  const today = now.toISOString().split('T')[0]

  const recentSpeechIds = prompts
    .filter(p => p.page_id === pageId && new Date(p.production_date) >= sevenDaysAgo)
    .map(p => p.speech_id)

  const todayScenarioCounts = {}
  prompts
    .filter(p => p.page_id === pageId && p.production_date === today)
    .forEach(p => {
      todayScenarioCounts[p.scenario_id] = (todayScenarioCounts[p.scenario_id] || 0) + 1
    })

  let availableSpeeches = pageSpeaches.filter(s => !recentSpeechIds.includes(s.id))
  if (availableSpeeches.length === 0) availableSpeeches = pageSpeaches

  let availableScenarios = pageScenarios.filter(s => (todayScenarioCounts[s.id] || 0) < 2)
  if (availableScenarios.length === 0) availableScenarios = pageScenarios

  const hour = now.getHours()
  let targetIntensities = [1, 2]
  if (hour >= 16) targetIntensities = [3, 4]
  else if (hour >= 14) targetIntensities = [2, 3]
  else if (hour >= 11) targetIntensities = [2]

  let filteredSpeeches = availableSpeeches.filter(s => targetIntensities.includes(s.intensity_level))
  if (filteredSpeeches.length === 0) filteredSpeeches = availableSpeeches

  const speech = filteredSpeeches[Math.floor(Math.random() * filteredSpeeches.length)]
  const scenario = availableScenarios[Math.floor(Math.random() * availableScenarios.length)]

  // Match outfit to scenario category
  const scenarioCategory = scenario.scenario_code?.replace(/\d+/g, '') || ''
  let matchedOutfits = pageOutfits.filter(o =>
    o.scenario_match && o.scenario_match.split(',').includes(scenarioCategory)
  )
  if (matchedOutfits.length === 0) matchedOutfits = pageOutfits.filter(o => !o.scenario_match)
  if (matchedOutfits.length === 0) matchedOutfits = pageOutfits
  const outfit = matchedOutfits[Math.floor(Math.random() * matchedOutfits.length)]

  return {
    page,
    persona,
    scenario,
    speech,
    outfit,
    technicalSpec: activeTechSpec
  }
}
