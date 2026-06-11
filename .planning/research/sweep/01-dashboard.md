# Dashboard — Dossiê

## O que faz (linguagem de usuário)

- Mostra quantos prompts foram gerados **hoje** e o total histórico acumulado.
- Exibe KPIs rápidos: prompts pendentes (gerado/draft), aprovados e usados.
- Indica quantas **páginas Instagram ativas** estão cadastradas no sistema.
- Para cada página, mostra uma barra de progresso indicando quantos prompts foram produzidos hoje vs. a meta diária (`daily_video_goal`).
- Exibe os 5 **slots de horário do dia** com um indicador de estado (passado/futuro) baseado na hora atual.
- Botão de atalho direto para o gerador de prompts.

## Como faz (fluxo de dados)

- **Collections PB consultadas:** `generated_prompts` e `pages` — ambas via `useCollection` (`src/lib/useCollection.js:42`), que chama `pb.collection(name).getFullList()` sem filtro, trazendo **todos os registros** de cada collection para o cliente.
- **Filtragem local:** toda a lógica de "hoje", "pendentes", "usados", "por página" é calculada em `useMemo` no cliente (`Dashboard.jsx:14–40`). O campo `production_date` é normalizado com `pbDateOnly` de `src/lib/dates.js:5` (slice fixo `[0,10]`).
- **Comparação de data:** `new Date().toISOString().split('T')[0]` — data em UTC, não no fuso do usuário (`Dashboard.jsx:15`).
- **Progresso por página:** join manual em JS entre `pages` e `todayPrompts` por `p.page_id === page.id` (`Dashboard.jsx:23`).
- **Sem realtime:** não há subscription PocketBase; os dados só atualizam em mount ou em `refetch()` manual.
- **Slots hardcoded:** array literal no JSX (`Dashboard.jsx:147`), sem leitura de collection ou config.
- **Indicador de slot ativo:** `i <= Math.floor(new Date().getHours() / 4)` (`Dashboard.jsx:149`) — lógica aritmética grosseira, não vinculada aos horários reais da lista.

## Incompleto ou problemático

| # | Descrição | Evidência | Severidade |
|---|-----------|-----------|------------|
| 1 | **Data em UTC vs. fuso do usuário.** `new Date().toISOString()` retorna UTC. Para Alex (UTC-3), prompts gerados entre 21h–00h contam no "amanhã"; antes das 03h da manhã somem do "hoje". | `Dashboard.jsx:15` | Alta |
| 2 | **`getFullList` sem filtro nas duas collections.** Todo o histórico de `generated_prompts` (pode ter centenas/milhares de registros ao longo do tempo) é carregado na íntegra só para contar e filtrar no cliente. | `Dashboard.jsx:10-11`, `useCollection.js:55` | Alta |
| 3 | **Erro de `pages` falha silenciosamente.** Se a collection `pages` falhar, `ePages` é ignorado; a seção "Produção por Página" mostra apenas vazio sem aviso. Comentário no código admite isso explicitamente. | `Dashboard.jsx:44` | Média |
| 4 | **Indicador de slot ativo é incorreto.** `Math.floor(hora / 4)` retorna 0–5 para horas 0–23, mas a lista tem 5 slots com horários específicos (08h, 11h30, 14h, 16h30, 20h). Às 07h59 o índice 1 já estaria aceso; às 23h todos os 5 estariam acesos. Não corresponde à realidade operacional. | `Dashboard.jsx:149` | Média |
| 5 | **Slots de horário hardcoded no JSX.** Não há fonte de verdade editável; qualquer mudança na grade de publicação exige deploy. | `Dashboard.jsx:147` | Média |
| 6 | **KPI "Aprovados" não aparece nos cards principais.** O card de 4 colunas exibe Hoje / Pendentes / Usados / Páginas — "Aprovados" só aparece no Resumo Total, mas não tem destaque visual próprio. O status `approved` é um estado relevante da fila de produção. | `Dashboard.jsx:59–108` | Baixa |
| 7 | **Sem estado vazio informativo.** Se `generated_prompts` retornar vazia (onboarding ou após flush), os KPIs mostram zeros sem call-to-action explicativo para orientar o usuário novo. | `Dashboard.jsx:60–108` | Baixa |
| 8 | **`AlertCircle` importado mas não usado no Dashboard.** Consta nos imports (`Dashboard.jsx:6`) mas o JSX usa apenas `LoadingState`/`ErrorState` para feedback. Dead import. | `Dashboard.jsx:6` | Baixa |

