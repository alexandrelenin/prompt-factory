---
phase: 21-motor-unificado-eng-04-06-legenda-separada
verified: 2026-06-12T15:00:00Z
status: human_needed
score: 8/8 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Gerar prompt manual com toggle Legenda IA desativado"
    expected: "Dois textareas aparecem — Prompt acima, Legenda abaixo (template gerado por generateCaption). Nenhuma chamada a /api/generate-captions."
    why_human: "Requer renderização de JSX no browser; grep confirma o código mas não confirma que o card Legenda é visível e o textarea exibe o texto correto."
  - test: "Ativar toggle Legenda IA e gerar prompt manual"
    expected: "Loader aparece junto ao label 'Legenda IA'; textarea de legenda é preenchido com resultado da IA; se endpoint falhar, alert type:error aparece e caption template é mantido."
    why_human: "Comportamento condicional e fallback em erro precisam de run real contra o endpoint /api/generate-captions."
  - test: "Clicar 'Random Generate' com toggle Legenda IA ativado"
    expected: "Resultado usa caption template (result.caption de generateRandomPrompt), nunca chama /api/generate-captions. Ambos os textareas preenchem corretamente."
    why_human: "Separação de path D-07 (random nunca chama IA) não é testável por grep — requer execução real."
  - test: "Salvar prompt (Save / Mark as Used) e verificar registro em generated_prompts no PB"
    expected: "Registro tem final_prompt sem legenda embutida e campo caption preenchido separadamente."
    why_human: "Requer inspeção do PocketBase admin UI para confirmar os dois campos gravados corretamente no banco."
---

# Phase 21: Motor Unificado (ENG-04..06 + legenda separada) — Verification Report

**Phase Goal:** Motor unificado de prompts com caption separado — buildPrompt retorna {prompt, caption}; generateRandomPrompt delega para generateSlotPrompt; PromptGenerator exibe dois textareas e implementa toggle Legenda IA; caption salvo como campo independente em generated_prompts (ENG-04, ENG-05, ENG-06, VAR-06)
**Verified:** 2026-06-12T15:00:00Z
**Status:** human_needed (todos os checks automatizados passaram; 4 itens de comportamento visual/runtime pendentes)
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | buildPrompt() retorna { prompt, caption } — dois campos distintos, nunca uma string única; final_prompt fica sem legenda (D-01, D-02) | VERIFIED | `promptEngine.js:183` — `return { prompt: sections.join('\n\n'), caption }`. "LEGENDA PARA O REELS" ausente no arquivo (grep retorna 0). |
| 2 | generateSlotPrompt() repassa { prompt, caption } ao caller (D-02) | VERIFIED | `promptEngine.js:653` — `return { speech, scenario, outfit, techSpec, prompt, caption }`. Linha 651: `const { prompt, caption } = buildPrompt(...)`. |
| 3 | generateRandomPrompt() delega para generateSlotPrompt com slot PB mais próximo da hora atual, usando effectiveSlots passados como parâmetro — sem fetches internos de posting_slots (ENG-04, ENG-05) | VERIFIED | Assinatura `(pageId, effectiveSlots)` em linha 656. Lógica de closest-slot por diferença de minutos em linhas 670–694. Chama `generateSlotPrompt(...)` em linha 697. `pb.collection('speeches')` count = 0 (fetch manual removido). `deriveSlotBucket` usado em linha 695. |
| 4 | checkAlerts() alert de intensidade tem type:'warning' (não 'info') (D-09, D-10) | VERIFIED | `promptEngine.js:263` — `alerts.push({ type: 'warning', message: '⚠️ Intensidade ${speechIntensity} não é ideal...' })`. |
| 5 | BulkGenerator adapta a nova forma de resultado sem quebrar geração nem save; popula promptData.caption distinto de final_prompt no path Bulk (D-04) | VERIFIED | Linhas 348 e 463: desestruturação `caption: templateCaption`. Linhas 371, 380, 486, 495: `caption: templateCaption` nos objetos result e promptData. Linha 532–533: caption IA atribuído diretamente sem tocar final_prompt. `promptData.final_prompt = results` count = 0. "LEGENDA PARA O REELS" em BulkGenerator.jsx count = 0. |
| 6 | PromptGenerator exibe dois campos (Prompt + Legenda) com botão Copiar independente para cada um (D-03) | VERIFIED (code) | JSX em linhas 382–421: card Prompt com `<pre>{generatedPrompt}</pre>` + botão Copiar; card Legenda com `<pre>{generatedCaption}</pre>` + botão handleCopyCaption. Action bar com "Copy Prompt" e "Copy Legenda". Legenda card só renderiza quando `generatedPrompt` não é vazio. |
| 7 | handleSave e handleMarkUsed gravam final_prompt (sem legenda) e caption como campos distintos em generated_prompts (D-04) | VERIFIED | `PromptGenerator.jsx:199` — `caption: generatedCaption` em handleSave. `PromptGenerator.jsx:227` — `caption: generatedCaption` em handleMarkUsed. `final_prompt: generatedPrompt` mantido separado. |
| 8 | useEffect dispara checkAlerts reativamente quando selectedSpeechId OU selectedSlot muda (D-11) | VERIFIED | `PromptGenerator.jsx:81` — `}, [selectedPageId, selectedSpeechId, selectedScenarioId, selectedSlot])` inclui selectedSlot nas dependências. |

