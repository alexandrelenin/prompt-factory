# Scenarios — Dossiê

## O que faz (linguagem de usuário)

- Exibe o catálogo completo de cenários (~330 cenas) com nome, código, descrição, horário, mood visual e categoria de variedade; filtra por categoria de cenário (Ranch, Ferrari, Praia…) e pagina de 12 em 12.
- Permite criar e editar cenários manualmente via modal com campos: código, nome, descrição, ambiente (indoor/outdoor), horário do dia, mood visual, categoria de variedade, persona opcional e status.
- Dispara geração em lote com IA ("Gerar com IA") — escolhe arquétipo e quantidade, chama o Express, salva todos os novos cenários diretamente no PocketBase sem passar pelo formulário.
- Reflete instantaneamente as mudanças após salvar, editar ou excluir (via `refetch()`).
- Exibe estados de carregamento, erro e catálogo vazio com componentes padronizados.

---

## Como faz (fluxo de dados)

**Leitura do catálogo**
- `useCollection('scenarios')` (`src/lib/useCollection.js:42`) e `useCollection('personas')` disparam `pb.collection(...).getFullList()` na montagem. Ambas usam requestKey único por chamada para evitar auto-cancel do SDK.
- `getFullList` sem filtro traz todos os ~330 registros em memória. Paginação e filtragem por categoria são **client-side** (`Scenarios.jsx:61-64`).

**Escrita**
- `addItem` / `updateItem` / `deleteItem` de `src/lib/storage.js`. A coleção `scenarios` **não está** no `Set OWNED` (`storage.js:47`), portanto nunca recebe injeção de `owner` — é catálogo compartilhado, por design (comentário `D-08`).

**Geração com IA**
- `generateAiScenarios()` (`Scenarios.jsx:102-146`): POST para `${API_URL}/api/generate-scenarios` passando arquétipo, quantidade e nomes já existentes (até 60 últimos).
- O servidor (`api/server.js:295-331`) usa `gpt-4o-mini` com `SCENARIO_SYSTEM_PROMPT` ancorado no `competitor-style-guide.json` (injetado via `guideSection`, `server.js:72`).
- O código retornado já inclui `scenario_code`, `scenario_name`, `scenario_description`, `environment_type`, `time_of_day`, `visual_mood`, `archetype` e `categoria_variedade`. Salva em lote com `Promise.all(newScenarios.map(s => addItem(...)))` — `requestKey: null` em `storage.js:74` evita o bug de auto-cancel em paralelo.

**Uso nos prompts**
- `promptEngine.js:350-352` filtra cenários por `archetype` da persona e `status === 'active'`, com fallback para cenários sem archetype.
- `sceneBucket()` (`promptEngine.js:301-304`) mapeia `time_of_day` para bucket (manhã/tarde/fim-de-tarde/noite) — usado na coerência de horário (Phase 14).

---

## Incompleto ou problemático

**Alta**

1. **`getFullList` sem paginação server-side** (`useCollection.js:55`, sem opts em `Scenarios.jsx:21`): com ~330 registros é aceitável, mas não há warning de crescimento (o guard de `>1000` em `useCollection.js:58` só dispara em DEV e para `>1000`). Crescendo para >600 o carregamento inicial da tela fica lento no mobile sem qualquer feedback de progresso além do `<LoadingState>`.

2. **`generateAiScenarios` não trata falha parcial em `Promise.all`** (`Scenarios.jsx:133-141`): se 3 de 8 `addItem` falharem (ex.: violação de regra no PB), o catch externo só reporta o erro mas não informa quantos foram salvos antes de falhar. O usuário vê "Não foi possível salvar" sem saber se alguma cena ficou no banco, gerando duplicatas em nova tentativa.

3. **Modal de edição usa `setForm(scenario)` direto** (`Scenarios.jsx:83`): passa o objeto PocketBase completo (inclui `id`, `collectionId`, `created`, `updated`) para o payload de `updateItem`. `storage.js` envia todos os campos, inclusive metadados — o PB aceita mas é dirty; se algum campo readonly mudar de semântica pode causar erro 400 silencioso.

**Média**

