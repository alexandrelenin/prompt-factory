# Speeches — Dossiê

## O que faz (linguagem de usuário)

- Exibe o catálogo completo de falas em espanhol (emotion_category + intensity_level) com paginação de 15 itens, filtro por categoria e intensidade.
- Permite criar, editar e excluir falas manualmente via modal.
- Gera novas falas em lotes via IA (endpoint Express `POST /api/generate-speeches`, OpenAI Structured Outputs) — com opção de "Modo Pega" para frases de abordagem em forma de pergunta.
- Importa transcrições/descrições de concorrentes diretamente para a collection `competitor_refs` com dedup por hash SHA-256, sem tocar nas `speeches`.
- Mostra o total de falas no cabeçalho (`speeches.length falas cadastradas`).

## Como faz (fluxo de dados)

**Leitura do catálogo:**
- `useCollection('speeches')` (`Speeches.jsx:21`) chama `pb.collection('speeches').getFullList()` via `useCollection.js`. Com ~2000 registros, o hook emite `console.warn` em dev mas não pagina — traz tudo para memória (`useCollection.js:58`).
- Filtragem e paginação são client-side puro (`Speeches.jsx:102-109`).

**CRUD manual:**
- `addItem` / `updateItem` / `deleteItem` de `storage.js` com `requestKey: null` para evitar auto-cancel do SDK (`storage.js:74,84,89`).
- `speeches` não está em `OWNED` (`storage.js:47`) — sem injeção de `owner`, catálogo compartilhado intencional.

**Geração IA:**
- Frontend envia `{ quantity, category, existingSpeeches (últimos 100 textos), pegaMode }` para `${API_URL}/api/generate-speeches` (`Speeches.jsx:60-70`).
- Server (`api/server.js:192-225`) usa `generateBatch` em loop de 15-por-call com Structured Outputs (`response_format: json_schema`) e normaliza `emotion_category` via `normalizeEmotion` (`server.js:50-59`).
- Prompts de sistema incluem o `competitor-style-guide.json` compilado em `guideSection` (`server.js:72-77`).
- Falas IA são salvas via `Promise.all(aiSpeeches.map(s => addItem('speeches', s)))` (`Speeches.jsx:88`).

**Importação de concorrente:**
- `ImportCompetitorModal` escreve diretamente em `competitor_refs` via `pb` (sem `storage.js`), loop sequencial com getFirstListItem+create, dedup local+server por `text_hash` (`ImportCompetitorModal.jsx:46-66`).
- Não cria `speeches` — importa referências brutas (transcrições/descrições de concorrente).

**Consumo pelo engine:**
- `generateSlotPrompt` (`promptEngine.js:328`) recebe o array de `speeches` já carregado e filtra por `archetype`, `language`, `emotion_category`, `intensity_level` e `usedSpeechIds` em camadas de fallback (`promptEngine.js:356-445`).
- A janela de dedup atual é **7 dias por página** (`generateRandomPrompt`, `promptEngine.js:538-543`) — não há campo `used` na collection.

## Incompleto ou problemático

**[ALTA] `getFullList` com ~2000 falas — sem paginação server-side** (`Speeches.jsx:21`, `useCollection.js:58`)
- O hook traz todas as falas para o browser a cada mount/refetch. Com 2000 registros já gera o warn; em 5000+ pode gerar latência perceptível e uso de RAM. O warn existe mas nenhum plano de migração está codificado.

**[ALTA] `speech_code` gerado com offset frágil** (`Speeches.jsx:74-76`)
- `const nextCode = speeches.length + 1` — se houver deleções, o código colide. Nenhuma constraint de unicidade é aplicada no frontend (o PB pode ter, mas o form não valida antes de salvar).

**[ALTA] Ausência de campo `used` / `used_at` na collection `speeches`**
- O engine rastreia falas usadas por parâmetro em memória (`usedSpeechIds: Set`) e por consulta a `generated_prompts` nos últimos 7 dias (`promptEngine.js:538-543`). Não há marcador persistente na fala — a meta v3 de "marcar como usada" não tem suporte de schema ainda.

**[MÉDIA] `pegaMode` não é uma categoria oficial no `CATEGORIES` do frontend** (`Speeches.jsx:11`)
- O server retorna `emotion_category: 'pega'` em modo pega (`server.js:46`). O array `CATEGORIES` da tela tem apenas os 7 canônicos — filtrar por "pega" na tela não é possível. Falas pega ficam invisíveis nos filtros, aparecem apenas na tabela.

