# Slots — Dossiê

## O que faz (linguagem de usuário)

- Exibe os **posting slots** cadastrados — cada slot representa um horário de publicação diário (ex.: 08:00, 11:30) com suas dimensões de conteúdo: emoções esperadas, faixa de intensidade e grau de formalidade da roupa.
- Permite **criar** novos slots via modal com validação em linha (formato HH:MM, intensidades 1–5, unicidade de horário).
- Permite **editar** qualquer slot existente, incluindo slots inativos (botão de edição sempre visível).
- Permite **desativar** um slot ativo (soft-delete: grava `status = inactive`); não há exclusão permanente nem reativação pela UI.
- Mostra ativos e inativos na mesma grade, com badge colorido diferenciando os dois estados.

## Como faz (fluxo de dados)

- **Leitura**: `useCollection('posting_slots')` (`src/lib/useCollection.js:42`) → `pb.collection('posting_slots').getFullList()` — carrega todos os registros sem filtro server-side; separação ativo/inativo é feita no cliente (`Slots.jsx:91–92`).
- **Escrita**: `addItem` / `updateItem` em `src/lib/storage.js:72–85` — `posting_slots` **não** está no conjunto `OWNED`, portanto não recebe `owner` automático, o que é correto (slots são dados globais da operação).
- **Desativação** (`Slots.jsx:83`): chama `updateItem('posting_slots', id, { status: 'inactive' })` — sem `deleteItem`.
- **Validação client-side** (`Slots.jsx:33–45`): regex HH:MM, inteiros 1–5, unicidade de horário.
- **Consumidores**: `BulkGenerator.jsx:55–70` lê `posting_slots`, filtra ativos, mapeia para `{ slot, label, intensities, categories, formality, slotBucket }` e passa para `generateSlotPrompt` (`promptEngine.js:328`). `PromptGenerator.jsx:32–44` faz mapeamento similar mas **sem** `formality` nem `slotBucket` (ver "Incompleto").

## Incompleto ou problemático

| # | Evidência | Descrição | Severidade |
|---|-----------|-----------|-----------|
| 1 | `Slots.jsx:21–27` | **EmptyState bloqueia o botão "Novo Slot"**: se não há nenhum slot cadastrado, renderiza `<EmptyState>` e retorna cedo — o botão "Novo Slot" nunca aparece. O usuário fica preso sem forma de criar o primeiro slot. | **Alta** |
| 2 | `Slots.jsx:80–88` | **Sem reativação pela UI**: o ícone de lixeira desaparece para slots inativos (`Slots.jsx:145–149`), mas não há botão para reativar. Slots inativos ficam visíveis na grade mas são imutáveis em termos de status pela interface. | **Média** |
| 3 | `PromptGenerator.jsx:43` vs `BulkGenerator.jsx:66` | **Divergência de mapeamento de slot**: `BulkGenerator` passa `formality` e `slotBucket` para `generateSlotPrompt`; `PromptGenerator` mapeia apenas `{ slot, label, intensities, categories }` — omite `formality` e `slotBucket`. O filtro de formalidade de roupa (COH-04) e a coerência de bucket de horário (TIME-02) **não funcionam** no fluxo manual. | **Alta** |
| 4 | `Slots.jsx` (modal inteiro) | **Campo `time_bucket` ausente no formulário**: `promptEngine.js:284–299` aceita `timeBucketOverride` para sobrepor o bucket derivado do horário. A collection `posting_slots` pode ter esse campo, mas o modal de Slots nunca o exibe nem permite editá-lo. `BulkGenerator.jsx:66` passa `s.time_bucket` mas ele nunca é preenchido pela UI. | **Baixa** |
| 5 | `Slots.jsx:109–111` | **`inlineError` fica no DOM após fechar o modal com "Cancelar"**: o handler de cancelamento no botão `Cancelar` do rodapé do modal (`Slots.jsx:228`) limpa `inlineError`, mas o `X` do topo (`Slots.jsx:161`) chama apenas `setShowModal(false)` sem limpar o erro. Na próxima abertura do modal, o erro anterior pode reaparecer brevemente antes de ser resetado. | **Baixa** |
| 6 | `Slots.jsx:91–92` + `useCollection` | **Sem sort server-side**: slots chegam em ordem de criação do PB. A ordenação por horário só existe no `BulkGenerator` (`BulkGenerator.jsx:69–70`). A tela Slots exibe os cards em ordem arbitrária, dificultando leitura da sequência do dia. | **Baixa** |
| 7 | `Slots.jsx:38` | **Validação de intensidade não rejeita 5**: a label diz "1-5" mas `promptEngine.js:415` faz `clamp ao range válido [1,4]` no `WR-01`. A UI aceita `5` sem aviso; se salvo, o motor expande para `[4,5,6]` e clampeia — o valor `5` nunca faz match direto na ladder de intensidades. | **Média** |

