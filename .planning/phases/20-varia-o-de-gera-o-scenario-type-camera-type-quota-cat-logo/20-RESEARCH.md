# Phase 20: Variação de Geração (scenario_type / camera_type / quota / catálogo) - Research

**Researched:** 2026-06-12
**Domain:** promptEngine.js (quota logic), Scenarios.jsx, TechnicalSpecs.jsx, BulkGenerator.jsx — extensão de campos de schema Phase 17 para UI + engine
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from DECISIONS.md — substitui CONTEXT.md para esta fase)

### Locked Decisions

- **scenario_type enum:** `solo | situational_character | vehicle | movement` (campo estruturado, não texto livre)
- **camera_type enum:** `standard | companion | dialogue | walk | vehicle` (campo em `technical_specs`)
- **Mix diário:** quota leve — pelo menos 1–2 dos 5 prompts com cena não-solo; fallback gracioso se catálogo não tiver
- **Re-tag:** ~330 cenas (com archetype) via IA (Claude subagente, NÃO OpenAI) + revisão do Alex; gerar ~20–30 cenas novas de movimento/veículo/situacional por arquétipo
- **speaker em cena situacional:** campo `speaker: main | companion` na cena; engine/buildPrompt atribui fala ao personagem correto com descrição mínima do secundário (anti identity-drift)
- **camera_type × scenario_type:** engine casa spec com cena sem substring de nome (ex.: cena vehicle → spec camera_type=vehicle)
- **FIX-02 (Scenarios):** campo `archetype` no modal de criação/edição de Scenarios (CRÍTICO — hoje não tem)
- **FIX-05 (Scenarios):** AI save de cenários com `Promise.allSettled` + contagem "X de Y salvos"
- **FIX-01 (EmptyState Scenarios/TechSpecs):** botão de criação presente no EmptyState das duas telas
- **Cargas grandes de catálogo (re-tag, cenas novas):** via Claude subagentes no desenvolvimento (NÃO OpenAI runtime)
- **IA runtime de scenarios:** mantém OpenAI no endpoint `/api/generate-scenarios` (runtime de CRUD)

### Claude's Discretion

- Estrutura do script de re-tag: script one-shot standalone vs integração no app (tela Scenarios). Recomendação: script Node.js standalone usando PB SDK diretamente — não bloqueia a tela e pode ser revisado/reexecutado fora do app.
- Quantidade exata de scenarios novas por arquétipo: entre 20–30 por arquétipo ativo (11 arquétipos × ~20 = ~220 cenas novas).
- Descrição mínima do personagem secundário no buildPrompt: comprimento e nível de detalhe (nome referencial vs. descrição física).
- Filtro de category na tela Scenarios: baseado em `scenario_type` (novo) em vez do filtro atual por prefixo de código (obsoleto).

### Deferred Ideas (OUT OF SCOPE)

- FIX-02 para Personas e Outfits (vai para Phase 24)
- FIX-03, FIX-04, FIX-06, FIX-07, FIX-08, FIX-09 (Phase 24)
- ENG-04, ENG-05, ENG-06 (Phase 21)
- window.confirm → modal estilizado no Scenarios delete (Phase 24 — FIX-04)
- cameraStyle dead code no PromptGenerator (Phase 21)
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| VAR-01 | Campo `scenario_type` na collection `scenarios`, exposto no modal e filtro da tela | **Complete em Phase 17** — campo existe em prod (todos os 531 registros têm o campo, todos com valor `""`). UI ainda não expõe o campo. Trabalho restante: modal + filtro + exibição na card. |
| VAR-02 | Engine garante quota leve: 1–2 dos 5 prompts com cena não-solo, fallback gracioso | **Pending** — `generateSlotPrompt` hoje usa `pickDefaultTechSpec` (sempre standard). Precisa: seleção de cena por `scenario_type` quota, seleção de spec compatível. |
| VAR-03 | Catálogo re-tageado (456 cenas ativas classificadas) + ~220 cenas novas | **Pending** — 531 cenários em prod, 456 ativos, 0 com `scenario_type` preenchido. Script de re-tag + geração de novas cenas. |
| VAR-04 | `speaker=companion` na cena → prompt Veo3 atribui fala ao secundário com descrição mínima | **Pending** — campo `speaker` não existe na collection `scenarios` (Phase 17 não o adicionou — não estava no schema do PR). Precisa de novo campo PB + lógica em `buildPrompt`. |
| VAR-05 | `camera_type` em `technical_specs` + engine seleciona spec compatível com scenario_type | **Complete em Phase 17** — campo `camera_type` existe em prod. 4 specs com `camera_type=""`. Trabalho restante: preencher camera_type nas specs existentes + lógica no engine. |
| FIX-02 | Campo `archetype` nos formulários de Scenarios | **Pending** — modal de Scenarios.jsx não tem campo `archetype` (apenas `persona_id`). CRÍTICO: edit sem archetype não sobrescreve (campo não está no `emptyForm`), mas não tem campo de seleção para criação. |
| FIX-05 | Saves de lote de Scenarios com allSettled + contagem | **Pending** — `generateAiScenarios()` usa `Promise.all` sem chunking (linha 134 de Scenarios.jsx). |
</phase_requirements>

---

## Summary

A Phase 20 tem três clusters de trabalho distintos:

**Cluster 1 — Schema + UI (Scenarios.jsx + TechnicalSpecs.jsx):** Expor os campos `scenario_type` e `camera_type` que já existem em prod (Phase 17) nas telas de CRUD. Scenarios: filtro por `scenario_type`, exibição no card, modal com campo select + campo `archetype` (FIX-02). TechnicalSpecs: campo `camera_type` no modal. Ambas precisam de FIX-01 (EmptyState com botão). Scenarios precisa de FIX-05 (allSettled no save de lote de IA).

