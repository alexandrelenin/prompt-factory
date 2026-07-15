/**
 * Tests for the JSON-vídeos export helpers.
 *
 * Node-pure style (no vitest/jest runtime) — same pattern as exportUtils.test.js.
 * Run: node src/lib/__tests__/exportVideos.test.js
 *
 * Covers:
 *   - parsePromptBlocks(finalPrompt)  — slice a final_prompt into its labeled blocks
 *   - personaAppearance(persona)      — the 6-field appearance formula (shared w/ buildPrompt)
 *   - buildPersonaField(persona)      — @handle + descrição (or description only)
 *   - buildVideosJson(rows)           — sort by page→date→slot + project the 8 fields
 */

// A final_prompt exactly as buildPrompt() joins it (sections joined by '\n\n').
const FINAL_FULL = [
  '# Prompt Veo3 — Carlos | Café da Manhã',
  '**persona_id:** CARL-01\n**tipo:** solo',
  '**persona:** Tall man, silver hair, warm smile',
  '**cenario:** A sunny morning café with fresh coffee aroma',
  '**wardrobe:** Navy linen shirt, casual yet elegant',
  '**idioma:** Español',
  '**fala:**\n"Buenos días, mi amor…"',
  '---\n\n**technical_specifications:**\nSelfie-style, natural lighting, shallow depth-of-field',
  '---\n\n**negative_rules:** No other people visible',
].join('\n\n')

// Lean-mode prompt: technical_specifications + negative_rules omitted.
const FINAL_LEAN = [
  '# Prompt Veo3 — Carlos | Café da Manhã',
  '**persona_id:** CARL-01\n**tipo:** solo',
  '**persona:** Tall man, silver hair, warm smile',
  '**cenario:** A sunny morning café with fresh coffee aroma',
  '**wardrobe:** Navy linen shirt, casual yet elegant',
  '**idioma:** Español',
  '**fala:**\n"Buenos días, mi amor…"',
].join('\n\n')

// Companion speech variant + trailing **companion:** block.
const FINAL_COMPANION = [
  '# Prompt Veo3 — Carlos | Praia',
  '**persona_id:** CARL-01\n**tipo:** cena com acompanhante',
  '**persona:** Tall man',
  '**cenario:** Beach at sunset',
  '**wardrobe:** Swimwear',
  '**idioma:** Español',
  '**fala (companion):**\n"¿Vamos?"\n*(o acompanhante fala; protagonista reage ou confirma com gesto/olhar)*',
  '---\n\n**technical_specifications:**\nCompanion selfie — both in frame',
  '---\n\n**negative_rules:** none',
  '**companion:** [personagem secundário genérico — sem identidade fixa]',
].join('\n\n')

// Legacy record with the caption embedded inline after a marker.
const FINAL_WITH_CAPTION =
  FINAL_FULL + '\n\n' + '**📱 LEGENDA PARA O REELS:**\nCaption text that should not leak'

