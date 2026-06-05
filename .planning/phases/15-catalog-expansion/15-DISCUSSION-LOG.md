# Phase 15: Catalog Expansion - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-06-04
**Phase:** 15-Catalog Expansion
**Areas discussed:** Variedade + buckets, Dados existentes + sourcing

---

## Seleção de áreas

| Option | Description | Selected |
|--------|-------------|----------|
| Método de produção | Quem produz: Claude script vs UI "Gerar com IA" vs híbrido | |
| Taxonomia dress_code | Valores + alinhamento com formality do slot + schema | |
| Variedade + buckets | Lista de variedade + cobertura manhã/tarde/noite por archetype | ✓ |
| Dados existentes + sourcing | Classificar dress_code existentes + ativas/inativas + CAT-05 | ✓ |

**Notas:** Método de produção e taxonomia dress_code não foram marcados; tocados implicitamente dentro das áreas selecionadas (taxonomia fechada em D-15-05; método capturado como D-15-09 com discretion).

---

## Variedade + buckets

### Como cumprir a lista de variedade

| Option | Description | Selected |
|--------|-------------|----------|
| Global + núcleo comum | Catálogo inteiro cobre a lista; cada archetype = subconjunto coerente + núcleo universal | ✓ |
| Por archetype (quase tudo) | Cada archetype cobre a maioria das categorias, risco de incoerência | |
| Você decide | Critério a cargo do Claude | |

**User's choice:** Global + núcleo comum

### Regra de cobertura por bucket

| Option | Description | Selected |
|--------|-------------|----------|
| Piso mínimo por bucket | ≥N cenas em cada um dos 4 buckets | |
| Distribuição ~equilibrada | ~25% por bucket, nenhum em 0 | |
| Só eliminar zeros | ≥1 cena por bucket | |

**User's choice:** Resposta livre — "a ideia é ter muitas cenas que podem ser compartilhadas entre as páginas. no futuro teremos mais páginas e não queremos voltar a este ponto. bastaria minerar mais cenas, criar novas e todos podem usar, desde que sejam adequadas ao contexto."
**Notes:** Reframou pra modelo de **pool compartilhado + abundância** (D-15-03). Regra de bucket convergida: nenhum bucket em 0, sem cota rígida (D-15-02). "~30" vira piso, não teto.

### Modelo de reuso / vínculo da cena

| Option | Description | Selected |
|--------|-------------|----------|
| Só archetype (manter) | Cena pertence ao archetype; sem persona_id | |
| Archetype + tags de contexto | Archetype + tags pra filtrar melhor no futuro | ✓ |
| Você decide | Modelo a cargo do Claude | |

**User's choice:** Archetype + tags de contexto

### Quais tags novas

| Option | Description | Selected |
|--------|-------------|----------|
| Escopo universal/específico | Tag núcleo-universal vs profissão-específica | |
| Categoria de variedade | Tag da categoria (carro, aeronave, hotel…) | ✓ |
| Nenhuma tag nova | environment_type + time_of_day + visual_mood bastam | |

**User's choice:** Categoria de variedade (D-15-04). Escopo universal/específico considerado e deferido.

---

## Dados existentes + sourcing

### Taxonomia dress_code

| Option | Description | Selected |
|--------|-------------|----------|
| Escala 4 níveis ordenada | casual / smart-casual / formal / black-tie | ✓ |
| Escala 3 níveis | casual / smart-casual / formal | |
| Você decide | Escala a cargo do Claude | |

**User's choice:** Escala 4 níveis ordenada (D-15-05). Mesmos valores do `posting_slots.formality` na Phase 16.

### Classificar roupas existentes

| Option | Description | Selected |
|--------|-------------|----------|
| IA classifica, você revisa | IA lê descrição/style e atribui; Alex revisa dúbios | ✓ |
| Default + reclassifica depois | Backfill default (smart-casual) na migration | |
| Manual na UI | Classificação 100% manual | |

**User's choice:** IA classifica, você revisa (D-15-06)

### Base de contagem das cenas

| Option | Description | Selected |
|--------|-------------|----------|
| Só ativas contam | Alvo ~30 ATIVAS; triar 160 inativas (reativar boas) | ✓ |
| Ativas, ignorar inativas | Mirar ~30 ativas gerando novas; inativas como estão | |
| Você decide | Triagem a cargo do Claude | |

**User's choice:** Só ativas contam (D-15-07)

### CAT-05 — sourcing Weuker

| Option | Description | Selected |
|--------|-------------|----------|
| Só IA, sem tocar no Weuker | Gerar tudo via IA sem olhar Weuker | |
| Inspiração = lista de temas | Extrair só categorias/temas; Alex aprova lista antes | ✓ |
| Você traz a inspiração | Alex passa os temas manualmente | |

**User's choice:** Inspiração = lista de temas (D-15-08). Gate de aprovação da lista antes de gerar; zero dado copiado.

---

## Claude's Discretion

- Schema text vs select de `dress_code` e `categoria de variedade` (D-15-05/D-15-04).
- Pipeline concreto de geração (script Node vs UI "Gerar com IA"), bateladas, custo, apresentação dos dúbios de dress_code (D-15-09).
- Steer dos prompts de geração pra cobrir variedade + bucket.
- Estratégia de triagem das 160 inativas (massa vs caso a caso).

## Deferred Ideas

- Filtro de roupa por formalidade no motor — Phase 16 (COH-04).
- Anti-repetição cena+roupa — Phase 16 (COH-05).
- Normalizar vocabulário time_of_day/emotion_category — Phase 16.
- Tag "escopo universal vs profissão-específica" — considerada, não adotada agora.
