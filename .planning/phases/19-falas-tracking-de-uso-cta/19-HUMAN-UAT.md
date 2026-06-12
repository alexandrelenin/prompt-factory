---
status: partial
phase: 19-falas-tracking-de-uso-cta
source: [19-VERIFICATION.md]
started: 2026-06-12T16:30:00Z
updated: 2026-06-12T16:30:00Z
---

## Current Test

[awaiting human testing]

## Tests

### 1. Fluxo "Gerar falas com IA" na tela Speeches (com chamada real à OpenAI)
expected: Ao gerar falas com IA na tela Speeches, o save exibe contagem progressiva "X de Y salvas", e cada fala salva chega ao PocketBase com `cta_type` preenchido (um de: pergunta_ab, opiniao_direta, experiencia, desafio — máx ~20% desafio) vindo do server.js.
result: [pending]

### 2. Badge "IA" no BulkGenerator com IA ativa
expected: Gerando um lote com "IA Ativada", os prompts cujas falas vieram da rodada IA exibem o badge "IA" no result row durante a sessão; falas IA da rodada têm prioridade no sorteio (camada 0) respeitando filtros de slot.
result: [pending]

## Summary

total: 2
passed: 0
issues: 0
pending: 2
skipped: 0
blocked: 0

## Gaps
