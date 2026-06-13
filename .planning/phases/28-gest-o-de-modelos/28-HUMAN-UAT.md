---
status: partial
phase: 28-gest-o-de-modelos
source: [28-VERIFICATION.md]
started: 2026-06-13
updated: 2026-06-13
---

## Current Test

[awaiting human testing]

## Tests

### 1. Criação de provider e listagem (MODEL-01)
expected: Na página "Modelos IA" (/ai-providers, admin), criar um provider (name/base_url/model/env_key_name/generation_type) → registro aparece na lista sem reload; regex client-side rejeita env_key_name minúsculo.
result: PASSED (Claude-driven 2026-06-13, staging) — criado "OpenRouter (teste 28)" via UI, apareceu na lista sem reload (counter 1 cadastrado); toggle ativar/desativar funciona; "Key: ***" mascara env_key_name na lista. Provider de teste deletado após verificação (delete admin → 204, 0 restantes).

### 2. Network tab: nenhuma chave de API (MODEL-03)
expected: Inspecionar o payload do PB em /ai-providers no Network tab → só name/base_url/model/env_key_name/generation_type/is_active/id; nenhum api_key/secret.
result: PASSED (Claude-driven 2026-06-13) — payload PB retorna apenas name/base_url/model/env_key_name/generation_type/is_active/id/collectionId/collectionName; nenhum campo api_key/secret/token. env_key_name é só o NOME ("OPENROUTER_API_KEY").

### 3. Roteamento dinâmico sem restart (MODEL-02, E2E)
expected: Trocar o provider ativo no PB → próxima geração (≤60s) usa o novo provider sem restart do Express. Custa chamada ao provider.
result: PARTIAL (2026-06-13) — verificado que geração funciona via fallback OpenAI sem provider ativo E com provider ativo mal-configurado (env var não setada → degrada, HTTP 200, log "[provider] ... using OpenAI fallback"). Roteamento para um provider real DIFERENTE do OpenAI não testado: requer uma 2ª key real no env do Express (ex.: OPENROUTER_API_KEY). [pending — real provider]

### 4. Degradação json_object E2E (MODEL-04)
expected: Com provider real não-OpenAI (supportsStructuredOutput=false), geração degrada para json_object + validação pós-parse; nenhum dado inválido gravado no PB. Requer provider + key reais.
result: [pending — requer provider real não-OpenAI + key; código verificado estaticamente (inferStructuredOutputSupport + validateAndFilter*)]

## Summary

total: 4
passed: 2
issues: 0
pending: 2
skipped: 0
blocked: 0

## Gaps
