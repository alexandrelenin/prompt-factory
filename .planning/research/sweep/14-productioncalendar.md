# ProductionCalendar — Dossiê

## O que faz (linguagem de usuário)

- Exibe um calendário mensal mostrando quantos prompts foram gerados por dia em relação à meta diária total de todas as páginas.
- Indica visualmente se a meta do dia foi atingida (verde + ícone de check) ou está em andamento (azul + barra de progresso).
- Destaca o dia de hoje com borda colorida.
- Mostra um ícone de relógio nos dias futuros sem prompts, sinalizando slots vazios.
- Permite navegar entre meses com setas esquerda/direita.
- Exibe legenda fixa no rodapé explicando as cores.

## Como faz (fluxo de dados)

- Busca `generated_prompts` (todos os registros do usuário, sem filtro de data) via `useCollection('generated_prompts')` — `ProductionCalendar.jsx:11`.
- Busca `pages` para somar `daily_video_goal` de todas as páginas ativas — `ProductionCalendar.jsx:12`, campo lido em `:38`.
- `getDatePrompts(day)` filtra `prompts` pelo campo `production_date` comparando com string `YYYY-MM-DD` via `pbDateOnly()` de `src/lib/dates.js:6` — `ProductionCalendar.jsx:32-35`.
- `pbDateOnly` faz slice fixo `[0,10]` do valor PocketBase, tratando tanto `"2026-05-27 00:00:00.000Z"` quanto strings já normalizadas — `dates.js:7`.
- A lógica de "meta atingida" compara `dayPrompts.length >= totalGoal && totalGoal > 0` — `ProductionCalendar.jsx:82`.
- O status `used` (lógica da tela `GeneratedPrompts`) e os status `generated/video_ready/posted` (lógica da `ProductionQueue`) são ambos usados em `generated_prompts`; o calendário usa somente `status === 'used'` para o badge de "used" — `ProductionCalendar.jsx:108-113`.
- Sem realtime: nenhuma subscrição WebSocket; a tela não reflete atualizações feitas na ProductionQueue sem reload manual.

## Incompleto ou problemático

| # | Problema | Evidência | Severidade |
|---|----------|-----------|------------|
| 1 | **Status inconsistente entre telas**: `GeneratedPrompts.jsx` usa `status='used'`; `ProductionQueue.jsx` usa `generated/video_ready/posted`. O calendário conta todos os registros para "meta diária" mas o badge de "used" (`ProductionCalendar.jsx:108`) nunca vai aparecer para prompts gerenciados pela Queue, que usam `posted` como status final. | `GeneratedPrompts.jsx:115-117` vs `ProductionQueue.jsx:40-44`; `ProductionCalendar.jsx:108` | **Alta** |
| 2 | **`getFullList` sem filtro de owner**: `useCollection('generated_prompts')` em `:11` não passa filtro `owner = currentUserId`. Em contexto multi-usuário (funcionários), o calendário mostra prompts de todos os owners. `ProductionQueue.jsx:92-98` resolve isso com `ownerFilter`; o calendário não. | `ProductionCalendar.jsx:11` vs `ProductionQueue.jsx:92` | **Alta** |
| 3 | **Sem realtime**: dados ficam estatos após geração de prompts ou mudanças de status na Queue. A ProductionQueue tem `useRealtimeCollection` — o calendário não. | `ProductionQueue.jsx:94-98`; ausente em `ProductionCalendar.jsx` | **Média** |
| 4 | **`totalGoal` soma metas de páginas inativas**: a soma em `:38` inclui todas as páginas sem filtrar `status = 'active'`. Se uma página for desativada, a meta diária inflada torna impossível atingir 100%. | `ProductionCalendar.jsx:38`; campo `status` existe em `Pages.jsx:10` | **Média** |
| 5 | **Nenhuma ação a partir do calendário**: clicar num dia não faz nada (nenhum `onClick` nas células). O usuário não consegue saltar para os prompts daquele dia na Production Queue. | `ProductionCalendar.jsx:84-119` (ausência de handler) | **Média** |
| 6 | **`useMemo` ausente em cálculos pesados**: `getDatePrompts` é chamada dentro do render para cada célula, iterando `prompts ?? []` completo por chamada (N dias × M prompts). Para N=31 e M=200 isso é 6.200 comparações por render. | `ProductionCalendar.jsx:32-35` chamado em `:79` dentro do loop | **Baixa** |
| 7 | **Meta zero divide por zero silenciosamente**: `totalGoal === 0` protege o `achieved` check (`:82`) mas a barra de progresso em `:104` ainda calcula `(dayPrompts.length / 0) * 100 = NaN` → `width: NaN%` (renderiza como 0 sem crash). Não quebra, mas é descuido. | `ProductionCalendar.jsx:104` | **Baixa** |
| 8 | **Título em inglês**: `<h1>Production Calendar</h1>` em `:52`; a maioria das outras telas usa títulos em pt-BR. | `ProductionCalendar.jsx:52` | **Baixa** |

