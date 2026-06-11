# TechnicalSpecs — Dossiê

## O que faz (linguagem de usuário)

- Lista todas as "specs técnicas" cadastradas — blocos de texto que descrevem como o Veo3 deve filmar (ângulo, câmera, iluminação, aspectos técnicos do vídeo).
- Permite criar uma nova spec via modal (nome + texto livre + status active/inactive).
- Permite editar qualquer spec existente no mesmo modal.
- Permite deletar specs com confirmação.
- Exibe badge colorido de status (verde = active, cinza = inactive) e renderiza o conteúdo em `<pre>` com scroll, preservando formatação.

## Como faz (fluxo de dados)

- **Leitura:** `useCollection('technical_specs')` (`src/lib/useCollection.js:42`) — hook cancelável com `requestKey` único; retorna `{ data, loading, error, refetch }`.
- **Write:** `addItem` / `updateItem` / `deleteItem` de `src/lib/storage.js` — todos passam `requestKey: null` para evitar auto-cancel paralelo; `addItem` e `updateItem` injetam `owner` automaticamente porque `technical_specs` está no `Set OWNED` (`storage.js:47`).
- **Erros inline:** `mapPbError(err)` de `src/lib/pbError.js` formata a mensagem; exibida em `<p>` acima da lista.
- **Uso downstream:** `promptEngine.js:5` — `pickDefaultTechSpec()` filtra `status === 'active'` e escolhe a spec cujo nome contém `/standard/i`, ou a primeira ativa. `buildPrompt()` (`promptEngine.js:110-126`) deriva `tipo` e `cameraStyle` fazendo `includes()` no nome da spec (`daughter`, `mini scene`, `dialogue`, `cinematic walk`, `action`).

## Incompleto ou problemático

| # | Problema | Evidência | Severidade |
|---|----------|-----------|------------|
| 1 | **Dead code: `cameraStyle` e `isSelfie` nunca usados.** `buildPrompt` declara e atribui `cameraStyle` (ex.: `'cinematic tracking shot'`) e `isSelfie` mas nenhum dos dois aparece nas `sections` nem é retornado. O nome-da-spec já determina `tipo`, mas a câmera derivada simplesmente é descartada. | `promptEngine.js:112-126` | Média |
| 2 | **`inlineError` não é limpo ao abrir o modal.** Fechar o modal (X / Cancelar) não chama `setInlineError('')`. Se um save falha, o erro fica visível na lista mesmo depois de fechar e reabrir o modal para uma operação diferente. | `TechnicalSpecs.jsx:106,126` — nenhum desses chama `setInlineError` | Baixa |
| 3 | **`EmptyState` é exibido antes de qualquer tentativa de criar spec, bloqueando o botão "Nova Spec".** O botão de criação está no header fora do `EmptyState` (`jsx:68`), mas o `return` do `EmptyState` ocorre antes do JSX principal (`jsx:22-28`) — se `specs.length === 0`, o cabeçalho com o botão nunca é renderizado. O `EmptyState` tem uma instrução textual dizendo para clicar em "Nova Spec acima", mas o botão não existe na tela naquele estado. | `TechnicalSpecs.jsx:22-28` vs `TechnicalSpecs.jsx:68` | Alta |
| 4 | **Nome da spec como API implícita (acoplamento frágil).** `buildPrompt` detecta o tipo de câmera por `name.includes('daughter')`, `name.includes('mini scene')` etc. Se o Alex renomear uma spec (ex.: "Selfie Standard v2" → "Standard"), o comportamento muda silenciosamente. Não há validação nem campo explícito de `camera_type` na collection. | `promptEngine.js:114-124` | Média |
| 5 | **`handleDelete` chama `refetch()` mesmo no catch**, mas preserva o `inlineError` na tela sem limpar. Comportamento correto, mas o erro de delete fica preso — não há timeout nem botão "fechar erro". | `TechnicalSpecs.jsx:56-57` | Baixa |
| 6 | **Sem estado de salvamento em progresso.** O botão "Salvar" no modal não desabilita durante a chamada assíncrona. Double-click cria duplicata. | `TechnicalSpecs.jsx:127` | Média |
| 7 | **`isDaughter` declarado e atribuído mas nunca consumido** (mesmo problema do item 1 — `buildPrompt` só usa `tipo`, não usa `isDaughter` para nada). | `promptEngine.js:113,117` | Baixa |

