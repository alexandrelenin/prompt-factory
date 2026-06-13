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
  // Possible block names: 'header', 'meta', 'separator', 'scene', 'outfit',
  //   'speech', 'technical_spec' (includes technical_specifications + negative_rules)
  let currentBlock = null
  const blocks = {
    header: [],   // the "# Prompt Veo3 — ..." line
    meta: [],     // **persona_id:** + **tipo:** lines (always removed)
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
    if (t.startsWith('**persona_id:**') || t.startsWith('**tipo:**')) return 'meta'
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

  // Join body: header + segments with single newline between them
  const body = [header, ...bodySegments].join('\n')

  // Append caption separated by double newline when present
  return captionContent ? body + '\n\n' + captionContent : body
}
