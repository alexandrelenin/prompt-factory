# Phase 19: Falas: Tracking de Uso + CTA - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-06-12
**Phase:** 19-Falas: Tracking de Uso + CTA
**Areas discussed:** Semântica de "fala usada", Pool check + repetição, Ordem de seleção + prioridade IA

---

## Semântica de "fala usada"

| Option | Description | Selected |
|--------|-------------|----------|
| Ao salvar o prompt | Marcação no saveAll/save individual do Bulk; gerar e descartar não queima a fala | ✓ |
| Ao gerar (preview) | Marca na geração, antes de salvar; previews descartados também queimam | |
| Você decide | Claude escolhe no planejamento | |

**User's choice:** Ao salvar o prompt

| Option | Description | Selected |
|--------|-------------|----------|
| Permanece usada | Rejeitar/deletar o prompt não libera a fala; sem decremento | ✓ |
| Libera de volta | Rejeição/delete decrementa use_count e pode liberar a fala | |
| Você decide | Claude escolhe no planejamento | |

**User's choice:** Permanece usada

| Option | Description | Selected |
|--------|-------------|----------|
| Só dos salvos | Em save parcial (allSettled), marca uso só das falas dos prompts persistidos | ✓ |
| De toda a rodada | Marca todas as falas geradas, mesmo as de saves que falharam | |
| Você decide | Claude escolhe no planejamento | |

**User's choice:** Só dos salvos

---

## Pool check + repetição

| Option | Description | Selected |
|--------|-------------|----------|
| Por página/persona | Pool elegível por arquétipo+idioma vs quantidade pedida; aviso lista onde falta | ✓ |
| Global da rodada | Soma total disponível vs total da rodada | |
| Você decide | Claude escolhe no planejamento | |

**User's choice:** Por página/persona

| Option | Description | Selected |
|--------|-------------|----------|
| Menos usada + mais antiga | Esgota nunca usadas; depois menor use_count, empate por last_used_at mais antigo | ✓ |
| Random entre as usadas | Sorteio aleatório simples dentro das já usadas | |
| Você decide | Claude escolhe no planejamento | |

**User's choice:** Menos usada + mais antiga

| Option | Description | Selected |
|--------|-------------|----------|
| Gera só o que dá | Gera até esgotar falas únicas e para; completa depois | ✓ |
| Cancela a rodada toda | Nada é gerado; resolver o pool primeiro | |
| Você decide | Claude escolhe no planejamento | |

**User's choice:** Gera só o que dá

---

## Ordem de seleção + prioridade IA

| Option | Description | Selected |
|--------|-------------|----------|
| Sessão do Bulk em memória | IDs das falas IA salvas na sessão atual do Bulk têm prioridade; fechou a tela, viram falas normais | ✓ |
| Por timestamp recente | Falas criadas em janela de tempo recente têm prioridade | |
| Você decide | Claude escolhe no planejamento | |

**User's choice:** Sessão do Bulk em memória

| Option | Description | Selected |
|--------|-------------|----------|
| Random nas nunca usadas | Camadas: IA da rodada → nunca usadas → repetidas; random dentro de cada camada | ✓ |
| Determinístico estrito | Sempre a mais antiga primeiro dentro das nunca usadas | |
| Você decide | Claude escolhe no planejamento | |

**User's choice:** Random nas nunca usadas

| Option | Description | Selected |
|--------|-------------|----------|
| Prioridade entre elegíveis | Fala IA só é escolhida se passar nos filtros do slot; prioridade dentro das elegíveis | ✓ |
| Furam fila absoluta | Falas IA usadas antes de qualquer outra, mesmo sem casar com o slot | |
| Você decide | Claude escolhe no planejamento | |

**User's choice:** Prioridade entre elegíveis

---

## Claude's Discretion

- SPK-05: atualização do SYSTEM_PROMPT de `/api/generate-speeches` (CTA embutido variado, peso menor em "desafio", sem keyword-CTAs) + persistir `cta_type`
- SPK-06: UX do banner de pool em Speeches + atalho "Gerar mais com IA" + categoria "pega" nos filtros (thresholds de cor carry-forward da Phase 18 D-10)
- SPK-07: exibição/filtro da fala usada em GeneratedPrompts
- FIX-05: chunking/allSettled + contagem "X de Y salvos" (Bulk + Speeches)
- UI do aviso bloqueante do pool check (modal estilizado, sem window.confirm)

## Deferred Ideas

None — discussion stayed within phase scope.
