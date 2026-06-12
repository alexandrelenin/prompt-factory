---
phase: 19-falas-tracking-de-uso-cta
reviewed: 2026-06-12T00:00:00Z
depth: standard
files_reviewed: 6
files_reviewed_list:
  - src/lib/promptEngine.js
  - src/pages/BulkGenerator.jsx
  - src/pages/Speeches.jsx
  - src/pages/GeneratedPrompts.jsx
  - api/server.js
  - src/lib/__tests__/promptEngine.speechLayers.test.js
findings:
  critical: 1
  warning: 5
  info: 3
  total: 9
status: issues_found
---

# Phase 19: Code Review Report

**Reviewed:** 2026-06-12
**Depth:** standard
**Files Reviewed:** 6
**Status:** issues_found

## Summary

Revisão focada nas mudanças da Phase 19: seed global de dedup via `use_count > 0`, ladder de seleção em camadas (AI session → única → repetidas), pool check com modal bloqueante (Promise + useRef), `saveAll` com Promise.allSettled + speech usage tracking, campo `cta_type`, e variação de CTA no SYSTEM_PROMPT.

A lógica central da ladder está correta. O maior risco operacional é na server.js: ausência de validação de input nos endpoints de geração expõe a API a consumo ilimitado de crédito OpenAI via requisições maliciosas. Há também um bug de UI silencioso onde o botão "Salvar" some após falha parcial, e uma inconsistência entre `checkPool` e o engine que pode produzir modais de aviso falsos positivos.

---

## Critical Issues

### CR-01: Ausência de validação de `quantity` em `/api/generate-speeches` permite consumo ilimitado de crédito OpenAI

**File:** `api/server.js:205`

**Issue:** O endpoint aceita `quantity` sem nenhum teto. Um valor como `quantity: 10000` gera `Math.ceil(10000 / 15) = 667` chamadas síncronas à OpenAI dentro de um único request HTTP, consumindo centenas de dólares de crédito sem interrupção. O mesmo vale para `/api/generate-scenarios` (linha 308) e `/api/generate-outfits` (linha 348), onde `quantity` alimenta diretamente `quantity * 240` no cálculo de `max_tokens` sem clamp superior além do `Math.min(4000, ...)`.

Adicionalmente, `existingSpeeches` é um array de strings fornecido pelo cliente. Não há validação de que cada elemento seja uma string — um array de objetos ou valores não-string passaria pelo `.map(s => `- "${s}"`)` e injetaria conteúdo arbitrário no prompt do sistema, efetivamente quebrando as instruções do modelo.

O servidor está exposto sem autenticação (`app.use(cors())` sem origem restrita, sem API key de cliente, sem rate limiting).

**Fix:**
```js
// No início de cada handler POST de geração:
app.post('/api/generate-speeches', async (req, res) => {
  const { quantity = 10, category, intensity, existingSpeeches = [], pegaMode = false } = req.body
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
    return res.status(400).json({ error: 'quantity must be integer 1–50' })
  }
  if (!Array.isArray(existingSpeeches) || existingSpeeches.some(s => typeof s !== 'string')) {
    return res.status(400).json({ error: 'existingSpeeches must be array of strings' })
  }
  // ...
})
```

Aplicar o mesmo padrão para os outros dois endpoints. Para rate limiting, adicionar `express-rate-limit` na frente dos endpoints `/api/generate-*`.

---

## Warnings

### WR-01: `savedAll` é marcado `true` mesmo após falha parcial, escondendo o botão "Salvar"

**File:** `src/pages/BulkGenerator.jsx:517`

**Issue:** `setSavedAll(savedCount > 0)` é chamado após o loop — se `savedCount=3` e `failedCount=7`, o estado `savedAll` fica `true`, e a linha 851 (`{!savedAll && (<button ... Salvar Todos ...>)}`) remove o botão de salvar da UI. O usuário não consegue tentar regravar os 7 itens que falharam, mesmo que `saveError` seja exibido. A mensagem de erro aparece, mas o mecanismo de correção (regravar) fica inacessível.

**Fix:**
```js
// Linha 517 — só marcar savedAll quando TODOS foram salvos com sucesso:
setSavedAll(savedCount > 0 && failedCount === 0)
```

### WR-02: `currentAiIds` captura o estado React *antes* de `setAiSessionSpeechIds` ser processado

**File:** `src/pages/BulkGenerator.jsx:257`

**Issue:** `setAiSessionSpeechIds(prev => new Set([...prev, ...newAiIds]))` (linha 226) enfileira uma atualização de estado React assíncrona. Na linha 257, `const currentAiIds = aiSessionSpeechIds` lê o estado *anterior* ao batch atual — as falas IA recém-salvas não estão em `currentAiIds` na primeira execução do `generateBulk`. O resultado: a camada 0 da ladder (AI session) nunca encontra as falas deste batch; elas só seriam priorizadas em um bulk subsequente.

O comentário na linha 255 diz "state may be stale in async closures" mas a captura em `currentAiIds` não resolve o problema — apenas nomeia a variável de forma diferente.

**Fix:** Usar diretamente `newAiIds` (que está disponível no scope local, já é um Set correto) em vez de capturar `aiSessionSpeechIds`:
```js
// Substituir linha 257:
const currentAiIds = newAiIds.size > 0
  ? new Set([...aiSessionSpeechIds, ...newAiIds])  // merge local, sem depender do state
  : aiSessionSpeechIds
```
Isso garante que as falas IA deste batch sejam reconhecidas como camada 0 imediatamente.

