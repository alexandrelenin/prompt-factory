# Phase 18: Fluxo de Produção (Queue / Calendar / Dashboard) - Context

**Gathered:** 2026-06-11
**Status:** Ready for planning

<domain>
## Phase Boundary

Acelerar o loop diário de produção do Alex: botão "Copiar N" por dia na Queue, paginação server-side com scroll infinito, indicador de status do realtime, Calendar clicável com navegação para Queue, e Dashboard corrigido (UTC, slots dinâmicos) e ampliado (próximos 5, pool de falas, competitor_refs).

**Requirements in scope:** PROD-01, PROD-03, PROD-05, PROD-06, PROD-07, PROD-08, PROD-09
**Already done (Phase 17):** PROD-02 (`copied_for_flow_at`), PROD-04 (enum canônico)

</domain>

<decisions>
## Implementation Decisions

### Copiar 5 — botão por dia na Queue (PROD-01)

- **D-01:** O botão fica no **cabeçalho de cada grupo de dia**, ao lado do botão "Marcar tudo postado" — NÃO no canto superior global. Isso permite escolher qual dia copiar.
- **D-02:** Escopo dos "próximos": apenas status `generated`, ordenados por `post_slot` (horário). Top N do dia (N ≤ 5).
- **D-03:** Pós-cópia: marca `copied_for_flow_at` no PB **e** avança o status para `video_ready` — mesmo comportamento do `copyAndAdvance` individual já existente.
- **D-04:** Quando o dia tem menos de 5 `generated`: copia o que tem, texto dinâmico no botão ("Copiar 3" quando <5). Sem toast de aviso, sem bloqueio.
- **D-05:** Formato do texto copiado: **reutiliza `buildMarkdown(list)`** existente (gera `EXPORT_INSTRUCTION` + prompts formatados com `formatPromptForExport`). Consistente com o Export MD.

### Paginação da Queue (PROD-07)

- **D-06:** Estratégia: **scroll infinito** — exibe os primeiros 50 prompts, botão/comportamento "Carregar mais" para buscar a página seguinte. Agrupamento por data é preservado.
- **D-07:** Filtros de data e página viram **server-side** — ao selecionar um filtro, faz novo `getList()` com `filter` no PocketBase. Menos dados em memória, mais requests.
- **D-08:** Atualização otimista: **patch local do array + sync por realtime** — `advanceStatus` aplica o override localmente; o WebSocket confirma e atualiza o item individualmente. Sem refetch total a cada mutação.

### Dashboard ampliado (PROD-09)

- **D-09:** Bloco "próximos 5 a copiar" = **link direto para Queue filtrada para hoje** + contagem ("5 prompts prontos para hoje"). Não tem ação inline de copiar — a cópia acontece na Queue.
- **D-10:** Badge pool de falas = **número absoluto + cor de alerta**: verde se >200, amarelo se 50–200, vermelho se <50.
- **D-11:** Bloco competitor_refs = **count + última atualização** (timestamp do registro mais recente em `competitor_refs`).
- **D-12:** Dashboard = **snapshot estático + botão de refresh manual**. Sem realtime. A Queue tem realtime; Dashboard é overview.
- **D-13:** Fix UTC: substituir `new Date().toISOString().split('T')[0]` por extração de data no **fuso `America/Sao_Paulo`** (usar `Intl.DateTimeFormat` ou `toLocaleDateString` com timeZone). Afeta "Prompts Hoje" e "Slots do Dia".
- **D-14:** Slots do Dashboard lidos de `posting_slots` (PB) — não mais hardcoded. Exibir com indicador de "já passou / próximo / futuro" baseado no horário atual do fuso Brasil.
- **D-15:** Statuses legados no Dashboard (`draft`, `approved`, `used`) → substituir pelo enum canônico (`generated`, `video_ready`, `posted`, `rejected`) da Phase 17.

### Claude's Discretion

- **Realtime indicator (PROD-06):** Implementar ⚡/🔴 no header da Queue. Detectar estado via `pb.realtime` (ou estado derivado do PB_CONNECT + desconexão). Polling fallback em `/api/health` a cada ~15s quando offline. Posição: canto do header da Queue, ao lado dos filtros.
- **Calendar → Queue navigation (PROD-08):** Usar URL params (`/queue?date=YYYY-MM-DD`) para passar o filtro de data ao clicar em um dia. Queue lê `URLSearchParams` na inicialização e aplica o filtro.
- **Calendar realtime (PROD-08):** Wired com `useRealtimeCollection` consistente com a Queue.
- **Calendar meta (PROD-08):** `totalGoal` calculado apenas com páginas ativas (campo `active` ou equivalente em `pages`).
- **PROD-05 confirmação:** Modal estilizado simples (sem `window.confirm`) antes de "Marcar tudo postado", consistente com FIX-04. Uma linha de texto + dois botões.
- **PROD-03 tratamento de cópia:** `await navigator.clipboard.writeText()` em try/catch, toast de erro se falhar, pré-computar o texto antes do clique (user gesture Safari).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements
- `.planning/REQUIREMENTS.md` §PROD — PROD-01, PROD-03, PROD-05, PROD-06, PROD-07, PROD-08, PROD-09 (requirements completos com critérios de aceitação)

