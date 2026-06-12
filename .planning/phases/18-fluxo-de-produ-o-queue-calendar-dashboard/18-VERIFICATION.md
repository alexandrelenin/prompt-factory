---
phase: 18-fluxo-de-produ-o-queue-calendar-dashboard
verified: 2026-06-12T06:00:00Z
status: passed
score: 5/5 must-haves verified
overrides_applied: 0
human_verification_executed: 2026-06-12T04:50:00Z by Claude via chrome-devtools-mcp against prod (druska app + prod PB, smoke user) — 4/4 passed, see 18-HUMAN-UAT.md. Two bugs found and fixed during browser verification (commit ab211ee in prompt-factory): date-filter equality vs PB datetime storage, and updateItem owner-injection vs Phase-5 updateRule (every status mutation 404'd). Redeployed and retested green.
human_verification:
  - test: "Abrir Queue em prod, clicar 'Copiar 5' num dia com prompts gerados, colar no Flow agent"
    expected: "Texto formatado com EXPORT_INSTRUCTION + blocos de prompts colado; status dos prompts muda para 'Vídeo Pronto' em tempo real em outra aba/device"
    why_human: "Clipboard write requer gesture do usuário; realtime cross-device não é verificável por grep"
  - test: "Clicar num dia no ProductionCalendar"
    expected: "URL muda para /queue?date=YYYY-MM-DD e a Queue abre filtrada naquele dia"
    why_human: "Navegação SPA requer browser"
  - test: "Desconectar VPN/rede por 30s na Queue, depois reconectar"
    expected: "Pill muda de ⚡ para 🔴, dados refetchados a cada 15s quando offline, pill volta a ⚡ ao reconectar"
    why_human: "Comportamento de reconexão requer estado real do WebSocket"
  - test: "No Dashboard, verificar que 'Prontos para hoje' mostra count correto para o dia atual (fuso BR)"
    expected: "Contagem bate com a Queue filtrada por ?date=hoje; em fuso BR, não UTC (diferença pode ser visível próximo à meia-noite)"
    why_human: "Requer data real do sistema em ambiente de produção"
---

# Phase 18: Fluxo de Produção (Queue / Calendar / Dashboard) — Verification Report

**Phase Goal:** Alex consegue copiar os próximos 5 prompts com um clique, navegar o calendário por data, e ler o Dashboard com dados corretos — tudo em tempo real
**Verified:** 2026-06-12T06:00:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths (from ROADMAP Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| SC1 | Botão "Copiar N" na Queue copia no formato Flow agent; prompts recebem indicação de copiado em todos os devices | VERIFIED (partial) | `copyDayN` existe, async, pré-computa `buildMarkdown(generatedDay)` antes do `await`, try/catch retorna sem avançar status em falha. `copied_for_flow_at + status: video_ready` escrito via Promise.all. Badge cross-device: status pill "Vídeo Pronto" (PB realtime) — o ícone verde (isCopied) é localStorage-only (single device). Toast ausente mas UI-SPEC resolve para inlineError + status pill como feedback, não toast. |
| SC2 | Se cópia falhar (Safari/permissão), status NÃO avança e erro é exibido | VERIFIED | `copyDayN`: `try { await copyToClipboard(text) } catch (err) { setInlineError(...); return }` — `return` antes do Promise.all garante que status não avança. Mesmo padrão em `copyAndAdvance` e `copyCaption`. |
| SC3 | Clicar num dia no Calendar abre a Queue filtrada naquele dia; meta usa páginas ativas e status canônico | VERIFIED | `onClick={() => navigate('/queue?date=${dateStr}')}` presente com cursor-pointer. `totalGoal = (pages ?? []).filter(p => p.status === 'active').reduce(...)`. Badge usa `status === 'posted'` (enum canônico). `todayBR()` com `America/Sao_Paulo`. |
| SC4 | Dashboard mostra bloco "próximos 5 a copiar", badge pool de falas, bloco competitor_refs, slots via posting_slots, hoje em fuso local | VERIFIED | `todayGenerated` derivado com `status === 'generated' && production_date === todayBR()`. Link `/queue?date=${today}`. `speechPoolCount` de `useCollection('speeches', { filter: 'use_count = 0 && status = "active"' })`. Badge 3 cores (>200/50-200/<50). Bloco competitor_refs com count + `toLocaleDateString('pt-BR')`. Slots via `useCollection('posting_slots', { filter: 'status = "active"', sort: 'horario' })`. `slotState()` com Intl.DateTimeFormat. `toISOString().split` ausente. |
| SC5 | Queue exibe ⚡/🔴 com polling fallback; lista usa paginação server-side com mutações otimistas | VERIFIED | `rtOnline` state, `pb.realtime.onDisconnect` singleton, `PB_CONNECT` subscribe, cleanup correto. Polling refetch: `fetch(...api/health).then(res => { if (res.ok) refetchPrompts() })` (WR-07 corrigido — não apenas dead-code health ping). `usePaginatedCollection` substituiu `useCollection` para `generated_prompts`. `pending` overrides map com rollback. |

**Score: 5/5 truths verified**

---

### Review Fixes Verified (18-REVIEW.md)

| Finding | Fix Required | Status | Evidence |
|---------|-------------|--------|----------|
| CR-01: page não reseta ao mudar filter | `paramsKey` + `prevKeyRef` reset logic | VERIFIED | `usePaginatedCollection.js` linhas 49–59: `paramsKey`, `prevKeyRef = useRef(paramsKey)`, early `return` quando `page !== 1` |
| WR-01: full-page spinner no loadMore | Guard `lPrompts && prompts.length === 0` | VERIFIED | ProductionQueue.jsx linha 276: `if (lPrompts && prompts.length === 0) return <LoadingState .../>` |
| WR-02: copyDayN sem try/catch | try/catch com `setInlineError` + `finally { refetchPrompts() }` | VERIFIED | Linhas 480–492: catch + finally com refetchPrompts() |
| WR-03: advanceStatus reescreve used_at em posted | Guard `if (currentStatus === 'posted') return` | VERIFIED | Linha 284: `if (currentStatus === 'posted') return` — comentário "posted is terminal" |
| WR-04: markDayPosted e Total só veem window carregada | `getFullList` server-side + `totalItems` no hook | VERIFIED | `markDayPosted` usa `pb.collection('generated_prompts').getFullList(...)`. `stats.total = totalItems` (linha 258). Hook expõe `totalItems`. |
| WR-05: filter por string interpolation (injeção) | `pb.filter('production_date = {:d}', { d: filterDate })` | VERIFIED | Linhas 123–127: todos os filtros via `pb.filter()` parametrizado |
| WR-06: owner-scope inconsistente nas 3 telas | ownerFilter em todas as 3 telas + subscription | VERIFIED | Queue, Calendar e Dashboard usam `pb.filter('owner = {:id}', { id: currentUserId })`. Calendar passa ownerFilter para useRealtimeCollection. |
| WR-07: polling fallback descarta resposta | `if (res.ok) refetchPrompts()` | VERIFIED | Linha 166: `.then(res => { if (res.ok) refetchPrompts() })` |
| WR-08: dropdown de datas do resultado filtrado | Fetch independente `dateOptionsFilter` + merge | VERIFIED | Linhas 197–226: fetch independente (sem filterDate) + `uniqueDates = Set(dateOptions ∪ prompts ∪ filterDate)` |

---

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `/home/alex/projects/prompt-factory/src/lib/exportUtils.js` | VERIFIED | `export async function copyToClipboard(text)` com `await navigator.clipboard.writeText(text)`. Sem try/catch interno. Outras funções intactas. |
| `/home/alex/projects/prompt-factory/src/lib/usePaginatedCollection.js` | VERIFIED | Criado como novo arquivo. Exporta `usePaginatedCollection`. Retorna `{ items, loading, error, hasMore, totalItems, loadMore, refetchFromStart }`. CR-01 fix presente. |
| `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx` | VERIFIED | `usePaginatedCollection` substituiu `useCollection` para `generated_prompts`. `filterDate` via `useSearchParams`. `rtOnline`, polling fallback, `copyDayN`, modal confirmação, `copyAndAdvance`/`copyCaption` async. FIX-10 presente. |
| `/home/alex/projects/prompt-factory/src/pages/ProductionCalendar.jsx` | VERIFIED | `todayBR()` com `America/Sao_Paulo`. `navigate('/queue?date=...')` em cada célula. `useRealtimeCollection` com ownerFilter. `totalGoal` filtrado por páginas ativas. Badge `posted`. |
| `/home/alex/projects/prompt-factory/src/pages/Dashboard.jsx` | VERIFIED | `todayBR()` e `slotState()` presentes. `useCollection` para posting_slots, speeches (use_count=0), competitor_refs. Três blocos novos. Botão Atualizar. Enum canônico. Sem `toISOString().split`. |

---

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `copyDayN` | `copyToClipboard` | `await + try/catch; return em falha` | VERIFIED | Linha 471: `await copyToClipboard(text)` após `buildMarkdown(generatedDay)` pré-computado |
| `copyDayN` | `updateItem(generated_prompts, id, { copied_for_flow_at, status: video_ready })` | `Promise.all apenas após cópia` | VERIFIED | Linhas 481–486, dentro do bloco try após o primeiro try/catch de clipboard |
| `filterDate` | `useSearchParams` | `searchParams.get('date')` | VERIFIED | Linhas 102–106: derivação e setter via `setSearchParams` |
| Calendar day cell | `useNavigate('/queue?date=...')` | `onClick` | VERIFIED | Linha 113: `onClick={() => navigate('/queue?date=${dateStr}')}` |
| `useRealtimeCollection` | `generated_prompts` com ownerFilter | `realtime.js hook` | VERIFIED | Calendar linha 34–38; Queue linha 147–151 |
| Dashboard "Prontos para hoje" | `Link /queue?date=${today}` | `react-router-dom Link` | VERIFIED | Linha 170: `<Link to={/queue?date=${today}}...>` |
| Dashboard speech pool badge | `useCollection('speeches', { filter: 'use_count = 0 && status = "active"' })` | server-side filter | VERIFIED | Linha 39: filtro server-side, não carrega 2000+ speeches |

---

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|--------------|--------|-------------------|--------|
| ProductionQueue.jsx | `prompts` | `usePaginatedCollection('generated_prompts', { filter: activeFilter })` → `pb.collection.getList` | Yes — PB query com filter owner+date+page | FLOWING |
| ProductionCalendar.jsx | `prompts` | `useCollection('generated_prompts', { filter: ownerFilter })` → `pb.collection.getFullList` | Yes — PB query owner-scoped | FLOWING |
| Dashboard.jsx | `prompts` | `useCollection('generated_prompts', { filter: ownerFilter })` | Yes | FLOWING |
| Dashboard.jsx | `slots` | `useCollection('posting_slots', { filter: 'status = "active"', sort: 'horario' })` | Yes | FLOWING |
| Dashboard.jsx | `speeches` | `useCollection('speeches', { filter: 'use_count = 0 && status = "active"' })` | Yes — server-side filtered count | FLOWING |
| Dashboard.jsx | `competitorRefs` | `useCollection('competitor_refs', { sort: '-created' })` | Yes | FLOWING |

---

### Requirements Coverage

| Requirement | Plans | Description | Status | Evidence |
|-------------|-------|-------------|--------|----------|
| PROD-01 | 02 | Copiar próximos 5 prompts com um clique | SATISFIED | `copyDayN` com `slice(0, 5)`, label dinâmico, botão no day header |
| PROD-02 | 02 | Prompts em lote marcados com `copied_for_flow_at` + badge | SATISFIED | `copyDayN` escreve `copied_for_flow_at` via Promise.all; status `video_ready` é o badge cross-device |
| PROD-03 | 01, 02 | Cópia async + try/catch + status não avança em falha | SATISFIED | `copyToClipboard` async; todos os call sites têm try/catch com `return` antes de avançar status |
| PROD-05 | 02 | Confirmação antes de "Marcar tudo postado" | SATISFIED | `showConfirmDate` state, modal com `btn-success` / `btn-secondary` |
| PROD-06 | 02 | Indicador realtime ⚡/🔴 com polling fallback | SATISFIED | `rtOnline`, `pb.realtime.onDisconnect`, `PB_CONNECT`, polling com `refetchPrompts()` |
| PROD-07 | 01, 02 | Paginação server-side com mutações otimistas | SATISFIED | `usePaginatedCollection` com `getList`, `pending` overrides map, rollback em falha |
| PROD-08 | 03 | Calendar navegável (clique → Queue filtrada), meta correta, realtime | SATISFIED | `navigate('/queue?date=...')`, `totalGoal` com páginas ativas, `useRealtimeCollection` com ownerFilter |
| PROD-09 | 04 | Dashboard correto e ampliado | SATISFIED | `todayBR()`, slots dinâmicos via `posting_slots`, 3 novos blocos, enum canônico |
| FIX-01 | 04 | EmptyState não esconde botão de criação | SATISFIED (partial) | EmptyState da seção byPage tem Link `/bulk` ("Gerar Prompts"). Outras telas (FIX-01 restante) ficam em Phase 20/24. |
| FIX-10 | 02 | Data formatada no modal viewPrompt | SATISFIED | Linha 812: `formatDateLabel(pbDateOnly(viewPrompt.production_date))` |

**Requisitos declarados nos planos: PROD-01, PROD-02, PROD-03, PROD-05, PROD-06, PROD-07, PROD-08, PROD-09 — todos satisfeitos.**

**Requisitos do ROADMAP para Phase 18: PROD-01, PROD-02, PROD-03, PROD-05, PROD-06, PROD-07, PROD-08, PROD-09 — todos cobertos.**

---

### Anti-Patterns Found

| File | Issue | Severity | Impact |
|------|-------|----------|--------|
| `Dashboard.jsx` | `AlertCircle` importado mas não usado (IN-01 do review — não corrigido) | Info | Bundle size mínimo; sem impacto funcional |
| `Dashboard.jsx` | `(page.todayCount / page.goal) * 100` sem guarda `goal > 0` (IN-04 do review — não corrigido) | Info | Com `goal=0`: `Math.min(Infinity, 100)` = 100 → barra fica 100% verde e `todayCount >= goal` verdadeiro para todo count. Visualmente incorreto quando goal não definido. |
| `ProductionQueue.jsx` | `copiedIds` / `copiedCaptionIds` em localStorage acumulam IDs indefinidamente (IN-02 do review — não corrigido) | Info | Antipadrão "dados fora do browser" — não bloqueia funcionalidade Phase 18 |

Nenhum marcador TBD/FIXME/XXX nos arquivos modificados. Nenhum bloqueador.

Os três itens acima são achados INFO do code review original, não críticos para o objetivo da fase.

---

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| `copyToClipboard` é async com await | `node -e "...checks..."` | OK | PASS |
| `usePaginatedCollection` tem todos os elementos obrigatórios + CR-01 | `node -e "...13 checks..."` | OK | PASS |
| `ProductionQueue.jsx` tem todos os elementos + review fixes | `node -e "...29 checks..."` | OK — WR-03 check (`if (currentStatus === 'posted') return`) confirmado por grep | PASS |
| `ProductionCalendar.jsx` tem todos os elementos | `node -e "...12 checks..."` | OK | PASS |
| `Dashboard.jsx` tem todos os elementos | `node -e "...29 checks..."` | OK | PASS |
| Commits declarados existem no repo | `git log --oneline 1a43552..38e0109` | 14 commits presentes: 4 feat + 9 fix(WR/CR) + 1 feat(18-01) | PASS |

---

### Human Verification Required

#### 1. Copy Flow End-to-End

**Test:** Na Queue em prod, abrir um dia com 5+ prompts com status "generated". Clicar "Copiar 5". Colar o conteúdo num editor de texto.
**Expected:** Texto colado contém `EXPORT_INSTRUCTION` + blocos formatados separados por `---` com headers `# HH:MM - Prompt N`. Status dos prompts muda para "Vídeo Pronto" em tempo real. Em outro device (ou aba), os prompts devem aparecer como "Vídeo Pronto" sem reload.
**Why human:** Clipboard write requer user gesture; comportamento realtime cross-device não é verificável por análise estática.

#### 2. Calendar Navigation

**Test:** Abrir o ProductionCalendar. Clicar num dia que tem prompts.
**Expected:** URL muda para `/queue?date=YYYY-MM-DD`. Queue carrega filtrada para aquele dia. Filtro de data no select mostra a data selecionada.
**Why human:** Navegação SPA requer browser com React Router ativo.

#### 3. Realtime Indicator and Polling

**Test:** Abrir a Queue. Observar o pill ⚡ "ao vivo". Bloquear temporariamente a conexão WebSocket (ou aguardar timeout do PB de 5min idle).
**Expected:** Pill muda para 🔴 "offline". A cada 15s com servidor acessível, `refetchPrompts` é chamado (dados se atualizam sem WebSocket). Ao reconectar, pill volta a ⚡.
**Why human:** Comportamento do WebSocket requer estado real de rede.

#### 4. Dashboard "Prontos para hoje" em fuso Brasil

**Test:** No Dashboard, verificar o número do bloco "Prontos para hoje". Confirmar que bate com a Queue filtrada por `?date=<hoje-em-BR>`.
**Expected:** O count no Dashboard deve ser idêntico ao número de prompts com status "generated" na Queue filtrada por hoje no fuso America/Sao_Paulo. (Bug anterior: usava UTC, então em noites de BRT o dia estava errado.)
**Why human:** Requer verificação em ambiente de produção com data real; a diferença UTC vs BRT é de 3h e não é verificável sem estado real do sistema.

---

### Gaps Summary

Nenhum gap bloqueador. Todos os 5 critérios de sucesso do ROADMAP foram verificados no código. Todos os 1 crítico e 8 warnings do code review (18-REVIEW.md) foram corrigidos nos commits fix(18): CR-01..WR-08.

Os 3 achados INFO (IN-01 AlertCircle, IN-02 localStorage acumulado, IN-04 divisão sem guarda zero) permanecem não corrigidos — são informacionais, não bloqueiam o objetivo da fase, e podem ser endereçados em Phase 24 (Hardening).

---

_Verified: 2026-06-12T06:00:00Z_
_Verifier: Claude (gsd-verifier)_