**Cluster 2 — Catálogo (one-shot data ops):** (a) Re-tag das 456 cenas ativas com `scenario_type` via script Node.js standalone usando Claude API (subagente no dev); (b) Preencher `camera_type` nas 4 specs existentes (manual, via tela ou patch script); (c) Gerar ~20–30 cenas novas de tipo `movement`, `vehicle`, `situational_character` por arquétipo ativo (11 arquétipos) via endpoint existente `/api/generate-scenarios` ou via Claude subagente.

**Cluster 3 — Engine (promptEngine.js + BulkGenerator.jsx):** (a) Adicionar campo `speaker` na collection `scenarios` (nova migration PB) + expor no modal; (b) Implementar quota logic no `generateSlotPrompt` — sorteio com reserva de 1–2 slots para cenas não-solo; (c) Substituir `pickDefaultTechSpec` (sempre standard) por `pickCompatibleTechSpec(scenario_type, technicalSpecs)` — casa spec por `camera_type` sem substring; (d) Atualizar `buildPrompt` para detecção por `camera_type` (eliminar substring de nome) e atribuição de fala ao companion quando `speaker=companion`.

**Estado atual confirmado em prod:** 531 cenários (456 ativos), todos com `scenario_type=""`. 4 specs técnicas (Standard, Daughter, Mini Scene Dialogue, Cinematic Walk/Action), todas com `camera_type=""`. Campo `speaker` não existe na collection `scenarios`.

**Recomendação principal:** Separar a phase em 4 planos: (1) UI Scenarios + TechnicalSpecs, (2) Migration PB campo `speaker` + preenchimento manual de camera_type, (3) Script de re-tag + geração de cenas novas, (4) Engine: quota + camera_type matching + buildPrompt companion.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Filtro por scenario_type na tela Scenarios | Frontend (Scenarios.jsx) | — | Filtro local sobre dados já carregados via useCollection |
| Campo archetype no modal Scenarios/TechSpecs | Frontend (modais) | — | Form state local + payload ao PB |
| Quota de variação (1–2 non-solo em 5) | Frontend (generateSlotPrompt em promptEngine.js) | — | Seleção de cenário determinada no engine, não no servidor |
| Compatibilidade camera_type × scenario_type | Frontend (pickCompatibleTechSpec em promptEngine.js) | — | Seleção de spec no momento da geração — lógica de lookup puro |
| Atribuição de fala a companion no prompt | Frontend (buildPrompt em promptEngine.js) | — | Construção do texto do prompt — sem envolvimento do servidor |
| Re-tag de catálogo (456 cenas) | Dev script one-shot | PocketBase API | Script Node.js rodado uma vez; chamadas PATCH ao PB |
| Geração de cenas novas (~220) | Dev (Claude subagente ou endpoint existente) | OpenAI (para gerar descrições) | Carga de catálogo via desenvolvimento, não runtime |
| Campo speaker na collection scenarios | PocketBase (migration) | — | Novo campo select na coleção existente |

---

## Standard Stack

### Core (sem pacotes novos — stack existente)

| Biblioteca | Versão | Propósito | Status |
|------------|--------|-----------|--------|
| pocketbase (JS SDK) | 0.27.0 | CRUD de scenarios/specs, migration JSVM | Já instalado |
| React 18 | 18.x | Estado local nos modais, filtros | Já instalado |
| Vite 6 | 6.x | Build | Já instalado |

**Nenhum pacote novo nesta fase.** [VERIFIED: codebase — package.json confirmado na Phase 19]

## Package Legitimacy Audit

> Nenhum pacote externo novo é instalado nesta fase.

**Packages removed due to slopcheck [SLOP] verdict:** nenhum
**Packages flagged as suspicious [SUS]:** nenhum

---

## Architecture Patterns

### System Architecture Diagram

```
Scenarios.jsx
  ├── filtro por scenario_type (select: todos | solo | situational_character | vehicle | movement)
  ├── card: exibe badge scenario_type
  ├── modal: campos archetype (select, ARCHETYPES list) + scenario_type (select enum) — FIX-02
  └── generateAiScenarios: Promise.allSettled + "X de Y salvos" — FIX-05

TechnicalSpecs.jsx
  ├── modal: campo camera_type (select enum: standard | companion | dialogue | walk | vehicle)
  └── card: exibe badge camera_type

promptEngine.js
  ├── pickCompatibleTechSpec(scenario_type, technicalSpecs)
  │     └── Lookup: camera_type_map[scenario_type] → filtra specs por camera_type → fallback standard
  │
  ├── generateSlotPrompt (extend existente)
  │     ├── Quota logic:
  │     │     ├── Conta slots já com cena non-solo nesta rodada (não-solo = scenario_type ≠ 'solo')
  │     │     ├── Se rodada tem 5 slots e < 1 é non-solo → force sorteio de cena non-solo
  │     │     ├── Se já temos 2 non-solo em 5 → força solo no restante
  │     │     └── Fallback gracioso: se não houver cena non-solo no catálogo do arquétipo → sorteia qualquer
  │     │
  │     └── spec seleção: pickCompatibleTechSpec(scenario.scenario_type, technicalSpecs)
  │           └── Substitui pickDefaultTechSpec (elimina acoplamento por substring)
  │
  └── buildPrompt (extend existente)
        ├── Detecção de tipo: usa techSpec.camera_type (em vez de techName.includes)
        │     standard → solo, cameraStyle='selfie'
        │     companion → filha/acompanhante, cameraStyle='companion selfie — both in frame'
        │     dialogue → mini-cena, cameraStyle='cinematic close-up dialogue scene'
        │     walk → cinematic walk, cameraStyle='cinematic tracking shot'
        │     vehicle → dentro do veículo, cameraStyle='in-vehicle POV shot'
        │
        └── speaker=companion: injeta "a [companion] diz: [speech_text]" em vez de [main] diz
              + linha de descrição mínima do secundário (sem identidade fixa — anti identity-drift)

BulkGenerator.jsx
  └── Passa novo contexto de quota para generateSlotPrompt:
        - nonSoloCount (contador da rodada)
        - totalSlotsInRun (total de slots restantes)
```

