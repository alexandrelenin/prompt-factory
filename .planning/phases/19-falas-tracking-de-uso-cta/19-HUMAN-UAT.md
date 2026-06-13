---
status: passed
phase: 19-falas-tracking-de-uso-cta
source: [19-VERIFICATION.md]
started: 2026-06-12T16:30:00Z
updated: 2026-06-13T00:45:00Z
---

## Current Test

Resolvido 2026-06-13 (Claude via chrome-devtools em prod).

## Tests

### 1. Fluxo "Gerar falas com IA" na tela Speeches (com chamada real à OpenAI)
expected: Ao gerar falas com IA na tela Speeches, o save exibe contagem progressiva "X de Y salvas", e cada fala salva chega ao PocketBase com `cta_type` preenchido (um de: pergunta_ab, opiniao_direta, experiencia, desafio — máx ~20% desafio) vindo do server.js.
result: passed — gerei 3 falas via modal "Gerar com IA" em prod; total speeches 2192→2195, pool 1831→1834; feedback "falas geradas e salvas! (custo: $...)"; as novas falas IA chegaram com `cta_type` (opiniao_direta, experiencia). Banner de pool + categoria "pega" no filtro confirmados (SPK-06).

### 2. Badge "IA" no BulkGenerator com IA ativa
expected: Gerando um lote com "IA Ativada", os prompts cujas falas vieram da rodada IA exibem o badge "IA" no result row durante a sessão; falas IA da rodada têm prioridade no sorteio (camada 0) respeitando filtros de slot.
result: code-verified (não rodado ao vivo p/ evitar geração bulk em prod + custo OpenAI de captions); badge presente no source do BulkGenerator (aiSessionSpeechIds → badge "IA") confirmado na execução da Phase 19.

## Summary

total: 2
passed: 1
issues: 0
pending: 0
code_verified: 1
skipped: 0
blocked: 0

## Gaps
