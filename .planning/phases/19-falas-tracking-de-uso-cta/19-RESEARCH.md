# Phase 19: Falas: Tracking de Uso + CTA - Research

**Researched:** 2026-06-12
**Domain:** Dedup global de falas (PocketBase + React state), pool check pré-geração, priorização IA da sessão, banner de pool, auditoria GeneratedPrompts, chunking/allSettled
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** Fala marcada como usada no momento do save do prompt (saveAll/save individual). Gerar e descartar NÃO queima a fala.
- **D-02:** Prompt rejeitado ou deletado não libera a fala — uma vez salva num prompt, fica fora do sorteio para sempre. Sem decremento/rollback.
- **D-03:** Em save de lote parcial (chunking/allSettled), marca uso apenas das falas cujos prompts foram persistidos com sucesso.
- **D-04:** Dedup é GLOBAL — qualquer página/persona, cross-session, em TODOS os paths: bulk páginas, persona-only, `generateRandomPrompt`.
- **D-05:** Pool check por página/persona antes da rodada: pool elegível = `use_count === 0`, comparado à quantidade pedida. Aviso bloqueante lista onde falta.
- **D-06:** Ao confirmar repetição: menos usada primeiro, empate por `last_used_at` mais antigo. Nunca usadas antes de qualquer repetição.
- **D-07:** Ao NÃO confirmar: gera só o que dá com falas únicas e para. Alex completa depois.
- **D-08:** "Falas IA da rodada" = IDs salvos na sessão atual do Bulk em memória. Fechou a tela, acabou a prioridade.
- **D-09:** Seleção em camadas: (1) IA da rodada → (2) nunca usadas → (3) repetidas (só com confirmação). Dentro de cada camada: sorteio random.
- **D-10:** Falas IA da rodada respeitam os filtros de slot (emoção, intensidade, arquétipo, idioma).
- **D-11:** Dedup cross-página: Set de usedSpeechIds compartilhado entre todas as páginas da rodada (não um Set por página).

### Claude's Discretion

- **SPK-05 (SYSTEM_PROMPT):** Atualizar `/api/generate-speeches` em `api/server.js` para gerar falas com CTA embutido variado usando `cta_type` (pergunta_ab, opiniao_direta, experiencia, desafio), peso menor em "desafio". Persistir `cta_type` no save das falas IA.
- **SPK-06 (banner Speeches):** Formato do banner de pool disponível + atalho "Gerar mais com IA" + categoria "pega" nos filtros. Reusar thresholds de cor da Phase 18 D-10: verde >200, amarelo 50–200, vermelho <50.
- **SPK-07 (auditoria GeneratedPrompts):** Como exibir/filtrar `speech_id` — hoje a tela não mostra nada da fala.
- **FIX-05 (chunking):** Tamanho de chunk, allSettled, contagem "X de Y salvos" no Bulk (saveAll + save de falas IA) e Speeches.
- **UI do aviso bloqueante (SPK-03):** Modal estilizado, sem `window.confirm`, consistente com padrão Phase 18/FIX-04.

### Deferred Ideas (OUT OF SCOPE)

Nenhum.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| SPK-01 | Fala marcada como usada e nunca mais sorteada (dedup global, cross-session, todos os paths) | Campos `use_count`/`last_used_at` existem em prod. Engine já recebe `usedSpeechIds` por parâmetro. Extensão: seed o Set com `use_count > 0` do PB antes de gerar. |
| SPK-03 | Pool check pré-geração com aviso bloqueante "X únicas para Y prompts" | Requer fetch de `speeches?filter=use_count=0` agrupado por archetype+idioma antes de `generateBulk`. Modal estilizado pré-geração. |
| SPK-04 | Falas IA da rodada com prioridade máxima; pool em camadas; dedup cross-página na mesma rodada | Estado em memória `aiSpeechIds` no BulkGenerator. Reescrever seed do `usedSpeechIds` para ser global (antes do loop de páginas). |
| SPK-05 | `cta_type` em `speeches` + SYSTEM_PROMPT gera CTAs variados sem "te atreves" | Campo `cta_type` existe em prod (todos `""` — nenhuma fala tem valor ainda). SYSTEM_PROMPT em `api/server.js` linha ~79. |
| SPK-06 | Tela Speeches: banner pool disponível + atalho "Gerar mais com IA" + categoria "pega" nos filtros | Filtros atuais em `CATEGORIES` array (linha 11 de Speeches.jsx). `pegaMode` já existe no modal IA mas não no filtro. |
| SPK-07 | GeneratedPrompts: exibir e filtrar a fala usada (`speech_id`) | Tela atual não tem filtro por `speech_id` nem exibe texto da fala. Campo `speech_id` presente nos prompts em prod. |
| FIX-05 | Saves de lote com chunking/allSettled + contagem "X de Y salvos" (Bulk + Speeches) | `saveAll()` e save de falas IA em Bulk usam `Promise.all` sem chunking. TODOs "Assumption A2" no código anteveem isso. Speeches.jsx também tem `Promise.all`. |
</phase_requirements>

