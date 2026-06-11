# Pages — Dossiê

## O que faz (linguagem de usuário)

- Exibe todas as páginas de Instagram cadastradas como cards numa grid responsiva (1–3 colunas).
- Permite criar uma nova página informando nome, nicho, audiência-alvo, idioma, persona vinculada, meta diária de vídeos e status.
- Permite editar qualquer campo de uma página existente via modal reutilizado (mesmo componente de criação, pré-preenchido).
- Permite deletar uma página com confirmação via `window.confirm`.
- Mostra o nome da persona vinculada (lookup local na lista de personas já carregada).
- Exibe estados de loading, erro e lista vazia enquanto os dados carregam.

## Como faz (fluxo de dados)

- **Collections PB:** `pages` (CRUD completo) + `personas` (read-only, para popular o `<select>` de persona e resolver o nome no card).
- **Leitura:** `useCollection('pages')` e `useCollection('personas')` — `src/lib/useCollection.js` — chamam `pb.collection(name).getFullList()` com requestKey único, cancelamento no unmount e guard `cancelled` contra race conditions.
- **Escrita:** `addItem` / `updateItem` / `deleteItem` em `src/lib/storage.js` — injetam `owner = pb.authStore.record.id` automaticamente (coleção `pages` está no set `OWNED`, linha 48), passam `{ requestKey: null }` para evitar auto-cancelamento paralelo.
- **Erros de escrita:** capturados no `try/catch` de `save()` e `handleDelete()` (linhas 40–42, 57–59); mapeados por `mapPbError` em `src/lib/pbError.js`; exibidos em `inlineError` acima do grid.
- **Erros de leitura (pages):** renderizam `<ErrorState>` com botão "Tentar novamente" (linha 22); erros de `personas` são silenciados (sem estado de erro próprio).
- **Reload:** via `refetch()` (incrementa `reloadTick`) após cada mutação bem-sucedida.

## Incompleto ou problemático

| # | Evidência | Descrição | Severidade |
|---|-----------|-----------|------------|
| 1 | `Pages.jsx:34` — `updateItem('pages', editing.id, form)` | **Patch envia o objeto `page` inteiro** (incluindo `id`, `created`, `updated`, `collectionId` etc. que vêm do PocketBase). Esses campos de sistema são ignorados pelo PB na atualização, mas geram payload desnecessário e podem causar conflito se algum campo readonly vier a ser tratado como erro em versões futuras do PB. O correto seria enviar só os campos editáveis do form. | Média |
| 2 | `Pages.jsx:51–59` — `handleDelete` | **Deletar página não verifica dependências** (prompts gerados, technical_specs, entradas na Production Queue que referenciam `page_id`). A API do PB pode deixar órfãos silenciosos se as regras de cascade não estiverem configuradas. Sem aviso ao usuário sobre o impacto. | Alta |
| 3 | `Pages.jsx:57–59` — catch de `handleDelete` | **Mensagem de erro de delete é hardcoded** (`'Não foi possível deletar. Tente novamente.'`) sem passar por `mapPbError`, quebrando o contrato do copywriting centralizado definido em `pbError.js`. | Baixa |
| 4 | `Pages.jsx:13–14` — duas chamadas `useCollection` independentes | **`personas` não tem tratamento de erro** na tela. Se a coleção falhar, o `<select>` fica vazio silenciosamente e o campo "Persona" nos cards mostra `—` sem feedback. O usuário pode não perceber que há um problema. | Baixa |
| 5 | `Pages.jsx:23–29` — `EmptyState` renderizado incondicionalmente quando `pages.length === 0` | **Não há botão de ação no EmptyState** — o componente apenas instrui o usuário a usar o botão acima, mas esse botão está no header que **não é renderizado** quando `pages.length === 0` (o `return` do EmptyState é antecipado, antes do JSX que inclui o botão "Nova Página"). O usuário fica sem ação direta. | Alta |
| 6 | `Pages.jsx:111` — fechar modal pelo `X` | **`setEditing(null)` e `setForm(emptyForm)` não são chamados** ao fechar pelo `X`, apenas `setShowModal(false)`. Se reabrir o modal de "Nova Página" em sequência após editar, o estado `editing` e `form` ainda terão os dados do registro anterior até a abertura ser disparada pelo botão "Nova Página" (que reseta ambos na linha 69). Na prática não causa bug visível nesse fluxo, mas é um vazamento de estado que pode causar problema em refatorações. | Baixa |
| 7 | `Pages.jsx:137` — `parseInt(e.target.value) \|\| 5` | **Meta diária nunca aceita 0** — `parseInt('0') \|\| 5` retorna `5`. Não é o caso de uso pretendido (uma página inativa ainda poderia ter meta 0), mas improvável de ser problema real dado o contexto. | Baixa |
| 8 | Toda a tela | **Sem loading state durante saves/deletes** — o botão "Salvar" não desabilita nem exibe spinner enquanto a promise está em voo. Duplo-clique pode disparar duas criações. | Média |