4. **Filtro de categoria por prefixo de `scenario_code`** (`Scenarios.jsx:61-62`): extrai o prefixo removendo dígitos (`replace(/\d+/g, '')`). Cenários gerados pela IA recebem código do tipo `RAN-S12`, que resulta no prefixo `RAN-S` — não bate com nenhuma chave de `CATEGORY_LABELS` e aparece como código bruto no `<select>`, sem label legível.

5. **`inlineError` não é limpo no próximo save/delete bem-sucedido** (`Scenarios.jsx:66-80`, `88-97`): a mensagem de erro anterior permanece visível mesmo após uma operação subsequente ter funcionado. Só some se o componente re-renderizar por outra razão.

6. **Campos `archetype` e `dress_code` ausentes do modal manual** (`Scenarios.jsx:263-318`): o formulário de criação manual não expõe o campo `archetype`. Um cenário criado manualmente fica sem arquétipo e só é usado como fallback (`promptEngine.js:352`) — comportamento correto mas invisível para o operador, que não sabe por que o cenário "não aparece" para um arquétipo específico.

**Baixa**

7. **`confirm()` nativo para deletar** (`Scenarios.jsx:89`): bloqueia a thread principal, não respeita o design system dark e não pode ser customizado. Padrão já inconsistente com outros modais do app.

8. **`CATEGORY_LABELS` e `ARCHETYPES` definidos dentro do módulo mas não compartilhados** (`Scenarios.jsx:10-13`, `51-60`): a lista de arquétipos é duplicada entre `Scenarios.jsx` e outras telas; `CATEGORY_LABELS` é local e não reflete novos prefixos gerados pela IA.

9. **`API_URL` hardcoded com fallback de origem** (`Scenarios.jsx:37-39`): em staging atrás de proxy reverso, `window.location.origin` pode diferir da porta do Express. Nenhum `.env` é consultado aqui (diferente do padrão `VITE_PB_URL` da lib).

---

## Sugestões de melhoria (priorizadas)

| # | Sugestão | Esforço |
|---|----------|---------|
| 1 | **Salvar parcial com feedback granular**: substituir `Promise.all` por `Promise.allSettled` no `generateAiScenarios`, contar sucessos vs. falhas e exibir `"X de Y salvo(s)"`. | S |
| 2 | **Limpar `inlineError` no início de cada operação**: adicionar `setInlineError('')` no topo de `save()` e `handleDelete()`. | S |
| 3 | **Expor campo `archetype` no modal manual**: adicionar `<select>` com os valores de `ARCHETYPES` para que cenários criados manualmente sejam corretamente atribuídos a um arquétipo. | S |
| 4 | **Normalizar `scenario_code` gerado pela IA**: o `generateAiScenarios` constrói `${aiArchetype.toUpperCase().slice(0,3)}-S${n}` — resultado é `RAN-S1`, `MED-S1`, etc.; o filtro de categoria usa `replace(/\d+/g, '')` resultando em `RAN-S`. Ou ajustar o gerador para produzir prefixos que batem com `CATEGORY_LABELS`, ou reescrever o filtro para usar o campo `archetype` diretamente (mais robusto). | S |
| 5 | **Substituir `confirm()` por modal de confirmação inline** (reusar padrão já presente na tela). | S |
| 6 | **Adicionar campo `scenario_type` ou `tags`** para rotular tipos de cena (personagem situacional, veículo, movimento) — pré-requisito para a meta 3 da v3. | M |
| 7 | **Paginação server-side**: passar `page`/`perPage` para `useCollection` quando o catálogo ultrapassar ~500 cenários, evitando carregamento total. | M |
| 8 | **Extrair `ARCHETYPES` e `CATEGORY_LABELS` para `src/lib/constants.js`** compartilhado entre telas. | S |

---

## Ganchos com a v3

**Meta 1 — "Copiar próximos 5 prompts"**
Não toca diretamente esta tela, mas a seleção de cenários para o batch de 5 roda em `promptEngine.generateSlotPrompt`, que filtra do catálogo desta tela. Cenários mal-tageados (sem `archetype`, sem `time_of_day` válido) reduzem a diversidade do batch.