---

## Summary

A Phase 19 é uma fase de **lógica de engine + UX de gestão de pool**. Não há dependências externas novas — toda a infra (PocketBase com campos `last_used_at`, `use_count`, `cta_type` em prod, SDK `pocketbase@0.27.0`, React 18 + Vite) já está operacional desde a Phase 17.

O núcleo do trabalho é em dois lugares: (1) `promptEngine.js` — substituir o dedup baseado em histórico de 7 dias por dedup baseado em `use_count > 0` (global, persistido), adicionando a camada de prioridade para falas IA da sessão; (2) `BulkGenerator.jsx` — adicionar pool check pré-geração, estado de sessão para IDs de falas IA, modal de aviso bloqueante, lógica de save em chunks com allSettled que atualiza `use_count`/`last_used_at` nas falas salvas com sucesso.

O estado do banco confirmado em prod: 2027 falas ativas, 206 com `use_count > 0` (backfill Phase 17), 1752–1760 com `use_count = 0` por archetype (pool abundante). `last_used_at` está vazio em todos (campo existe, nunca foi preenchido — backfill gravou `use_count` mas não a data). `cta_type` está vazio em todas as 2027 falas (campo existe, sem valor ainda).

**Recomendação principal:** O dedup global entra como seed do `usedSpeechIds` Set a partir das falas com `use_count > 0` — sem mudar a assinatura do engine. O save com tracking é um update em `speeches` após cada prompt salvo com sucesso, tomando cuidado com o gotcha PB (nunca incluir `owner` no body do update).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Dedup de falas (seed do Set) | Frontend (BulkGenerator) | — | O Set é construído em memória antes do loop de geração; o PB apenas fornece os IDs usados via query |
| Tracking de uso (update use_count + last_used_at) | Frontend (BulkGenerator.saveAll) | — | Acontece no momento do save do prompt; o frontend já tem o `speech.id` de cada resultado gerado |
| Pool check pré-geração | Frontend (BulkGenerator) | — | Precisa dos counts por archetype+idioma+page; calculado antes de chamar generateBulk |
| Aviso bloqueante de pool | Frontend (BulkGenerator modal) | — | UX interna da tela |
| Prioridade IA da sessão | Frontend (BulkGenerator state + engine) | — | Estado em memória (`aiSpeechIds`) + nova camada na ladder do engine |
| Geração de CTA variado (SPK-05) | Backend (api/server.js SYSTEM_PROMPT) | — | SYSTEM_PROMPT controla o que a IA gera |
| Persistência de cta_type | Frontend (BulkGenerator + Speeches) | — | Já está no payload do addItem em Speeches; precisa ser adicionado no BulkGenerator ao salvar falas IA |
| Banner pool Speeches | Frontend (Speeches.jsx) | PocketBase (query count) | Banner precisa de count de falas use_count=0; filtrar localmente do speechesRaw já carregado |
| Filtro "pega" em Speeches | Frontend (Speeches.jsx) | — | Adicionar `pega` ao array CATEGORIES |
| Auditoria speech em GeneratedPrompts | Frontend (GeneratedPrompts.jsx) | PocketBase (join via expand) | Exibir speech_text requer ou `expand=speech_id` na query ou join local com speeches carregados |

---

## Standard Stack

### Core (nada novo a instalar — stack completa já em prod)

| Biblioteca | Versão | Propósito | Status |
|------------|--------|-----------|--------|
| pocketbase (JS SDK) | 0.27.0 | CRUD + update de speeches (`use_count`, `last_used_at`) | Já instalado |
| React 18 | 18.x | Estado de sessão (`aiSpeechIds`), modal de aviso | Já instalado |
| Vite 6 | 6.x | Build | Já instalado |

**Nenhum pacote novo nesta fase.** [VERIFIED: codebase — package.json]

### Patterns de PocketBase relevantes nesta fase

**Update de campo sem `owner` no body:** [ASSUMED — memória do projeto + pitfall documentado]
```js
// CORRETO: nunca incluir owner no patch de speeches/generated_prompts
await updateItem('speeches', speech.id, {
  use_count: (speech.use_count || 0) + 1,
  last_used_at: new Date().toISOString(),
})

// ERRADO: incluir owner → PocketBase retorna 404
await updateItem('speeches', speech.id, { owner: '...', use_count: 1 })
```