async function main() {
  const exp = await import('../exportUtils.js')
  const pt = await import('../personaText.js')
  const { parsePromptBlocks, buildPersonaField, buildVideosJson } = exp
  const { personaAppearance } = pt

  let passed = 0
  let failed = 0
  function assert(condition, label) {
    if (condition) { console.log(`PASS: ${label}`); passed++ }
    else { console.error(`FAIL: ${label}`); failed++ }
  }
  function eq(actual, expected, label) {
    const ok = actual === expected
    if (!ok) {
      console.error(`FAIL: ${label}`)
      console.error(`  expected: ${JSON.stringify(expected)}`)
      console.error(`  got:      ${JSON.stringify(actual)}`)
      failed++
    } else { console.log(`PASS: ${label}`); passed++ }
  }

  // ── parsePromptBlocks ─────────────────────────────────────────────────────
  const b = parsePromptBlocks(FINAL_FULL)
  eq(b.persona, 'Tall man, silver hair, warm smile', 'parse: persona block')
  eq(b.cenario, 'A sunny morning café with fresh coffee aroma', 'parse: cenario block')
  eq(b.wardrobe, 'Navy linen shirt, casual yet elegant', 'parse: wardrobe block')
  eq(b.speech, 'Buenos días, mi amor…', 'parse: speech strips wrapping quotes')
  eq(b.technical, 'Selfie-style, natural lighting, shallow depth-of-field', 'parse: technical block')
  eq(b.negative, 'No other people visible', 'parse: negative block')

  // lean-mode → technical/negative empty
  const bl = parsePromptBlocks(FINAL_LEAN)
  eq(bl.technical, '', 'parse: lean-mode technical is empty')
  eq(bl.negative, '', 'parse: lean-mode negative is empty')
  eq(bl.cenario, 'A sunny morning café with fresh coffee aroma', 'parse: lean-mode still gets cenario')

  // companion fala → quoted text only, italic note dropped, companion block ignored
  const bc = parsePromptBlocks(FINAL_COMPANION)
  eq(bc.speech, '¿Vamos?', 'parse: companion fala → quoted text, note dropped')
  eq(bc.negative, 'none', 'parse: negative not polluted by trailing companion block')

  // legacy inline caption truncated — must not leak into any block
  const bcap = parsePromptBlocks(FINAL_WITH_CAPTION)
  eq(bcap.negative, 'No other people visible', 'parse: inline caption does not corrupt negative')
  assert(
    !Object.values(bcap).some(v => v.includes('Caption text that should not leak')),
    'parse: inline caption text does not leak into any block'
  )

  // ── personaAppearance ─────────────────────────────────────────────────────
  eq(
    personaAppearance({ appearance: 'Tall', hair: 'silver hair', beard: '', eyes: 'blue eyes', body: null, skin_texture: 'smooth skin' }),
    'Tall silver hair blue eyes smooth skin',
    'personaAppearance: joins present fields, drops falsy'
  )

  // ── buildPersonaField ─────────────────────────────────────────────────────
  eq(
    buildPersonaField({ flow_character_handle: 'Mateo', appearance: 'Tall', hair: 'silver' }),
    '@Mateo\nTall silver',
    'buildPersonaField: @handle + descrição'
  )
  eq(
    buildPersonaField({ appearance: 'Tall', hair: 'silver' }),
    'Tall silver',
    'buildPersonaField: no handle → description only'
  )
  eq(
    buildPersonaField({ flow_character_handle: 'Mateo' }),
    '@Mateo',
    'buildPersonaField: handle but no description → @handle only'
  )

  // ── buildVideosJson ───────────────────────────────────────────────────────
  const rows = [
    { codigo: 'c_3', titulo: 't', persona: 'p', cenario: 'c', wardrobe: 'w', speech: 's', technical: 'tech', negative: 'n', _page: 'Página B', _date: '2026-06-01', _slotMin: 480 },
    { codigo: 'c_1', titulo: 't', persona: 'p', cenario: 'c', wardrobe: 'w', speech: 's', technical: 'tech', negative: 'n', _page: 'Página A', _date: '2026-06-02', _slotMin: 480 },
    { codigo: 'c_2', titulo: 't', persona: 'p', cenario: 'c', wardrobe: 'w', speech: 's', technical: 'tech', negative: 'n', _page: 'Página A', _date: '2026-06-01', _slotMin: 720 },
    { codigo: 'c_0', titulo: 't', persona: 'p', cenario: 'c', wardrobe: 'w', speech: 's', technical: 'tech', negative: 'n', _page: 'Página A', _date: '2026-06-01', _slotMin: 480 },
  ]
  const out = buildVideosJson(rows)
  eq(
    out.map(r => r.codigo).join(','),
    'c_0,c_2,c_1,c_3',
    'buildVideosJson: sorts by page → date → slot (A/06-01/08:00, A/06-01/12:00, A/06-02, B)'
  )
  assert(
    out.every(r => !('_page' in r) && !('_date' in r) && !('_slotMin' in r)),
    'buildVideosJson: projects only the 8 fields (no sort keys leak)'
  )
  eq(
    Object.keys(out[0]).join(','),
    'codigo,titulo,persona,cenario,wardrobe,speech,technical,negative',
    'buildVideosJson: exactly the 8 canonical fields in order'
  )

  console.log(`\nResult: ${passed} passed, ${failed} failed`)
  if (failed > 0) process.exit(1)
}

main().catch(err => {
  console.error('Unexpected error:', err)
  process.exit(1)
})
