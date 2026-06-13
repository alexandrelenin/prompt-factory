/**
 * Tests for renderTemplate() purity + parity with formatPromptForExport.
 *
 * Node-pure style (no vitest/jest runtime) — same pattern as promptEngine.speechLayers.test.js.
 * Run: node src/lib/__tests__/exportUtils.test.js
 *
 * EXPORT-07 parity: renderTemplate with DEFAULT_TEMPLATE_PARTS must produce
 * output equivalent to the inline formatPromptForExport logic in ProductionQueue.jsx.
 */

// ---------------------------------------------------------------------------
// Inline replica of formatPromptForExport (source-of-truth from ProductionQueue.jsx lines 71-90)
// ---------------------------------------------------------------------------
function formatPromptForExport(finalPrompt, seq, slot) {
  let text = finalPrompt || ''
  for (const marker of ['**📱 LEGENDA PARA O REELS:**', '**legenda_instagram:**']) {
    const idx = text.indexOf(marker)
    if (idx !== -1) text = text.slice(0, idx)
  }
  const header = slot ? `# ${slot} - Prompt ${seq}` : `# Prompt ${seq}`
  const out = []
  let headerDone = false
  for (const line of text.split('\n')) {
    const t = line.trim()
    if (t === '' || t === '---') continue
    if (t.startsWith('# ')) { out.push(header); headerDone = true; continue }
    if (t.startsWith('**persona_id:**') || t.startsWith('**tipo:**')) continue
    out.push(line)
  }
  if (!headerDone) out.unshift(header)
  return out.join('\n')
}