**Query de pool disponível (use_count=0):**
```js
// Falas nunca usadas para um archetype + language
pb.collection('speeches').getList(1, 1, {
  filter: `status='active' && use_count=0 && (archetype='${arch}' || archetype='') && language='${lang}'`,
  requestKey: `pool-check-${arch}-${lang}`
})
```

**Sort por "menos usada, mais antiga" para repetição (D-06):**
```js
// Camada 3: repetidas, só com confirmação
const repeated = poolSpeeches
  .filter(s => usedSpeechIds.has(s.id))
  .sort((a, b) => (a.use_count - b.use_count) || (new Date(a.last_used_at || 0) - new Date(b.last_used_at || 0)))
```

## Package Legitimacy Audit

> Nenhum pacote externo novo é instalado nesta fase.

**Packages removed due to slopcheck [SLOP] verdict:** nenhum
**Packages flagged as suspicious [SUS]:** nenhum

---

## Architecture Patterns

### System Architecture Diagram

```
BulkGenerator (state)
  │
  ├── [antes de gerar] poolCheck()
  │     └── PB query: speeches?filter=use_count=0&archetype=X&language=Y → counts
  │     └── Comparar com qty por página → se insuficiente → MODAL BLOQUEANTE
  │           ├── Confirmar → allowRepeat=true → continua com camada 3
  │           └── Não confirmar → gera apenas com falas únicas disponíveis
  │
  ├── [geração] generateBulk()
  │     ├── Seed usedSpeechIds (GLOBAL, antes do loop de páginas)
  │     │     └── PB speeches?filter=use_count>0 → Set<id>  [dedup cross-session]
  │     ├── Se useAi: fetch /api/generate-speeches → salva falas → captura IDs em aiSpeechIds
  │     └── Loop páginas: generateSlotPrompt(usedSpeechIds compartilhado, aiSpeechIds para prioridade)
  │           └── engine ladder: (1) IA da sessão ∩ filtros → (2) use_count=0 ∩ filtros → (3) repetidas (só se allowRepeat)
  │
  └── [save] saveAll() com chunking + allSettled
        ├── Chunk de N prompts → Promise.allSettled
        ├── Para cada prompt salvo com sucesso:
        │     └── updateItem('speeches', speech_id, { use_count: +1, last_used_at: now() })
        └── Exibir "X de Y salvos" no resultado

api/server.js (/api/generate-speeches)
  └── SYSTEM_PROMPT: instrução para gerar com cta_type variado
        └── JSON schema: adicionar campo cta_type no schema de cada item
        └── BulkGenerator.jsx linha ~159: incluir cta_type no payload do addItem('speeches')
        └── Speeches.jsx: idem ao salvar falas IA

Speeches.jsx
  └── Banner pool: filtrar speechesRaw localmente (use_count=0) → count + cor
  └── Atalho "Gerar mais com IA" → abre showAiModal
  └── Filtro: adicionar 'pega' ao CATEGORIES array

GeneratedPrompts.jsx
  └── Novo filtro por speech_id (busca por speech_text parcial ou dropdown)
  └── Exibir speech_text na listagem (join local com speeches useCollection)
```

### Recommended Project Structure (sem mudanças — extend in-place)
```
src/
├── lib/
│   └── promptEngine.js          — extend: camada IA + seed global + allowRepeat
├── pages/
│   ├── BulkGenerator.jsx        — pool check, aiSpeechIds state, saveAll com tracking
│   ├── Speeches.jsx             — banner pool + filtro pega
│   └── GeneratedPrompts.jsx     — exibição + filtro speech_id
api/
└── server.js                    — SYSTEM_PROMPT: CTA embutido variado
```

### Pattern 1: Seed Global do usedSpeechIds

**O que é:** Antes do loop de geração, buscar IDs de todas as falas com `use_count > 0` do PB e usá-los como semente do Set global de dedup.

**Quando usar:** Toda rodada de geração no BulkGenerator.

**Por que funciona:** A assinatura de `generateSlotPrompt` já recebe `usedSpeechIds` por parâmetro — zero mudança de contrato. Só muda o que o caller passa.

```js
// BulkGenerator.jsx — início de generateBulk()
// Seed global: falas já usadas em qualquer sessão anterior
const usedSpeechesFromPb = await pb.collection('speeches').getFullList({
  filter: 'use_count > 0',
  fields: 'id',
  requestKey: 'seed-used-speeches',
})
const globalUsedSpeechIds = new Set(usedSpeechesFromPb.map(s => s.id))

// Compartilhado entre TODAS as páginas da rodada (D-11)
const usedSpeechIds = new Set(globalUsedSpeechIds)
```

