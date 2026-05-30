# Phase 10: Des-Weukerização + Engine de Geração Competitor-Informed - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-30
**Phase:** 10-des-weukeriza-o-engine-de-gera-o-competitor-informed
**Areas discussed:** Estratégia macro, Modelo de dados, Concorrente, Taxonomia de arquétipo, Destino do legado, Forma do sinal do concorrente, Alvo de volume

---

## Pré-discussão — decisões macro (definidas antes de abrir a fase)

| Pergunta | Opções | Escolha |
|----------|--------|---------|
| Estratégia de limpeza/refação | A clean-slate / **B incremental** / **C híbrido** | C — Híbrido ✓ |
| Modelo de dados dos assets | per-persona / **catálogo compartilhado + filtro** / misto | Catálogo compartilhado + filtro ✓ |
| Concorrente | **usar 373 + estruturar** / enriquecer com mais fontes | Usar os 373 atuais + estruturar ✓ |

---

## Taxonomia de arquétipo/tag

| Option | Description | Selected |
|--------|-------------|----------|
| Enum fixo de arquétipos | select curado em personas + assets; match exato | ✓ |
| Tags livres multi-valor | tags por interseção; flexível mas bagunçável | |
| Compatibilidade por asset | cada asset lista arquétipos aceitos; controle alto, manual | |

**User's choice:** Enum fixo de arquétipos
**Notes:** Alinha com o conceito que o prompt do B-02 já usa (arquétipo→cenário coerente).

---

## Destino do acervo legado

| Option | Description | Selected |
|--------|-------------|----------|
| Gerar-novo-e-aposentar | legado vira inactive, filtra active, deleta quando coberto; desvincular+inactive os assets das personas mortas | ✓ |
| Purgar-e-regerar | deleta Weuker de uma vez; app fica magro até repovoar | |
| Manter tudo, só tagar | não aposenta nada; confia no filtro | |

**User's choice:** Gerar-novo-e-aposentar
**Notes:** App nunca fica magro; rollback fácil.

---

## Forma do sinal do concorrente

| Option | Description | Selected |
|--------|-------------|----------|
| Artefato destilado pré-computado | extração 1x → style-guide versionado, injetado como system-prompt em scenarios+speeches+captions | ✓ |
| Few-shot cru on-the-fly | N refs aleatórios por chamada; mais token, maior risco de eco literal | |
| Híbrido (guia + exemplos) | style-guide + exemplos rotacionados | |

**User's choice:** Artefato destilado pré-computado
**Notes:** Barato em runtime, revisável, mantém a regra de originalidade (Meta — nunca copiar verbatim).

---

## Alvo de volume do pool

| Option | Description | Selected |
|--------|-------------|----------|
| Mínimo por arquétipo | ~8–12 scenarios / 4–6 outfits / 20–30 speeches por arquétipo ativo | ✓ |
| Seed agora, volume contínuo depois | fase entrega engine+schema+limpeza+seed; volume pós-fase | |
| Alvo só global | manter contagens atuais, tudo competitor-informed+tageado | |

**User's choice:** Mínimo por arquétipo
**Notes:** Números de referência calibráveis no plano.

---

## Claude's Discretion

- Formato/arquivo do style-guide destilado (JSON vs MD; local no repo).
- Formato exato dos prompts (desde que forcem originalidade).
- Mecânica de aposentar+deletar (script vs UI; gate de cobertura).
- Fallback de captions ao remover os templates fixos.
- Lista final do enum de arquétipos e pisos de volume exatos.

## Deferred Ideas

- Coletar concorrentes adicionais / re-scrape (fora por decisão D-03).
- Expansão do modal "Importar Concorrente".
- Métricas de engajamento real por arquétipo (loop de feedback).
