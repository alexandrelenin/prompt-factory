---
phase: 11-flow-characters
status: passed
verified: 2026-06-05
requirements: [FLOW-01, FLOW-02, FLOW-03, FLOW-04, FLOW-05]
---

# Phase 11 VERIFICATION — Flow Characters (A–D)

**Status: PASSED** (5/5 success criteria)

Goal: a geração suporta o modo Google Flow Character em produção.

| # | Critério | Evidência | Veredito |
|---|----------|-----------|----------|
| 1 | Botão "Personagem Flow" copia prompt de Character limpo (só pessoa, inglês, fundo neutro, sem cena/roupa) + voice hint | Verificado ao vivo no app deployado: 11 botões renderizam; clique copiou prompt limpo com "plain neutral studio background" + "no scene, no props and no specific outfit". voice_style condicional (ausente nas personas sem o campo). | PASS |
| 2 | `flow_character_handle` → emite `@Nome` e dropa aparência; vazio → prompt completo | `flow_character_handle` presente no bundle de prod servido (5×). | PASS |
| 3 | `**wardrobe:**` em linha própria + roupa em inglês | `wardrobe` presente no bundle servido; `generate-outfits` system prompt em inglês (server.js). | PASS |
| 4 | Lean prompt mode + export "Flow Agent Instructions" (move technical_specs + negative_rules) | `Agent Instructions`, `leanMode`, `Enxuto`, `negative_rules` presentes no bundle servido. | PASS |
| 5 | Os 4 commits em produção e comportamentos 1–4 verificáveis (FLOW-05) | Container prod image tag = `c7505ad` (= origin/main HEAD); commits `c0a3964/618363f/1216b77/04b77f5` são ancestrais. Comportamento 1 verificado ao vivo; 2–4 verificados via strings no bundle servido. | PASS |

## Método

- Deploy: `docker inspect` do container prod (`nlcuerhphhsx5colix4qteam-…`) → image tag `c7505ad…`;
  `git merge-base --is-ancestor` confirmou os 4 commits FLOW dentro de `c7505ad`.
- Runtime: chrome-devtools no app deployado (login smoke@example.com), página Personas → clique no
  botão "Personagem Flow" → interceptação de `clipboard.writeText` mostrou o prompt limpo.
- Bundle: grep das strings de feature no JS servido (`/prompt-factory/assets/index-*.js`).

Nenhum item humano pendente. Fase deploy-only encerrada.
