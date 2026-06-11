# GeneratedPrompts — Dossiê

## O que faz (linguagem de usuário)

- Exibe o histórico completo de prompts Veo3 gerados, ordenados do mais recente para o mais antigo.
- Permite filtrar por status (draft / generated / approved / used / rejected) e por página do Instagram.
- Para cada prompt: copiar para área de transferência, baixar como `.md`, marcar como "usado" com um clique, ou deletar.
- Abre um modal de visualização completa com o texto formatado em mono e um selector de status inline.
- Exporta todos os prompts filtrados em um único arquivo `.md` concatenado.

## Como faz (fluxo de dados)

- **Carregamento** — três chamadas `useCollection` na montagem: `generated_prompts` (primária, guarda loading/error), `pages` e `personas` (auxiliares, falhas silenciosas). `useCollection` usa `pb.collection(name).getFullList(...)` sem filtro nem paginação (`useCollection.js:54-55`).
- **Filtragem e ordenação** — feitas 100 % no cliente: `Array.filter` + `Array.sort` sobre o array completo já em memória (`GeneratedPrompts.jsx:52-58`). A ordenação parseia `created` ou `created_at` a cada comparação, sem memoização.
- **Mutações** (status, delete) — delegam para `updateItem`/`deleteItem` de `storage.js`, que passam `{ requestKey: null }` para desligar o auto-cancel do SDK (`storage.js:84,89`), seguidos de `refetch()` (reload completo da lista).
- **Exportação** — `exportUtils.js`: `copyToClipboard` (linha 2) é fire-and-forget sem `.catch`; `exportAllAsMarkdown` (linha 29) concatena apenas `final_prompt`, descartando metadados.
- **Data** — `formatDatePb` normaliza o formato PB `"2026-05-27 00:00:00.000Z"` → ISO T antes de `new Date()` (`GeneratedPrompts.jsx:21-28`).

## Incompleto ou problemático

### Alta severidade

1. **`getFullList` sem paginação em collection sem limite** (`useCollection.js:55`, `GeneratedPrompts.jsx:32`): toda vez que a tela monta ou `refetch()` é chamado, o PB retorna **todos** os registros de `generated_prompts`. Com milhares de registros e crescimento contínuo, isso vai:
   - saturar a memória do browser (objetos JS + DOM de cada card);
   - aumentar o tempo de carregamento progressivamente;
   - desperdiçar largura de banda e CPU do servidor.
   O aviso de DEV (`useCollection.js:58-61`) só aparece quando `> 1 000` registros e apenas em dev — produção não tem fallback.

2. **`refetch()` total após cada mutação** (`GeneratedPrompts.jsx:65,74,78`): marcar um prompt como "usado" relê **toda** a collection do PB. Com lista grande, o UX degrada (flash de loading + latência visível) e cada ação simples vira uma query cara.

### Média severidade

3. **`copyToClipboard` sem feedback de falha** (`exportUtils.js:2`): `navigator.clipboard.writeText` retorna uma Promise que é descartada. Em contextos sem permissão (HTTP, extensão, iOS Safari) o copy silenciosamente falha — o usuário vê o `CheckCircle` verde mas o clipboard está vazio.

4. **Ordenação não-memoizada** (`GeneratedPrompts.jsx:58`): o `.sort` recria o array e parseia datas em cada render (filtros, hover, qualquer setState). Para listas grandes é perda de performance desnecessária; um `useMemo` resolveria.

5. **`inlineError` nunca é limpo pelo usuário** (`GeneratedPrompts.jsx:40,66,78`): não há botão de dismiss na mensagem de erro inline. Uma vez exibida, permanece até a próxima ação. Se a ação falha novamente a mensagem fica estagnada.

6. **Modal não reflete `refetch`** (`GeneratedPrompts.jsx:36, 182`): ao mudar status via select no modal, `viewPrompt` é atualizado com spread (`setViewPrompt({...viewPrompt, status: ...})`), mas após o `refetch()` disparado em `updateStatus` o state do modal não é sincronizado com o objeto recém-carregado do PB. Se o save falhar, o modal mostra status errado.

7. **`exportAllAsMarkdown` perde metadados** (`exportUtils.js:29-32`): exporta apenas `final_prompt` sem data, status, página ou persona. Para auditar uso ou debugar o histórico, o arquivo exportado é pouco útil.

### Baixa severidade

8. **Truncagem fixa de 150 chars + `...` redundante** (`GeneratedPrompts.jsx:141`): `substring(0,150)` + `"..."` literais no template, redundante com `line-clamp-2` do CSS. Se o texto tiver menos de 150 chars, os `...` aparecem mesmo assim.