**Score:** 8/8 truths verified (codebase)

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `src/lib/promptEngine.js` | buildPrompt retorna objeto; generateRandomPrompt delega; checkAlerts warning | VERIFIED | Todas as três mudanças confirmadas por grep e leitura direta do código. |
| `src/pages/BulkGenerator.jsx` | Desestrutura { prompt, caption } de generateSlotPrompt; popula result.caption sem string replace | VERIFIED | 7 linhas com caption encontradas; "LEGENDA PARA O REELS" ausente; mutação de final_prompt ausente. |
| `src/pages/PromptGenerator.jsx` | UI com dois textareas, toggle IA, save com caption, generatedCaption state | VERIFIED | 14 ocorrências de generatedCaption; "Legenda IA" label presente; handleCopyCaption; finally blocks; setUseAiCaption wired. |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| BulkGenerator.jsx | generateSlotPrompt | desestruturação `{ speech, scenario, outfit, techSpec, prompt: finalPrompt, caption: templateCaption }` | VERIFIED | Linhas 348 e 463 confirmadas. |
| generateSlotPrompt | buildPrompt | passo 6: `const { prompt, caption } = buildPrompt(...)` | VERIFIED | `promptEngine.js:651` e return em linha 653. |
| PromptGenerator handleGenerate | buildPrompt | `const { prompt, caption } = buildPrompt({...})` | VERIFIED | `PromptGenerator.jsx:115`. |
| PromptGenerator handleRandomGenerate | generateRandomPrompt | `generateRandomPrompt(selectedPageId, effectiveSlots)` | VERIFIED | `PromptGenerator.jsx:151`. |
| PromptGenerator toggle IA | POST /api/generate-captions | fetch dentro de handleGenerate, protegido por `useAiCaption` | VERIFIED | `PromptGenerator.jsx:125`. finally em linha 139 libera `captionLoading`. |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| `PromptGenerator.jsx` — textarea Prompt | `generatedPrompt` | `buildPrompt()` → `sections.join('\n\n')` | Sim — string composta por campos reais da persona/cenário/fala | FLOWING |
| `PromptGenerator.jsx` — textarea Legenda | `generatedCaption` | `generateCaption(speech)` via `buildPrompt()` retorno; ou resposta de `/api/generate-captions` quando toggle IA ativo | Sim — template function existente (não placeholder) | FLOWING |
| `BulkGenerator.jsx` — `promptData.caption` | `templateCaption` / `formattedCaption` | `generateSlotPrompt → buildPrompt → generateCaption(speech)`; ou `/api/generate-captions` no path AI | Sim — mesma função template real | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Build sem erros de compilação | `npx vite build` | `built in 4.43s` — sem erros | PASS |
| buildPrompt retorna objeto | `grep "return { prompt" promptEngine.js` | linha 183 | PASS |
| "LEGENDA PARA O REELS" removida do engine | `grep -c "LEGENDA PARA O REELS" promptEngine.js` | 0 | PASS |
| "LEGENDA PARA O REELS" removida do BulkGenerator | `grep -c "LEGENDA PARA O REELS" BulkGenerator.jsx` | 0 | PASS |
| Mutation final_prompt removida do BulkGenerator | `grep -c "promptData.final_prompt = results" BulkGenerator.jsx` | 0 | PASS |
| generateRandomPrompt aceita effectiveSlots | `grep "function generateRandomPrompt" promptEngine.js` | `(pageId, effectiveSlots)` | PASS |
| Speeches fetch manual removido | `grep -c "pb.collection('speeches')" promptEngine.js` | 0 | PASS |
| checkAlerts intensity = type:warning | `grep "type: 'warning'" promptEngine.js` | linha 263 presente | PASS |
| caption: generatedCaption em 2 handlers | `grep -n "caption: generatedCaption" PromptGenerator.jsx` | linhas 199 e 227 | PASS |
| finally libera captionLoading | `grep -n "finally" PromptGenerator.jsx` | linhas 139, 210, 238 | PASS |
| dangerouslySetInnerHTML ausente | `grep -c "dangerouslySetInnerHTML" PromptGenerator.jsx` | 0 | PASS |
| Legenda IA toggle presente | `grep "Legenda IA" PromptGenerator.jsx` | linha 408 (label) | PASS |