### Código existente a preservar/estender
- `src/pages/ProductionQueue.jsx` — implementação atual (608 linhas); contém `buildMarkdown`, `formatPromptForExport`, `copyAndAdvance`, hook realtime wired, filtros, `advanceStatus` otimista
- `src/pages/Dashboard.jsx` — implementação atual (180 linhas); UTC bug em `stats.useMemo`, slots hardcoded
- `src/pages/ProductionCalendar.jsx` — implementação atual (142 linhas); sem click-to-navigate, sem realtime, `totalGoal` com todas as páginas
- `src/lib/realtime.js` — `useRealtimeCollection` hook — contrato e cleanup canônicos (não modificar a assinatura sem motivo)
- `src/lib/exportUtils.js` — `copyToClipboard`, `exportAsMarkdown`, `exportAsJson`
- `src/lib/useCollection.js` — hook atual com `getFullList`; a paginação precisa de um novo hook ou extensão

### Schema (Phase 17)
- `.planning/phases/17-schema-v3-status-can-nico/` — planos 17-01, 17-02, 17-03 definem os campos novos (`copied_for_flow_at`, `caption`, `last_used_at`, `use_count`, `cta_type`, `scenario_type`, `camera_type`) e o enum canônico de status

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `buildMarkdown(list)` em `ProductionQueue.jsx` — gera EXPORT_INSTRUCTION + prompts agrupados por página em formato Flow agent. **Reutilizar diretamente** para o "Copiar N".
- `formatPromptForExport(finalPrompt, seq, slot)` — função pura, sem dependência de estado. Reutilizável.
- `useRealtimeCollection(name, { filter, onEvent, onConnect })` — hook estável com cleanup correto para Strict Mode e HMR. Wired na Queue. Usar no Calendar também.
- `copyToClipboard(text)` em `exportUtils.js` — wrapper existente (verificar se é async/clipboard API).
- `effectiveStatus(p)` pattern — mapa de overrides otimistas `pending[id]?.status ?? p.status`. Preservar ao refatorar paginação.
- `pbDateOnly(production_date)` — normalização de data.

### Established Patterns
- **Optimistic mutation:** `pending` overrides map + try/catch + rollback + `setInlineError` — padrão D-09 #4, documentado no cabeçalho da Queue.
- **Status enum:** `generated / video_ready / posted / rejected` (Phase 17) — usar apenas esses valores.
- **Auxiliary fetches:** múltiplos `useCollection` paralelos, erros de auxiliares não bloqueiam o primário.
- **Loading/Error guards:** `if (lPrompts) return <LoadingState>`, `if (ePrompts) return <ErrorState>` — padrão D-09 #1 #2.

### Integration Points
- Queue: paginação precisa substituir (ou envolver) o `useCollection('generated_prompts')` atual por uma variante com `getList` + página + filtros server-side.
- Dashboard: precisa adicionar `useCollection('posting_slots')`, `useCollection('speeches')` (para count do pool), `useCollection('competitor_refs')` (para count + timestamp).
- Calendar: adicionar handler de clique nos dias com `useNavigate('/queue?date=...')`.
- Router: verificar se a Queue já lê `URLSearchParams` (provável que não — hoje só tem state local de filtros).

</code_context>

<specifics>
## Specific Ideas

- O botão "Copiar N" por dia deve ficar **visivelmente próximo** ao "Marcar tudo postado" no cabeçalho do grupo de data — mesma linha, mesma hierarquia visual.
- A lógica de "próximos N" por dia: filtrar o array do dia por `status === 'generated'`, ordenar por `slotMinutes(p)` (função já existe na Queue), pegar `slice(0, 5)`.
- Dashboard "próximos 5": link textual "5 prompts prontos → ver na Queue" com `Link` do react-router para `/queue?date=<hoje>`.
- Speech pool count: depende de como o researcher/planner definir "disponível" (nunca usado = `use_count === 0`? ou nunca usado = sem `last_used_at`?). Deixar para o researcher checar o schema exato do Phase 17.
- Competitor_refs "última atualização": `max(created)` ou `updated` dos registros na collection `competitor_refs`.

</specifics>

<deferred>
## Deferred Ideas

- **Semana iniciando na segunda no Calendar** — mencionado em FIX-10, pertence à Phase 24 (Hardening Restante). Não incluir aqui.
- **Realtime no Dashboard** — não selecionado. Dashboard fica snapshot + refresh manual. Realtime pode ser reavaliado em v4 se o Alex quiser.
- **Copiar todos os dias de uma vez** — não discutido, fora do escopo. Seria uma nova feature para v4.

</deferred>

---

*Phase: 18-Fluxo de Produção (Queue / Calendar / Dashboard)*
*Context gathered: 2026-06-11*
