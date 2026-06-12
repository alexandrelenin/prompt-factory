# Phase 21: Motor Unificado (ENG-04..06 + legenda separada) - Context

**Gathered:** 2026-06-12
**Status:** Ready for planning

<domain>
## Phase Boundary

Motor Unificado: faz `generateRandomPrompt` delegar para `generateSlotPrompt` com coerência v2 completa (ENG-04/ENG-05), adiciona toggle Legenda IA no path manual (ENG-06), e separa o campo `caption` de `final_prompt` no retorno do engine e em `generated_prompts` (VAR-06).

**Não inclui:** Bearer token no endpoint de caption (Phase 22), schema do campo `caption` em `generated_prompts` (Phase 17 — campo já existe).

</domain>

<decisions>
## Implementation Decisions

### Separação da legenda (VAR-06)

- **D-01:** `final_prompt` fica **sem legenda** — só o texto do prompt Veo3. Caption vai em campo separado.
- **D-02:** `buildPrompt()` passa a retornar `{ prompt, caption }` em vez de uma string. `generateCaption(speech)` (já existe em promptEngine.js linha 85) popula `caption`.
- **D-03:** O PromptGenerator exibe **dois textareas empilhados** — Prompt em cima, Legenda embaixo, cada um com botão Copiar próprio.
- **D-04:** `handleSave` e `handleMarkUsed` salvam `final_prompt` (sem legenda) e `caption` como campos distintos em `generated_prompts`.

### Toggle Legenda IA (ENG-06)

- **D-05:** Quando toggle **desativado**: caption template já preenchido imediatamente após gerar — `buildPrompt()` retorna `{ prompt, caption }` onde `caption = generateCaption(speech)`. Nenhuma chamada à API.
- **D-06:** Quando toggle **ativado**: faz POST `/api/generate-captions` **já na Phase 21, sem auth**. Phase 22 adiciona o Bearer token. Fallback para template se a chamada falhar.
- **D-07:** Toggle IA afeta **só o botão "Gerar Prompt" manual**. Random Generate sempre usa template (sem chamada ao endpoint).
- **D-08:** Toggle fica **junto ao textarea da Legenda** — label "Legenda IA" ao lado do título "Legenda", antes do textarea de caption.

### Aviso de conflito manual (ENG-04)

- **D-09:** O que define "conflito": **intensidade da fala fora do range do slot** — `!slotIntensity.includes(speechIntensity)`. Cenas e roupas não têm campo de intensidade próprio; o conflito real é a fala.
- **D-10:** Promover o alerta de `type: 'info'` para `type: 'warning'` — aviso amarelo com AlertTriangle, consistente com o Success Criteria #2 e o JSX existente.
- **D-11:** Trigger **reativo** — `useEffect` no `selectedSpeechId` + `selectedSlot` rechama `checkAlerts()` ao trocar a fala, sem precisar clicar Gerar. Feedback imediato.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements
- `.planning/REQUIREMENTS.md` §ENG (ENG-04, ENG-05, ENG-06) e §VAR-06 — definição completa dos requisitos desta fase

### Engine (promptEngine.js)
- `src/lib/promptEngine.js` linha 85 — `generateCaption(speech)`: template function já existente; popula `caption` no retorno de `buildPrompt()`
- `src/lib/promptEngine.js` linha 92 — `buildPrompt()`: muda de `string` para `{ prompt, caption }`
- `src/lib/promptEngine.js` linha 238 — `checkAlerts()`: já tem verificação de intensidade como `type:'info'` — promover para `type:'warning'`
- `src/lib/promptEngine.js` linha 422 — `generateSlotPrompt()`: destino da delegação de `generateRandomPrompt`
- `src/lib/promptEngine.js` linha 658 — `generateRandomPrompt()`: delegar para `generateSlotPrompt` com slot do PB (ENG-04/ENG-05)

### UI (PromptGenerator.jsx)
- `src/pages/PromptGenerator.jsx` linha 43–44 — `effectiveSlots`: array já wired com `intensities[]` e `categories[]` do PB
- `src/pages/PromptGenerator.jsx` linha 61–68 — slot lookup e extração de `slotIntensity` / `speechIntensity` (já passados para `checkAlerts`)
- `src/pages/PromptGenerator.jsx` linha 98–113 — `handleGenerate()`: adicionar chamada ao endpoint de caption quando toggle ativo
- `src/pages/PromptGenerator.jsx` linha 115–137 — `handleRandomGenerate()`: delegar para generateSlotPrompt via generateRandomPrompt
- `src/pages/PromptGenerator.jsx` linha 151–176 — `handleSave()`: adicionar campo `caption` no objeto salvo

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `generateCaption(speech)` (promptEngine.js:85): função template já pronta — base para o fallback quando toggle IA desativado ou falhar
- `checkAlerts()` (promptEngine.js:238): já verifica intensidade com `slotIntensity`/`speechIntensity` — só mudar `type:'info'` → `type:'warning'`
- `effectiveSlots` + `selectedSlot` (PromptGenerator.jsx:43): slot data já carregada do PB via `useCollection('posting_slots')` — reusar sem fetches adicionais
- JSX de alerts (PromptGenerator.jsx:219+): `AlertTriangle` já importado e renderizado para `type:'warning'` — nenhum novo componente necessário

### Established Patterns
- `buildPrompt()` chamado em `handleGenerate` (linha 109) e `handleRandomGenerate` (linha 132) — ambos precisam ser atualizados para receber `{ prompt, caption }` no retorno
- `addItem('generated_prompts', promptData)` em `handleSave`/`handleMarkUsed` — adicionar `caption` ao `promptData`
- `useEffect` com `[selectedPageId, selectedSpeechId, selectedScenarioId, selectedSlot]` já existe (linha 75) — adicionar trigger reativo do aviso de conflito neste mesmo effect ou num effect dedicado

### Integration Points
- `generateRandomPrompt` → `generateSlotPrompt`: passar o slot mais próximo da hora atual a partir dos `effectiveSlots` já carregados (sem fetch adicional)
- Toggle Legenda IA → `/api/generate-captions` (Express): chamada POST sem auth na Phase 21; Phase 22 adiciona Bearer
- `generated_prompts` collection: campo `caption` já existe (criado na Phase 17) — `handleSave` só precisa popular o campo

</code_context>

<specifics>
## Specific Ideas

- Toggle Legenda IA posicionado como `<label>` ou `<span>` ao lado do título "Legenda", antes do `<textarea>` de caption — mesmo padrão visual dos outros campos do PromptGenerator
- Quando toggle ativo e `POST /api/generate-captions` retorna, substituir o conteúdo do textarea de caption com o resultado da IA
- Se a chamada falhar (rede, 500, timeout), exibir um alerta `type:'error'` curto e manter o caption template no textarea — sem bloquear o fluxo
- Aviso de conflito: texto sugerido `"⚠️ Intensidade {X} não é ideal para este slot (recomendado: {Y, Z})"` — já no checkAlerts linha 265, só mudar o type

</specifics>

<deferred>
## Deferred Ideas

- **Bearer token no endpoint de caption**: decidido que Phase 21 chama sem auth; autenticação fica para Phase 22 (OPS-05)
- **Conflito de dress_code/formalidade do outfit vs slot**: foi considerado mas não incluído — slot defaults não têm `formality` preenchido; escopo estreito de Phase 21

</deferred>

---

*Phase: 21-motor-unificado-eng-04-06-legenda-separada*
*Context gathered: 2026-06-12*
