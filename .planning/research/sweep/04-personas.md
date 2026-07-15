# Personas — Dossiê

## O que faz (linguagem de usuário)

- Lista todas as personas cadastradas em cards com nome, código, idade, nacionalidade, aparência, cabelo, olhos e energia emocional.
- Permite criar, editar e deletar personas via modal com ~15 campos (aparência física, regras de personalidade, negative rules, voz, Flow Character handle).
- Exibe badge de status (active/inactive) em cada card.
- Botão "Personagem Flow" copia para a área de transferência o prompt de criação de Character no Google Flow (aparência pura, sem cena nem roupa), com feedback visual de 4 s e dica sobre qual campo colar no Flow.
- Quando a persona tem `flow_character_handle` preenchido, o preview do campo mostra `@nome`, antecipando o modo @character que o prompt vai usar na geração.

## Como faz (fluxo de dados)

- `useCollection('personas')` → `pb.collection('personas').getFullList()` → array de registros com owner injetado na escrita (`src/lib/storage.js:47-52`).
- Criação/edição: `addItem` / `updateItem` em `storage.js` com `requestKey: null` (sem auto-cancel paralelo); `age` é castado para `parseInt` antes do envio (`Personas.jsx:46`).
- Deleção: `deleteItem` + `refetch()`; o catch exibe mensagem fixa mas ainda chama `refetch()` para sincronizar estado (`Personas.jsx:65-73`).
- O botão "Personagem Flow" chama `buildCharacterPrompt(persona)` (`promptEngine.js:169-182`), que concatena os 6 campos de aparência com um parágrafo de instrução fotorrealista e copia via `copyToClipboard`.
- O campo `archetype` da persona é usado apenas como chave de filtro no `promptEngine.generateSlotPrompt` e `generateRandomPrompt` — não tem CRUD na tela (`promptEngine.js:350-366`).

## Incompleto ou problemático

1. **[ALTA] Campo `archetype` ausente do modal.** O motor de geração filtra cenários, falas e roupas por `persona.archetype` (`promptEngine.js:350`). O form `emptyForm` (`Personas.jsx:12-17`) não inclui `archetype`, então personas criadas/editadas via UI ficam com `archetype = undefined`, caindo silenciosamente no pool de fallback (itens sem archetype). Com 11 personas ativas isso significa que editar qualquer persona pela tela destrói seu vínculo com o catálogo de arquétipo.

2. **[ALTA] `inlineError` nunca é limpo ao reabrir o modal.** `setInlineError` é inicializado como `''` mas nunca resetado ao fechar/reabrir o modal (os handlers `() => setShowModal(false)` e `handleEdit` não chamam `setInlineError('')`). Um erro de save exibido continua visível na próxima abertura do modal. (`Personas.jsx:44-63`, `59-62`).

3. **[MÉDIA] `hair?.substring(0, 80)...` sempre adiciona `...` mesmo quando `hair` tem ≤ 80 chars** (`Personas.jsx:111`). Resultado visual: "Cabelo: Curto castanho..." mesmo com texto curto. Deveria ser condicional ou usar CSS `line-clamp` como faz o campo `appearance` na linha acima.

4. **[MÉDIA] Deleção sem loading/feedback.** `handleDelete` é async mas não há indicador visual de "deletando". Se a requisição demorar (rede lenta), o usuário pode clicar duas vezes. Não há `disabled` no botão durante a operação (`Personas.jsx:65-73`).

5. **[MÉDIA] `handleEdit` passa o objeto PocketBase completo como `form`** (`Personas.jsx:59-62`). Campos extras do PocketBase (`id`, `created`, `updated`, `collectionId`, `expand`) serão incluídos no payload de `updateItem`. O PB geralmente ignora campos desconhecidos, mas `collectionId` e campos de sistema podem gerar warnings ou conflito em futuras validações de schema estritas.

6. **[BAIXA] `EmptyState` renderizado antes da condição `showModal`** (`Personas.jsx:36-42`). Se `personas.length === 0`, o componente retorna o `EmptyState` mas o botão "Nova Persona" que dispara `setShowModal(true)` está no bloco acima (`linha 83`), fora do `EmptyState`. O usuário não tem como criar a primeira persona via UI quando a lista está vazia — o header com o botão não renderiza.

