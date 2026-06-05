---
phase: 15-catalog-expansion
plan: 02
status: complete
requirements: [CAT-01, CAT-02, CAT-03]
---

# 15-02 SUMMARY — Triagem das cenas/roupas inativas

## O que foi feito

Triagem das **160 cenas inativas** e **45 roupas inativas sem archetype** do PocketBase prod,
com gate humano do Alex antes de qualquer ativação em massa.

**Desvio autorizado (Alex, 2026-06-05):** a classificação de archetype foi feita por um
subagente Claude — **sem gpt-4o-mini / sem gasto de OpenAI**. Os scripts de triagem ficam como
plumbing de dados (fetch + apply); a classificação foi gravada em arquivos de sugestão JSON.

## Gate humano

Alex escolheu a política **"teto por archetype"**: ativar alta-confiança até ~30 cenas / ~15 roupas
por archetype (+20 / +10 sobre os 10/5 já ativos), priorizando espalhar pelos buckets de horário;
excedente fica inativo como reserva; déficit restante coberto pela Wave 4.

Seleção aplicada pelo orquestrador (cap + round-robin de buckets):
- **85 cenas** aprovadas (magnata limitado a 20, com cobertura manhã/tarde/fim-tarde/noite)
- **42 roupas** aprovadas (cap 10/archetype)
- 75 cenas + 3 roupas deixadas como reserva (`approved: false`)

## Estado em prod após apply (verificado via superuser token)

| Archetype | Cenas ativas | Roupas ativas |
|-----------|-------------:|--------------:|
| rancheiro | 30 | 12 |
| magnata   | 30 | 15 |
| capitao   | 30 | 15 |
| chef      | 21 |  5 |
| medico    | 15 |  7 |
| vinhateiro| 14 |  5 |
| escritor  | 12 |  9 |
| musico    | 11 |  9 |
| arquiteto | 11 |  7 |
| bombeiro  | 11 |  8 |
| carpinteiro| 10 |  5 |

Totais: 200 cenas ativas (+5 sem archetype pré-existentes), 97 roupas ativas. **0 erros** no PATCH.

## Artefatos

- `deploy/pocketbase/catalog-triage/classify-inactive-{scenarios,outfits}.js` — fetch/export
- `deploy/pocketbase/catalog-triage/apply-triage-{scenarios,outfits}.js` — apply (PATCH status+archetype; recusa archetype vazio)
- `deploy/pocketbase/catalog-triage/{scenario,outfit}-suggestions.json` — sugestões + flags `approved`
- `.env.example` (sem segredos); `.env` local gitignored

## Decisões / Notas

- Carpinteiro: 0 cenas inativas coerentes → fica em 10, totalmente dependente da geração na Wave 4.
- 5 cenas ativas sem archetype são pré-existentes (não tocadas nesta wave).
- Apply autentica em `_superusers`; nenhuma credencial commitada.

## Self-Check: PASSED