9. **`confirm()` nativo para delete** (`GeneratedPrompts.jsx:73`): browser-native, bloqueante, sem styling consistente com o design system. UX inconsistente com o resto do app.

10. **Título em inglês** (`GeneratedPrompts.jsx:97`): `<h1>Generated Prompts</h1>` enquanto o resto da UI é em pt-BR.

## Sugestões de melhoria (priorizadas)

| # | Sugestão | Esforço |
|---|----------|---------|
| 1 | **Paginar `generated_prompts`**: migrar `useCollection` para `getList(page, 20, { filter, sort })` com server-side filter/sort. Passa filtros como parâmetros PB em vez de filtrar no cliente. Resolve riscos 1, 2 e 4 de uma vez. | L |
| 2 | **Atualização otimista local**: após mutação bem-sucedida, atualizar o item no array em memória (setState direto) sem chamar `refetch()`. Só faz refetch se a mutação falhar. | S |
| 3 | **`copyToClipboard` com tratamento de erro**: `await navigator.clipboard.writeText(text)` com `.catch(() => setInlineError('Não foi possível copiar.'))`. | S |
| 4 | **Memoizar lista filtrada/ordenada**: envolver o bloco de `filter + sort` em `useMemo([prompts, filterStatus, filterPage])`. | S |
| 5 | **Fechar/dimissão do `inlineError`**: adicionar botão `×` ou auto-clear após 5 s. | S |
| 6 | **Exportação com metadados**: incluir data, status, page e persona no `.md` exportado (cabeçalho YAML frontmatter por exemplo). | S |
| 7 | **Substituir `confirm()` por modal de confirmação** alinhado ao design system. | M |
| 8 | **Sincronizar `viewPrompt` com dados do refetch**: ao concluir `refetch`, localizar o registro atualizado e chamar `setViewPrompt` se o modal estiver aberto. | S |

## Ganchos com a v3

- **Meta 1 — "copiar próximos 5 prompts" (Production Queue):** o campo `status` de `generated_prompts` é a fonte de verdade para o estado "copiado". A tela já expõe mutação de status (`updateStatus`). A Queue precisará marcar `status = 'used'` (ou um novo status `'copied'`) em lote — o endpoint já existe em `storage.updateItem`, mas a paginação precisa estar resolvida antes (meta 1 fica cara se `refetch()` relê tudo a cada cópia).

- **Meta 2 — falas não repetem (tracking de uso):** `generated_prompts` com `status = 'used'` + campo `speech_id` (se existir) seria a fonte para o mecanismo de deduplicação. Esta tela precisaria exibir/filtrar por `speech_id` para que Alex possa auditar quais falas já foram veiculadas. Hoje `speech_id` não aparece na UI nem nos filtros.

- **Meta 5 — competitor_refs ao vivo:** o prompt gerado pode referenciar `competitor_refs`. O modal de visualização (linha 162-192) seria o local natural para exibir o `competitor_ref` associado ao prompt. Hoje nenhum campo de `competitor_ref_id` é renderizado.

- **Meta 6 — coerência v2 no PromptGenerator:** o histórico é a fonte de dados para checar coerência entre prompts da mesma campanha/página. Uma view agregada por `page_id + persona_id` nesta tela (ou uma query auxiliar) alimentaria a validação de coerência sem nova collection.

- **Meta 3/4 (variação de cenas, CTA interativo):** impactam o schema de `generated_prompts` (novos campos `scene_variation`, `cta_type`). Esta tela precisará exibir e filtrar por esses campos quando existirem.

## Perguntas para o Alex

1. **Existe campo `speech_id` (ou equivalente) em `generated_prompts` no PB?** A meta 2 (falas não repetem) depende de rastrear qual fala foi usada em qual prompt — sem esse campo a deduplicação não é possível nesta tela.

2. **O status "copiado" da meta 1 será um valor novo no enum `status` ou um campo booleano separado (`copied_at`)?** Isso determina se o filtro de status atual já serve ou precisa ser estendido.

3. **Qual é o volume atual de `generated_prompts` em produção?** O aviso de DEV do `useCollection` dispara acima de 1 000 registros — se já passou disso, a paginação é urgente.

4. **O campo `post_slot` em `generated_prompts` (linha 139) tem valores definidos? Existe alguma tela que filtre ou agrupe por slot?** Ele aparece na UI mas não há filtro por slot nem documentação de valores válidos no código.

5. **A exportação `.md` é usada ativamente para algum fluxo externo (ex.: alimentar o Flow agent)?** Se sim, o formato atual (só `final_prompt` sem metadados) precisa ser repensado antes da v3.
