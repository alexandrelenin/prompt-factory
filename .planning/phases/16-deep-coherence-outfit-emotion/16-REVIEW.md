---
phase: 16-deep-coherence-outfit-emotion
reviewed: 2026-06-05T18:00:00Z
depth: standard
files_reviewed: 5
files_reviewed_list:
  - deploy/pocketbase/pb_migrations/1700000008_normalize_emotion_category.js
  - /home/alex/projects/prompt-factory/api/server.js
  - /home/alex/projects/prompt-factory/src/lib/promptEngine.js
  - /home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx
  - /home/alex/projects/prompt-factory/src/pages/Speeches.jsx
findings:
  critical: 0
  warning: 4
  info: 3
  total: 7
status: issues_found
---

# Phase 16: Code Review Report

**Reviewed:** 2026-06-05T18:00:00Z
**Depth:** standard
**Files Reviewed:** 5
**Status:** issues_found

## Summary

Revisão de 5 arquivos da Phase 16 (Deep Coherence — outfit + emotion). A migração de dados (COH-01) e a trava de Structured Outputs (COH-02) estão corretas. O motor de coerência (`generateSlotPrompt`) e o threading no `BulkGenerator` funcionam conforme o design. Não há bugs de segurança ou perda de dados.

Os achados são todos de qualidade/robustez. Destaque para dois problemas de lógica que podem produzir resultados silenciosamente incorretos: (1) a ladder de falas produz `intensitiesExpanded` com valores ≤ 0 (p.ex. `[0, -1]` quando `intensities=[1]`) que podem incluir falas com `intensity_level=0`, camada 3 nunca cumprirá sua função de "afrouxa ±1"; (2) no `server.js`, o `normalizeEmotion` usa uma regex de strip de diacríticos incorreta (range Unicode errado), que silenciosamente deixa passar drift de encoding não-canônico. Os demais achados são warnings de solidez e itens informativos.

---

## Warnings

### WR-01: `intensitiesExpanded` inclui valores fora do domínio válido (0 e negativos)

**File:** `/home/alex/projects/prompt-factory/src/lib/promptEngine.js:388`
**Issue:** A expansão `intensities.flatMap(i => [i - 1, i, i + 1])` gera valores ≤ 0 quando `intensities` inclui `1` (o caso mais comum — slots de manhã têm `[1, 2]`). Isso cria `intensitiesExpanded = [0, 1, 2, 1, 2, 3]`. A camada 3 (`emoção ∩ intensidade±1 ∩ !usedSpeechIds`) então retornaria falas com `intensity_level=0` se existirem, e nunca pode "afrouxa" a intensidade adequadamente para o limite inferior. Em prod hoje `intensity_level=0` não existe, mas o filtro é silenciosamente incorreto por design — uma fala com nível 0 (corrompida ou futura) seria incluída indevidamente, e o teto de nível `4` produz `5` que também não existe mas está no expand.

**Fix:**
```js
// Clampear ao range válido [1, 4]
const intensitiesExpanded = [...new Set(
  intensities.flatMap(i => [i - 1, i, i + 1]).filter(v => v >= 1 && v <= 4)
)]
```

---

### WR-02: Regex de strip de diacríticos em `normalizeEmotion` usa range Unicode incorreto

**File:** `/home/alex/projects/prompt-factory/api/server.js:54`
**Issue:** A função `normalizeEmotion` usa:
```js
const stripped = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
```
O range `[̀-ͯ]` em código-fonte JavaScript é interpretado de acordo com a representação de byte/char literal no arquivo. O marcador combining diacritics correto em Unicode é `̀-ͯ`. Um range literal com esses caracteres pode ser corrompido por editores ou ferramentas de encoding e não cobrir todos os combining marks. O resultado prático é que `normalizeEmotion` pode falhar silenciosamente para variantes com certos diacríticos (e.g. `ó` → NFD `ó`), retornando `null` em vez do canônico, e o item é descartado do batch — sem erro, apenas perda silenciosa de falas geradas.

**Fix:**
```js
const stripped = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
```

---

### WR-03: `speech_code` gerado em `BulkGenerator` com base em `speechesRaw.length + offset` pode colisionar

**File:** `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx:143-145`
**Issue:** O código gerado para falas IA é `AI${speechesRaw.length + 1 + i}`. Se `speechesRaw` ainda não refletiu inserções anteriores da mesma sessão (o `refetchSpeeches()` na linha 157 é assíncrono e chamado após o `Promise.all`), e se o usuário disparar dois bulk seguidos sem reload, `nextCode` é calculado duas vezes com o mesmo `speechesRaw.length`. Resultado: múltiplas falas com o mesmo `speech_code` no banco. Isso não impede a operação (PocketBase não tem unique constraint em `speech_code` por padrão), mas polui o catálogo com duplicatas com código idêntico e quebra a legibilidade dos logs.