## Sugestões de melhoria (priorizadas)

1. **[ALTA / S] Corrigir EmptyState sem ação:** extrair o header (título + botão "Nova Página") para fora do bloco condicional, ou adicionar um botão CTA direto no `EmptyState`. Uma linha de refatoração.

2. **[ALTA / M] Aviso de dependências antes de deletar:** antes de deletar, verificar via `getCollection('generated_prompts', { filter: \`page_id='${id}'\` })` (ou similar) e informar quantos prompts serão órfãos. Alternativa: implementar cascade no schema PB.

3. **[MÉDIA / S] Desabilitar botão Salvar durante envio:** adicionar estado `saving` local; `disabled={saving}` no botão e feedback visual (spinner ou texto "Salvando…").

4. **[MÉDIA / S] Enviar apenas campos do formulário no patch:** em vez de `updateItem('pages', editing.id, form)`, enviar um objeto com apenas as chaves do `emptyForm` extraídas de `form`.

5. **[BAIXA / S] Unificar mensagem de erro de delete:** trocar a string hardcoded por `setInlineError(mapPbError(err).message)`.

6. **[BAIXA / S] Limpar estado ao fechar modal pelo X:** adicionar `setEditing(null); setForm(emptyForm)` no handler do botão X (linha 111).

## Ganchos com a v3

- **Meta v1 — "copiar próximos 5 prompts" na Production Queue filtrado por página+data:** a tela Pages é a origem do `page_id` que indexa essa query. Para que o botão funcione, cada página precisa de um identificador estável e legível (atualmente usa o `id` UUID do PB). Considerar adicionar um campo `slug` ou usar `page_name` como filtro display.

- **Meta v2 — tracking de uso de falas (falas não repetem):** não toca diretamente Pages, mas a granularidade do tracking provavelmente será `per-page` (cada página tem seu histórico de falas independente). O campo `page_id` já existe na estrutura.

- **Meta v3 — variação de cenas / personagens situacionais:** Pages vincula uma `persona_id` default. A v3 pode precisar de múltiplas personas por página (persona principal + variações), o que exigiria um campo `persona_ids` (relation array) ou uma tabela de vínculo — mudança de schema, não só de UI.

- **Meta v6 — coerência v2 no PromptGenerator:** o PromptGenerator já consulta `page_id` para carregar contexto. Qualquer campo novo em Pages (ex.: tom de voz, hashtags fixas, CTA padrão) alimenta diretamente esse contexto de coerência.

- **Meta v5 — competitor_refs ao vivo:** indireto; competitor_refs são vinculados a páginas (nicho) para relevância. O campo `niche` em Pages é o elo — hoje é texto livre, o que dificulta filtro automático por nicho nos competitor_refs.

## Perguntas para o Alex

1. **Cascade de delete:** ao deletar uma página, os prompts gerados vinculados a ela devem ser deletados em cascata, arquivados ou mantidos como órfãos?

2. **Múltiplas personas por página:** a v3 prevê variação de personagens situacionais — isso significa que uma página pode ter mais de uma persona ativa? Ou a variação fica dentro da persona (cenários da persona)?

3. **Nicho como campo livre ou controlado?** O `niche` hoje é um `<input>` de texto livre. Para v3 filtrar competitor_refs por nicho automaticamente, faria sentido virar um `<select>` com valores fixos ou uma tabela separada?

4. **Status `inactive` tem semântica de negócio além de display?** Páginas inativas devem ser filtradas da Production Queue e do PromptGenerator, ou são apenas "arquivadas" visualmente?

5. **A meta diária (`daily_video_goal`) é usada em algum cálculo ou relatório existente?** Não encontrei consumo desse campo fora da tela Pages — se não for usado, pode ser simplificado ou removido.