## Sugestões de melhoria (priorizadas)

1. **[S] Corrigir fuso da data-hoje.** Substituir `new Date().toISOString().split('T')[0]` por `new Date().toLocaleDateString('sv-SE')` (retorna `YYYY-MM-DD` no fuso local, sem deps externas).

2. **[S] Remover import não-utilizado `AlertCircle`.** Limpeza trivial de dead code.

3. **[M] Filtrar no servidor, não no cliente.** Passar `filter: 'production_date >= "YYYY-MM-DD 00:00:00"'` na chamada a `generated_prompts` para trazer apenas prompts recentes (ou só de hoje). Reduz payload e tempo de carregamento conforme o histórico cresce.

4. **[M] Corrigir lógica do indicador de slots.** Comparar `new Date().getHours() * 60 + new Date().getMinutes()` contra os horários reais de cada slot (480, 690, 840, 990, 1200 minutos), ou simplesmente marcar o último slot cujo horário já passou.

5. **[M] Tornar slots configuráveis.** Mover para uma collection PB `publishing_slots` ou para a collection `pages` (campo JSON/relação), permitindo editar a grade sem deploy.

6. **[L] Adicionar realtime no Dashboard.** Uma subscription `pb.collection('generated_prompts').subscribe('*', () => refetch())` manteria os KPIs em sincronia durante sessões longas sem F5. Especialmente útil quando um funcionário gera prompts em paralelo.

7. **[S] Tratar erro de `pages` com aviso suave.** Mostrar um banner inline na seção "Produção por Página" em vez de silenciar o erro.

## Ganchos com a v3

- **Meta 1 — "Copiar próximos 5 prompts" (Production Queue):** O Dashboard é o ponto de entrada natural para ver quantos prompts estão prontos para copiar. O KPI "Pendentes" poderia virar um botão/link direto para a Production Queue já filtrada nos próximos 5, abrindo o fluxo de cópia descrito na meta.

- **Meta 2 — Tracking de uso de falas:** O Dashboard pode expor um novo KPI ou badge de alerta quando o pool de falas disponíveis ficar abaixo de um threshold (ex: "apenas 3 falas únicas restantes"). Requer que a collection `falas` (ou equivalente) seja consultada aqui.

- **Meta 5 — Competitor refs ao vivo:** Um bloco no Dashboard poderia mostrar o total de `competitor_refs` ativos e quantos foram usados como referência esta semana, dando visibilidade operacional sem abrir a tela de competitor refs.

- **Meta 6 — Coerência v2 no PromptGenerator single-prompt:** O botão "Gerar Prompt" (`Dashboard.jsx:53`) linka para `/generator`. Quando a coerência v2 entrar, este CTA deve refletir se há contexto pendente (ex: badge "1 prompt em rascunho") para evitar duplicatas acidentais.

- **Metas 3 e 4 (variação de cenas / CTA interativo):** O Dashboard em si não precisa mudar, mas o KPI "Pendentes" passará a cobrir prompts gerados com os novos tipos de cena — nenhuma mudança estrutural necessária.

## Perguntas para o Alex

1. O fuso-horário de "hoje" deve seguir o horário de Brasília (UTC-3) ou o fuso da máquina do usuário? Isso impacta prompts gerados tarde da noite.

2. Os 5 slots de horário (08h, 11h30, 14h, 16h30, 20h) são fixos para todas as páginas, ou cada página tem sua própria grade de publicação?

3. O status `approved` tem algum fluxo operacional específico (ex: aprovação de um terceiro antes de "usar")? Hoje ele só aparece no Resumo Total e não tem destaque visual.

4. Quando a Production Queue (meta v3) existir, o Dashboard deve ter um bloco dedicado a ela (ex: "próximos 5 a copiar") ou apenas um link para a tela de fila?

5. Existe algum limite operacional definido de prompts históricos além do qual o Dashboard já apresentou lentidão? Isso determina a urgência do filtro server-side.
