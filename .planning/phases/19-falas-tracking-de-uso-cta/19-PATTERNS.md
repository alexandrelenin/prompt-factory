# Phase 19: Falas: Tracking de Uso + CTA - Pattern Map

**Mapped:** 2026-06-12
**Files analyzed:** 5
**Analogs found:** 5 / 5

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `src/lib/promptEngine.js` | utility (engine) | transform + CRUD-read | `src/lib/promptEngine.js` (si mismo — extend in-place) | exact |
| `src/pages/BulkGenerator.jsx` | component (orchestrator) | batch + CRUD-write | `src/pages/BulkGenerator.jsx` (si mismo — extend in-place) | exact |
| `src/pages/Speeches.jsx` | component (CRUD) | CRUD + request-response | `src/pages/Speeches.jsx` (si mismo — extend in-place) | exact |
| `src/pages/GeneratedPrompts.jsx` | component (CRUD) | CRUD-read + transform | `src/pages/GeneratedPrompts.jsx` (si mismo — extend in-place) | exact |
| `api/server.js` | service (AI backend) | request-response | `api/server.js` (si mismo — extend in-place) | exact |

Todos os arquivos da Phase 19 são modificações de arquivos existentes — sem arquivos novos. O analog de cada um é o próprio arquivo.

---

## Pattern Assignments

### `src/lib/promptEngine.js` (utility, transform)

**Arquivo:** `/home/alex/projects/prompt-factory/src/lib/promptEngine.js`
**Linhas totais:** 582

#### Assinatura atual de `generateSlotPrompt` (linhas 328–348)

```js
export function generateSlotPrompt({
  persona,
  page,
  scenarios,
  speeches,
  outfits,
  technicalSpecs,
  intensities,
  usedSpeechIds,        // <-- Set já recebido por parâmetro; Phase 19 semeia com use_count>0
  usedScenarioCount,
  leanMode = false,
  slotBucket = null,
  emotionCategories = [],
  formality = null,
  usedOutfitCount = {},
  prevPair = null,
}) {
```

**Novos parâmetros a adicionar** (D-08, D-09, D-10):

```js
  aiSessionSpeechIds = new Set(),  // IDs de falas salvas na sessão IA atual
  allowRepeat = false,             // camada de repetidas (D-06)
```

#### Ladder de falas atual (linhas 410–445) — onde inserir camada IA

```js
// Camada NOVA (antes de tudo): IA da sessão que passam nos filtros de slot
// Inserir ANTES do bloco "if (slotEmotions.length > 0)"

// [NOVO - camada 0] Falas IA da sessão (D-08, D-09, D-10)
if (aiSessionSpeechIds.size > 0) {
  const aiPool = poolSpeeches.filter(s =>
    aiSessionSpeechIds.has(s.id) && !usedSpeechIds.has(s.id)
  )
  // Aplica filtros de slot normais (D-10: prioridade IA não fura coerência)
  const aiFiltered = slotEmotions.length > 0
    ? aiPool.filter(s => slotEmotions.includes(s.emotion_category) && intensities.includes(s.intensity_level))
    : aiPool.filter(s => intensities.includes(s.intensity_level))
  if (aiFiltered.length > 0) {
    availableSpeeches = aiFiltered
    // sortear random dentro da camada (D-09 preserva variedade)
    const speech = availableSpeeches[Math.floor(Math.random() * availableSpeeches.length)]
    // ... resto do fluxo de sorteio
  }
}
```

#### Ladder existente com emoção (linhas 412–445) — extensão para camada repetidas

```js
// Ao final da ladder de emoção existente, ANTES do return:
// [NOVO - camada repetidas] Só com confirmação D-06
if (!availableSpeeches?.length && allowRepeat) {
  const dateOrMin = (s) => s.last_used_at ? new Date(s.last_used_at).getTime() : 0
  availableSpeeches = poolSpeeches
    .filter(s => usedSpeechIds.has(s.id))
    .sort((a, b) => (a.use_count - b.use_count) || (dateOrMin(a) - dateOrMin(b)))
}
```

#### `generateRandomPrompt` — dedup atual a substituir (linhas 538–553)