## Sugestões de melhoria (priorizadas)

1. **[S] Unificar status** — Remover `status='used'` de `GeneratedPrompts.jsx` ou mapeá-lo para o enum da Queue (`generated/video_ready/posted`). Sem isso o calendário e a Queue divergem sobre o mesmo dataset.
2. **[S] Adicionar filtro de owner** — Passar `filter: \`owner = "${currentUserId}"\`` para ambos os `useCollection` do calendário, espelhando o padrão da ProductionQueue.
3. **[S] Filtrar páginas ativas na meta** — `(pages ?? []).filter(p => p.status === 'active').reduce(...)` em `:38`.
4. **[M] Adicionar realtime** — Importar `useRealtimeCollection` e subscribir `generated_prompts` com `onEvent: refetchPrompts`, igual à ProductionQueue.
5. **[M] Navegação dia → fila** — Ao clicar numa célula com prompts, navegar para `/queue?date=YYYY-MM-DD` (ou abrir um painel lateral) mostrando os prompts do dia. Fecha o loop entre as duas telas.
6. **[S] Memoizar `getDatePrompts`** — Calcular um `Map<dateStr, prompts[]>` no topo via `useMemo` e consultá-lo nas células em O(1) em vez de filtrar a lista inteira por célula.

## Ganchos com a v3

| Meta v3 | Como toca o calendário |
|---------|----------------------|
| **(1) Botão "copiar próximos 5 prompts"** | O calendário é a visão complementar da ProductionQueue. Se o botão "copiar próximos 5" na Queue filtrar por página+data, o calendário precisa refletir em tempo real quantos prompts do dia foram copiados/gerados — exige realtime + status unificado. |
| **(2) Falas não repetem** | Não toca diretamente esta tela; o controle de unicidade é no gerador. Mas o calendário poderia exibir um indicador por dia se houver duplicatas detectadas (baixa prioridade). |
| **(3) Variação de cenas / (4) CTAs** | Idem — gerador. O calendário pode exibir badges de composição (ex: "3 cenas distintas") por célula se o `final_prompt` passar a ter esses metadados estruturados. |
| **(5) Competitor_refs ao vivo** | Sem impacto direto. |
| **(6) Coerência PromptGenerator** | Se o PromptGenerator passar a salvar prompts com `production_date` pré-preenchido (baseado no slot livre do calendário), o calendário vira ferramenta de planejamento além de histórico — reforça a v3. |
| **(7) Infra** | O bug de owner (#2 acima) precisa ser corrigido antes de qualquer deploy multi-usuário da v3. |

## Perguntas para o Alex (máx 5)

1. **Status canônico**: `GeneratedPrompts` usa `used`; `ProductionQueue` usa `generated/video_ready/posted`. Qual é o fluxo oficial para v3? A tela `GeneratedPrompts` será descontinuada ou o status `used` persiste em paralelo?
2. **Meta por página ou meta global?** Hoje `totalGoal` soma todas as páginas. Faz sentido mostrar metas por página dentro de cada célula (ex: "Página A: 3/5 · Página B: 2/5") ou a visão agregada já é suficiente?
3. **O calendário deve ser navegável?** Clicar num dia deveria abrir/filtrar a ProductionQueue para aquela data, ou a tela é só leitura/overview?
4. **Semanas começam em segunda?** Hoje o código usa `getDay()` com domingo=0 (padrão JS). No contexto da operação (BR), o calendário deveria começar na segunda-feira?
5. **Meses históricos têm utilidade?** Com `getFullList` sem filtro de data, meses com muitos prompts acumulados vão demorar para carregar. Há intenção de paginar ou filtrar por mês os dados buscados do PB?
