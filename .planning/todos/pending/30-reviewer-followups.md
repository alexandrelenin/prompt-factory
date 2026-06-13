---
id: 30-reviewer-followups
created: 2026-06-13
source: 30-REVIEW.md
priority: low
---

# Phase 30 revisor — code-review follow-ups (deferred)

WR-01/WR-02/WR-03 corrigidos inline (app commit 778d784). Deferidos por decisão (Alex, 2026-06-13):

- **WR-04** — janela de repetição (REVIEW-04) é auto-referente (inclui os próprios itens sendo revisados) e ignora status/`generation_types` ao buscar falas recentes. Refinar o fetch de `recentSpeeches` para excluir o item atual e filtrar por status/tipo.
- **Info** — `persona_id` interpolado sem escape no filtro PB (baixo risco, IDs do PB); `max_repetition_days` não exposto na UI do Revisor; fetch de config sem auth silenciosamente desabilita numa futura mudança de rule; custo estimado hardcoded para gpt-4o-mini.

App repo: `/home/alex/projects/prompt-factory/api/server.js` (review-pending + reviewItem).