### Recommended Project Structure (sem mudanças de estrutura)

```
src/
├── lib/
│   └── promptEngine.js     — extend: quota logic + pickCompatibleTechSpec + buildPrompt companion
├── pages/
│   ├── Scenarios.jsx       — filtro scenario_type + modal archetype + allSettled IA
│   └── TechnicalSpecs.jsx  — modal camera_type
scripts/ (novo — dev only, não entra no bundle)
└── retag-scenarios.mjs     — script one-shot de re-tag via PB API
```

### Pattern 1: pickCompatibleTechSpec

**O que é:** Substitui `pickDefaultTechSpec` (sempre retorna standard) por lookup baseado em `camera_type`.

**Mapeamento scenario_type → camera_type:**
```
solo               → standard
situational_char   → companion   (ou dialogue, se preferir)
vehicle            → vehicle
movement           → walk
```

**Código:**
```js
// Em promptEngine.js
const SCENARIO_TYPE_TO_CAMERA_TYPE = {
  'solo': 'standard',
  'situational_character': 'companion',
  'vehicle': 'vehicle',
  'movement': 'walk',
}

export function pickCompatibleTechSpec(scenarioType, technicalSpecs) {
  const active = (technicalSpecs || []).filter(t => t.status === 'active')
  const targetCameraType = SCENARIO_TYPE_TO_CAMERA_TYPE[scenarioType] || 'standard'
  return (
    active.find(t => t.camera_type === targetCameraType) ||
    active.find(t => t.camera_type === 'standard') ||
    active.find(t => /standard/i.test(t.name || '')) ||
    active[0] ||
    null
  )
}
```

**Por que funciona:** Sem substring matching. Se `camera_type` vazio nas specs (transição), cai no fallback standard (gracioso). [ASSUMED — pattern derivado da spec + estado atual do banco]

### Pattern 2: Quota Logic no generateSlotPrompt

**O que é:** Reserva 1–2 dos N slots para cenas não-solo, sem alterar a assinatura da função (adicionar parâmetros).

**Abordagem:** Passar `nonSoloUsedInRun` e `targetNonSolo` como parâmetros opcionais. O BulkGenerator mantém o contador externo.

```js
// generateSlotPrompt — novos parâmetros opcionais
export function generateSlotPrompt({
  // ... parâmetros existentes ...
  nonSoloUsedInRun = 0,     // quantas cenas non-solo já foram sorteadas nesta rodada
  totalSlotsInRun = 5,      // total de slots desta rodada (para calcular se ainda dá para forçar)
  targetNonSoloMin = 1,     // mínimo desejado (default: 1 de 5)
  targetNonSoloMax = 2,     // máximo desejado (default: 2 de 5)
}) {
  // Quota logic:
  // - slotsRemaining = totalSlotsInRun - (index_do_slot_atual)
  //   (BulkGenerator passa o index ou o caller recalcula)
  // Alternativa mais simples: o BulkGenerator decide qual pool passar para o engine:
  //   se nonSoloUsedInRun < targetNonSoloMin E slotsRemaining <= (targetNonSoloMin - nonSoloUsedInRun)
  //     → usar apenas nonSoloScenarios
  //   senão se nonSoloUsedInRun >= targetNonSoloMax
  //     → usar apenas soloScenarios
  //   senão → pool misto (comportamento padrão)
}
```

**Alternativa mais simples (recomendada):** O BulkGenerator filtra o pool de cenários ANTES de chamar o engine, dependendo do slot index. Mantém o engine sem nova lógica de quota:

```js
// BulkGenerator.jsx — dentro do loop de slots:
const isForcedNonSolo = nonSoloCount < targetMin && slotsRemaining <= (targetMin - nonSoloCount)
const isForcedSolo = nonSoloCount >= targetMax

const scenariosForSlot = isForcedNonSolo
  ? scenarios.filter(s => s.scenario_type && s.scenario_type !== 'solo')
  : isForcedSolo
  ? scenarios.filter(s => !s.scenario_type || s.scenario_type === 'solo')
  : scenarios  // pool misto — default

// Fallback gracioso: se scenariosForSlot vazio, usar pool completo
const finalScenarios = scenariosForSlot.length > 0 ? scenariosForSlot : scenarios

const result = generateSlotPrompt({
  ...existingParams,
  scenarios: finalScenarios,  // override do pool de cenários para este slot
})

// Após resultado: atualiza contador
if (result && result.scenario.scenario_type && result.scenario.scenario_type !== 'solo') {
  nonSoloCount++
}
```

**Vantagem:** O engine não precisa de novos parâmetros de quota — recebe o pool pré-filtrado. Mais simples, menos acoplamento. [ASSUMED — pattern derivado da análise do BulkGenerator]

### Pattern 3: buildPrompt com camera_type + speaker=companion

**O que é:** Substituir detecção por substring (techName.includes) por lookup por `camera_type`; adicionar suporte a `scenario.speaker === 'companion'`.