```js
// PADRÃO ATUAL (a ser substituído — dedup por histórico 7 dias):
const recentSpeechIds = prompts
  .filter(p => p.page_id === pageId && new Date(p.production_date) >= sevenDaysAgo)
  .map(p => p.speech_id)

let availableSpeeches = pageSpeaches.filter(s => !recentSpeechIds.includes(s.id))
if (availableSpeeches.length === 0) availableSpeeches = pageSpeaches

// SUBSTITUIR POR (D-04 — dedup global via use_count):
// Buscar IDs usados do PB internamente (função já é async)
const usedPbSpeeches = await pb.collection('speeches').getFullList({
  filter: 'use_count > 0',
  fields: 'id',
  requestKey: 'random-used-speech-ids',
})
const globalUsedIds = new Set(usedPbSpeeches.map(s => s.id))
let availableSpeeches = pageSpeaches.filter(s => !globalUsedIds.has(s.id))
if (availableSpeeches.length === 0) availableSpeeches = pageSpeaches
```

**Import necessário em promptEngine.js:**

```js
// Adicionar ao topo (ao lado do import existente de storage)
import pb from './pb'
```

---

### `src/pages/BulkGenerator.jsx` (component, batch + CRUD-write)

**Arquivo:** `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx`
**Linhas totais:** 825

#### Padrão de estado atual — onde adicionar estados novos (linhas 22–40)

```jsx
// Estado existente relevante:
const [generated, setGenerated] = useState([])
const [generating, setGenerating] = useState(false)
const [submitting, setSubmitting] = useState(false)
const [saveError, setSaveError] = useState('')
const [aiStatus, setAiStatus] = useState('')

// NOVOS estados Phase 19:
const [aiSessionSpeechIds, setAiSessionSpeechIds] = useState(new Set()) // D-08
const [poolGaps, setPoolGaps] = useState([])         // resultado do checkPool
const [showPoolWarning, setShowPoolWarning] = useState(false)  // modal bloqueante SPK-03
const [allowRepeat, setAllowRepeat] = useState(false)          // D-06
const [saveProgress, setSaveProgress] = useState('')  // "X de Y salvos" FIX-05
```

#### Padrão de import do SDK direto — já usado na fase de geração

```jsx
// BulkGenerator importa storage (addItem), não pb diretamente.
// Para seed global, adicionar import direto do pb:
import pb from '../lib/pb'
// (storage.js já importa de './pb'; BulkGenerator pode importar junto)
```

#### useCollection pattern existente (linhas 46–56) — adicionar sem mudar o padrão

```jsx
// Padrão existente (copiar para speeches — já existente):
const { data: speechesRaw, loading: lSpeeches, error: eSpeeches, refetch: refetchSpeeches } = useCollection('speeches')

// GeneratedPrompts já usa: const { data: existingPromptsData } = useCollection('generated_prompts')
// Padrão para hooks não-bloqueantes: sem loading guard, só data
```

#### Seed global — onde inserir em `generateBulk` (antes da linha 171)

```jsx
// PADRÃO ATUAL — dedup por 7 dias (linhas 172–176):
const existingPrompts = existingPromptsData ?? []
const targetDates = getTargetDates()
const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)

// SUBSTITUIR seed dentro do loop de páginas (linha 264):
// const usedSpeechIds = new Set(
//   existingPrompts
//     .filter(p => p.page_id === page.id && new Date(p.production_date) >= sevenDaysAgo)
//     .map(p => p.speech_id)
// )

// POR seed global ANTES dos loops de páginas (D-11):
const usedPbSpeeches = await pb.collection('speeches').getFullList({
  filter: 'use_count > 0',
  fields: 'id',
  requestKey: 'seed-used-speeches',
})
const globalUsedSpeechIds = new Set(usedPbSpeeches.map(s => s.id))
// Compartilhado entre TODAS as páginas da rodada:
const usedSpeechIds = new Set(globalUsedSpeechIds)
```

#### Save de falas IA — onde capturar IDs (linhas 144–161)

