---
status: partial
phase: 20-varia-o-de-gera-o-scenario-type-camera-type-quota-cat-logo
source: [20-VERIFICATION.md]
started: 2026-06-12T18:30:00Z
updated: 2026-06-12T18:30:00Z
---

## Current Test

Aguardando teste humano do item 2 (speaker=companion com dado real).

## Tests

### 1. Quota non-solo no BulkGenerator (1–2 de 5)
expected: Ao menos 1 prompt menciona cena de movement/vehicle/situational_character; spec de câmera compatível com o tipo (movement → walk spec); nenhum erro de console
result: passed — verificado via browser automation (Playwright) em prod no deploy 29367f2 (pós-fix CR-01): persona Mateo, 5 prompts → 4 solo com "Standard Veo3 Selfie" (standard) + 1 movement (Horse Riding) com "Cinematic Walk / Action" (walk). Sem erros novos de console. Evidência: screenshots em .playwright-cli/ e output/playwright/. Nota: logo após o login, o primeiro batch pode usar spec fallback standard antes dos technical_specs hidratarem — degrada graciosamente.

### 2. Fala atribuída ao acompanhante (speaker=companion)
expected: Cenário com speaker=companion gera prompt com fala atribuída ao acompanhante e companionBlock com descrição mínima anti identity-drift
result: [pending] — não existe cenário com speaker=companion no banco prod (campo novo; o re-tag dos 456 não preenche speaker). Para testar: criar/editar uma cena situacional com speaker=companion (ex.: cena com a filha) e gerar prompt no BulkGenerator ou PromptGenerator.

### 3. Badges de camera_type na tela TechnicalSpecs
expected: Cards das 4 specs mostram badges (standard, companion, dialogue, walk)
result: passed — verificado via browser automation em prod: badges standard/companion/dialogue/walk visíveis nos 4 cards após PATCH dos campos. Evidência: screenshot .playwright-cli/page-2026-06-12T17-22-47-617Z.png.

## Summary

total: 3
passed: 2
issues: 0
pending: 1
skipped: 0
blocked: 0

## Gaps