### WR-03: `checkPool` usa `use_count === 0` enquanto o engine usa `globalUsedIds` de PB — divergência produz falsos positivos no modal

**File:** `src/pages/BulkGenerator.jsx:140`

**Issue:** `checkPool` calcula `eligible = pool.filter(s => s.use_count === 0)` para decidir se o pool é insuficiente. O engine (`generateSlotPrompt`) usa um `globalUsedIds` carregado via `pb.collection('speeches').getFullList({ filter: 'use_count > 0' })` — que é idêntico em comportamento quando o PB está íntegro, mas `speechesRaw` (usado em `checkPool`) vem do cache do `useCollection` hook e pode estar desatualizado após saves recentes. Se uma fala foi usada nesta sessão mas `speechesRaw` ainda não foi re-fetched, `use_count` local pode ser 0 enquanto o PB já tem 1 — `checkPool` conta a fala como disponível, enquanto o engine a exclui. O efeito inverso (modal desnecessário) também ocorre: `speechesRaw` pode ter `use_count > 0` para falas que o engine já limpou via outro mecanismo.

É um falso positivo/negativo de UX, não uma perda de dados. Mas pode causar susto desnecessário com o modal ou — pior — suprimir o modal quando deveria aparecer.

**Fix:** Após o `refetchSpeeches()` (linha 227), aguardar o próximo ciclo antes de `checkPool`, ou usar o `globalUsedIds` já carregado (linhas 243–251) como fonte de verdade para o check:
```js
// Após carregar globalUsedIds (linha 253), re-calcular gaps usando a mesma fonte:
const gapsWithFreshData = checkPoolWithIds(pagesToCheck, promptsPerPage, globalUsedIds)
```

### WR-04: `max_tokens` em `/api/generate-captions` não tem teto superior — pode exceder limite do modelo

**File:** `api/server.js:263`

**Issue:** `max_tokens: speeches.length * 200` escala linearmente com o tamanho do batch enviado pelo cliente. Um batch de 100 itens (20 batches de 5) geraria `max_tokens: 20000`, que excede o limite de output do `gpt-4o-mini` (16384 tokens de output). A OpenAI retorna um erro 400 ou trunca a resposta. O caption batch size é fixado em 20 (linha 445 do BulkGenerator), então o teto real na prática é `20 * 200 = 4000` — seguro hoje, mas frágil se o CAPTION_BATCH for aumentado.

**Fix:**
```js
max_tokens: Math.min(speeches.length * 200, 4000),
```

### WR-05: `speech_code` no `Speeches.jsx` usa `speeches.length + i` — colisão certa em concurrent saves ou após delete

**File:** `src/pages/Speeches.jsx:77-79`

**Issue:** `const nextCode = speeches.length + 1` usa o comprimento do array local para gerar código sequencial. Se dois usuários abrem a página ao mesmo tempo e ambos geram speeches, os códigos colidem. Também colide após qualquer `deleteItem`: se há 100 speeches, deleta-se o 50, e gera-se 10 novas — os códigos `AI100` a `AI109` podem já existir no banco.

Nota: o BulkGenerator (linha 207) resolveu esse problema usando `Date.now()` como base. O `Speeches.jsx` ainda usa o padrão antigo.

**Fix:**
```js
const nextCode = `AI${Date.now()}`
const aiSpeeches = data.speeches.map((s, i) => ({
  speech_code: `${nextCode}-${i}`,
  // ...
}))
```

---

## Info

### IN-01: Teste replica lógica inline em vez de importar o módulo

**File:** `src/lib/__tests__/promptEngine.speechLayers.test.js:1-33`

**Issue:** O arquivo de teste replica a lógica de seleção da camada de falas como uma função inline (`selectSpeechLayer`) em vez de importar `generateSlotPrompt` de `promptEngine.js`. Isso é tech debt confirmado no contexto da fase. O risco prático: mudanças na ladder do engine não quebram esses testes automaticamente — proteção ilusória.

**Fix:** Refatorar `generateSlotPrompt` para aceitar um modo testável (injeção de dependência ou extrair a lógica de seleção de falas em uma função pura exportada separada), e importá-la diretamente no teste.

### IN-02: Layer 0 do teste não valida o filtro de intensidade (D-10)

**File:** `src/lib/__tests__/promptEngine.speechLayers.test.js:16-21`

**Issue:** A implementação real da camada 0 (linha 429 de `promptEngine.js`) aplica `intensities.includes(s.intensity_level)` mesmo para falas IA. O `selectSpeechLayer` do teste (linha 17-18) aplica apenas filtro de `emotion_category`, omitindo o filtro de intensidade. Um teste que passa aqui não garante que uma fala IA com intensidade incompatível seria corretamente excluída pelo engine real.

**Fix:** Adicionar um caso de teste (e) que verifica que fala IA com `intensity_level` fora do slot não é selecionada pela camada 0.

### IN-03: `app.use(cors())` sem restrição de origem

**File:** `api/server.js:15`

**Issue:** `cors()` sem opções aceita requisições de qualquer origem. Em produção (servidor atrás de Coolify), a API só deveria ser acessível da mesma origem do front-end. CORS amplo não é exploração direta mas facilita ataques CSRF e uso do endpoint por terceiros (combinado com CR-01).

**Fix:**
```js
app.use(cors({
  origin: process.env.ALLOWED_ORIGIN || 'https://institutosintonia.com.br',
}))
```

---

_Reviewed: 2026-06-12_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
