---
status: partial
phase: 28-gest-o-de-modelos
source: [28-VERIFICATION.md]
started: 2026-06-13
updated: 2026-06-14
---
<!-- 3/4 verified (Claude-driven, staging); 1 blocked on a 2nd non-OpenAI API key (item 4 / MODEL-04). -->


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
result: PASSED (Claude-driven 2026-06-14, staging) — criei um provider ativo (type=speeches, model=gpt-4o-mini, env_key_name=OPENAI_API_KEY) e gerei speeches: `getActiveProvider('speeches')` pegou o registro SEM restart do Express (ausência do log "no active provider for type=speeches — using OpenAI fallback", que aparece quando não há provider; geração 200 via gpt-4o-mini). Roteamento dinâmico por registro do PB confirmado. Provider de teste deletado depois. Caveat: testado com provider OpenAI-compatível (mesma base, model diferente); um provider de outro vendor cai no item 4 (precisa 2ª key).

### 4. Degradação json_object E2E (MODEL-04)
expected: Com provider real não-OpenAI (supportsStructuredOutput=false), geração degrada para json_object + validação pós-parse; nenhum dado inválido gravado no PB. Requer provider + key reais.
result: BLOCKED — requer provider real não-OpenAI + 2ª API key no env do Express (ex.: OPENROUTER_API_KEY). Código verificado estaticamente (inferStructuredOutputSupport por base_url + validateAndFilter* pós-parse). Reabrir quando houver a 2ª key.

## Summary

total: 4
passed: 3
issues: 0
pending: 0
skipped: 0
blocked: 1

## Gaps