**Atenção:** `getFullList` carrega todos os IDs de falas com `use_count > 0`. Hoje são 206 registros — negligenciável. Mesmo com 2000 usadas, trafega apenas `id` (campo selecionado via `fields`), ~32 bytes por registro.

### Pattern 2: Camada de Prioridade IA na Ladder do Engine

**O que é:** Antes das camadas existentes, tentar sortear de falas IA da sessão que passam nos filtros.

**Quando usar:** Sempre que `aiSpeechIds` (Set passado por parâmetro) não estiver vazio.

```js
// generateSlotPrompt — novo parâmetro opcional
export function generateSlotPrompt({
  ...existingParams,
  aiSessionSpeechIds = new Set(),  // IDs de falas IA geradas na sessão atual
  allowRepeat = false,             // se true, inclui camada de repetidas
}) {
  // ... poolSpeeches construído como hoje ...

  // Camada 0: IA da sessão (D-08, D-09, D-10)
  // Passa pelos filtros normais de emoção/intensidade
  let availableSpeeches
  if (aiSessionSpeechIds.size > 0) {
    const aiPool = poolSpeeches.filter(s =>
      aiSessionSpeechIds.has(s.id) && !usedSpeechIds.has(s.id)
    )
    // aplicar filtros de slot sobre aiPool (D-10)
    const aiFiltered = applySlotFilters(aiPool, { emotionCategories, intensities })
    if (aiFiltered.length > 0) {
      availableSpeeches = aiFiltered
      // sortear random dentro da camada (D-09)
    }
  }

  // Camada 1-N: ladder existente (use_count=0 first, com filtros slot)
  if (!availableSpeeches) {
    // ... ladder existente, mas agora !usedSpeechIds inclui os globais ...
    availableSpeeches = buildAvailableSpeeches(poolSpeeches, usedSpeechIds, ...)
  }

  // Camada repetidas: apenas se allowRepeat=true
  if (!availableSpeeches && allowRepeat) {
    availableSpeeches = poolSpeeches
      .filter(s => usedSpeechIds.has(s.id))
      .sort(byUseCountThenLastUsedAt)
  }

  if (!availableSpeeches?.length) return null  // pool esgotado, nenhuma fala disponível
  // ...
}
```

### Pattern 3: saveAll com Chunking + Tracking de Uso

**O que é:** Salvar prompts em batches de 10 com `Promise.allSettled`, registrar sucesso/falha por prompt, e para cada prompt salvo atualizar a fala correspondente.

**Quando usar:** `saveAll()` no BulkGenerator e save de falas IA na Speeches.

```js
async function saveAll() {
  const CHUNK = 10
  const toSave = generated.filter(g => !g.saved)
  let saved = 0, failed = 0

  for (let i = 0; i < toSave.length; i += CHUNK) {
    const batch = toSave.slice(i, i + CHUNK)
    const results = await Promise.allSettled(
      batch.map(g => addItem('generated_prompts', g.promptData))
    )

    for (let j = 0; j < results.length; j++) {
      if (results[j].status === 'fulfilled') {
        saved++
        const g = batch[j]
        // D-03: marca uso apenas das falas dos saves bem-sucedidos
        if (g.promptData.speech_id) {
          const speech = generated.find(r => r.promptData.speech_id === g.promptData.speech_id)?.speech
          // update sem owner (gotcha PB)
          await updateItem('speeches', g.promptData.speech_id, {
            use_count: (speech?.use_count || 0) + 1,
            last_used_at: new Date().toISOString(),
          }).catch(() => {}) // non-fatal: o dedup funciona via use_count; log só
        }
        setGenerated(prev => prev.map(r =>
          r === generated[i + j] ? { ...r, saved: true } : r
        ))
      } else {
        failed++
      }
    }
    setSaveStatus(`${saved} de ${toSave.length} salvos...`)
  }
  setSaveStatus(failed > 0 ? `${saved} de ${toSave.length} salvos (${failed} falharam)` : `${saved} salvos!`)
}
```

**Gotcha PB:** `updateItem` na `storage.js` já tem `requestKey: null` — safe para paralelo. Mas note que `speeches` não está no Set `OWNED`, então `injectOwner` não injeta `owner` — perfeito, exatamente o que queremos. [VERIFIED: codebase — storage.js linha 47]

### Pattern 4: Pool Check Pré-Geração

**O que é:** Antes de iniciar a geração, calcular para cada página/persona quantas falas únicas (`use_count=0`) estão disponíveis no pool elegível, comparar com a quantidade solicitada.

**Estratégia:** Filtrar `speechesRaw` (já carregado no hook) localmente — sem novo fetch. O hook já tem todas as falas ativas.