## Sugestões de melhoria (priorizadas)

1. **[S] Corrigir EmptyState bloqueador** — mover o botão "Novo Slot" para dentro do próprio `<EmptyState>` ou renderizar o cabeçalho (com o botão) antes do guard de lista vazia. Uma linha de mudança.

2. **[S] Fechar modal limpa erro** — adicionar `setInlineError('')` no handler do `X` (`Slots.jsx:161`) para paridade com o botão "Cancelar".

3. **[S] Validar intensidade máxima como 4** — mudar o label e a validação de `1-5` para `1-4` para refletir o clamp real do engine (`promptEngine.js:415`).

4. **[M] Adicionar botão "Reativar"** — para slots com `status !== 'active'`, exibir um botão de reativação no card que chama `updateItem('posting_slots', id, { status: 'active' })`.

5. **[M] Ordenar cards por horário** — passar `sort: 'horario'` para `useCollection` ou ordenar no cliente com a mesma lógica de `slotMinutes` já existente no BulkGenerator.

6. **[M] Corrigir mapeamento no PromptGenerator** — adicionar `formality` e `slotBucket: deriveSlotBucket(s.horario, s.time_bucket)` ao map de `PromptGenerator.jsx:43` para que a geração manual use os mesmos filtros que o BulkGenerator.

7. **[L] Expor campo `time_bucket` no modal** — adicionar select com os 4 valores de `BUCKET_ORDER` ('manhã', 'tarde', 'fim-de-tarde', 'noite') como override opcional do bucket derivado.

## Ganchos com a v3

- **Meta 1 — "copiar próximos 5 prompts"**: a ordem dos 5 prompts da Production Queue vem de `post_slot` (HH:MM), que por sua vez depende dos slots ativos ordenados por horário. A divergência de ordenação (slots exibidos fora de ordem na tela) não afeta a geração, mas confunde o operador ao configurar. Corrigir a ordenação na tela (sugestão 5) alinha expectativa com comportamento.

- **Meta 2 — falas não repetem (tracking de uso)**: o engine já usa `usedSpeechIds` como `Set`; a tela Slots não muda. Porém, o campo `emotion_categories` do slot é o vetor que governa quais falas entram na ladder de dedup (COH-03). Slots com `emotion_categories` vazio desativam o filtro de emoção silenciosamente — seria útil alertar o operador no card quando esse campo está vazio.

- **Meta 3 — variação de cenas**: a coerência de bucket de horário (TIME-02) depende de `slotBucket` corretamente derivado. A divergência entre BulkGenerator e PromptGenerator (problema #3) afeta diretamente essa meta no fluxo manual. Corrigir o mapeamento no PromptGenerator é pré-requisito.

- **Meta 4 — falas com CTA interativo**: as falas são selecionadas pelo engine via `emotion_categories` do slot. Nenhuma mudança na tela Slots é necessária para essa meta; ela é resolvida no catálogo de `speeches`.

- **Meta 6 — coerência v2 no PromptGenerator**: o campo `formality` do slot é ignorado no PromptGenerator (problema #3). Resolver a divergência de mapeamento é o único bloqueio da coerência v2 nesse fluxo.

## Perguntas para o Alex (máx 5)

1. **Reativação de slots**: deseja reativar slots inativos pela UI, ou a intenção é que inativos sejam permanentes (exceto via admin PocketBase)?

2. **`time_bucket` override**: o campo `time_bucket` na collection `posting_slots` já existe no schema do PB? Ou é um campo planejado ainda não criado — e portanto o fallback de derivação pelo horário é suficiente para todos os slots atuais?

3. **Intensidade máxima 5**: os 5 slots padrão (`SLOT_DEFAULTS`) usam intensidades `[1,2]`, `[2]`, `[2,3]`, `[2,3]`, `[3,4]`. Existe intenção de usar intensidade 5, ou o range real é 1–4 e a label do modal deve ser corrigida?

4. **Slots globais vs. por página**: hoje `posting_slots` não tem `owner` nem relação com `pages` — os mesmos slots são usados para todas as páginas. Isso é intencional para v3, ou há plano de ter slots por página (ex.: página A publica 3x/dia, página B publica 5x/dia)?

5. **Ordem de exibição dos cards**: a grade atualmente mostra slots na ordem de criação no PB. Vale ordenar por horário na própria tela, ou a ordem de criação é intencional (ex.: slots mais recentes no topo para facilitar edição)?