```js
export function buildPrompt({ persona, scenario, speech, outfit, technicalSpec, leanMode = false }) {
  // Detecção por camera_type (não por substring de nome)
  const cameraType = (technicalSpec?.camera_type || '').toLowerCase()
  let tipo = 'solo'
  let cameraStyle = 'selfie'
  let isCompanion = false

  if (cameraType === 'companion') {
    tipo = 'cena com acompanhante (acompanhante filma selfie com protagonista)'
    cameraStyle = 'companion selfie — both in frame'
    isCompanion = true
  } else if (cameraType === 'dialogue') {
    tipo = 'mini-cena diálogo (voz off-camera + protagonista responde)'
    cameraStyle = 'cinematic close-up dialogue scene'
  } else if (cameraType === 'walk') {
    tipo = 'cinematic walk (câmera acompanha protagonista em movimento)'
    cameraStyle = 'cinematic tracking shot'
  } else if (cameraType === 'vehicle') {
    tipo = 'cena em veículo (POV de dentro do veículo)'
    cameraStyle = 'in-vehicle intimate POV shot'
  }
  // standard / vazio: tipo='solo', cameraStyle='selfie' (defaults já inicializados)

  // Atribuição de fala ao speaker correto (VAR-04)
  const speakerIsCompanion = scenario?.speaker === 'companion'
  const speechBlock = speakerIsCompanion
    ? `**fala (companion):**\n"${speech.speech_text}"\n*(a [companion] fala; protagonista reage ou confirma com gesto/olhar)*`
    : `**fala:**\n"${speech.speech_text}"`

  // Descrição mínima do secundário (anti identity-drift) — só em cenas companion
  const companionBlock = speakerIsCompanion
    ? `**companion:** [personagem secundário genérico — sem identidade fixa, sem nome, sem rosto descrito; interação natural com o protagonista]`
    : null

  const sections = [
    `# Prompt Veo3 — ${persona.persona_name} | ${scenario.scenario_name}`,
    `**persona_id:** ${persona.persona_code}\n**tipo:** ${tipo}`,
    `**persona:** ${personaBlock}`,
    `**cenario:** ${scenario.scenario_description}`,
    `**wardrobe:** ${outfit.outfit_description}`,
    `**idioma:** ${speech.language}`,
    speechBlock,
  ]

  if (companionBlock) sections.push(companionBlock)

  // ... resto igual (leanMode sections, legenda)
}
```

**Retrocompatibilidade:** Specs existentes com `camera_type=""` → detecta pelo nome como fallback (preservar `if (cameraType === '' || cameraType === undefined)` + substring fallback). Após preenchimento manual do camera_type nas specs, o fallback substring nunca mais é acionado. [ASSUMED — lógica de transição derivada do estado atual do banco]

### Pattern 4: Script de Re-tag (VAR-03)

**O que é:** Script Node.js standalone que busca todos os cenários ativos, classifica cada um por `scenario_type` via Claude API (subagente), e faz PATCH via PB API.

**Por que standalone e não in-app:** (a) 456 chamadas de classificação; melhor monitorar fora do browser. (b) Pode ser pausado, retomado (idempotente por checagem `scenario_type ≠ ''`). (c) Não bloqueia a tela durante processamento.

**Fluxo:**
```
1. Fetch todos os cenários ativos com scenario_type='' (via PB API com auth token)
2. Para cada cenário: enviar scenario_name + scenario_description para classificador
3. Classificador Claude (batch de 20 por chamada) retorna scenario_type para cada um
4. PATCH via PB API: { scenario_type: <valor> }
5. Log de progresso: "X de Y classificados"
```

**Regras de classificação:**
- `solo` — protagonista sozinho (selfie, sentado, em pé, na mesa, etc.)
- `movement` — protagonista SE MOVENDO (walking, running, riding horse, driving, cycling)
- `vehicle` — cena DENTRO de veículo (carro, jato, helicóptero, iate — interior)
- `situational_character` — cena com outro personagem presente (família, amigo, colega, filha)

**Dúvida de classificação (edge cases):**
- Cena de cavalo: se pulando/galopando → `movement`; se sentado a cavalo parado → `solo`
- Carro parado, protagonista dentro → `vehicle`
- Carro em movimento, protagonista fora → `movement`
- Barco/iate exterior (deck) → `solo` ou `movement`; interior → `vehicle`

**Estimativa de custo:** 456 cenários × ~150 tokens por classificação (input) ÷ 20 por batch ≈ 23 chamadas Claude. Custo desprezível (< $0.10 com claude-3-5-haiku).

### Anti-Patterns a Evitar

- **Filtrar pool de cenários por scenario_type dentro do engine com parâmetro `forceNonSolo`:** Acoplamento da lógica de quota dentro do engine dificulta teste unitário e reutilização. Filtrar o pool ANTES de passar para o engine (ver Pattern 2 alternativa).
- **Usar substring do nome da spec para detecção:** `techName.includes('daughter')` já era frágil com os nomes existentes. Com `camera_type` enumerado, usar o campo diretamente.
- **Não ter fallback quando camera_type está vazio:** Specs existentes têm `camera_type=""` até serem atualizadas manualmente. O engine deve ter fallback por substring de nome até a transição estar completa.
- **Re-tag com Promise.all de 456 itens:** PB rate-limiter (v0.38 tem rate limiting). Usar batches de 10 com await sequencial entre chunks.
- **Incluir `owner` no PATCH de cenários:** A coleção `scenarios` não está no conjunto OWNED de `storage.js` — não injeta owner automaticamente. Mas se o script passar `owner` manualmente, a rule pode rejeitar. Não incluir.
- **`scenario.speaker` undefined quebrando buildPrompt:** Cenários sem o campo `speaker` (todos os 456 existentes após migration) retornam `undefined`. Usar `scenario?.speaker === 'companion'` (comparação estrita com `===`).

---

## Don't Hand-Roll

| Problema | Não construir | Usar em vez | Porquê |
|----------|--------------|-------------|--------|
| Classificação em massa de textos | Loop de prompts individuais no browser | Script standalone + batch de 20 por chamada | Browser não é lugar para 456 chamadas de API; script pode ser monitorado/retomado |
| Mapping scenario_type → camera_type | Condicional switch/if aninhado | Objeto constante `SCENARIO_TYPE_TO_CAMERA_TYPE` | Lookup O(1), testável, extensível |
| Quota de variação via controle de estado complexo | State machine no engine | Filtro de pool por slot index no BulkGenerator | O engine já recebe o pool como parâmetro — filtrar antes é mais simples e não muda contrato |
| Detecção do tipo de spec | `techName.includes('daughter')` | `techSpec.camera_type` | Campo estruturado é imune a rename de spec |

**Insight chave:** O engine já é projetado para receber pools pré-filtrados como parâmetros. A quota de variação é responsabilidade do CALLER (BulkGenerator), não do engine. Isso mantém o engine testável e sem lógica de orquestração.

---

## Runtime State Inventory

> Esta fase inclui migration PB (campo `speaker`) e re-tag de catálogo. Inventário completo:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | `scenarios.scenario_type`: 531 registros, todos `""`. Será preenchido pelo script de re-tag (456 ativos). | Script one-shot de re-tag via PB API + revisão do Alex. |
| Stored data | `technical_specs.camera_type`: 4 registros, todos `""`. Será preenchido manualmente. | Preenchimento manual via tela TechnicalSpecs (após expor o campo no modal). Alternativa: patch script de 4 linhas. |
| Stored data | `scenarios.speaker`: campo não existe em prod (Phase 17 não o incluiu). | Nova migration PB: adicionar campo `speaker` do tipo Select (values: `main`, `companion`) com valor default `main`. |
| Live service config | `api/server.js` SCENARIO_SYSTEM_PROMPT: gera cenários sem `scenario_type`. Se as cenas novas geradas precisarem de `scenario_type`, o prompt do server precisa incluir o campo no schema JSON. | Code edit em server.js: adicionar `scenario_type` ao userPrompt e SYSTEM_PROMPT do endpoint `/api/generate-scenarios`. |
| OS-registered state | Nenhum. | — |
| Secrets/env vars | Nenhum rename. `OPENAI_API_KEY` não é afetado. | Nenhum. |
| Build artifacts | Nenhum — nenhum rename de arquivo. | — |

**Nada encontrado além do acima:** verificado via leitura direta do código e query na API prod.

---

## Common Pitfalls

### Pitfall 1: camera_type vazio nas specs durante a transição

**O que acontece:** As 4 specs existentes têm `camera_type=""`. Quando o engine chamar `pickCompatibleTechSpec` com qualquer `scenario_type`, `active.find(t => t.camera_type === targetCameraType)` retorna `undefined` para todos — cai no fallback.

**Porquê acontece:** Phase 17 adicionou o campo mas não preencheu os valores (migration schema-only).

**Como evitar:** Manter fallback duplo em `pickCompatibleTechSpec`:
1. Tenta match por `camera_type` (novo, pós-preenchimento)
2. Fallback por substring de nome (legado, compatibilidade durante transição)
3. Fallback para qualquer spec ativa

O preenchimento manual do `camera_type` nas 4 specs deve ser feito ANTES de o engine ser deployado em prod, ou simultaneamente. A transição é de 4 records — trivial.

**Warning signs:** Se em prod todos os prompts continuam saindo com spec "Standard Veo3 Selfie" mesmo com cenas vehicle/movement, é sinal de que o `camera_type` não foi preenchido nas specs.

### Pitfall 2: `scenario.speaker` undefined em cenários legados

**O que acontece:** Os 456 cenários existentes (pré-Phase 20) não têm campo `speaker`. Após migration PB com default `main`, todos terão `speaker='main'` automaticamente. Mas há uma janela onde o schema pode estar atualizado no PB mas o frontend ainda usa cache stale do `useCollection`.

**Porquê acontece:** `useCollection` tem TTL de cache. Após migration, dados do cache têm `speaker` ausente.

**Como evitar:** Em `buildPrompt`, sempre verificar com `scenario?.speaker === 'companion'` (nunca `!== 'main'`). Ausência de campo = `main` (default).

### Pitfall 3: Quota logic com 0 cenas non-solo no catálogo do arquétipo

**O que acontece:** Após re-tag, um arquétipo pode ter 100% de cenas `solo` (improvável mas possível). O forçador de non-solo fica preso: `scenariosForSlot.length === 0`, fallback para pool completo, retorna `solo`.

**Porquê acontece:** Catálogo ainda não tem cenas de movimento/veículo para todos os arquétipos.

**Como evitar:** Fallback SEMPRE presente: `const finalScenarios = scenariosForSlot.length > 0 ? scenariosForSlot : scenarios`. Sem erro, sem crash — a geração continua com solo. Log do fallback para diagnóstico pós-geração.

**Warning signs:** Se todos os 5 prompts gerados têm `scenario_type='solo'` mesmo após ativar a quota, o pool non-solo para aquele arquétipo está vazio.

### Pitfall 4: Re-tag inconsistente — mesma cena classificada diferente em re-execuções

**O que acontece:** Claude classifica "Coastal Walk" como `movement` numa execução e `solo` em outra (o personagem está andando mas a descrição pode ser ambígua).

**Porquê acontece:** Temperatura da IA + ambiguidade nas descrições de cenário.

**Como evitar:** (a) Usar temperatura 0 no classificador para máxima determinismo; (b) O script deve ser idempotente — pular registros que já têm `scenario_type ≠ ''`; (c) Disponibilizar o resultado para revisão do Alex antes de marcar como final (imprimir lista de classificações ambíguas).

### Pitfall 5: Filtro de categoria Scenarios ainda por prefixo de código (obsoleto)

**O que acontece:** O filtro atual de Scenarios.jsx filtra por `scenario_code.startsWith(filterCategory)` — extrai o prefixo literal do código (ex: "R", "CAR", "BEA"). Com 531 cenários de códigos heterogêneos (WKS, G15, MED, etc.), o filtro é inconsistente.

**Porquê acontece:** O filtro foi construído antes dos imports Weuker que adicionaram WKS\* e G15\* sem prefixo categorizado.

**Como evitar:** Phase 20 deve migrar o filtro para `scenario_type` (novo e limpo). O `filterCategory` state passa a ser `filterScenarioType`. O filtro antigo por prefixo pode ser removido (ou mantido como secondary filter "opcional"). O `CATEGORY_LABELS` dict de prefixos pode ser removido junto.

### Pitfall 6: PATCH de `scenario_type` no script de re-tag falha silenciosamente

**O que acontece:** O script de re-tag faz PATCH em lote. Se um registro falha (network error, lock, etc.), o `Promise.allSettled` absorve o erro mas o campo fica vazio.

**Porquê acontece:** PB não tem transações multi-record.

**Como evitar:** Depois de rodar o script, fazer uma query de verificação: `count de cenários com scenario_type=''` deve ser 0. Se > 0, reexecutar o script (é idempotente — pula os já classificados).

---

## Code Examples

### Constante de mapeamento tipo×câmera (nova)
```js
// [ASSUMED — derivado da spec VAR-05 + DECISIONS.md]
// Em promptEngine.js — abaixo das outras constantes exportadas