## Sugestões de melhoria (priorizadas)

| Prio | Sugestão | Esforço |
|------|----------|---------|
| 1 | **Corrigir EmptyState bloqueante:** mover o botão "Nova Spec" para dentro do componente `EmptyState` ou extrair o header+botão antes do guard de `specs.length === 0`. | S |
| 2 | **Desabilitar botão Salvar durante `save()`:** adicionar estado `saving` + `disabled={saving}` no botão do modal. | S |
| 3 | **Limpar `inlineError` ao abrir modal:** nos handlers que abrem o modal (Nova Spec + handleEdit), adicionar `setInlineError('')`. | S |
| 4 | **Adicionar campo `camera_type`** (enum: `selfie`, `daughter`, `dialogue`, `walk`) na collection e no modal, eliminando o acoplamento por substring do nome. `pickDefaultTechSpec` e `buildPrompt` passariam a usar o campo. | M |
| 5 | **Remover `cameraStyle` e `isDaughter`** (dead code): usar apenas `tipo` em `buildPrompt`, ou — se `cameraStyle` for relevante — injetá-lo nas `sections` como campo `**camera_style:**`. | S |

## Ganchos com a v3

- **Meta 3 — variação de cenas (câmera/movimento):** diretamente relacionada. A v3 prevê specs de câmera/movimento para personagens situacionais e veículos. Hoje `buildPrompt` já tem uma bifurcação por nome (`cinematic walk`, `action`) mas `cameraStyle` é dead code — na v3 esse campo precisaria entrar nas `sections` do prompt, ou a collection precisaria de campos estruturados (`camera_type`, `motion`, `framing`) que o `buildPrompt` consuma. Resolve também o acoplamento frágil (item 4 acima).
- **Meta 1 — "copiar próximos 5 prompts" na Production Queue:** não toca esta tela diretamente, mas `generateSlotPrompt` usa `pickDefaultTechSpec` (busca por `/standard/i`). Se houver múltiplas specs ativas, o comportamento do bulk é implícito. Clarificar qual spec entra na cópia-em-lote pode exigir um seletor aqui.
- **Meta 6 — coerência v2 no PromptGenerator:** o PromptGenerator já tem seletor manual de spec (`PromptGenerator.jsx:303`). A v3 pode precisar que o PromptGenerator aplique as mesmas restrições de coerência de horário/formalidade ao tipo de câmera (spec), o que requereria campo estruturado na collection.
- Metas 2, 4 e 5 não têm gancho direto com esta tela.

## Perguntas para o Alex

1. **Nomes de spec como contrato:** os nomes atuais ("Selfie Standard", "Daughter Selfie", "Mini Scene Dialogue", "Cinematic Walk") são estáveis e controlados só pelo Alex, ou funcionários também editam? A resposta define se o acoplamento por substring é aceitável ou precisa de campo `camera_type`.
2. **Specs vs. tipos de vídeo:** a ideia da v3 de "variação de cenas com movimento" vai se traduzir em novas specs técnicas aqui, ou em um campo separado no cenário? Ex.: a spec define câmera+iluminação, e o cenário define o movimento do personagem?
3. **`cameraStyle` foi planejado para uso futuro** (ex.: campo `**camera_style:**` no prompt) ou foi simplesmente esquecido durante o refactor?
4. **Múltiplas specs ativas simultâneas:** hoje o BulkGenerator sempre usa a spec "standard". Está correto que o bulk ignore specs do tipo `daughter`/`dialogue`/`walk`, ou haverá geração em lote para esses formatos também?
5. **Permissão de funcionários nesta tela:** specs técnicas devem ser editáveis por funcionários ou são exclusivas do Alex (admin)?
