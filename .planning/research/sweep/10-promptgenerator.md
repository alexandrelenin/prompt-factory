# PromptGenerator — Dossiê

## O que faz (linguagem de usuário)

- Permite montar um prompt Veo3 manualmente escolhendo Página, Cenário, Fala, Roupa, Spec técnica e Slot do dia — ou gerar tudo aleatório com um clique em "Random Generate".
- O prompt gerado inclui a legenda em espanhol para o Reel (hook + CTA + hashtags), derivada da categoria de emoção da fala escolhida.
- Exibe alertas contextuais antes de gerar: fala repetida nos últimos 7 dias, cenário usado 2+ vezes hoje, intensidade fora do ideal para o slot.
- Após a geração, permite copiar, exportar como `.md`, salvar na Production Queue com status `generated`, ou marcar diretamente como `used`.
- Filtra automaticamente cenários, roupas e falas pelo archetype da persona ligada à página escolhida.

## Como faz (fluxo de dados)

**Carga de dados:** seis chamadas `useCollection` paralelas (`pages`, `personas`, `scenarios`, `speeches`, `outfits`, `technical_specs`) + uma para `posting_slots` — `PromptGenerator.jsx:26–32`. Todas no boot; sem lazy-load. O guarda de loading é `allLoading` (OR dos seis flags), mas `slotsRaw` não entra no guard — `jsx:34`.

**Filtragem client-side:** status `active` aplicado nos arrays derivados `jsx:37–43`. Archetype matching + fallback para itens sem archetype em `jsx:89–94`. Falas filtradas por `language` da página em `jsx:95`.

**Geração manual (`handleGenerate`):** chama `buildPrompt(promptEngine.js:91)` diretamente, sem passar por `generateSlotPrompt`. Recebe `{ persona, scenario, speech, outfit, technicalSpec }` e monta as seções do prompt com texto fixo + `generateCaption` aleatório — `promptEngine.js:91–150`.

**Geração aleatória (`handleRandomGenerate`):** delega para `generateRandomPrompt(pageId)` — `promptEngine.js:509` — que busca todas as collections via `getCollection` (round-trip PB por collection, sem cache compartilhado), aplica dedup de falas (7 dias) e cenários (hoje), e usa intensidade por hora do dia como único critério de seleção de fala — `promptEngine.js:559–566`.

**Alertas:** `checkAlerts` assíncrono — `promptEngine.js:202` — faz `getCollection('generated_prompts')` cada vez que pageId/speechId/scenarioId/slot mudam — `jsx:55–75`.

**Persistência:** `addItem('generated_prompts', promptData)` via `storage.js` — `jsx:169`, `jsx:192`.

## Incompleto ou problemático