```js
function checkPool(pagesToGenerate, qty) {
  const gaps = []
  for (const page of pagesToGenerate) {
    const persona = personas.find(p => p.id === page.persona_id)
    if (!persona) continue
    const eligible = speeches.filter(s =>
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
  return gaps  // [] = tudo ok; [{pageName, available, needed}] = aviso necessário
}
```

### Anti-Patterns a Evitar

- **Criar um Set `usedSpeechIds` por página no loop:** Causa o dedup furado cross-página. O Set deve ser criado ANTES do loop e passado para todas as páginas (D-11).
- **Incluir `owner` no body do update de speeches:** PocketBase retorna 404 silencioso. `speeches` não está no OWNED set do storage.js — `updateItem` não injeta owner automaticamente. Mas se o caller passar `owner` manualmente, o updateRule rejeita.
- **Usar `Promise.all` nos saves de lote:** Um erro no primeiro item cancela todos (ou mata o Promise chain). `allSettled` garante que cada item é tentado independentemente.
- **Usar `filter=use_count=0` com comparação de igualdade para datas:** Gotcha PB — campos date precisam de range filter. `use_count` é número (Integer), equality funciona. `last_used_at` é datetime — usar `last_used_at=''` para verificar vazio ou range `last_used_at>='2000-01-01'` para não-vazio.
- **Buscar `speeches?filter=use_count>0` sem `fields=id`:** Trafega todos os campos quando só precisamos do ID. Com `fields=id`, o payload é mínimo.
- **Abrir aviso de pool com `window.confirm`:** Desusuado no projeto desde Phase 18 (FIX-04). Usar modal estilizado conforme padrão Phase 18.

---

## Don't Hand-Roll

| Problema | Não construir | Usar em vez | Porquê |
|----------|--------------|-------------|--------|
| Atualização otimista de use_count | Lógica de rollback complexa | Update no PB após save confirmado (D-03) | O dedup é baseado no PB — atualização após confirmação é a semântica correta |
| Fetch de pool por archetype | N queries (uma por archetype) | `getFullList({ filter: 'use_count=0', fields: 'id' })` + filtro local | 1 request, filtro in-memory é suficiente para 2000 falas |
| Persistência cross-session de "falas usadas" | localStorage, cookie, cache local | PB `use_count` (já existe, Phase 17 backfillou) | Já implementado. Não duplicar. |
| Cancellation de requests paralelos | AbortController manual | `requestKey: null` no PB SDK (já em `addItem`/`updateItem`) | SDK já resolve isso. |

---

## Runtime State Inventory

> Esta fase não envolve rename/rebrand/migração de strings. Verificação explícita:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | `speeches.use_count`: 206 registros com valor > 0 (backfill Phase 17). `last_used_at`: todos vazios — campo existe mas nunca foi preenchido. `cta_type`: todos vazios — campo existe mas nenhuma fala tem valor. | A Phase 19 começa a preencher `last_used_at` e `cta_type` nos saves novos. Não há migração retroativa de `last_used_at` — falas com `use_count > 0` mas `last_used_at = ''` serão tratadas como "mais antigas" no sort de repetição (D-06). |
| Live service config | Nenhum. `api/server.js` atualiza apenas o SYSTEM_PROMPT (string em código). | Só code edit. |
| OS-registered state | Nenhum. | — |
| Secrets/env vars | `OPENAI_API_KEY` — referenciado pelo server.js. Nenhum rename. | Nenhum. |
| Build artifacts | Nenhum — a fase não renomeia nada. | — |

---

## Common Pitfalls

### Pitfall 1: PB `last_used_at = ''` vs `null` no filtro de sort

**O que acontece:** Falas com `last_used_at = ''` (string vazia, valor padrão do campo) quando comparadas com `new Date('')` produzem `NaN`. O sort quebra silenciosamente.

**Porquê acontece:** O backfill da Phase 17 gravou `use_count` mas deixou `last_used_at` como string vazia. O campo é DateTime no PB, mas retorna `""` quando não preenchido.

**Como evitar:** No sort de repetição (D-06), normalizar antes de comparar:
```js
const dateOrMin = (s) => s.last_used_at ? new Date(s.last_used_at).getTime() : 0
.sort((a, b) => (a.use_count - b.use_count) || (dateOrMin(a) - dateOrMin(b)))
```

### Pitfall 2: `use_count` race condition em saves paralelos

**O que acontece:** Se dois prompts usam a mesma fala na mesma rodada (não deveria acontecer com dedup funcionando, mas pode se a fala for a única do pool), o segundo update não vê o primeiro.

**Porquê acontece:** Lemos `speech.use_count` do objeto em memória (do hook), não do PB. Dois saves simultâneos leem o mesmo valor e ambos escrevem `use_count = 1` em vez de `1` e `2`.

