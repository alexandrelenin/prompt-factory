---
status: partial
phase: 27-gest-o-de-prompts
source: [27-VERIFICATION.md]
started: 2026-06-13
updated: 2026-06-13
---

## Current Test

[awaiting human testing]

## Tests

### 1. Teste E2E de geração reflete prompt editado em ≤60s (Success Criterion 3 / PROMPT-03)
expected: Editar um prompt (ex.: "Falas/speeches") no app staging → Salvar → aguardar ~60s → gerar 1 fala via /bulk ou /generator → confirmar nos logs do Express (`docker logs <prompt-factory-api> | tail`) que o texto editado chegou à OpenAI (sem restart do container). Depois "Restaurar Padrão" → aguardar ~60s → nova geração volta ao texto de fábrica.
result: [pending — deferido por custo de chamada OpenAI; aprovado por Alex em 2026-06-13]

## Summary

total: 1
passed: 0
issues: 0
pending: 1
skipped: 0
blocked: 0

## Gaps
