---
status: partial
phase: 18-fluxo-de-produ-o-queue-calendar-dashboard
source: [18-VERIFICATION.md]
started: 2026-06-12T04:30:00Z
updated: 2026-06-12T04:30:00Z
---

## Current Test

[awaiting human testing]

## Tests

### 1. Copy flow end-to-end (PROD-01/02/03)
expected: Botão "Copiar N" no grupo de dia copia texto no formato Flow agent (EXPORT_INSTRUCTION + prompts), toast de sucesso, os N prompts ganham badge "Copiado" e status video_ready; em falha de clipboard o status NÃO avança e o erro aparece
result: [pending]

### 2. Calendar click navigation (PROD-08)
expected: Clicar num dia do ProductionCalendar navega para /queue?date=YYYY-MM-DD e a Queue abre filtrada naquele dia
result: [pending]

### 3. Realtime indicator + polling fallback (PROD-06)
expected: Queue exibe ⚡ ao vivo com WebSocket ativo; ao cair, exibe 🔴 offline e o polling /api/health a cada 15s refaz fetch quando o servidor responde
result: [pending]

### 4. Dashboard "Prontos para hoje" fuso BR (PROD-09)
expected: Dashboard mostra bloco "Prontos para hoje" com contagem correta calculada em America/Sao_Paulo, badge do pool de falas com cor por threshold, bloco competitor_refs, e indicador de slot baseado em posting_slots
result: [pending]

## Summary

total: 4
passed: 0
issues: 0
pending: 4
skipped: 0
blocked: 0

## Gaps
