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

---

## Resolução — conferido item a item em 2026-08-22 (Tarefa 0.3 do `PLANO-LEAD-E-LEGENDA.md`)

| Item | Estado | Prova |
|---|---|---|
| **WR-04** | ✅ resolvido | `c142031 fix(reviewer): exclude pending/rejected falas from repetition window (WR-04)` — `api/server.js:1249-1262`: o filtro passou a exigir `reviewer_pass = true`, o que mata a auto-referência (o lote em revisão está pendente) e restringe a janela ao que está em circulação. O eixo "tipo" fica coberto pelo próprio fetch, que só expande `speech_id`. |
| **Info** — `persona_id` sem escape | ✅ resolvido | `api/server.js:1254` usa `pbEscape(personaId)`. |
| **Info** — `max_repetition_days` fora da UI | ✅ resolvido | `7881a00 feat(reviewer): expõe max_repetition_days na UI do Revisor` |
| **Info** — fetch de config sem auth | ⚠️ segue aberto, **por decisão** | Risco só se materializa numa mudança futura de rule. Sem trilha; registrado no inventário. |
| **Info** — custo estimado fixo em `gpt-4o-mini` | ⚠️ segue aberto, **e hoje mente** | O provider em uso é o **OpenCode Go** (`ai_providers`, staging e prod), não OpenAI — logo o custo exibido não corresponde ao provider real. Item pequeno, sem trilha. |