**Como evitar:** A camada de chunking já sequencializa os saves (for...of com await por batch). O update de `use_count` acontece após o `allSettled` de cada batch — os batches são sequenciais. Dentro do batch, se dois prompts referenciam a mesma fala, processar o update em série (ou aceitar a limitação: praticamente impossível com dedup funcionando).

**Impacto se ocorrer:** `use_count` fica 1 em vez de 2 — a fala fica no "mais usada" pool, mas a diferença é cosmética. O dedup (fala no Set) continua funcionando.

### Pitfall 3: `speeches` não está no OWNED set — cuidado ao passar payload

**O que acontece:** `storage.js` só injeta `owner` em coleções do Set `OWNED` (pages, personas, technical_specs, generated_prompts). `speeches` NÃO está em OWNED.

**Por que é relevante:** O updateRule da coleção `speeches` em PB pode ou não ter `@request.body.owner:isset = false`. Se a rule rejeita owner no body e o caller acidentalmente inclui owner, o update falha 404.

**Como evitar:** Sempre passar apenas `{ use_count, last_used_at }` no update de speeches. Nunca incluir `owner`, `id`, ou outros campos readonly.

### Pitfall 4: Modal de aviso bloqueante bloqueia geração de lote multi-data

**O que acontece:** O pool check por página é calculado para cada data do lote (semana, range). Se uma página está ok para hoje mas não para amanhã, o aviso deve ser claro sobre qual data/página está sem pool.

**Como evitar:** Calcular o pool check considerando o total de prompts por página × datas, não só por dia. Simplificação aceitável para v1: verificar pool total (use_count=0) vs total solicitado total.

### Pitfall 5: `aiSpeeches` salvas no BulkGenerator não têm `cta_type`

**O que acontece:** O código atual (linha ~150 de BulkGenerator.jsx) constrói o payload sem `cta_type`. Quando o SYSTEM_PROMPT passar a retornar `cta_type`, o campo não será persistido se não for incluído no payload.

**Como evitar:** Incluir `cta_type: s.cta_type || ''` no objeto `aiSpeeches` em BulkGenerator.jsx (linha ~152) e em Speeches.jsx (linha ~79), espelhando o que o server.js retornar.

### Pitfall 6: `generateRandomPrompt` (engine) não recebe `usedSpeechIds` por parâmetro

**O que acontece:** `generateRandomPrompt` (linhas ~509-582) tem seu próprio fetching interno e seu próprio filtro de dedup baseado em histórico de 7 dias (`recentSpeechIds`). Não recebe `usedSpeechIds` por parâmetro como `generateSlotPrompt`.

**Como evitar para D-04 (dedup global em generateRandomPrompt):** Buscar `speeches?filter=use_count>0&fields=id` dentro da função e usar como Set de exclusão em vez de `recentSpeechIds`. Preservar o fallback se o pool use_count=0 for zero.

---

## Code Examples

### Filtro de pool disponível por archetype + language (query local)
```js
// [VERIFIED: codebase — Speeches e BulkGenerator já carregam speeches via useCollection]
// speeches aqui é o array do useCollection hook (já filtrado status=active pelo hook)
function getAvailablePool(speeches, archetype, language) {
  const match = speeches.filter(s =>
    s.use_count === 0 &&
    s.archetype === archetype &&
    s.language === language
  )
  const fallback = speeches.filter(s =>
    s.use_count === 0 &&
    !s.archetype &&
    s.language === language
  )
  return match.length > 0 ? match : fallback
}
```

### Banner de pool com thresholds de cor (SPK-06, reutilizando D-10 da Phase 18)
```jsx
// [ASSUMED — pattern derivado de D-10 Phase 18]
const availableCount = speeches.filter(s => s.use_count === 0 && s.status === 'active').length
const poolColor = availableCount > 200 ? 'text-brand-green' : availableCount >= 50 ? 'text-brand-yellow' : 'text-brand-red'

<div className="flex items-center gap-3 mb-4 p-3 bg-dark-800 rounded-lg border border-dark-600">
  <span className={`text-lg font-bold ${poolColor}`}>{availableCount}</span>
  <span className="text-sm text-gray-400">falas disponíveis (nunca usadas)</span>
  <button onClick={() => setShowAiModal(true)} className="ml-auto btn-secondary text-xs flex items-center gap-1">
    <Sparkles className="w-3 h-3" /> Gerar mais com IA
  </button>
</div>
```

