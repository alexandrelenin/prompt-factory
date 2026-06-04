# Phase 14: Time-of-day Coherence (scene ↔ slot) - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-06-04
**Phase:** 14-Time-of-day Coherence (scene ↔ slot)
**Areas discussed:** (all 4 gray areas — delegated to recommended after research)

---

## Modo da discussão

Alex respondeu à seleção de áreas com: **"vamos usar o recomendado mas faça uma pesquisa detalhada antes."**

Em vez de discutir cada área interativamente, fiz pesquisa empírica nos dados de produção (115 cenas ativas, 5 slots, 11 archetypes) e travei as decisões recomendadas, fundamentadas nesse dado. Áreas apresentadas originalmente:

| Área | Descrição | Resolução |
|------|-----------|-----------|
| Mapa 10 termos → 4 buckets | Agrupar os 10 valores de time_of_day nos 4 buckets | D-14-01 (mapa validado, 0 órfãos) |
| Bucket do slot: campo vs derivado | time_bucket populado vs derivar do horário | D-14-02 (derivar do horário + override opcional) |
| Fallback em camadas | Definir adjacência + ordem das camadas | D-14-03 (exato → adjacente ±1 sem wrap → qualquer) |
| Termos órfãos (singletons) | midday/dusk/twilight/early evening | D-14-04 (mapa já cobre; desconhecido = sem bucket) |

## Pesquisa feita

- Distribuição `archetype × bucket` das 115 cenas ativas (ver Research Findings no CONTEXT.md).
- Confirmado: mapa cobre 100% dos termos (0 órfãos); único gap de cobertura = manhã para magnata/musico/vinhateiro.
- Conferido que `posting_slots.time_bucket` existe (Phase 13) mas está vazio nos 5 slots; `scenarios.time_of_day` populado com 10 valores livres.

## Claude's Discretion

- Nomes de constantes/funções, posição no arquivo, estratégia interna do passo "adjacente" (pool único dos vizinhos vs um vizinho por vez).

## Deferred Ideas

- Cobertura de cenas de manhã para magnata/musico/vinhateiro → Phase 15 (catalog).
- Normalizar vocabulário time_of_day no banco → Phase 15/16.