O mesmo padrão existe em `Speeches.jsx:72` (`speeches.length + 1 + i`), mas ali o `refetch()` já ocorreu (a refetch é bloqueante via await na UI de geração única). No BulkGenerator o `refetchSpeeches()` não é awaited antes do cálculo do next code para o batch de legendas.

**Fix:** Usar um identificador com timestamp ou UUID como sufixo ao invés de contar registros:
```js
const nextCode = `AI${Date.now()}`
// ...
speech_code: `${nextCode}-${i}`,
```
Ou garantir que `refetchSpeeches()` retorne uma Promise awaitable e fazer `await refetchSpeeches()` antes de calcular `nextCode`.

---

### WR-04: `usedOutfitCount` não é pré-populado com prompts existentes do dia (inconsistência com `usedScenarioCount`)

**File:** `/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx:270-271`
**Issue:** No loop por página, `usedScenarioCount` é pré-populado com cenários já usados hoje (`existingPrompts.filter(p => pbDateOnly(...) === targetDate)`), mas `usedOutfitCount` é inicializado vazio (`{}`). Isso significa que, na geração de um segundo bulk no mesmo dia, o teto de `OUTFIT_DAILY_CAP=2` é ignorado para roupas já usadas em bulks anteriores — podendo gerar uma roupa pela 3ª ou 4ª vez num mesmo dia. O cenário correto seria pré-popular `usedOutfitCount` da mesma forma que `usedScenarioCount`.

No path persona-only (linha 182-183) o mesmo problema existe — `usedOutfitCount` começa em `{}` sem verificar o histórico do dia.

**Fix:**
```js
const usedOutfitCount = {}
existingPrompts
  .filter(p => p.page_id === page.id && pbDateOnly(p.production_date) === targetDate)
  .forEach(p => {
    if (p.outfit_id) usedOutfitCount[p.outfit_id] = (usedOutfitCount[p.outfit_id] || 0) + 1
  })
```
Requer que `generated_prompts` armazene `outfit_id` (verificar schema).

---

## Info

### IN-01: `MAPPING` na migration tem comentário desatualizado no cabeçalho ("11 variantes") vs. 15 chaves reais

**File:** `deploy/pocketbase/pb_migrations/1700000008_normalize_emotion_category.js:33`
**Issue:** O comentário do bloco `MAPPING` diz "Mechanical (accent / language / typo — 11 variants)" mas conta 10 entradas mecânicas (a terceira variante de `pregunta direta` mencionada no cabeçalho `// pregunta direta (with-accent)` não existe como chave separada no objeto — `"pregunta direta"` aparece só uma vez). O número real é 10 mecânicas + 5 ambíguas = 15 chaves, correto com o SUMMARY. O discrepância é entre o comentário de cabeçalho e a implementação real — não afeta execução.

**Fix:** Atualizar o comentário para "10 variants" (ou listar as 3 sub-variantes de `pregunta` com comentários inline para clareza).

---

### IN-02: `pregunta direta` (variante pt sem acento) aparece no MAPPING mas não no comentário descritivo

**File:** `deploy/pocketbase/pb_migrations/1700000008_normalize_emotion_category.js:49`
**Issue:** A chave `"pregunta direta"` (pt sem acento — diferente de `"pregunta directa"` em espanhol) está no MAPPING e mapeia para `"pergunta direta"`. Mas o comentário descritivo acima do MAPPING lista apenas `pregunta directa` e `pregunta direta (pt-no-accent)` como dois itens, sendo que o segundo é exatamente a chave `"pregunta direta"`. O comentário `// pregunta direta (with-accent)` sugere uma terceira chave que não existe — o "with-accent" seria `"pérgunta direta"`, inexistente. Puro ruído de documentação, mas pode confundir uma revisão futura.

**Fix:** Simplificar o comentário para deixar claro que há apenas 2 variantes de `pregunta`: `"pregunta directa"` (es) e `"pregunta direta"` (pt sem acento inicial correto).

---

### IN-03: `engagement_goal` não está no enum do json_schema — aceita qualquer string

**File:** `/home/alex/projects/prompt-factory/api/server.js:147`
**Issue:** No schema de Structured Outputs, `engagement_goal` é `{ type: 'string' }` sem enum. O `SYSTEM_PROMPT` lista 5 goals (`comentário`, `like`, `share`, `save`, `follow`), mas a IA pode gerar qualquer string nesse campo — o constrained decoding não restringe. Em prod hoje `engagement_goal` é usada apenas como label de exibição e não afeta lógica de filtro, então não há impacto funcional. Mas a cobertura de tipos ficou incompleta.

**Fix (opcional — baixo impacto):**
```js
engagement_goal: {
  type: 'string',
  enum: ['comentário', 'like', 'share', 'save', 'follow', 'dm']
},
```
Adicionar também `dm` para alinhar com `GOALS` de `Speeches.jsx`.

---

_Reviewed: 2026-06-05T18:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