export const SCENARIO_TYPE_TO_CAMERA_TYPE = {
  'solo': 'standard',
  'situational_character': 'companion',
  'vehicle': 'vehicle',
  'movement': 'walk',
}

export const NON_SOLO_SCENARIO_TYPES = ['situational_character', 'vehicle', 'movement']

export function isNonSolo(scenario) {
  return NON_SOLO_SCENARIO_TYPES.includes(scenario?.scenario_type)
}
```

### pickCompatibleTechSpec com fallback
```js
// [ASSUMED — pattern derivado da análise do código existente pickDefaultTechSpec]
export function pickCompatibleTechSpec(scenarioType, technicalSpecs) {
  const active = (technicalSpecs || []).filter(t => t.status === 'active')
  const targetCamera = SCENARIO_TYPE_TO_CAMERA_TYPE[scenarioType] || 'standard'

  // 1. Match por camera_type (pós-preenchimento)
  const byCamera = active.find(t => t.camera_type === targetCamera)
  if (byCamera) return byCamera

  // 2. Fallback por substring do nome (transição — specs com camera_type='')
  if (targetCamera === 'companion') {
    const byName = active.find(t => /daughter/i.test(t.name || ''))
    if (byName) return byName
  } else if (targetCamera === 'walk') {
    const byName = active.find(t => /walk|action/i.test(t.name || ''))
    if (byName) return byName
  } else if (targetCamera === 'dialogue') {
    const byName = active.find(t => /dialogue|mini scene/i.test(t.name || ''))
    if (byName) return byName
  }

  // 3. Fallback standard
  return active.find(t => t.camera_type === 'standard')
    || active.find(t => /standard/i.test(t.name || ''))
    || active[0]
    || null
}
```

### Quota em BulkGenerator (loop de slots)
```js
// [ASSUMED — derivado da análise do BulkGenerator.jsx e da spec VAR-02]
// BulkGenerator.jsx — no loop de slots para uma página/persona:

const TARGET_NON_SOLO_MIN = 1  // mínimo de cenas non-solo em 5 prompts
const TARGET_NON_SOLO_MAX = 2  // máximo de cenas non-solo em 5 prompts

// Estado externo ao loop de slots (por página):
let nonSoloCount = 0
const totalSlots = slotsToGenerate.length  // típico: 5

for (let slotIdx = 0; slotIdx < slotsToGenerate.length; slotIdx++) {
  const slot = slotsToGenerate[slotIdx]
  const slotsRemaining = totalSlots - slotIdx  // incluindo este

  // Decidir pool de cenários para este slot
  const mustForceNonSolo = nonSoloCount < TARGET_NON_SOLO_MIN
    && slotsRemaining <= (TARGET_NON_SOLO_MIN - nonSoloCount)
  const mustForceSolo = nonSoloCount >= TARGET_NON_SOLO_MAX

  const nonSoloPool = scenarios.filter(s => isNonSolo(s))
  const soloPool = scenarios.filter(s => !isNonSolo(s))

  let scenariosForSlot = scenarios  // default: pool misto
  if (mustForceNonSolo && nonSoloPool.length > 0) {
    scenariosForSlot = nonSoloPool
  } else if (mustForceSolo && soloPool.length > 0) {
    scenariosForSlot = soloPool
  }
  // Fallback gracioso: se pool forçado for vazio, usa pool completo (sem erro)

  const result = generateSlotPrompt({
    ...existingParams,
    scenarios: scenariosForSlot,
  })
  if (!result) continue

  if (isNonSolo(result.scenario)) nonSoloCount++
  // ... resto do loop igual ...
}
```

### Modal Scenarios — campo archetype (FIX-02)
```jsx
// [VERIFIED: codebase — Scenarios.jsx linha 15-18: emptyForm não tem archetype hoje]
// Adicionar ao emptyForm:
const emptyForm = {
  persona_id: '', scenario_code: '', scenario_name: '', scenario_description: '',
  environment_type: 'outdoor', time_of_day: 'sunset', visual_mood: '', 
  categoria_variedade: '', scenario_type: '', archetype: '', status: 'active'  // + archetype + scenario_type
}

// No modal, após o campo de persona_id:
<div>
  <label className="label">Arquétipo</label>
  <select className="select-field" value={form.archetype} onChange={e => setForm({...form, archetype: e.target.value})}>
    <option value="">Nenhum (genérico)</option>
    {ARCHETYPES.map(a => <option key={a} value={a}>{a}</option>)}
  </select>