```jsx
// PADRÃO ATUAL (linha 159):
await Promise.all(aiSpeeches.map(s => addItem('speeches', s)))
refetchSpeeches()
setAiStatus(`✅ ${aiSpeeches.length} falas novas geradas e salvas!`)

// ADICIONAR após o Promise.all de falas IA (D-08):
// Capturar IDs das falas salvas na sessão para prioridade
const savedAiRecords = await Promise.allSettled(
  aiSpeeches.map(s => addItem('speeches', s))
)
const newAiIds = new Set(
  savedAiRecords
    .filter(r => r.status === 'fulfilled')
    .map(r => r.value.id)
)
setAiSessionSpeechIds(prev => new Set([...prev, ...newAiIds]))
```

#### `saveAll()` — pattern atual a substituir com chunking (linhas 397–411)

```jsx
// PADRÃO ATUAL (sem chunking — a substituir):
async function saveAll() {
  setSaveError('')
  setSubmitting(true)
  try {
    const toSave = generated.filter(g => !g.saved).map(g => ({ ...g.promptData }))
    // TODO (Assumption A2): chunk into batches of 10
    await Promise.all(toSave.map(p => addItem('generated_prompts', p)))
    setGenerated(prev => prev.map(g => ({ ...g, saved: true })))
    setSavedAll(true)
  } catch (err) {
    setSaveError(mapPbError(err).message)
  } finally {
    setSubmitting(false)
  }
}

// NOVO PADRÃO com chunking + allSettled + tracking (D-01, D-03, FIX-05):
async function saveAll() {
  setSaveError('')
  setSubmitting(true)
  setSaveProgress('')
  const CHUNK = 10
  const toSave = generated.filter(g => !g.saved)
  let saved = 0, failed = 0

  try {
    for (let i = 0; i < toSave.length; i += CHUNK) {
      const batch = toSave.slice(i, i + CHUNK)
      const results = await Promise.allSettled(
        batch.map(g => addItem('generated_prompts', g.promptData))
      )

      for (let j = 0; j < results.length; j++) {
        const r = results[j]
        const g = batch[j]
        if (r.status === 'fulfilled') {
          saved++
          // D-03: só marca uso das falas cujos prompts foram salvos com sucesso
          if (g.promptData.speech_id) {
            // Nunca incluir owner no update de speeches (gotcha PB — speeches não é OWNED)
            updateItem('speeches', g.promptData.speech_id, {
              use_count: (g.speech?.use_count || 0) + 1,
              last_used_at: new Date().toISOString(),
            }).catch(() => {}) // não-fatal: log e segue
          }
          setGenerated(prev => prev.map(item =>
            item === g ? { ...item, saved: true } : item
          ))
        } else {
          failed++
        }
      }
      setSaveProgress(`${saved} de ${toSave.length} salvos...`)
    }

    setSavedAll(saved > 0)
    if (failed > 0) setSaveError(`${saved} salvos, ${failed} falharam`)
    else setSaveProgress(`${saved} salvos!`)
  } catch (err) {
    setSaveError(mapPbError(err).message)
  } finally {
    setSubmitting(false)
  }
}
```

#### Pool check — função a adicionar (SPK-03, D-05)

```jsx
// Calcular gaps de pool usando speechesRaw (já carregado via useCollection — sem novo fetch)
function checkPool(pagesToGenerate, qty) {
  const gaps = []
  for (const page of pagesToGenerate) {
    const persona = personas.find(p => p.id === page.persona_id)
    if (!persona) continue
    // Filtrar localmente — speechesRaw já tem todos os campos incluindo use_count
    const eligible = (speechesRaw ?? []).filter(s =>
      s.status === 'active' &&
      s.use_count === 0 &&
      (s.archetype === persona.archetype || !s.archetype) &&
      s.language === page.language
    )
    const needed = qty > 0 ? qty : (page.daily_video_goal || 5)
    if (eligible.length < needed) {
      gaps.push({ pageName: page.page_name, available: eligible.length, needed })
    }
  }
  return gaps  // [] = tudo ok
}
```

#### Modal bloqueante de pool — padrão de modal existente (linhas 797–822)

