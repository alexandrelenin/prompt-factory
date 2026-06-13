---
status: passed
phase: 20-varia-o-de-gera-o-scenario-type-camera-type-quota-cat-logo
source: [20-VERIFICATION.md]
started: 2026-06-12T18:30:00Z
updated: 2026-06-13T00:45:00Z
---

## Current Test

Resolvido 2026-06-13 — item 2 (speaker=companion) verificado ao vivo após a Phase 25 (F2) habilitar o writer.

## Tests

### 1. Quota non-solo no BulkGenerator (1–2 de 5)
expected: Ao menos 1 prompt menciona cena de movement/vehicle/situational_character; spec de câmera compatível com o tipo (movement → walk spec); nenhum erro de console
result: passed — verificado via browser automation (Playwright) em prod no deploy 29367f2 (pós-fix CR-01): persona Mateo, 5 prompts → 4 solo com "Standard Veo3 Selfie" (standard) + 1 movement (Horse Riding) com "Cinematic Walk / Action" (walk). Sem erros novos de console. Evidência: screenshots em .playwright-cli/ e output/playwright/. Nota: logo após o login, o primeiro batch pode usar spec fallback standard antes dos technical_specs hidratarem — degrada graciosamente.

### 2. Fala atribuída ao acompanhante (speaker=companion)
expected: Cenário com speaker=companion gera prompt com fala atribuída ao acompanhante e companionBlock com descrição mínima anti identity-drift
result: passed (2026-06-13, após Phase 25/F2 habilitar o writer) — criei uma cena situational_character com speaker=companion (select "Quem fala" → Acompanhante), gerei prompt no PromptGenerator com a spec "Daughter Selfie" (camera_type=companion); o prompt Veo3 saiu com `**tipo:** cena com acompanhante`, `**fala (companion):** "..." *(o acompanhante fala; protagonista reage...)*` e o `**companion:** [personagem secundário genérico — sem identidade fixa...]`. Cena de teste deletada (0 sobras).

### 3. Badges de camera_type na tela TechnicalSpecs
expected: Cards das 4 specs mostram badges (standard, companion, dialogue, walk)
result: passed — verificado via browser automation em prod: badges standard/companion/dialogue/walk visíveis nos 4 cards após PATCH dos campos. Evidência: screenshot .playwright-cli/page-2026-06-12T17-22-47-617Z.png.

## Summary

total: 3
passed: 3
issues: 0
pending: 0
skipped: 0
blocked: 0

## Gaps