</div>
<div>
  <label className="label">Tipo de Cena</label>
  <select className="select-field" value={form.scenario_type} onChange={e => setForm({...form, scenario_type: e.target.value})}>
    <option value="">Não classificado</option>
    <option value="solo">Solo (selfie direto)</option>
    <option value="situational_character">Com acompanhante</option>
    <option value="vehicle">Em veículo</option>
    <option value="movement">Movimento / ação</option>
  </select>
</div>
```

### Script de re-tag (esqueleto)
```js
// scripts/retag-scenarios.mjs — [ASSUMED — pattern derivado do projeto]
// Roda: node scripts/retag-scenarios.mjs
import PocketBase from 'pocketbase'
import Anthropic from '@anthropic-ai/sdk'  // ou usar fetch direto

const pb = new PocketBase('https://pb.institutosintonia.com.br')
await pb.collection('users').authWithPassword('smoke@example.com', 'SmokeTest2026!')

// Fetch cenários sem tipo
const untagged = await pb.collection('scenarios').getFullList({
  filter: "scenario_type = '' && status = 'active'",
  fields: 'id,scenario_code,scenario_name,scenario_description',
  requestKey: null,
})
console.log(`${untagged.length} cenários para classificar`)

// Classificar em batches de 20 via Claude
const BATCH = 20
for (let i = 0; i < untagged.length; i += BATCH) {
  const batch = untagged.slice(i, i + BATCH)
  // ... chamar Claude com lista de cenas, receber array de {id, scenario_type} ...
  // ... PATCH cada um via pb.collection('scenarios').update(id, { scenario_type }) ...
  console.log(`${Math.min(i + BATCH, untagged.length)} / ${untagged.length} classificados`)
}
```

**Nota:** O script usa `@anthropic-ai/sdk` para classificação (Claude) — não instalar no frontend, apenas no script standalone (já disponível globalmente ou via `npm install -D`).

---

## State of the Art

| Abordagem Antiga | Abordagem Atual (Phase 20) | Quando Muda | Impacto |
|------------------|---------------------------|-------------|---------|
| `pickDefaultTechSpec` → sempre standard | `pickCompatibleTechSpec(scenarioType, specs)` → match por camera_type | Phase 20 | Cenas vehicle usam spec de veículo; cenas movement usam spec walk |
| Detecção de tipo de spec por substring do nome (`techName.includes('daughter')`) | Detecção por `techSpec.camera_type` enum | Phase 20 | Imune a rename de specs; zero ambiguidade |
| Pool misto de cenários (100% solo em prod hoje) | Pool com quota: 1–2 non-solo em 5 | Phase 20 (após re-tag) | Variação visual garantida no feed diário |
| Filtro de categoria Scenarios por prefixo de código (inconsistente) | Filtro por `scenario_type` (campo estruturado) | Phase 20 | Filtro confiável para os 4 tipos definidos |
| `speaker` implícito (sempre protagonista fala) | `scenario.speaker = main | companion` | Phase 20 | Engine atribui fala ao personagem correto |

**Deprecated nesta fase:**
- `pickDefaultTechSpec` — substituída por `pickCompatibleTechSpec`. `pickDefaultTechSpec` pode continuar exportada para uso no `buildAgentInstructions` e PromptGenerator (Phase 21 refatora esse path).
- Filtro por prefixo de código em Scenarios.jsx — substituído por filtro `scenario_type`.

---

## Assumptions Log

| # | Claim | Section | Risk se Errado |
|---|-------|---------|----------------|
| A1 | Campo `speaker` não existe na collection `scenarios` em prod — Phase 17 não o incluiu | Runtime State Inventory | Se existir com nome diferente, não precisaria de nova migration → verificar no PB admin antes de planejar a migration |
| A2 | Migration PB para adicionar `speaker` pode ser feita via JSVM hook (como Phase 17) ou via admin UI → não bloqueia o frontend que usa `scenario?.speaker === 'companion'` | Architecture | Se a migration falhar silenciosamente, todos os cenários ficam sem `speaker` → `===` garante que undefined ≠ 'companion' |
| A3 | Passar `scenarios` filtrado para `generateSlotPrompt` (em vez de parâmetro de quota interno) é a abordagem mais limpa | Code Examples | Se o engine tiver lógica interna que anula o filtro externo de scenarios, a quota não funciona → revisar que `poolScenarios` em generateSlotPrompt usa o array passado como parâmetro (CONFIRMADO: linha 355-357 do engine usa `scenarios` direto) |
| A4 | Re-tag de 456 cenários via Claude custa < $0.10 | Pattern 4 | Se Claude cobrar mais que esperado, substituir por OpenAI gpt-4o-mini (mais barato para classificação simples) |
| A5 | 11 arquétipos ativos × 20–30 cenas novas = 220–330 cenas novas usando endpoint existente `/api/generate-scenarios` | Cluster 2 | Se o endpoint não suportar `scenario_type` no output, precisar estender o SYSTEM_PROMPT |
| A6 | Specs existentes (4 registros) podem ser atualizadas via tela TechnicalSpecs após expor `camera_type` no modal | Runtime State Inventory | Se houver restrição de `updateRule` em `technical_specs` para o usuário admin, patch via script de 4 linhas |

---

## Open Questions

1. **Campo `speaker` não existe em prod — quando adicionar?**
   - O que sabemos: Phase 17 não adicionou `speaker`. Os campos de Phase 17 foram: `scenario_type`, `camera_type`, `cta_type`, `last_used_at`, `use_count`, `copied_for_flow_at`, `caption`.
   - O que é incerto: se a migration deve ir num plano separado (Wave 0 de Phase 20) ou estar embutida no mesmo plano do engine.
   - Recomendação: plano 20-01 deve incluir a migration PB de `speaker` como Wave 0 (antes de qualquer código de engine que lê o campo). Migration é simples: campo Select com valores `main | companion`, default `main`.

2. **Endpoint `/api/generate-scenarios` precisa retornar `scenario_type`?**
   - O que sabemos: As cenas novas geradas pelo endpoint não precisam ser re-tagadas (podem já sair com `scenario_type` correto se o prompt instruir).
   - Recomendação: SIM, estender o SYSTEM_PROMPT e userPrompt para incluir `scenario_type` no schema JSON de saída. Isso evita ter que re-tagar as ~220 cenas novas separadamente.

3. **`categoria_variedade` — o campo continua ou é substituído por `scenario_type`?**
   - O que sabemos: `categoria_variedade` é um texto livre ("carro", "fazenda", "hotel"...) — mais granular que `scenario_type`. Os dois coexistem no schema e servem propósitos distintos.
   - Recomendação: manter ambos. `scenario_type` é para a engine (quota logic); `categoria_variedade` é para o SYSTEM_PROMPT de geração (diversidade temática). Não remover.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| PocketBase em prod (druska) | Schema migration (speaker), re-tag via API | Confirmado | 0.38.2 | — |
| pocketbase JS SDK | CRUD em Scenarios/TechSpecs | Confirmado | 0.27.0 | — |
| OpenAI API | Endpoint `/api/generate-scenarios` (runtime) | Confirmado (via OPENAI_API_KEY em prod) | gpt-4o-mini | — |
| Claude API (Anthropic) | Script de re-tag (dev-time) | Disponível via `ANTHROPIC_API_KEY` | claude-3-5-haiku | gpt-4o-mini se não disponível |
| Node.js (para script standalone) | `scripts/retag-scenarios.mjs` | Confirmado (já usam Node) | 18+ | — |

**Missing dependencies:** Nenhum bloqueador. `ANTHROPIC_API_KEY` precisa estar disponível no ambiente onde o script de re-tag roda (laptop do Alex ou druska). Não é necessário no runtime do app.

---

## Validation Architecture

> `nyquist_validation: false` em `.planning/config.json` — seção omitida.

---

## Security Domain

> `security_enforcement`: não configurado → tratado como habilitado.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | Não — nenhum novo endpoint de auth | — |
| V3 Session Management | Não | — |
| V4 Access Control | Sim (mínimo) | Script de re-tag usa credenciais admin; não expor em CI/CD público |
| V5 Input Validation | Sim | `scenario_type` e `camera_type` devem ser validados como enum antes de PATCH |
| V6 Cryptography | Não | — |

### Known Threat Patterns for stack

| Pattern | STRIDE | Mitigação Padrão |
|---------|--------|-----------------|
| `scenario_type` inválido salvo via form (valor fora do enum) | Tampering | Validação no frontend (select com opções fixas) + API Rule PB se campo for Select enum |
| Script de re-tag com credenciais hardcoded | Information Disclosure | Usar variáveis de ambiente (`PB_EMAIL`, `PB_PASSWORD`), nunca credenciais no source |
| Script de re-tag com PATCH sem rate limiting | DoS (self-imposed) | Batch de 10 com await sequencial; delay entre batches se necessário |

---

## Sources

### Primary (HIGH confidence)
- Codebase: `/home/alex/projects/prompt-factory/src/lib/promptEngine.js` — `generateSlotPrompt`, `pickDefaultTechSpec`, `buildPrompt` lidos diretamente; A3 confirmado (linha 355: `poolScenarios` usa array `scenarios` passado por parâmetro)
- Codebase: `/home/alex/projects/prompt-factory/src/pages/Scenarios.jsx` — estado atual do modal (sem archetype, sem scenario_type), filtro por prefixo, `Promise.all` no save IA lidos diretamente
- Codebase: `/home/alex/projects/prompt-factory/src/pages/TechnicalSpecs.jsx` — modal sem camera_type lido diretamente
- Codebase: `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx` — loop de geração, passagem de `scenarios` para `generateSlotPrompt` confirmados via leitura direta
- PB prod API (autenticada): 531 cenários, 456 ativos, `scenario_type=""` em todos; 4 specs, `camera_type=""` em todas; campo `speaker` ausente na collection `scenarios` — verificado em 2026-06-12
- DECISIONS.md: locked decisions VAR-01..05, FIX-02, FIX-05 confirmadas
- REQUIREMENTS.md: status de VAR-01 (Complete), VAR-05 (Complete), VAR-02/03/04 (Pending) confirmado

### Secondary (MEDIUM confidence)
- Phase 19 RESEARCH.md — stack, gotchas PB (owner, rate limit), padrões de chunking/allSettled confirmados como carry-forward

### Tertiary (LOW confidence / [ASSUMED])
- Script de re-tag via Anthropic SDK: assume ANTHROPIC_API_KEY disponível no dev (A4)
- Custo de re-tag < $0.10: estimativa baseada em training data de preços (A4)
- Mapeamento `situational_character → companion` camera_type: derivado da spec, não testado em prod (A1 parcial)

---

## Metadata

**Confidence breakdown:**
- Standard Stack: HIGH — nenhum pacote novo; stack inteiramente existente confirmada no codebase
- Estado do banco: HIGH — verificado via API prod autenticada em 2026-06-12
- Architecture: HIGH — código lido diretamente; `generateSlotPrompt` recebe `scenarios` por parâmetro (A3 confirmado)
- Pitfalls: HIGH — derivados de leitura direta do código e estado do banco
- Script de re-tag (custo/disponibilidade): LOW — estimativa de custo não verificada em prod

**Research date:** 2026-06-12
**Valid until:** 2026-07-12 (stack estável; PB 0.38.2 em prod)