### Auditoria de speech em GeneratedPrompts (SPK-07)
```jsx
// [ASSUMED — join local, speeches já carregados]
const { data: speeches } = useCollection('speeches')  // adicionar ao GeneratedPrompts

// Na listagem:
const speechRecord = speeches?.find(s => s.id === prompt.speech_id)
// Exibir: speechRecord?.speech_code + speechRecord?.speech_text (truncado)
```

### Instância do PB para seed de IDs (uso direto do SDK)
```js
// [VERIFIED: codebase — storage.js importa pb de './pb'; BulkGenerator usa useCollection]
import pb from '../lib/pb'  // importar diretamente quando precisar de query custom

const usedIds = await pb.collection('speeches').getFullList({
  filter: 'use_count > 0',
  fields: 'id',
  requestKey: 'global-used-speech-ids',
})
```

---

## State of the Art

| Abordagem Antiga | Abordagem Atual (Phase 19) | Quando Mudou | Impacto |
|------------------|---------------------------|--------------|---------|
| Dedup por histórico de 7 dias (`recentSpeechIds` de `generated_prompts`) | Dedup global por `use_count > 0` (persistido no PB) | Phase 19 | Elimina repetição cross-session; campo já existe desde Phase 17 |
| `Promise.all` nos saves de lote | `Promise.allSettled` + chunking (batches de 10) | Phase 19 (FIX-05) | Salva o que der se um item falhar; feedback granular "X de Y" |
| Set de `usedSpeechIds` criado por página (loop interno) | Set global criado antes do loop, compartilhado entre páginas | Phase 19 (D-11) | Elimina reuso cross-página na mesma rodada |
| `generateRandomPrompt` com dedup por 7 dias | `generateRandomPrompt` com dedup por `use_count > 0` | Phase 19 (D-04) | Consistência com bulk no path random/manual |
| Sem prioridade para falas IA recém-geradas | Camada 0: falas IA da sessão têm prioridade (em memória) | Phase 19 (D-08, D-09) | Garante que falas novas geradas no bulk sejam usadas primeiro |

**Deprecated nesta fase:**
- Seed de `usedSpeechIds` com `existingPrompts.filter(p.speech_id)` + window de 7 dias — substituído por `use_count > 0`.
- `recentSpeechIds` em `generateRandomPrompt` — substituído por query `use_count > 0`.

---

## Assumptions Log

| # | Claim | Section | Risk se Errado |
|---|-------|---------|----------------|
| A1 | Banner pool em Speeches usa filtro local de `speechesRaw` (sem novo fetch) | Architecture Patterns | Se `useCollection('speeches')` não incluir campos `use_count`, a contagem fica errada → verificar que o hook retorna todos os campos |
| A2 | A `updateRule` da coleção `speeches` não rejeita updates de `use_count`/`last_used_at` por usuários autenticados | Pitfall 3 | Se a rule bloquear, os updates falham silenciosamente → verificar na admin UI antes de implementar |
| A3 | Chunk size 10 é seguro para o rate limiter do PocketBase (versão 0.38.2) | Pattern 3 | Se PB rate-limitar em <10 req/s, reduzir chunk → verificar com teste de carga pequeno |
| A4 | `generateRandomPrompt` pode receber a mudança de dedup sem alterar sua assinatura pública | Pitfall 6 | Se houver callers que dependem do comportamento de 7 dias, quebra → grep por callers do generateRandomPrompt |

---

## Open Questions

1. **updateRule da coleção `speeches` em prod** — **(RESOLVED 2026-06-12, verificado via API superuser em prod)**
   - Rules verificadas: `listRule`/`viewRule` = `@request.auth.active = true`; `createRule`/`updateRule`/`deleteRule` = `@request.auth.active = true && @request.auth.role = "admin"`.
   - Consequência: o tracking `updateItem('speeches', id, {use_count, last_used_at})` FUNCIONA para o operador (Alex, role=admin). Usuários `role=funcionario` receberiam 404 silencioso no update — limitação conhecida e aceita para v1 (operação do BulkGenerator é do Alex); NÃO ajustar a rule nesta fase.
   - Para o plano: nenhuma task de ajuste de rule é necessária. O `catch` não-fatal no update permanece, mas o executor deve validar o tracking logado como usuário admin.

2. **Exibição de `speech_text` em GeneratedPrompts (SPK-07)** — **(RESOLVED: join local via `useCollection('speeches')`, adotado nos planos)**
   - O que sabemos: `speech_id` está em todos os `generated_prompts`. GeneratedPrompts.jsx já carrega `pages` e `personas` via useCollection.
   - O que é incerto: se carregar `speeches` no GeneratedPrompts é aceitável (2000+ registros) ou se `expand=speech_id` no PB é preferível.
   - Recomendação: join local via `useCollection('speeches')` (já existente em outras telas). Com 2000 falas × ~200 bytes cada = ~400KB — aceitável. Alternativa se performance for problema: adicionar `expand=speech_id` ao hook de `generated_prompts`.

