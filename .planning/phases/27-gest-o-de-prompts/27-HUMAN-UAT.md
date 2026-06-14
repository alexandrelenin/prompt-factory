---
status: passed
phase: 27-gest-o-de-prompts
source: [27-VERIFICATION.md]
started: 2026-06-13
updated: 2026-06-14
---

## Current Test

[all resolved]

## Tests

### 1. Teste E2E de geração reflete prompt editado em ≤60s (Success Criterion 3 / PROMPT-03)
expected: Editar um prompt (ex.: "Falas/speeches") no app staging → Salvar → aguardar ~60s → gerar 1 fala via /bulk ou /generator → confirmar nos logs do Express (`docker logs <prompt-factory-api> | tail`) que o texto editado chegou à OpenAI (sem restart do container). Depois "Restaurar Padrão" → aguardar ~60s → nova geração volta ao texto de fábrica.
result: PASSED (Claude-driven 2026-06-14, staging) — substituí o prompt `speeches` no PB por uma instrução determinística ("speech_text = HOLA_MUNDO_27UAT") → /api/generate-speeches retornou exatamente `HOLA_MUNDO_27UAT`, provando que o prompt EDITADO do PB é usado (não o `SPEECHES_FACTORY`). Prompt restaurado ao baseline depois (sem restart do Express). **Nota:** `getSystemPrompt` é stale-while-revalidate (server.js:689) — a 1ª request após >60s retorna o valor antigo e dispara o refresh async; o prompt novo só aparece a partir da 2ª request. Testar com warm-up + 2ª geração.

## Summary

total: 1
passed: 1
issues: 0
pending: 0
skipped: 0
blocked: 0

## Gaps
