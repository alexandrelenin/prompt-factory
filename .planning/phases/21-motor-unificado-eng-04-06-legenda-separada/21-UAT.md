---
status: complete
phase: 21-motor-unificado-eng-04-06-legenda-separada
source: [21-01-SUMMARY.md, 21-02-SUMMARY.md]
started: 2026-06-12T19:45:00Z
updated: 2026-06-12T20:00:00Z
---

## Current Test

[testing complete]

## Tests

### 1. Gerar prompt manual — dois textareas visíveis (toggle IA desativado)
expected: |
  Selecionar página/persona/cenário/fala/outfit/spec e clicar "Generate Prompt" com toggle "Legenda IA" desativado.
  Card "Prompt Gerado" exibe o texto do prompt Veo3 (sem seção LEGENDA).
  Card "Legenda" aparece abaixo com caption template gerado por generateCaption.
  Dois botões Copiar independentes funcionam.
result: pass

### 2. Toggle Legenda IA — caminho ativo
expected: |
  Ativar toggle "Legenda IA" e clicar "Generate Prompt".
  Loader aparece junto ao label "Legenda IA" enquanto fetch está em andamento.
  Textarea de legenda atualiza com resposta da IA após completar.
result: pass

### 3. Random Generate — caption template, nunca IA
expected: |
  Com toggle "Legenda IA" ativado, clicar "Random Generate".
  Caption preenchido com resultado template (result.caption de generateRandomPrompt).
  DevTools Network: nenhuma request para /api/generate-captions.
result: pass

### 4. Save para PocketBase — dois campos distintos gravados
expected: |
  Gerar prompt e clicar "Save" (ou "Mark as Used").
  PB admin UI → collection generated_prompts → registro mais recente:
  Campo final_prompt contém só o texto do prompt Veo3 (sem "📱 LEGENDA PARA O REELS").
  Campo caption contém a legenda separada (template ou IA). Ambos não-vazios.
result: pass

## Summary

total: 4
passed: 4
issues: 0
pending: 0
skipped: 0

## Gaps

[none]
