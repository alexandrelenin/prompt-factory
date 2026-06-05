---
phase: 15-catalog-expansion
plan: 04
status: complete
requirements: [CAT-01, CAT-02, CAT-03]
---

# 15-04 SUMMARY — Geração IA do déficit de catálogo

## O que foi feito

**Task 1 — system prompts (deploy prod):** `api/server.js` (repo irmão) estendido para o
`SCENARIO_SYSTEM_PROMPT` emitir `categoria_variedade` + lista de variedade (D-15-01) +
vocabulário `time_of_day` (D-14-01) com balanço de bucket, e o `OUTFIT_SYSTEM_PROMPT` emitir
`dress_code` (4 valores). Commit `c7505ad`, push → Coolify. Smoke test confirmou em prod:
generate-scenarios → `categoria_variedade` + `time_of_day` válidos; generate-outfits → `dress_code`.

**Task 2 — geração em lote.** **Desvio autorizado pelo Alex (2026-06-05):** conteúdo gerado por
**subagentes Claude (Sonnet), sem gpt-4o-mini / sem gasto OpenAI**. 3 subagentes em paralelo
produziram JSON validado; scripts de persistência salvaram em prod via SDK.

- **135 cenas** geradas (chef +9, medico +15, vinhateiro +16, escritor +18, musico +19,
  arquiteto +19, bombeiro +19, carpinteiro +20) — cobertura dos 4 buckets em todo archetype.
- **68 roupas** geradas (rancheiro +3, escritor +6, musico +6, bombeiro +7, arquiteto +8,
  medico +8, vinhateiro +10, chef +10, carpinteiro +10), com `dress_code` (30 casual / 32
  smart-casual / 6 formal).
- 0 erros de criação. Validação prévia: códigos únicos (prefixo `G15-`), `time_of_day` no
  vocabulário D-14-01, archetype/dress_code nos selects válidos.

## Estado final em prod (verificado via superuser token)

- **Todos os 11 archetypes: 30 cenas ativas**, cada um com manhã + tarde + fim-de-tarde + noite.
  Os 3 que não tinham manhã (magnata, musico, vinhateiro) agora têm. → CAT-01, CAT-02 ✓
- **Todos os 11 archetypes: 15 roupas ativas.** → CAT-03 ✓
- Totais: 335 cenas ativas (330 com archetype + 5 legado sem archetype), 165 roupas ativas.

## Artefatos

- `deploy/pocketbase/catalog-generation/generate-scenarios-batch.js` — persistência + validação
- `deploy/pocketbase/catalog-generation/generate-outfits-batch.js` — persistência + validação
- `deploy/pocketbase/catalog-generation/generated-{scenarios,outfits}.json` — conteúdo gerado
- `.env.example`, `package.json`; `.env` e helpers de dedup gitignored

## Notas

- As 97 roupas ativas com `dress_code` vazio são as pré-existentes (originais + triagem) —
  classificação fica para a Wave 5 (15-05, CAT-04).
- server.js agora também serve o "Gerar com IA" da UI com os novos campos.

## Self-Check: PASSED