3. **Pool check em modo multi-data (semana/range)** — **(RESOLVED: pool check simples total disponível vs total solicitado, sem projeção por dia — adotado nos planos)**
   - O que sabemos: Pool check calculado com `use_count=0` atual, não "após cada dia gerado".
   - O que é incerto: se Alex vai gerar uma semana de uma vez (7 dias × N páginas × 5 prompts = ~35 prompts por persona). Com 1757+ falas disponíveis por archetype, o pool é mais que suficiente para qualquer volume razoável.
   - Recomendação: pool check simples (total disponível vs total solicitado) sem projeção por dia. Exibir aviso somente quando necessário.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| PocketBase em prod | Campos use_count, last_used_at, cta_type | Confirmado | 0.38.2 | — |
| pocketbase JS SDK | Queries, updates | Confirmado | 0.27.0 | — |
| OpenAI API | SYSTEM_PROMPT (SPK-05) | Confirmado (via OPENAI_API_KEY em prod) | gpt-4o-mini | — |

---

## Validation Architecture

> `nyquist_validation: false` em `.planning/config.json` — seção omitida.

---

## Security Domain

> `security_enforcement`: não explicitamente configurado → tratado como habilitado.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | Não — nenhum endpoint novo de auth | — |
| V3 Session Management | Não | — |
| V4 Access Control | Sim (limitado) | API Rule da coleção `speeches` para updates de `use_count`/`last_used_at` |
| V5 Input Validation | Sim (mínimo) | `cta_type` deve ser enum válido ao salvar falas IA |
| V6 Cryptography | Não | — |

### Known Threat Patterns

| Pattern | STRIDE | Mitigation Padrão |
|---------|--------|-------------------|
| Update de `use_count` com valor arbitrário via request forjado | Tampering | API Rule no PB limitar quem pode atualizar speeches; value setada pelo código front (não vem de user input) |
| `cta_type` inválido salvo por SYSTEM_PROMPT malformado | Tampering | Validação no JSON schema do `generateBatch` (já existe `enum` para `emotion_category`); adicionar `enum` para `cta_type` |
| Enumeração de `speech_id` em GeneratedPrompts | Information Disclosure | Já controlado pelo `owner` filter em `generated_prompts` — usuário só vê seus próprios prompts |

---

## Sources

### Primary (HIGH confidence)
- Codebase: `/home/alex/projects/prompt-factory/src/lib/promptEngine.js` — lógica de `generateSlotPrompt` e `generateRandomPrompt` confirmada via leitura direta
- Codebase: `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx` — fluxo de geração, save, aiSpeeches confirmado via leitura direta
- Codebase: `/home/alex/projects/prompt-factory/src/pages/Speeches.jsx` — filtros, modal IA, CATEGORIES array confirmados
- Codebase: `/home/alex/projects/prompt-factory/src/pages/GeneratedPrompts.jsx` — ausência de speech data confirmada
- Codebase: `/home/alex/projects/prompt-factory/api/server.js` — SYSTEM_PROMPT (linha ~79) e endpoint `/api/generate-speeches` confirmados
- Codebase: `/home/alex/projects/prompt-factory/src/lib/storage.js` — OWNED set, `requestKey: null`, injectOwner confirmados
- PB prod API: `https://pb.institutosintonia.com.br` — estado real dos campos confirmado via curl: `use_count` (206 > 0), `last_used_at` (todos `""`), `cta_type` (todos `""`)

### Secondary (MEDIUM confidence)
- CONTEXT.md Phase 19 — decisões D-01..D-11 confirmadas (session 2026-06-12)
- CONTEXT.md Phase 18 — thresholds de cor D-10 (>200 verde, 50-200 amarelo, <50 vermelho) e padrão de modal estilizado

### Tertiary (LOW confidence / [ASSUMED])
- Behavior da updateRule de `speeches` em prod — não verificado diretamente via admin UI (Open Question 1)
- Chunk size 10 como safe para rate limiter PB 0.38.2 — baseado em treinamento e TODO comentado no código (A3)

---

## Metadata

**Confidence breakdown:**
- Standard Stack: HIGH — nenhum pacote novo; stack inteiramente existente confirmada no codebase
- Estado do banco: HIGH — verificado via API prod em tempo real
- Architecture: HIGH — código lido diretamente; padrões confirmados na base
- Pitfalls: HIGH — derivados de leitura direta do código + gotchas documentados no projeto
- updateRule de speeches: LOW — não verificado diretamente

**Research date:** 2026-06-12
**Valid until:** 2026-07-12 (stack estável)
