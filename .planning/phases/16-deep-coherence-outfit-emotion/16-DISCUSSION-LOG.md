# Phase 16: Deep Coherence (outfit + emotion) - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-06-05
**Phase:** 16-deep-coherence-outfit-emotion
**Areas discussed:** Taxonomia 22→7 + trava da IA, Filtro de fala, Filtro de roupa, Anti-repetição

---

## Modo da discussão

O Alex optou por **delegar a análise**: em vez de escolher áreas para entrevista, pediu
"pesquise, use seus agentes e traga as melhores opções que encaixam no projeto". Conduzi então:
- Pull de dados ao vivo da prod PB (723 falas ativas → 22 variantes distintas de `emotion_category`).
- Scout do motor (`promptEngine.js`) e do endpoint de geração (`api/server.js`).
- Pesquisa de best-practices (Structured Outputs, relaxamento de restrições, proximidade ordinal,
  anti-repetição de sequência) via subagente.
- Apresentei recomendações por área + mapeamento concreto dos 22→7, e pedi 2 confirmações.

---

## Mapeamento dos 12 registros ambíguos (COH-01)

| Option | Description | Selected |
|--------|-------------|----------|
| Aceitar mapeamento proposto | provocación→sedução leve, desafío/retos→pergunta direta, afirmación→conexão emocional, lecciones aprendidas→nostalgia. Migração 100% automática. | ✓ |
| Ajustar caso a caso | Alex define o destino de cada um dos 5 valores | |
| Marcar pra revisão na UI | Migra os 17 limpos; ambíguos reclassificados depois (padrão dress_code Phase 15) | |

**User's choice:** Aceitar mapeamento proposto.
**Notes:** Migração sem revisão manual; os 711 mecânicos + 12 ambíguos vão todos automaticamente
para os 7 canônicos via migration idempotente.

---

## Abordagem técnica das 4 frentes (COH-02/03/04/05)

| Option | Description | Selected |
|--------|-------------|----------|
| Aprovar todas as 4 | Structured Outputs (trava IA), fala relaxa intensidade antes de emoção, roupa proximidade ±1, anti-repeat por eixo + par consecutivo | ✓ |
| Quero mudar alguma | Ajustar uma ou mais das 4 antes de gravar | |

**User's choice:** Aprovar todas as 4.
**Notes:** Recomendações fundamentadas em pesquisa + no código real do motor (todas são extensões
de padrões de fallback-em-camadas que já existem e funcionam — Phase 12/14).

---

## Claude's Discretion

- Onde mora a constante dos 7 canônicos e como os 4 lugares de consumo a referenciam.
- Mapeamento da escala dress_code/formality → int.
- Teto exato de repetição de roupa/dia; cobertura cena+cena na regra de par consecutivo.
- `posting_slots.formality` vira `select` agora vs continua `text`.
- Forma de smoke-testar COH-05 numa rodada BULK.

## Deferred Ideas

- Preencher `posting_slots.formality` de cada slot (operação do Alex, não bloqueia a fase).
- Nível 4 de intensidade no pool (não há conteúdo hoje).
- Slot.formality como conjunto/range permitido (proximidade ±1 já cobre).
- Anti-repetição cena+cena consecutiva além de (dress_code, bucket).