```jsx
// Padrão de modal existente (viewPrompt modal — copiar estrutura):
{showPoolWarning && (
  <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
    <div className="bg-dark-800 border border-dark-600 rounded-xl w-full max-w-md p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold">Pool insuficiente</h2>
        <button onClick={() => setShowPoolWarning(false)}><X className="w-5 h-5 text-gray-400" /></button>
      </div>
      <div className="space-y-2 mb-4">
        {poolGaps.map(gap => (
          <p key={gap.pageName} className="text-sm text-brand-yellow">
            {gap.pageName}: {gap.available} falas únicas para {gap.needed} prompts
          </p>
        ))}
      </div>
      <div className="flex gap-3">
        <button
          onClick={() => { setAllowRepeat(false); setShowPoolWarning(false); /* gera só o disponível */ }}
          className="btn-secondary flex-1"
        >
          Gerar só o que dá ({poolGaps.reduce((a, g) => a + g.available, 0)} falas únicas)
        </button>
        <button
          onClick={() => { setAllowRepeat(true); setShowPoolWarning(false); /* continua com repetidas */ }}
          className="btn-primary flex-1"
        >
          Repetir (menos usadas primeiro)
        </button>
      </div>
    </div>
  </div>
)}
```

#### `cta_type` no payload de falas IA (Pitfall 5 — linha ~148–157)

```jsx
// PADRÃO ATUAL (linha 148–157) — sem cta_type:
aiSpeeches = data.speeches.map((s, i) => ({
  speech_code: `${nextCode}-${i}`,
  speech_text: s.speech_text,
  language: 'Spanish',
  emotion_category: s.emotion_category,
  intensity_level: s.intensity_level,
  engagement_goal: s.engagement_goal,
  target_audience: 'Mujeres 40+',
  status: 'active',
}))

// ADICIONAR campo cta_type (SPK-05):
  cta_type: s.cta_type || '',   // campo que o SYSTEM_PROMPT passará a retornar
```

---

### `src/pages/Speeches.jsx` (component, CRUD)

**Arquivo:** `/home/alex/projects/prompt-factory/src/pages/Speeches.jsx`
**Linhas totais:** 439

#### Array CATEGORIES — onde adicionar 'pega' (linha 11)

```jsx
// PADRÃO ATUAL:
const CATEGORIES = ['conexão emocional', 'curiosidade', 'romance', 'sedução leve', 'vulnerabilidade', 'nostalgia', 'pergunta direta']

// ADICIONAR 'pega' (SPK-06):
const CATEGORIES = ['conexão emocional', 'curiosidade', 'romance', 'sedução leve', 'vulnerabilidade', 'nostalgia', 'pergunta direta', 'pega']
```

#### Banner de pool — inserir após o header (linhas 151–168)

```jsx
// Calcular a partir de speeches já carregado (useCollection linha 21) — sem novo fetch
// Thresholds de cor: verde >200, amarelo 50–200, vermelho <50 (D-10 Phase 18)
const availableCount = (speeches ?? []).filter(s => s.use_count === 0 && s.status === 'active').length
const poolColor = availableCount > 200 ? 'text-brand-green' : availableCount >= 50 ? 'text-brand-yellow' : 'text-brand-red'

// JSX — inserir antes dos Filters (linha 174), após o inlineError:
<div className="flex items-center gap-3 mb-4 p-3 bg-dark-800 rounded-lg border border-dark-600">
  <span className={`text-lg font-bold ${poolColor}`}>{availableCount}</span>
  <span className="text-sm text-gray-400">falas disponíveis (nunca usadas)</span>
  <button
    onClick={() => setShowAiModal(true)}
    className="ml-auto btn-secondary text-xs flex items-center gap-2"
  >
    <Sparkles className="w-3 h-3" /> Gerar mais com IA
  </button>
</div>
```

#### `cta_type` no payload de addItem (linhas 75–84)

```jsx
// PADRÃO ATUAL (linha 75–84):
const aiSpeeches = data.speeches.map((s, i) => ({
  speech_code: `AI${nextCode + i}`,
  speech_text: s.speech_text,
  language: 'Spanish',
  emotion_category: s.emotion_category,
  intensity_level: s.intensity_level,
  engagement_goal: s.engagement_goal,
  target_audience: 'Mujeres 40+',
  status: 'active',
}))

// ADICIONAR cta_type (SPK-05):
  cta_type: s.cta_type || '',
```