**Meta 2 — Falas não repetem (tracking de uso)**
Não envolve a tela Scenarios diretamente — o tracking está em `generated_prompts`. Porém, se o catálogo de cenários for pequeno por arquétipo, o mesmo cenário repetirá muitas vezes por esgotamento de pool (limite de 2 por dia em `promptEngine.js:376`). Expandir o catálogo e tageá-lo corretamente é pré-condição.

**Meta 3 — Variação de cenas (personagens situacionais, veículos, cenas em movimento)** — **central para esta tela**

O catálogo atual não distingue tipo de cena — um cenário de "fazenda ao entardecer" e uma "cena caminhando no hangar" são registros idênticos em estrutura. Para a v3 funcionar, é necessário:

- Adicionar um campo `scenario_type` (ou `cena_type`) à coleção `scenarios` no PocketBase com valores como `solo_selfie`, `situational_character` (filha, mãe, cachorro), `vehicle` (carro, avião, helicóptero), `movement` (caminhando, interagindo).
- O `SCENARIO_SYSTEM_PROMPT` já menciona variação de locais (veículos, haras, helipuerto) mas não classifica o **tipo de interação** da cena. Atualizar o prompt do servidor para incluir o campo `scenario_type` na saída JSON.
- O modal de criação/edição manual precisaria expor esse campo como `<select>`.
- `generateSlotPrompt` precisaria de um novo parâmetro de filtro (ex.: `allowedSceneTypes`) para que o BulkGenerator possa injetar variação intencional — ex.: garantir que ao menos 1 dos 5 prompts diários use `scenario_type=movement` ou `situational_character`.
- O filtro da tela Scenarios poderia ser estendido com um segundo `<select>` de tipo, facilitando curadoria do catálogo por tipo de cena.

**Meta 4 — Falas com CTA interativo**
Não toca esta tela.

**Meta 5 — `competitor_refs` ao vivo na geração**
Atualmente o `SCENARIO_SYSTEM_PROMPT` injeta o style guide como texto estático via `guideSection` (`server.js:72`, `server.js:293`). Para a meta 5, o endpoint precisaria receber `competitor_refs` (registros PB) como contexto dinâmico, substituindo ou complementando o JSON estático. A UI de "Gerar com IA" desta tela não precisa mudar — a mudança é server-side.

**Meta 6 — Coerência v2 no PromptGenerator**
A coerência de `time_of_day` (Phase 14) e formalidade (Phase 16) já usa os cenários desta coleção via `sceneBucket()`. A v3 precisaria que novos cenários (tipo `movement`, `vehicle`) também tenham `time_of_day` e `archetype` preenchidos corretamente para participar dos filtros de coerência.

---

## Perguntas para o Alex

1. **Tipo de cena como campo obrigatório ou tag livre?** Para a meta 3, `scenario_type` deve ser um `select` com valores fixos (ex.: `solo`, `situational_character`, `vehicle`, `movement`) ou um campo de texto livre/multi-tag? Isso afeta tanto o schema PB quanto a lógica de seleção no BulkGenerator.

2. **Cenas com personagem situacional (filha, mãe, cachorro) são selfie ou câmera separada?** A spec técnica atual tem variantes `daughter` e `cinematic walk`. Uma cena "mãe dando conselho" usaria a spec `dialogue`? Preciso saber se é só um cenário novo ou se muda também a spec técnica selecionada.

3. **O catálogo de ~330 cenas já tem cenários de veículo/movimento suficientes, ou a v3 começa zerando esse subtipo?** Se já existem, vale tageá-los retroativamente (operação de curadoria); se não, o "Gerar com IA" precisa ser acionado com instruções específicas antes.

4. **Filtragem por `scenario_type` na tela Scenarios deve ser visível para o operador, ou é só uma chave interna usada pelo engine?** Isso define se precisa de UI (segundo `<select>` de filtro) ou basta o campo no PocketBase.

5. **O `scenario_code` deve seguir algum padrão legível por humanos para os novos tipos?** Ex.: `MOV-01` para movimento, `VEH-01` para veículo — ou mantemos o formato atual `ARQ-SN`?