### Probe Execution

Step 7c: SKIPPED — fase não declara probes no PLAN; mudanças são de código frontend/lib sem scripts de probe.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| ENG-04 | 21-01, 21-02 | `generateRandomPrompt` delega para `generateSlotPrompt` — coerência v2 completa no path manual/random | SATISFIED | `promptEngine.js:697` chama `generateSlotPrompt(...)` dentro de `generateRandomPrompt`. `PromptGenerator.jsx:151` passa `effectiveSlots`. |
| ENG-05 | 21-01, 21-02 | Random Generate usa `posting_slots` do PB (slot mais próximo) em vez de hora do relógio, sem fetches redundantes | SATISFIED | effectiveSlots passado por parâmetro; closest-slot calculado por diferença de minutos; `pb.collection('speeches')` count=0 em promptEngine.js. |
| ENG-06 | 21-02 | Legenda IA opcional no path manual (toggle; template como fallback) | SATISFIED | Toggle checkbox `useAiCaption` em JSX linha 404; fetch `/api/generate-captions` quando ativo; fallback em catch + finally. |
| VAR-06 | 21-01, 21-02 | Legenda separada do texto do prompt — campo `caption` no retorno do engine e em `generated_prompts` | SATISFIED | `buildPrompt` retorna `{ prompt, caption }`; handleSave/handleMarkUsed incluem `caption: generatedCaption`; BulkGenerator inclui `promptData.caption`. |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (nenhum) | — | — | — | Nenhum TBD/FIXME/XXX não-referenciado encontrado nos arquivos modificados. |

Verificação adicional: grep por TBD/FIXME/XXX nos arquivos-chave retornou 0 ocorrências não referenciadas.

### Human Verification Required

#### 1. Geração manual — dois textareas visíveis

**Test:** Abrir PromptGenerator, selecionar página/persona/cenário/fala/outfit/spec, clicar "Generate Prompt" com toggle Legenda IA desativado.
**Expected:** Card "Prompt Gerado" exibe o texto do prompt Veo3 (sem seção LEGENDA); card "Legenda" aparece abaixo com caption template gerado por `generateCaption`. Dois botões Copiar independentes funcionam.
**Why human:** Requer renderização real do JSX no browser; grep confirma o código mas não a exibição visual correta dos dois cards empilhados.

#### 2. Toggle Legenda IA — caminho ativo e fallback de erro

**Test:** Com toggle "Legenda IA" ativado, clicar "Generate Prompt". Depois simular falha (desligar rede ou derrubar Express) e gerar novamente.
**Expected:** Caminho feliz — Loader2 aparece enquanto fetch está em andamento; textarea de legenda atualiza com resposta da IA. Caminho de erro — alert amarelo/vermelho "Legenda IA indisponível — usando template" aparece; caption template é mantido; interface não trava.
**Why human:** Comportamento de loading state e fallback de erro requer execução real contra `/api/generate-captions`; o `finally` está no código mas o comportamento visual precisa de confirmação.

#### 3. Random Generate — caption template, nunca IA

**Test:** Com toggle "Legenda IA" ativado, clicar "Random Generate".
**Expected:** Caption preenchido com resultado template (result.caption de generateRandomPrompt) sem chamar `/api/generate-captions`. Verificável via DevTools Network — nenhuma request para generate-captions.
**Why human:** Separação do path D-07 (random nunca chama IA) é lógica condicional; código confirma a ausência da chamada no handler, mas DevTools confirma em execução real.

#### 4. Save para PocketBase — dois campos distintos gravados

**Test:** Gerar prompt, clicar "Save" (ou "Mark as Used"), abrir PB admin UI em `/_/` → collection `generated_prompts` → registro mais recente.
**Expected:** Campo `final_prompt` contém só o texto do prompt Veo3 (sem "📱 LEGENDA PARA O REELS"). Campo `caption` contém a legenda separada (template ou IA). Ambos os campos não-vazios.
**Why human:** Requer inspeção do banco de dados via PB admin; npm/grep não pode verificar o que foi gravado numa sessão de produção.

### Gaps Summary

Nenhum gap de implementação encontrado. Todos os 8 must-haves passaram verificação de código. Os 4 itens de verificação humana são comportamentos de runtime/UI que não podem ser confirmados por análise estática — não são gaps, são confirmações de integração ponta-a-ponta.

---

_Verified: 2026-06-12T15:00:00Z_
_Verifier: Claude (gsd-verifier)_