7. **[BAIXA] `save()` não tem loading state.** O botão "Salvar" não fica disabled durante a requisição assíncrona, permitindo duplo-clique que cria registros duplicados (`Personas.jsx:44-57`).

## Sugestões de melhoria (priorizadas)

1. **[S] Adicionar `archetype` ao `emptyForm` e ao modal** — campo select (ou text) com os valores conhecidos de arquétipo. Crítico para preservar filtros do motor. Evidência: `promptEngine.js:350`.

2. **[S] Limpar `inlineError` ao abrir/fechar modal** — adicionar `setInlineError('')` nos handlers de abertura e fechamento.

3. **[S] Corrigir truncamento condicional do cabelo** — `{persona.hair && persona.hair.length > 80 ? persona.hair.substring(0, 80) + '...' : persona.hair}` ou trocar por `line-clamp-1`.

4. **[S] Adicionar botão "Nova Persona" dentro do `EmptyState`** — ou refatorar o fluxo para o modal poder abrir mesmo com lista vazia (mover `showModal` state acima do early return).

5. **[M] Sanitizar o payload de edição** — extrair apenas os campos do `emptyForm` antes do `updateItem`, descartando campos PB de sistema.

6. **[M] Loading state no save/delete** — `isSaving` state que desabilita botões e exibe spinner durante requisições.

## Ganchos com a v3

- **Meta (2) falas não repetem**: a tela Personas não implementa tracking de uso, mas o campo `archetype` (ausente do modal — bug #1 acima) é a chave que vincula a persona ao pool de falas rastreadas. Corrigi o bug de archetype é pré-requisito para o tracking funcionar corretamente em personas editadas.

- **Meta (3) variação de cenas — personagens situacionais (filha/mãe/cachorro), veículos, cenas em movimento**: o `buildPrompt` já distingue o tipo de cena pelo nome do `technicalSpec` (`promptEngine.js:110-125`). Personagens situacionais (ex: filha) exigem um novo campo na **persona** (ex: `companion_name`, `companion_age`) que alimentaria o `tipo` e o `cameraStyle` no prompt. Alternativamente, um campo na **cena** (`scene_type: 'companion' | 'vehicle' | 'movement'`) com metadados de companion. Essa decisão de modelagem é o gancho direto com a tela de Personas.

- **Meta (4) falas com CTA interativo**: sem impacto direto na tela Personas — é um campo nas speeches. Mas se o CTA for personalizado por persona (ex: "Comenta o nome da sua filha 👇" para personas com companion), a persona precisará de campos adicionais expostos nesta tela.

- **Meta (6) coerência v2 no PromptGenerator**: o `generateSlotPrompt` já usa `persona.archetype` como eixo de coerência. A ausência do campo no modal (bug #1) é o principal risco de regressão para qualquer melhoria de coerência que dependa do archetype estar correto.

## Perguntas para o Alex

1. **Archetype no modal**: as 11 personas ativas já têm `archetype` preenchido direto no PocketBase admin? Se sim, o bug #1 é um risco latente (editar qualquer persona pela UI apaga o archetype) — deve ser corrigido antes da v3.

2. **Campos de companion (filha/mãe/cachorro)**: esses dados seriam campos da persona (ex: `companion_name`, `companion_description`) ou campos de uma cena específica do catálogo? Define onde o CRUD precisa ser adicionado.

3. **Personas inativas**: há personas com `status = 'inactive'` em produção que precisariam de filtragem na listagem, ou a tela deve mesmo mostrar todas (ativas e inativas) para gerenciamento?

4. **Persona code (P01..P11)**: é usado em algum lugar além do display? Se for uma chave funcional em exportações ou nomes de arquivo, precisa de validação de unicidade no formulário.

5. **Preview do prompt de Character**: faz sentido exibir um preview do texto gerado por `buildCharacterPrompt` dentro do modal, para o Alex conferir antes de copiar — ou o fluxo atual (copiar direto do card) é suficiente?