| # | Evidência | Descrição | Severidade |
|---|-----------|-----------|-----------|
| 1 | `promptEngine.js:509–581` | `generateRandomPrompt` faz 6 `getCollection` independentes a cada clique — sem aproveitar os dados já carregados no estado do componente (`pagesRaw`, `scenariosRaw`, etc.). Latência desnecessária + carga PB dobrada. | Média |
| 2 | `jsx:34` vs `jsx:32` | `slotsRaw` não entra em `allLoading` nem em `anyError`. Se o fetch de slots falhar silenciosamente, a tela cai nos `SLOT_DEFAULTS` sem nenhum aviso ao usuário. | Baixa |
| 3 | `promptEngine.js:570–572` | Em `generateRandomPrompt`, a seleção de outfit é puramente aleatória do pool (`matchedOutfits` = `pageOutfits` sem nenhum filtro adicional) — sem dedup de repetição diária, sem formalidade por slot. A variável `matchedOutfits` é intermediária sem uso adicional — código morto. | Média |
| 4 | `jsx:136` | Após `handleRandomGenerate`, o `selectedSlot` não é limpo nem definido. O usuário pode ter um slot selecionado de antes que não reflete o prompt gerado aleatoriamente (gerado com intensidade por hora real, não pelo slot). Desincronia entre UI e lógica. | Baixa |
| 5 | `promptEngine.js:559–566` | `generateRandomPrompt` usa `hour` do clock local do browser para derivar `targetIntensities`, mas não usa os dados de `posting_slots` do PB (que têm `intensities` configurados). Se o Alex configurar slots com intensidades customizadas, o random ignora. | Média |
| 6 | `jsx:97–113` vs `promptEngine.js:328–507` | Caminho manual (`handleGenerate`) chama `buildPrompt` direto — sem `generateSlotPrompt`. Não aplica: dedup de falas (`usedSpeechIds`), dedup de cenários (`usedScenarioCount`), coerência de bucket de horário (`slotBucket`/`TIME-02`), coerência de emoção por slot (`emotionCategories`/`COH-03`), formalidade de roupa (`formality`/`COH-04`), teto de roupa diário (`OUTFIT_DAILY_CAP`/`COH-05`). Toda a lógica v2 é ignorada no path manual. | Alta (decisão ENG-03, mas gera inconsistência de produto) |
| 7 | `jsx:336` | Botão "Salvar" no ícone (painel output) e botão "Mark as Used" no rodapé disparam saves diferentes (`status: 'generated'` vs `status: 'used'`), mas ambos desabilitam apenas com `submitting` — sem guard contra double-click entre os dois botões. Dois cliques rápidos criam dois registros. | Baixa |
| 8 | `jsx:83` | `anyError` pode ser um objeto de erro (truthy) com `.message` acessível, mas se algum `useCollection` retornar um erro sem `message`, o componente `ErrorState` recebe `undefined` como `message`. | Baixa |

## Sugestões de melhoria (priorizadas)

1. **[S] Passar dados já carregados para `generateRandomPrompt`** — refatorar a função para aceitar as collections como parâmetro opcional (fallback para fetch interno). O componente já tem tudo em memória; elimina os 6 fetches extras por clique.

2. **[S] Sincronizar `selectedSlot` ao gerar aleatório** — após `handleRandomGenerate`, derivar o slot mais próximo da hora atual e setar `setSelectedSlot`. Elimina desincronia UI.

3. **[M] Usar `posting_slots` do PB no random** — `generateRandomPrompt` (ou o componente) deve passar as intensidades e `emotionCategories` do slot selecionado (ou derivado) em vez de recalcular por hora hardcoded.

4. **[M] Guard de `saved` contra duplo save** — setar `setSaved(true)` imediatamente ao entrar em qualquer handler de save e bloquear ambos os botões enquanto `submitting || saved`.

5. **[L] Unificar com `generateSlotPrompt` (ver meta v3-6)** — roadmap v3; ver seção abaixo.

6. **[S] Remover variável morta `matchedOutfits`** — `promptEngine.js:571–572` é dead code; simplifica leitura.

## Ganchos com a v3

| Meta v3 | Impacto nesta tela |
|---------|-------------------|
| **1 — "Copiar próximos 5 prompts"** | Não toca esta tela diretamente (é feature da Production Queue), mas o pattern de `generateSlotPrompt` em loop deve estar disponível se o usuário quiser gerar a partir desta tela. |
| **2 — Falas não repetem (tracking)** | O path manual ignora `usedSpeechIds` totalmente. Para aplicar v3 aqui: `checkAlerts` já sinaliza (7 dias), mas não bloqueia. Para enforcement: passar `usedSpeechIds` populado a partir do histórico para `generateSlotPrompt`. |
| **3 — Variação de cenas** | Pode ser habilitado sem mudança nesta tela — a variação acontece nos dados de `scenarios`. O filtro archetype+bucket (TIME-02) do `generateSlotPrompt` já dá variação automática; o path manual simplesmente expõe o dropdown ao usuário. |
| **4 — Falas com CTA interativo** | Campo novo em `speeches` + seção nova em `buildPrompt`. Transparente a esta tela se adicionado ao schema. |
| **5 — competitor_refs ao vivo** | Requer busca async em `competitor_refs` durante geração. Impacta `handleGenerate` e `generateRandomPrompt` — ambos precisarão de `setSubmitting(true)` e await. |
| **6 — Coerência v2 no single-prompt (alvo principal)** | Ver gap analysis abaixo. |
| **7 — Infra** | Sem impacto direto nesta tela. |