#### Padrão de chunking para save de falas IA (linhas 87–95)

```jsx
// PADRÃO ATUAL (sem chunking):
await Promise.all(aiSpeeches.map(s => addItem('speeches', s)))
refetch()
setAiResult({ count: aiSpeeches.length, cost: data.usage?.estimated_cost })

// NOVO com chunking + allSettled (FIX-05):
const CHUNK = 10
let savedCount = 0
for (let i = 0; i < aiSpeeches.length; i += CHUNK) {
  const batch = aiSpeeches.slice(i, i + CHUNK)
  const results = await Promise.allSettled(batch.map(s => addItem('speeches', s)))
  savedCount += results.filter(r => r.status === 'fulfilled').length
}
refetch()
setAiResult({ count: savedCount, cost: data.usage?.estimated_cost })
```

---

### `src/pages/GeneratedPrompts.jsx` (component, CRUD-read + transform)

**Arquivo:** `/home/alex/projects/prompt-factory/src/pages/GeneratedPrompts.jsx`
**Linhas totais:** 195

#### Padrão de useCollection auxiliar (linhas 31–34)

```jsx
// PADRÃO EXISTENTE — hooks auxiliares não-fatais (pages, personas):
const { data: prompts, loading, error, refetch } = useCollection('generated_prompts')
const { data: pages } = useCollection('pages')
const { data: personas } = useCollection('personas')

// ADICIONAR speeches para join local (SPK-07):
const { data: speeches } = useCollection('speeches')
```

#### Join local de speech — padrão de join já usado para pages/personas (linha 129)

```jsx
// PADRÃO EXISTENTE para join local (linha 129):
const pageName = pages?.find(p => p.id === prompt.page_id)?.page_name ?? prompt.page_id

// REPLICAR para speech (SPK-07):
const speechRecord = speeches?.find(s => s.id === prompt.speech_id)
// Exibir no card: speechRecord?.speech_code + speechRecord?.speech_text (truncado)
```

#### Filtro por speech — padrão de estado de filtro (linhas 37–40)

```jsx
// PADRÃO EXISTENTE de filtros:
const [filterStatus, setFilterStatus] = useState('')
const [filterPage, setFilterPage] = useState('')

// ADICIONAR filtro por speech_id (SPK-07):
const [filterSpeech, setFilterSpeech] = useState('')

// No filtro (linhas 52–58):
const filtered = prompts
  .filter(p => {
    if (filterStatus && p.status !== filterStatus) return false
    if (filterPage && p.page_id !== filterPage) return false
    if (filterSpeech && p.speech_id !== filterSpeech) return false  // NOVO
    return true
  })
  // sort existente mantido
```

#### Exibição no card — padrão existente (linhas 132–142)

```jsx
// PADRÃO EXISTENTE — metadados no card:
<div className="flex items-center gap-3 mb-1">
  <span className={`text-xs px-2 py-0.5 rounded ${STATUS_COLORS[prompt.status]}`}>{prompt.status}</span>
  {pageName && <span className="text-xs text-gray-500">{pageName}</span>}
  {personaName && <span className="text-xs text-gray-500">· {personaName}</span>}
  {prompt.post_slot && <span className="text-xs text-brand-yellow">· Slot: {prompt.post_slot}</span>}
</div>

// ADICIONAR após post_slot (SPK-07):
{speechRecord && (
  <span className="text-xs text-gray-500 font-mono">· {speechRecord.speech_code}: "{speechRecord.speech_text?.substring(0, 40)}..."</span>
)}
```

---

### `api/server.js` (service, request-response)

**Arquivo:** `/home/alex/projects/prompt-factory/api/server.js`
**Linhas relevantes:** 79–105 (SYSTEM_PROMPT) + 126–165 (generateBatch schema)

#### SYSTEM_PROMPT atual — onde inserir instrução de CTA (linhas 79–105)

