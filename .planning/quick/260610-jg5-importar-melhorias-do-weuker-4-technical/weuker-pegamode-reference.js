IMPORTANTE: NO copies estos ejemplos. INSPÍRATE en los patrones para crear frases NUEVAS y ORIGINALES.`

// Generate a batch of speeches (max 15 per call)
async function generateBatch(qty, category, intensity, existingSpeeches, competitorRefs = [], commentFocus = false, pegaMode = false) {
  const existingList = existingSpeeches.length > 0
    ? `\n\nFRASES QUE YA EXISTEN (NUNCA repitas ninguna):\n${existingSpeeches.slice(-50).map(s => `- "${s}"`).join('\n')}`
    : ''

  // Incluir referências reais do concorrente como contexto
  let refBlock = ''
  if (competitorRefs.length > 0) {
    const sample = competitorRefs
      .sort(() => Math.random() - 0.5)
      .slice(0, 30)
      .map(r => `- "${r}"`)
      .join('\n')
    refBlock = `\n\nREFERÊNCIAS REAIS DE CONTEÚDO VIRAL (descrições de Reels de um concorrente com ALTO engagement):
${sample}
IMPORTANTE: NÃO copie essas frases. Use como INSPIRAÇÃO para entender os padrões que funcionam (tom, estrutura, gatilhos emocionais). Crie frases 100% NOVAS e ORIGINAIS baseadas nesses padrões.`
  }

  const categoryInstruction = category
    ? `\nGENERA FRASES SOLO de la categoría: ${category}`
    : '\nGENERA FRASES variadas entre todas las categorías'

  const intensityInstruction = intensity
    ? `\nNivel de intensidad: ${intensity} (1=suave, 2=medio, 3=fuerte, 4=muy fuerte)`
    : '\nVaría los niveles de intensidad entre 1 y 3'

  const commentFocusInstruction = (commentFocus && !pegaMode)
    ? `\n\n🎯 MODO FOCO EN COMENTARIOS (PRIORIDAD MÁXIMA):
El objetivo #1 de CADA frase es PROVOCAR UN COMENTARIO. La frase debe TERMINAR con un GATILLO de respuesta de BAJO ESFUERZO que la mujer pueda responder en 1 segundo, SIN pensar.

FORMATOS DE GATILLO (varía entre ellos, NUNCA repitas siempre el mismo):
1. Encuesta binaria: "¿Café o vino?" / "¿Playa o montaña?" / "¿De día o de noche?" → respuesta de 1 palabra
2. Completar la frase: "El amor a los 40 es ____" / "Un hombre de verdad nunca ____" → ella completa
3. Una palabra / emoji: "Comenta SÍ si me entiendes" / "Déjame un 🖤 si estás de acuerdo"
4. Identidad fácil: "¿Desde qué ciudad me ves?" / "¿De qué país eres?" / "Dime tu edad y te sorprendo"
5. Elección A o B: "¿Eres del team A o del team B? Dímelo"
6. Sí/no directo y personal: "¿Estás sola esta noche?" / "¿Me darías una oportunidad?"

REGLAS DEL GATILLO (OBLIGATORIAS):
- La respuesta esperada debe ser de 1 a 3 palabras MÁXIMO (cuanto menos esfuerzo, MÁS comentarios)
- PROHIBIDO pedir historias largas, reflexiones profundas o "cuéntame tu experiencia" (eso MATA los comentarios)
- El gatillo debe sonar 100% natural dicho en voz alta a cámara, nunca forzado
- En este modo, "engagement_goal" SIEMPRE debe ser "comentário"`
    : ''

  const pegaInstruction = pegaMode
    ? `\n\n💬 MODO ESTILO PEGA (PRIORIDAD MÁXIMA):
El objetivo es una PREGUNTA EMOCIONAL que la haga PARARSE A PENSAR y dejar un comentario. Es una abordaje (cantada elegante) en forma de pregunta de opinión personal.

ESTRUCTURA:
- (OPCIONAL) Empieza con un saludo afectuoso seguido de "…": "Hola, hermosa…", "Oye, princesa…", "Hola, guapa…", "Hola, mi amor…", "Dime la verdad…", "Sé sincera…", "Dime una cosa…". VARÍA el saludo y en MUCHAS frases NO uses saludo: ve directo a la pregunta.
- Luego una PREGUNTA de opinión personal, corta y emocional, que SIEMPRE termina en "?".

GATILLO TEMÁTICO (obligatorio):
- Valora la MADUREZ y la EXPERIENCIA por encima de la juventud y la apariencia.
- Mezcla deseo + atracción + opinión personal + fantasía.
- Ángulos: experiencia vs juventud, qué cualidad de un hombre te hace suspirar, si la madurez vuelve más seductor a un hombre, qué hace inolvidable a un hombre.

TONO:
- Provocativo pero ELEGANTE. NUNCA vulgar ni sexual explícito.
- Máximo ~16 palabras. Debe sonar natural dicho en voz alta a cámara.

EJEMPLOS DE PATRÓN (NO los copies, inspírate para crear frases NUEVAS y ORIGINALES):
- "Hola, hermosa… ¿tú también crees que un hombre maduro sabe conquistar mejor?"
- "Hola, mi amor… ¿el encanto nace con la edad o con la actitud?"
- "Oye, princesa… ¿qué necesita un hombre para moverte por dentro?"
- "Dime la verdad… ¿una mirada intensa todavía te eriza la piel?"
- "Sé sincera… ¿qué hace que un hombre sea imposible de olvidar?"
- "¿Crees que la experiencia es más atractiva que la juventud?"
- "¿Qué cualidad te hace suspirar por un hombre?"

REGLAS (OBLIGATORIAS):
- En este modo, "engagement_goal" SIEMPRE debe ser "comentário".
- En este modo, "emotion_category" SIEMPRE debe ser "pega".
- Cada frase TERMINA con "?".`
    : ''

  const userPrompt = `Genera exactamente ${qty} frases nuevas y únicas.${categoryInstruction}${intensityInstruction}${commentFocusInstruction}${pegaInstruction}${refBlock}${existingList}

Responde SOLO con un JSON array. Formato:
[{"speech_text":"frase","emotion_category":"categoría","intensity_level":1,"engagement_goal":"comentário"}]`

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userPrompt }
    ],
    temperature: 0.95,
    max_tokens: 4000,
  })

  const content = completion.choices[0].message.content
  const jsonMatch = content.match(/\[[\s\S]*\]/)
  if (!jsonMatch) throw new Error('Failed to parse batch')

  return {
    speeches: JSON.parse(jsonMatch[0]),
    usage: completion.usage
  }
}

// Generate new speeches (handles large quantities via batching)
app.post('/api/generate-speeches', authMiddleware, async (req, res) => {
  try {
    const { quantity = 10, category, intensity, existingSpeeches = [], competitorRefs = [], commentFocus = false, pegaMode = false } = req.body
    const BATCH_SIZE = 15
    const batches = Math.ceil(quantity / BATCH_SIZE)