**[MÉDIA] `Promise.all` na inserção IA pode acionar rate-limiter do PB** (`Speeches.jsx:88`)
- O TODO está comentado no código (`Speeches.jsx:86`), mas não implementado. Em lotes de 50 falas, 50 criações paralelas pode disparar o rate limiter do PocketBase v0.38.

**[MÉDIA] Após geração IA bem-sucedida, o modal não fecha automaticamente** (`Speeches.jsx:403-412`)
- O resultado fica na tela com o botão "Fechar". O usuário precisa fechar manualmente. Não é bug crítico, mas gera fricção.

**[MÉDIA] `ImportCompetitorModal` não tem feedback de progresso para lotes grandes** (`ImportCompetitorModal.jsx:47-66`)
- Loop sequencial sem indicador de quantos já foram processados. Para 100+ linhas, o spinner fica girando sem nenhuma informação de progresso.

**[BAIXA] `inlineError` nunca é limpo automaticamente** (`Speeches.jsx:35`, `Speeches.jsx:122`, `Speeches.jsx:138`)
- Erros de CRUD ficam visíveis indefinidamente até o próximo erro ou reload. Sem timeout nem botão de dismiss.

**[BAIXA] `EmptyState` exibido antes de atingir a condição correta** (`Speeches.jsx:46-52`)
- `if (speeches.length === 0)` é verificado antes de filtros. Se houver falas mas o filtro ativo retornar zero resultados, o usuário verá a tabela vazia sem mensagem adequada — a mensagem "Nenhuma fala ainda" não aparece (o `EmptyState` só cobre o caso de zero falas no banco), mas a tabela fica vazia em silêncio.

**[BAIXA] Custo estimado hardcoded com preços antigos** (`Speeches.jsx:399`, `server.js:218`)
- `~$0.0001 por fala` no frontend e o cálculo no server usa `prompt_tokens * 0.15 + completion_tokens * 0.6` (preços em $/M de tokens, que podem mudar). Não é bloqueante, mas pode confundir.

## Sugestões de melhoria (priorizadas)

1. **[S] Adicionar "pega" ao array `CATEGORIES`** (`Speeches.jsx:11`) — a categoria já existe no server e no banco, basta expô-la no filtro. Uma linha de código.

2. **[S] Limpar `inlineError` após 5s** — `setTimeout(() => setInlineError(''), 5000)` nas funções `save`, `handleDelete`, `generateAiSpeeches`.

3. **[S] Mostrar mensagem "Nenhuma fala encontrada para este filtro"** quando `filtered.length === 0` mas `speeches.length > 0`.

4. **[M] Adicionar campos `used_at` e `used_count` à collection `speeches` no PocketBase** — prerequisito para a meta v3 de não repetir falas. Sem migração de schema, o frontend não consegue implementar a lógica de marcação persistente.

5. **[M] Chunk de 10 no `Promise.all` da geração IA** — implementar o TODO já documentado (`Speeches.jsx:86`). Trocar `Promise.all` por loop `for...of await` em grupos de 10.

6. **[M] Indicador de progresso no `ImportCompetitorModal`** — exibir `X de Y processadas` durante o loop sequencial.

7. **[L] Migrar leitura do catálogo para paginação server-side** — `useCollection` com `getList(page, perPage)` + filtros enviados ao PB em vez de client-side. Prerequisito quando o catálogo ultrapassar ~5000 falas.

8. **[L] Campo `speech_code` gerado server-side ou via sequence PB** — eliminar o `speeches.length + 1` frágil. Alternativa simples: deixar o campo opcional e gerar no JSVM hook.

## Ganchos com a v3

**Meta 2 — Falas não repetem (central para esta tela):**

O engine já tem a lógica de `usedSpeechIds` (Set em memória, descartado após geração do lote), e a janela de 7 dias em `generateRandomPrompt`. O que falta para a v3:

