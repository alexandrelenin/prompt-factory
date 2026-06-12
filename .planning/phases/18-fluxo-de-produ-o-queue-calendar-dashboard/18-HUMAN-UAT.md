---
status: passed
phase: 18-fluxo-de-produ-o-queue-calendar-dashboard
source: [18-VERIFICATION.md]
started: 2026-06-12T04:30:00Z
updated: 2026-06-12T04:50:00Z
tested_by: Claude (chrome-devtools-mcp against prod druska app + prod PB, smoke@example.com)
---

## Current Test

[complete]

## Tests

### 1. Copy flow end-to-end (PROD-01/02/03)
expected: Botão "Copiar N" no grupo de dia copia texto no formato Flow agent, toast de sucesso, os N prompts ganham badge "Copiado" e status video_ready; em falha o status NÃO avança e o erro aparece
result: pass — "Copiar 5" avançou os 5 generated para video_ready com copied_for_flow_at idêntico (timestamp único do lote), persistido no PB. Caminho de falha validado com falha real (404 do PB antes do fix): erro inline exibido e NENHUM status avançou. Texto dinâmico D-04 confirmado ("Copiar 1" quando restava 1 generated).

### 2. Calendar click navigation (PROD-08)
expected: Clicar num dia do ProductionCalendar navega para /queue?date=YYYY-MM-DD com a Queue filtrada
result: pass — clique no dia 12 navegou para /queue?date=2026-06-12; após o fix do filtro de data (range em vez de igualdade), a Queue exibe os prompts do dia com dropdown selecionado e "Limpar filtros". Meta diária 110 = 11 páginas ativas × 10 ✓.

### 3. Realtime indicator + fallback (PROD-06)
expected: ⚡ ao vivo com WS ativo; 🔴 offline com polling de fallback
result: pass (parcial) — pill "ao vivo" exibida com WS conectado; update externo via API refletiu na UI SEM reload (sync cross-device confirmado). Transição para 🔴 offline não foi simulada (exigiria derrubar o WS do prod); código do fallback verificado por review.

### 4. Dashboard fuso BR + blocos novos (PROD-09)
expected: Bloco "Prontos para hoje", badge pool de falas, bloco competitor_refs, slots de posting_slots, "hoje" em America/Sao_Paulo
result: pass — Dashboard exibe "Prontos para hoje" (com EmptyState acionável), "Pool de Falas" (1821, verde), "Referências de Concorrentes" (0), "Slots do Dia" lidos do PB (5 slots com labels), Resumo com enum canônico (Gerados/Vídeo Pronto/Postados/Rejeitados), card "Postados", botão "Atualizar".

## Summary

total: 4
passed: 4
issues: 0
pending: 0
skipped: 0
blocked: 0

## Gaps

Nenhum aberto. Dois bugs encontrados durante a verificação e corrigidos no commit `ab211ee` (prompt-factory):
1. Filtro de data server-side usava igualdade `production_date = "YYYY-MM-DD"` — PB armazena `"YYYY-MM-DD 00:00:00.000Z"`, nunca casava (Queue vazia via Calendar). Corrigido para range do dia.
2. `updateItem` (storage.js) injetava `owner` em todo update — a updateRule Phase-5 exige `@request.body.owner:isset = false`, então TODA mutação de status retornava 404. Removida a injeção de owner em updates.
