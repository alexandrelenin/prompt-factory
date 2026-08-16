import { personaAppearance } from './personaText.js'

export async function copyToClipboard(text) {
  await navigator.clipboard.writeText(text)
}

export function exportAsMarkdown(prompt, filename) {
  const blob = new Blob([prompt], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename || 'prompt.md'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function exportAsJson(content, filename) {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename || 'prompts.json'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function exportAllAsMarkdown(prompts) {
  const combined = prompts.map(p => p.final_prompt).join('\n\n---\n\n')
  exportAsMarkdown(combined, `prompts-${new Date().toISOString().split('T')[0]}.md`)
}

// ─────────────────────────────────────────────────────────────────────────────
// Template-based export (Phase 29)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Ordered list of the 8 canonical part keys for export templates.
 * Order follows the natural structure of final_prompt produced by buildPrompt():
 *   header metadata (page_name, slot) → appearance (separator) → scene →
 *   wardrobe (outfit) → speech (idioma + fala) → technical_spec → caption
 *
 * Note: page_name and slot are always rendered inline in the header line;
 * they are listed here to allow callers to disable them via the UI (future).
 */
export const EXPORT_PARTS = [
  'page_name',
  'slot',
  'separator',
  'scene',
  'outfit',
  'speech',
  'technical_spec',
  'caption',
]

/**
 * Default template parts: all 8 canonical parts enabled in factory order.
 * Used for parity verification (EXPORT-07) and as the seed for new templates.
 */
export const DEFAULT_TEMPLATE_PARTS = EXPORT_PARTS.map(key => ({ key, enabled: true }))

/**
 * renderTemplate(promptRecord, templateRecord, opts) — pure function.
 *
 * Renders a prompt record through an export template, producing the same
 * compact string that formatPromptForExport + caption produces when the
 * default factory template (all 8 parts, canonical order) is used.
 *
 * @param {Object} promptRecord  - PocketBase generated_prompts record
 *   { final_prompt: string, caption?: string, post_slot?: string }
 * @param {Object} templateRecord - export_templates record
 *   { parts: Array<{ key: string, enabled: boolean }> }
 * @param {Object} opts
 *   { seq?: number, slot?: string, pageName?: string, caption?: string }
 * @returns {string}
 */
export function renderTemplate(promptRecord, templateRecord, opts = {}) {
  const {
    seq = 1,
    slot = '',
    pageName = '(Sem página)',
    caption: optsCaption,
  } = opts

  const finalPrompt = promptRecord.final_prompt || ''
  const caption = optsCaption !== undefined ? optsCaption : (promptRecord.caption || '')

  // ── Strip any inline legacy caption block before scanning (CR-01) ─────────
  // Legacy records embed the caption inside final_prompt after a marker line.
  // formatPromptForExport truncates at these markers; renderTemplate must do the
  // same, otherwise the marker + caption text leak into the technical_spec block.
  // The caption is rendered separately via the `caption` part, so dropping the
  // inline portion here is the correct, parity-preserving behavior.
  let scanSource = finalPrompt
  for (const marker of ['**📱 LEGENDA PARA O REELS:**', '**legenda_instagram:**']) {
    const idx = scanSource.indexOf(marker)
    if (idx !== -1) scanSource = scanSource.slice(0, idx)
  }

  // ── Extract blocks from final_prompt by scanning line by line ────────────
  // Block detection: each block starts when its leading marker line is found.
  // Blocks are stored as arrays of lines (marker line + continuation lines).
  const lines = scanSource.split('\n')

  // Track which block we are currently collecting.
  // Possible block names: 'header', 'disclaimer', 'meta', 'camera_style', 'separator',
  //   'scene', 'outfit', 'speech', 'technical_spec' (technical_specifications + negative_rules)
  let currentBlock = null
  const blocks = {
    header: [],   // the "# Prompt Veo3 — ..." line
    // PF-2: disclaimer e camera_style são REQUISITOS do prompt entregue ao Veo3, não
    // partes editáveis do template — por isso têm bloco próprio e são sempre emitidos
    // (ver "always-on" na montagem). Antes caíam em 'header'/'meta' e eram descartados.
    disclaimer: [],    // **IMPORTANT: This is a 100% fictional character. …**
    meta: [],     // **persona_id:** + **tipo:** lines (always removed)
    camera_style: [],  // **camera_style:** …
    separator: [], // **persona:** block
    scene: [],    // **cenario:** block
    outfit: [],   // **wardrobe:** block
    speech: [],   // **idioma:** + **fala:** + speech text lines
    technical_spec: [], // ---\n\n**technical_specifications:** ... + ---\n\n**negative_rules:** ...
  }

  // We need a small state machine because blocks don't have explicit end markers —
  // the start of the next block ends the previous one.
  // Detection order must match the document structure.
  function detectBlock(line) {
    const t = line.trim()
    if (t.startsWith('# ')) return 'header'
    if (t.startsWith('**IMPORTANT:')) return 'disclaimer'
    if (t.startsWith('**persona_id:**') || t.startsWith('**tipo:**')) return 'meta'
    if (t.startsWith('**camera_style:**')) return 'camera_style'
    if (t.startsWith('**persona:**')) return 'separator'
    if (t.startsWith('**cenario:**')) return 'scene'
    if (t.startsWith('**wardrobe:**')) return 'outfit'
    if (t.startsWith('**idioma:**') || t.startsWith('**fala:**') || t.startsWith('**fala (companion):**')) return 'speech'
    if (t.startsWith('**technical_specifications:**') || t.startsWith('**negative_rules:**')) return 'technical_spec'
    return null
  }

  for (const line of lines) {
    const detected = detectBlock(line)
    if (detected !== null) {
      currentBlock = detected
      // The '---' separator lines before technical blocks are part of technical_spec
      // context but we skip them (they come from the source prompt between blocks).
      if (currentBlock !== 'meta') {
        blocks[currentBlock].push(line)
      }
      continue
    }

    // Skip standalone '---' separators (between blocks in the source)
    if (line.trim() === '---') continue

    // Accumulate into the current block (or ignore if before first block)
    if (currentBlock !== null && currentBlock !== 'meta') {
      blocks[currentBlock].push(line)
    }
  }

  // Helper: collapse a block's lines into a compact string.
  // Removes blank lines within the block to match formatPromptForExport compact style
  // (which drops all empty lines and '---' separators between sub-blocks).
  function collapseBlock(blockLines) {
    return blockLines
      .filter(l => l.trim() !== '')
      .join('\n')
  }

  // ── Build the part map for each canonical key ─────────────────────────────
  const partContent = {
    page_name: pageName,
    slot: slot || null, // null means omit
    separator: collapseBlock(blocks.separator),
    scene: collapseBlock(blocks.scene),
    speech: collapseBlock(blocks.speech),
    caption: caption || null,
    outfit: collapseBlock(blocks.outfit),
    technical_spec: collapseBlock(blocks.technical_spec),
  }

  // ── Build the header line (always present, regardless of parts) ───────────
  const header = slot ? `# ${slot} - Prompt ${seq}` : `# Prompt ${seq}`

  // ── Linhas always-on (PF-2) ───────────────────────────────────────────────
  // Disclaimer e camera_style não são partes do template: são exigências do prompt
  // que vai para o Veo3, então saem SEMPRE que existirem no final_prompt, logo após
  // o cabeçalho e na mesma ordem em que foram gerados (título → disclaimer →
  // camera_style → resto). Prompts antigos, sem essas linhas, não ganham nada.
  const alwaysOn = [collapseBlock(blocks.disclaimer), collapseBlock(blocks.camera_style)]
    .filter(s => s !== '')

  // ── Assemble output: header first, then enabled parts in template order ───
  const enabledParts = (templateRecord.parts || []).filter(p => p.enabled)

  // Body segments: blocks joined with single \n (matching formatPromptForExport compact style).
  // Caption is special: appended with \n\n (double blank line before it) when present.
  const bodySegments = []
  let captionContent = null

  for (const part of enabledParts) {
    // page_name and slot are rendered inline in the header — skip standalone inclusion.
    if (part.key === 'page_name' || part.key === 'slot') continue

    const content = partContent[part.key]
    // Skip null/empty parts
    if (content === null || content === undefined || content === '') continue

    if (part.key === 'caption') {
      // Caption is always appended last with a double newline separator.
      captionContent = content
    } else {
      bodySegments.push(content)
    }
  }

  // Join body: header + linhas always-on + segments, com \n simples entre eles
  const body = [header, ...alwaysOn, ...bodySegments].join('\n')

  // Append caption separated by double newline when present
  return captionContent ? body + '\n\n' + captionContent : body
}

// ─────────────────────────────────────────────────────────────────────────────
// JSON-vídeos export (structured JSON of the same per-prompt data the MD emits)
// ─────────────────────────────────────────────────────────────────────────────

function stripWrappingQuotes(s) {
  const t = (s || '').trim()
  if (t.length >= 2 && t.startsWith('"') && t.endsWith('"')) return t.slice(1, -1)
  return t
}

/**
 * parsePromptBlocks(finalPrompt) — pure.
 *
 * Slices a buildPrompt() `final_prompt` string into its labeled blocks. Faithful
 * to the MD export: the values are the frozen text as generated (no drift from
 * the current relation records). Missing blocks (e.g. lean-mode drops
 * technical_specifications + negative_rules) come back as ''.
 *
 * @param {string} finalPrompt
 * @returns {{persona:string, cenario:string, wardrobe:string, speech:string, technical:string, negative:string}}
 */
export function parsePromptBlocks(finalPrompt) {
  let text = finalPrompt || ''
  // Drop any inline legacy caption block first (same markers as renderTemplate).
  for (const marker of ['**📱 LEGENDA PARA O REELS:**', '**legenda_instagram:**']) {
    const idx = text.indexOf(marker)
    if (idx !== -1) text = text.slice(0, idx)
  }

  // A block starts at a **label:** line; its value is any inline remainder plus
  // the following non-blank, non-'---' lines until the next **label:** marker.
  const markerRe = /^\*\*([^*:]+):\*\*\s?(.*)$/
  const raw = {}
  let current = null
  for (const line of text.split('\n')) {
    const t = line.trim()
    if (t === '' || t === '---') continue
    const m = t.match(markerRe)
    if (m) {
      current = m[1].trim()
      raw[current] = []
      if (m[2] && m[2].trim() !== '') raw[current].push(m[2].trim())
      continue
    }
    if (current !== null) raw[current].push(t)
  }

  const get = (label) => (raw[label] ? raw[label].join('\n').trim() : '')

  // speech: **fala:** or **fala (companion):**; drop the italic *(...)* stage note,
  // then strip the wrapping quotes around the line.
  const falaLines = raw['fala'] || raw['fala (companion)'] || []
  const speech = stripWrappingQuotes(
    falaLines.filter(l => !/^\*\(.*\)\*$/.test(l)).join('\n').trim()
  )

  return {
    persona: get('persona'),
    cenario: get('cenario'),
    wardrobe: get('wardrobe'),
    speech,
    technical: get('technical_specifications'),
    negative: get('negative_rules'),
  }
}

/**
 * buildPersonaField(persona) — pure.
 * The persona representation for JSON-vídeos: `@handle` + newline + appearance
 * description. With no handle, just the description. With a handle but no
 * description fields, just `@handle`.
 */
export function buildPersonaField(persona) {
  const handle = (persona.flow_character_handle || '').trim()
  const desc = personaAppearance(persona)
  if (handle) return desc ? `@${handle}\n${desc}` : `@${handle}`
  return desc
}

/**
 * buildVideosJson(rows) — pure.
 * Sorts by page → date → slot-time (tie-break by codigo) and projects exactly the
 * 8 canonical fields, dropping the `_page`/`_date`/`_slotMin` sort keys.
 *
 * @param {Array<Object>} rows - each { codigo, titulo, persona, cenario, wardrobe,
 *   speech, technical, negative, _page, _date, _slotMin }
 */
export function buildVideosJson(rows) {
  const sorted = (rows || []).slice().sort((a, b) =>
    (a._page || '').localeCompare(b._page || '') ||
    (a._date || '').localeCompare(b._date || '') ||
    ((a._slotMin || 0) - (b._slotMin || 0)) ||
    (a.codigo || '').localeCompare(b.codigo || '')
  )
  return sorted.map(({ codigo, titulo, persona, cenario, wardrobe, speech, technical, negative }) => (
    { codigo, titulo, persona, cenario, wardrobe, speech, technical, negative }
  ))
}