### Meta 6 — Gap analysis: single-prompt vs `generateSlotPrompt`

O `generateSlotPrompt` (`promptEngine.js:328`) implementa 6 camadas que o path manual desta tela não usa:

| Camada | Parâmetro em `generateSlotPrompt` | Presente no path manual? | O que falta |
|--------|----------------------------------|--------------------------|-------------|
| Dedup de falas (7 dias) | `usedSpeechIds: Set` | Não | Carregar `generated_prompts` + construir o Set antes de gerar; exibir no dropdown (grisar falas usadas) em vez de bloquear. |
| Dedup de cenários (hoje) | `usedScenarioCount: {}` | Não | Idem, montar o count no `useEffect` que já carrega alertas. |
| Coerência de bucket de horário | `slotBucket` derivado de `selectedSlot` via `deriveSlotBucket` | Não | Calcular `slotBucket = deriveSlotBucket(selectedSlot)` e passar ao gerador; re-sortear cenário dentro do bucket correto. |
| Coerência de emoção por slot | `emotionCategories` vindo do slot | Não | `effectiveSlots[selectedSlot].categories` já está disponível no componente (`jsx:43`); só falta passar. |
| Formalidade de roupa por slot | `formality` | Não (slots no PB ainda não têm campo `formality`) | Requer: (a) adicionar campo `formality` na collection `posting_slots`; (b) passar ao gerador. |
| Teto de roupa diário | `usedOutfitCount` + `OUTFIT_DAILY_CAP` | Não | Carregar `generated_prompts` de hoje + montar o count. |

**Esforço estimado para unificar (Meta 6):**

- **Fase A — Dedup + bucket + emoção (S/M):** Tudo disponível no componente. Refatorar `handleGenerate` para chamar `generateSlotPrompt` passando os dados já carregados em vez de `buildPrompt` direto. Requer adaptar o call-site (o componente já tem `persona`, `scenarios`, `speeches`, `outfits`, `technicalSpecs` em memória). Custo estimado: ~2h desenvolvimento, 1h testes.

- **Fase B — Dedup de falas/cenários (S):** Carregar `generated_prompts` no `useEffect` dos alertas (já acontece em `checkAlerts`) e reusar o dado cacheado. Custo estimado: ~1h.

- **Fase C — Formalidade de roupa (M):** Requer schema change em `posting_slots` (campo `formality`). Custo estimado: ~3h (schema + seed + UI do Slot selector + testes).

- **Total:** Fase A+B juntas são a maior parte do valor, custo ~3h. Fase C é incremento posterior.

- **Blocker comportamental:** no path manual, o usuário *escolhe* a fala e o cenário explicitamente. A coerência v2 pode conflitar com a escolha manual (ex: usuário quer uma fala de `romance` num slot que preconiza `curiosidade`). Decisão de produto necessária: aplicar como **aviso** (alert amarelo, já existe infraestrutura) ou como **filtro** que limita o dropdown. Recomendação v3: aviso, não bloqueio.

## Perguntas para o Alex

1. **Coerência no manual como aviso ou filtro?** Quando o usuário escolhe uma fala fora da emoção recomendada para o slot, quer ver um alerta (pode ignorar) ou quer que o dropdown só mostre as falas adequadas?

2. **"Mark as Used" sem salvar antes** é intencional? Hoje salva direto com `status=used` sem passar por `generated` — se o usuário clicar acidentalmente, não há desfazer.

3. **`generateRandomPrompt` deve usar slots do PB** para derivar intensidades/emoções, ou a lógica por hora do relógio (atual) está correta para o caso de uso ad-hoc desta tela?

4. **Formalidade de roupa por slot** — os slots de postagem têm um dress code implícito (ex: 08:00 = mais casual, 20:00 = mais sofisticado)? Se sim, vale adicionar campo `formality` na collection `posting_slots` para a v3.

5. **Caption aleatória** (`generateCaption`) no path manual não é conexa à fala escolhida (sorteia do template da categoria, sem IA). Isso é aceitável para o single-prompt, ou a v3 deve gerar a legenda via IA também no path manual?
