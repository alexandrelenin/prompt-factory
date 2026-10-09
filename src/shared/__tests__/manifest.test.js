/**
 * manifest.test.js — o JSON-legenda tem UMA implementação (plano 011).
 * Node-puro — rode: node src/shared/__tests__/manifest.test.js
 *
 * O ORÁCULO é cópia LITERAL das funções que viviam dentro de ProductionQueue.jsx antes
 * da extração. Se buildManifestItem divergir dele, o botão do app e a API passaram a
 * dizer coisas diferentes ao yesbot.
 */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { slotMinutes, titleHook, buildManifestItem, buildPromptItem } from '../manifest.js'
import { parsePromptBlocks, buildPersonaField } from '../blocks.js'

let pass = 0, fail = 0
function test(label, fn) {
  try { fn(); console.log('PASS:', label); pass++ }
  catch (e) { console.error('FAIL:', label, '\n  ', e.message); fail++ }
}

const oracle = (() => {
  const pbDateOnly = v => (v ? String(v).slice(0, 10) : '')
  function extractCaption(prompt) {
    if (!prompt) return null
    const mainMarker = '**📱 LEGENDA PARA O REELS:**'
    const legacyMarker = '**legenda_instagram:**'
    let idx = prompt.indexOf(mainMarker)
    if (idx !== -1) {
      let caption = prompt.substring(idx + mainMarker.length).trim()
      const sepIdx = caption.indexOf('\n---\n')
      if (sepIdx !== -1) caption = caption.substring(0, sepIdx).trim()
      return caption
    }
    idx = prompt.indexOf(legacyMarker)
    if (idx !== -1) return prompt.substring(idx + legacyMarker.length).trim()
    return null
  }
  const getCaption = p => p.caption || extractCaption(p.final_prompt) || ''
  function formatDatetimeIso(p) {
    const date = pbDateOnly(p.production_date)
    const time = (p.post_slot || '').split('#')[0]
    return time ? `${date}T${time}` : date
  }
  const captionTitle = p => (getCaption(p) || '').split(/\s+/).filter(Boolean).slice(0, 4).join(' ')
  function titleHook(p) {
    const caption = getCaption(p) || ''
    const inverted = caption.match(/¿[^?]*\?/)
    if (inverted) return inverted[0].trim()
    const question = caption.match(/[^.?!¿¡\n]*\?/)
    if (question && question[0].trim()) return question[0].trim()
    return captionTitle(p)
  }
  return p => ({ code: `c_${p.id}`, page: 'Pág', title: titleHook(p), caption: getCaption(p), datetime: formatDatetimeIso(p), type: 'reel', ai: 1 })
})()

const FIXTURES = [
  { id: 'a1', caption: 'Hola. ¿Me extrañaste hoy? Escríbeme.', production_date: '2026-10-14 00:00:00.000Z', post_slot: '19:30#1' },
  { id: 'a2', caption: '', final_prompt: 'x\n\n**📱 LEGENDA PARA O REELS:**\n¿Crees en segundas oportunidades?\n---\nlixo', production_date: '2026-10-14', post_slot: '08:00#2' },
  { id: 'a3', final_prompt: 'x\n**legenda_instagram:** Legado sem pergunta aqui', production_date: '2026-10-15', post_slot: '' },
  { id: 'a4', final_prompt: 'sem legenda', production_date: '2026-10-15', post_slot: '14:00#1' },
  { id: 'a5', caption: 'Dime la verdad, tú también lo sientes?', production_date: '2026-10-16', post_slot: '16:30#3' },
  { id: 'a6', caption: 'Uma frase sem pergunta nenhuma aqui', production_date: '', post_slot: '20:00#1' },
]
for (const p of FIXTURES) {
  test(`buildManifestItem == oráculo (${p.id})`, () => assert.deepEqual(buildManifestItem(p, 'Pág'), oracle(p)))
}

test('slotMinutes e titleHook', () => {
  assert.equal(slotMinutes({ post_slot: '19:30#1' }), 1170)
  assert.equal(slotMinutes({ post_slot: '' }), 0) // Number('') = 0: comportamento original do app
  assert.equal(titleHook({ caption: 'Algo. ¿Tú qué piensas? Y más?' }), '¿Tú qué piensas?')
})

const FINAL = '**persona:** Tall man\n\n**cenario:** A sunny café\n\n**wardrobe:** Navy shirt\n\n**fala:**\n"Buenos días"\n\n---\n\n**technical_specifications:**\nSelfie\n\n---\n\n**negative_rules:** No people'

test('buildPromptItem: manifesto + blocos + status + refs', () => {
  const p = { id: 'b1', caption: '¿Hola?', production_date: '2026-10-14 00:00:00.000Z', post_slot: '19:30#1', status: 'video_ready', final_prompt: FINAL, page_id: 'pg', persona_id: 'pe', scenario_id: 'sc', outfit_id: 'ou', speech_id: 'sp', technical_id: 'te' }
  const persona = { flow_character_handle: 'carlos', appearance: 'Tall man' }
  const b = parsePromptBlocks(FINAL)
  assert.deepEqual(buildPromptItem(p, { pageName: 'El Caballero', persona }), {
    ...buildManifestItem(p, 'El Caballero'),
    status: 'video_ready', production_date: '2026-10-14', post_slot: '19:30#1',
    persona: buildPersonaField(persona), cenario: b.cenario, wardrobe: b.wardrobe, speech: b.speech,
    technical: b.technical, negative: b.negative,
    refs: { page_id: 'pg', persona_id: 'pe', scenario_id: 'sc', outfit_id: 'ou', speech_id: 'sp', technical_id: 'te' },
  })
})

test('buildPromptItem sem persona usa o bloco do prompt; refs vazias = ""', () => {
  const it = buildPromptItem({ id: 'x', final_prompt: FINAL }, { pageName: 'P', persona: null })
  assert.equal(it.persona, 'Tall man')
  assert.equal(it.refs.speech_id, '')
})

// src/shared roda em Node no container: nada de Vite/React/SDK aqui.
const dir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
for (const f of readdirSync(dir).filter(f => f.endsWith('.js'))) {
  test(`${f} é puro`, () => {
    const src = readFileSync(path.join(dir, f), 'utf8')
    assert.ok(!/import\.meta\.env|from\s+['"](react|pocketbase)|from\s+['"]\.\.\/lib\//.test(src))
  })
}

console.log(`\nResult: ${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