```js
// PADRÃO ATUAL — SYSTEM_PROMPT sem menção a cta_type (linha 79):
const SYSTEM_PROMPT = `Eres un copywriter experto en engagement para Reels de Instagram.
...
- Incluye variedad: preguntas, afirmaciones, provocaciones, confesiones, retos
...` + guideSection

// ADICIONAR instrução de cta_type logo antes de guideSection (SPK-05):
const CTA_INSTRUCTION = `

CALL TO ACTION EMBUTIDO (campo cta_type):
Cada frase deve ter um CTA embutido de forma natural no próprio conteúdo da fala. 
Classifique em uma das categorias abaixo e retorne no campo cta_type:
- pergunta_ab: frase que termina em pergunta A ou B ("¿Prefieres X o Y?")
- opiniao_direta: convite direto a comentar opinião ("Dime qué piensas" / "Cuéntame")  
- experiencia: convida a compartilhar experiência pessoal ("¿Alguna vez sentiste...?")
- desafio: reto gentil ao espectador — usar com peso MENOR (máximo 20% das falas)

NUNCA use CTAs explícitos tipo "comenta abajo", "dale like", "sigue mi cuenta" — o CTA deve ser a emoção da própria fala que convida à resposta.`
```

#### Schema do `generateBatch` — onde adicionar campo `cta_type` (linhas 140–165)

```js
// PADRÃO ATUAL — schema sem cta_type (linhas 147–162):
schema: {
  type: 'object',
  properties: {
    speeches: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          speech_text: { type: 'string' },
          emotion_category: { type: 'string', enum: CANONICAL_EMOTIONS },
          intensity_level: { type: 'integer', enum: [1, 2, 3, 4] },
          engagement_goal: { type: 'string' },
        },
        required: ['speech_text', 'emotion_category', 'intensity_level', 'engagement_goal'],
        additionalProperties: false,
      },
    },
  },
  required: ['speeches'],
  additionalProperties: false,
},

// ADICIONAR cta_type ao schema (SPK-05):
          cta_type: {
            type: 'string',
            enum: ['pergunta_ab', 'opiniao_direta', 'experiencia', 'desafio']
          },
// E adicionar 'cta_type' ao array 'required'
```

---

## Shared Patterns

### updateItem sem owner (Pitfall PB — CRÍTICO)

**Fonte:** `/home/alex/projects/prompt-factory/src/lib/storage.js` (linhas 77–85) + comentários
**Aplicar a:** Qualquer update de `speeches` no BulkGenerator e Speeches

```js
// storage.js já passa { requestKey: null } para evitar auto-cancelamento paralelo.
// speeches NÃO está em OWNED → injectOwner não injeta owner automaticamente.
// MAS: nunca incluir 'owner' no patch manualmente — updateRule PB rejeita com 404.
await updateItem('speeches', speechId, {
  use_count: newCount,       // só campos permitidos
  last_used_at: isoString,   // nunca: owner, id, ou campos readonly
})
```

### Promise.allSettled com chunking (FIX-05)

**Fonte:** Padrão estabelecido — TODOs "Assumption A2" em BulkGenerator (linha 158) e Speeches (linha 86)
**Aplicar a:** `saveAll()` em BulkGenerator + save de falas IA em BulkGenerator e Speeches

```js
const CHUNK = 10
for (let i = 0; i < items.length; i += CHUNK) {
  const batch = items.slice(i, i + CHUNK)
  const results = await Promise.allSettled(batch.map(item => addItem(collection, item)))
  // processar fulfilled/rejected individualmente
}
```

### Modal estilizado (sem window.confirm)

**Fonte:** `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx` (linhas 797–822) — viewPrompt modal
**Aplicar a:** Modal de pool warning (SPK-03) + qualquer aviso bloqueante

```jsx
// Estrutura padrão do projeto:
<div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
  <div className="bg-dark-800 border border-dark-600 rounded-xl w-full max-w-md p-6">
    <div className="flex items-center justify-between mb-4">
      <h2 className="text-lg font-bold">Título</h2>
      <button onClick={onClose}><X className="w-5 h-5 text-gray-400" /></button>
    </div>
    {/* conteúdo */}
    <div className="flex gap-3 mt-4">
      <button className="btn-secondary flex-1">Secundário</button>
      <button className="btn-primary flex-1">Primário</button>
    </div>
  </div>
</div>
```