- **Schema**: adicionar campo `used_at` (datetime, nullable) e `used_count` (number, default 0) à collection `speeches` no PB. Sem isso, qualquer marcação é volátil.
- **Marcar ao consumir**: em `generateSlotPrompt` / `generateRandomPrompt`, após selecionar a fala, chamar `updateItem('speeches', speech.id, { used_at: new Date().toISOString(), used_count: speech.used_count + 1 })`. O caller (BulkGenerator, ProductionQueue) já recebe o objeto `speech` do engine.
- **Aviso de pool insuficiente**: antes de sortear, calcular quantas falas "disponíveis" (nunca usadas ou usadas há mais de N dias) existem para a combinação categoria+intensidade da página. Se < threshold (ex: 10), exibir banner de aviso com botão "Gerar mais falas com IA" direto nesta tela.
- **Priorizar falas IA recém-geradas**: as falas geradas na sessão atual têm `speech_code` prefixado com `AI` (`Speeches.jsx:76`). A priorização poderia se basear em `used_count === 0` ordenando o pool (os mais recentes — IDs maiores — primeiro quando `used_count = 0`). Alternativamente, adicionar campo `source: 'ai' | 'manual' | 'import'` e priorizar `source='ai' AND used_count=0`.

**Meta 4 — Falas com CTA interativo (diversificar além de "te atreves a…"):**

Análise do `SYSTEM_PROMPT` e `captionTemplates`:
- O `SYSTEM_PROMPT` do server instrui "Incluye variedad: preguntas, afirmaciones, provocaciones, confesiones, retos" (`server.js:89`) mas **não cita explicitamente** estruturas de "deixe nos comentários", "escreve qual é", ou perguntas diretas ao espectador como objetivo de geração da *fala* (a legenda já tem CTAs, mas a fala em si tende a ser declarativa ou uma pergunta de abordagem).
- O `GOALS` (`Speeches.jsx:12`) inclui `'comentário'` como engagement_goal, mas o server não usa o `engagement_goal` como instrução de estilo da fala gerada — apenas retorna o campo.
- O `competitor-style-guide.json` tem `cta_types` como "pedir um 'ola'", "perguntar localização", "convidar para interação futura" — padrões de CTA *na legenda*, não na fala em si.
- **Ação concreta para v3**: adicionar no `SYSTEM_PROMPT` um bloco explícito de estilos de CTA para a fala (ex: "pergunta que convida a comentar", "frase que termina com 'escreve aqui'/'dime en comentarios'") e criar uma categoria ou sub-tipo `cta_direto` para falas onde o call-to-action está embutido no próprio texto falado — não só na legenda. O filtro por `engagement_goal='comentário'` já existe na tela mas não tem lógica de geração dedicada.

**Meta 1 — Copiar próximos 5 prompts (Production Queue):**
Não toca diretamente esta tela, mas depende do pool de falas disponíveis (meta 2 acima).

**Meta 3 — Variação de cenas:**
Não toca esta tela.

**Meta 5 — competitor_refs ao vivo na geração:**
`ImportCompetitorModal` alimenta `competitor_refs`. O server já lê o `competitor-style-guide.json` estático. Para usar os refs ao vivo, o endpoint precisaria consultar a collection `competitor_refs` via PB API — seria uma mudança no server, não nesta tela.

**Meta 6 — Coerência v2:**
Não toca esta tela.

## Perguntas para o Alex

1. **Pool insuficiente — qual o threshold de alerta?** Quantas falas disponíveis (nunca usadas ou fora da janela) para uma combinação categoria+intensidade devem existir antes de a tela avisar? (Ex: "menos de 10 falas disponíveis para este slot")

2. **Janela de "não reutilizar"** — o engine atual usa 7 dias. Para a v3, a fala deve ser marcada como "usada para sempre" (só volta se o pool zerar) ou apenas por N dias? E o N é o mesmo para todas as páginas?

3. **"Falas IA recém-geradas" como prioritárias** — a prioridade deve ser global (qualquer fala com `used_count=0` gerada por IA) ou apenas as geradas *nesta sessão* de geração? A distinção importa porque o banco já tem falas AI antigas com `speech_code: 'AI…'`.

4. **Categoria "pega"** — deve aparecer nos filtros da tela junto com as 7 categorias canônicas, ou continuar isolada (modal Pega separado)? Hoje ela é invisível nos filtros.

5. **`competitor_refs` vs `speeches`** — o modal "Importar Concorrente" salva em `competitor_refs`, não em `speeches`. Há intenção de ter um fluxo de "aprovar/adaptar" um ref para virar fala, ou os dois catálogos são permanentemente separados?
