export function buildPrompt({ persona, scenario, speech, outfit, technicalSpec }) {
  const personaDescription = [
    persona.appearance,
    persona.hair,
    persona.beard,
    persona.eyes,
    persona.body,
    persona.skin_texture
  ].filter(Boolean).join(' ')

  const caption = generateCaption(speech)

  // Determine tipo based on technical spec
  const techName = (technicalSpec.name || '').toLowerCase()
  const isSelfie = !techName.includes('third person') && !techName.includes('narrator') &&
                   !techName.includes('dialogue') && !techName.includes('scene') &&
                   !techName.includes('walk') && !techName.includes('cinematic') && !techName.includes('action') &&
                   !techName.includes('daughter')

  let tipo = 'solo'
  let cameraStyle = 'selfie'
  let isDaughter = false
  if (techName.includes('daughter')) {
    tipo = 'filha + pai (filha filma selfie com o pai e fala sobre ele)'
    cameraStyle = 'daughter selfie — both in frame'
    isDaughter = true
  } else if (techName.includes('third person') || techName.includes('narrator')) {
    tipo = 'narrador (terceira pessoa — filho/filha/colega filma o protagonista)'
    cameraStyle = 'third-person handheld by narrator'
  } else if (techName.includes('dialogue') || techName.includes('scene')) {
    tipo = 'mini-cena diálogo (voz off-camera + protagonista responde)'
    cameraStyle = 'cinematic close-up dialogue scene'
  } else if (techName.includes('walk') || techName.includes('cinematic') || techName.includes('action')) {
    tipo = 'cinematic action (câmera segue/enquadra o protagonista em movimento)'
    cameraStyle = 'cinematic tracking shot'
  }

  // --- FIX 0: Strip clothing/outfit from scenario description to avoid conflicts ---
  // The outfit is ALWAYS appended separately from the outfits collection.
  // If scenario_description also contains "wearing ..." it creates duplicate/conflicting clothing.
  let scenarioDesc = (scenario.scenario_description || '')
    .replace(/,?\s*wearing\s+[^,.]+(?:\.|,|$)/gi, match => {
      // Preserve the trailing period/comma if it exists
      const lastChar = match.trim().slice(-1)
      return lastChar === '.' ? '.' : ''
    })
    .replace(/\.\s*\./g, '.')
    .replace(/,\s*,/g, ',')
    .replace(/,\s*\./g, '.')
    .trim()

  // --- FIX 1: Clean scenario description based on camera style ---
  if (!isSelfie) {
    // Replace selfie references with cinematic equivalents — order matters: specific first, generic last
    scenarioDesc = scenarioDesc
      .replace(/camera\s+held\s+at\s+selfie\s+angle/gi, 'camera tracking at medium close-up')
      .replace(/holding\s+camera\s+for\s+selfie/gi, 'facing camera naturally')
      .replace(/,?\s*close\s+selfie\s+framing/gi, ', cinematic close-up framing')
      .replace(/,?\s*selfie\s+angle\s+(showing|with)/gi, ', camera facing him $1')
      .replace(/,?\s*(intimate|close|quiet|moody|epic|warm|paradise|dramatic|peaceful)\s+selfie\s+(with|at|from)/gi, ', $1 cinematic close-up $2')
      .replace(/,?\s*selfie\s+(with|at|from)/gi, ', cinematic framing $1')
      .replace(/,?\s*(close\s+)?selfie\s*(framing|angle|pose|shot)?[.,]?/gi, ', cinematic close-up.')
      .replace(/\.\s*\./g, '.')
      .replace(/,\s*\./g, '.')
      .replace(/,\s*,/g, ',')
      .trim()
  }

  // --- FIX 2: Adapt tech spec text to match actual scenario environment ---
  let techText = technicalSpec.technical_text || ''
  const scenarioName = scenario.scenario_name || ''
  const envType = scenario.environment_type || ''
  const isIndoor = envType === 'indoor'

  if (!isSelfie) {
    // Replace generic environment lists with actual scenario context
    techText = techText
      .replace(
        /in his environment \([^)]+\)/gi,
        `in his environment (${scenarioName})`