### Thresholds de cor do pool (Phase 18 D-10)

**Fonte:** CONTEXT.md Phase 18 D-10 (carryforward)
**Aplicar a:** Banner de pool em Speeches.jsx + qualquer exibição de contagem de pool

```jsx
const poolColor = count > 200 ? 'text-brand-green'
  : count >= 50 ? 'text-brand-yellow'
  : 'text-brand-red'
```

### useCollection hook não-bloqueante (auxiliar)

**Fonte:** `/home/alex/projects/prompt-factory/src/pages/GeneratedPrompts.jsx` (linhas 33–34) + BulkGenerator (linha 54)
**Aplicar a:** `speeches` em GeneratedPrompts (SPK-07)

```jsx
// Hooks auxiliares: sem loading/error guard próprio — data pode ser null inicial
const { data: pages } = useCollection('pages')      // não destrói o loading principal
const { data: personas } = useCollection('personas')
// NOVO: const { data: speeches } = useCollection('speeches')
```

### Filtro local via .filter() em array já carregado

**Fonte:** Padrão usado em BulkGenerator (linha 62–65), Speeches (linhas 102–106), GeneratedPrompts (linhas 52–58)
**Aplicar a:** Pool check em BulkGenerator (speechesRaw), Banner pool em Speeches (speeches), Join speech em GeneratedPrompts

```js
// Preferir filtro in-memory quando o array já está carregado via useCollection
// — evita fetch extra para 2000 registros com campos pequenos
const available = speechesRaw.filter(s =>
  s.status === 'active' && s.use_count === 0 && ...
)
```

### Sort com normalização de last_used_at vazio (Pitfall 1 do RESEARCH)

**Fonte:** RESEARCH.md Pitfall 1
**Aplicar a:** Ordenação da camada de repetidas em promptEngine.js (D-06)

```js
// last_used_at pode ser "" (string vazia) — new Date("") retorna NaN
const dateOrMin = (s) => s.last_used_at ? new Date(s.last_used_at).getTime() : 0
speeches.sort((a, b) =>
  (a.use_count - b.use_count) || (dateOrMin(a) - dateOrMin(b))
)
```

### Importação direta do pb (para queries custom fora de useCollection)

**Fonte:** `/home/alex/projects/prompt-factory/src/lib/storage.js` (linha 40) + useCollection.js (linha 37)
**Aplicar a:** Seed global em BulkGenerator, dedup em generateRandomPrompt

```js
import pb from '../lib/pb'  // ou './pb' (relativo ao arquivo)

// Query mínima — fields: 'id' para trafegar só o necessário
const usedIds = await pb.collection('speeches').getFullList({
  filter: 'use_count > 0',
  fields: 'id',
  requestKey: 'seed-used-speeches',
})
```

---

## No Analog Found

Nenhum arquivo sem analog nesta fase — todas as modificações são extensões de arquivos existentes com padrões bem estabelecidos.

---

## Assumptions a Verificar Antes de Implementar

| # | Verificação | Onde checar | Impacto se falhar |
|---|------------|-------------|-------------------|
| A1 | `speechesRaw` (via useCollection) retorna campo `use_count` nos registros | Admin PB ou curl | Banner pool e checkPool ficam com contagem errada |
| A2 | `updateRule` de `speeches` permite update de `use_count`/`last_used_at` por usuário autenticado | Admin PB → Collections → speeches → API Rules | Tracking updates falham 403 silenciosamente |
| A3 | Chunk size 10 não aciona rate limiter do PB 0.38.2 | Teste de save com 10+ itens | Reduzir chunk para 5 se necessário |

---

## Metadata

**Scope de busca de analogs:** `/home/alex/projects/prompt-factory/src/` + `/home/alex/projects/prompt-factory/api/`
**Arquivos lidos:** 7 (promptEngine.js, storage.js, useCollection.js, BulkGenerator.jsx, Speeches.jsx, GeneratedPrompts.jsx, server.js)
**Data de extração:** 2026-06-12