// ---------------------------------------------------------------------------
// Import the module under test (CommonJS-compatible inline require via dynamic import)
// ---------------------------------------------------------------------------
// We use a dynamic import because exportUtils.js is an ES module.
async function main() {
  // Dynamic import of ES module
  const mod = await import('../exportUtils.js')
  const { renderTemplate, EXPORT_PARTS, DEFAULT_TEMPLATE_PARTS } = mod

  let passed = 0
  let failed = 0

  function assert(condition, label) {
    if (condition) {
      console.log(`PASS: ${label}`)
      passed++
    } else {
      console.error(`FAIL: ${label}`)
      failed++
    }
  }

  // ---------------------------------------------------------------------------
  // Fixture — a complete final_prompt with all canonical blocks
  // ---------------------------------------------------------------------------
  const FIXTURE_FINAL_PROMPT = [
    '# Prompt Veo3 — Carlos | Café da Manhã',
    '',
    '**persona_id:** CARL-01\n**tipo:** solo',
    '',
    '**persona:** Tall man, silver hair, warm smile',
    '',
    '**cenario:** A sunny morning café with fresh coffee aroma',
    '',
    '**wardrobe:** Navy linen shirt, casual yet elegant',
    '',
    '**idioma:** Español',
    '**fala:**',
    '"Buenos días, mi amor…"',
    '',
    '---',
    '',
    '**technical_specifications:**',
    'Selfie-style, natural lighting, shallow depth-of-field',
    '',
    '---',
    '',
    '**negative_rules:** No other people visible',
  ].join('\n')

  const OPTS = {
    seq: 3,
    slot: '08:00',
    pageName: 'Solange',
    caption: 'El amor real no se busca… ❤️',
  }

  const PROMPT_RECORD = {
    final_prompt: FIXTURE_FINAL_PROMPT,
    caption: OPTS.caption,
  }

  // ---------------------------------------------------------------------------
  // 1. EXPORT_PARTS has exactly 8 canonical keys
  // ---------------------------------------------------------------------------
  // Order follows the natural final_prompt structure (buildPrompt output):
  // page_name, slot, separator (persona), scene (cenario), outfit (wardrobe),
  // speech (idioma+fala), technical_spec, caption
  const CANONICAL_KEYS = ['page_name', 'slot', 'separator', 'scene', 'outfit', 'speech', 'technical_spec', 'caption']
  assert(
    Array.isArray(EXPORT_PARTS) && EXPORT_PARTS.length === 8,
    'EXPORT_PARTS is array of 8 items'
  )
  assert(
    CANONICAL_KEYS.every((k, i) => EXPORT_PARTS[i] === k),
    'EXPORT_PARTS keys are in canonical order'
  )

  // ---------------------------------------------------------------------------
  // 2. DEFAULT_TEMPLATE_PARTS has all 8 parts enabled
  // ---------------------------------------------------------------------------
  assert(
    Array.isArray(DEFAULT_TEMPLATE_PARTS) && DEFAULT_TEMPLATE_PARTS.length === 8,
    'DEFAULT_TEMPLATE_PARTS has 8 entries'
  )
  assert(
    DEFAULT_TEMPLATE_PARTS.every(p => p.enabled === true),
    'all DEFAULT_TEMPLATE_PARTS have enabled=true'
  )
  assert(
    DEFAULT_TEMPLATE_PARTS.map(p => p.key).join(',') === CANONICAL_KEYS.join(','),
    'DEFAULT_TEMPLATE_PARTS keys match EXPORT_PARTS order'
  )

  // ---------------------------------------------------------------------------
  // 3. renderTemplate is a function
  // ---------------------------------------------------------------------------
  assert(typeof renderTemplate === 'function', 'renderTemplate is exported function')

  // ---------------------------------------------------------------------------
  // 4. EXPORT-07 parity: renderTemplate with DEFAULT_TEMPLATE_PARTS ≡ formatPromptForExport
  //    (caption appended when present)
  // ---------------------------------------------------------------------------
  const defaultTemplateRecord = { parts: DEFAULT_TEMPLATE_PARTS }
  const rendered = renderTemplate(PROMPT_RECORD, defaultTemplateRecord, OPTS)

  // formatPromptForExport baseline (no caption — caption added by renderTemplate at end)
  const legacy = formatPromptForExport(FIXTURE_FINAL_PROMPT, OPTS.seq, OPTS.slot)
  // Expected: legacy output + blank line + caption
  const expectedWithCaption = legacy + '\n\n' + OPTS.caption

  assert(
    rendered === expectedWithCaption,
    'EXPORT-07 parity: renderTemplate(default) === formatPromptForExport + caption'
  )

  // If parity fails, show diff for debugging
  if (rendered !== expectedWithCaption) {
    console.error('--- Expected ---')
    console.error(JSON.stringify(expectedWithCaption))
    console.error('--- Got ---')
    console.error(JSON.stringify(rendered))
  }

  // ---------------------------------------------------------------------------
  // 5. Omitting 'caption' part removes caption from output
  // ---------------------------------------------------------------------------
  const partsNoCaption = DEFAULT_TEMPLATE_PARTS.filter(p => p.key !== 'caption')
  const renderedNoCaption = renderTemplate(PROMPT_RECORD, { parts: partsNoCaption }, OPTS)
  assert(
    !renderedNoCaption.includes(OPTS.caption),
    'omitting caption part removes caption from output'
  )

  // ---------------------------------------------------------------------------
  // 6. Reordering parts changes output order
  // ---------------------------------------------------------------------------
  // Put scene before separator — cenario should appear before persona block.
  // In default order, separator (persona) comes first, then scene (cenario).
  // After reordering, cenario should appear before persona.
  const reordered = [
    { key: 'page_name', enabled: true },
    { key: 'slot', enabled: true },
    { key: 'scene', enabled: true },     // scene first
    { key: 'separator', enabled: true }, // separator second (swapped)
    { key: 'outfit', enabled: true },
    { key: 'speech', enabled: true },
    { key: 'technical_spec', enabled: true },
    { key: 'caption', enabled: true },
  ]
  const renderedReordered = renderTemplate(PROMPT_RECORD, { parts: reordered }, OPTS)
  const posScene = renderedReordered.indexOf('cenario:')
  const posSep = renderedReordered.indexOf('persona:')
  assert(
    posScene < posSep,
    'reordering parts: scene appears before separator when scene is listed first'
  )

  // ---------------------------------------------------------------------------
  // 7. No slot → header is "# Prompt N"
  // ---------------------------------------------------------------------------
  const renderedNoSlot = renderTemplate(PROMPT_RECORD, defaultTemplateRecord, { ...OPTS, slot: '' })
  assert(
    renderedNoSlot.startsWith(`# Prompt ${OPTS.seq}`),
    'no slot: header is "# Prompt N"'
  )

  // ---------------------------------------------------------------------------
  // 8. persona_id and tipo lines are always stripped
  // ---------------------------------------------------------------------------
  assert(
    !rendered.includes('**persona_id:**'),
    'persona_id is stripped from output'
  )
  assert(
    !rendered.includes('**tipo:**'),
    'tipo is stripped from output'
  )

  // ---------------------------------------------------------------------------
  // 9. Result (pure function — no side effects)
  // ---------------------------------------------------------------------------
  const r1 = renderTemplate(PROMPT_RECORD, defaultTemplateRecord, OPTS)
  const r2 = renderTemplate(PROMPT_RECORD, defaultTemplateRecord, OPTS)
  assert(r1 === r2, 'renderTemplate is deterministic / pure')

  // ---------------------------------------------------------------------------
  // Summary
  // ---------------------------------------------------------------------------
  console.log(`\nResult: ${passed} passed, ${failed} failed`)
  if (failed > 0) process.exit(1)
}

main().catch(err => {
  console.error('Unexpected error:', err)
  process.exit(1)
})
