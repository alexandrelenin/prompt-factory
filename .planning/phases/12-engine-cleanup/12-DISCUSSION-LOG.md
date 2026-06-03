# Phase 12: Engine Cleanup - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-06-03
**Phase:** 12-engine-cleanup
**Areas discussed:** Unificação (ENG-03), Intensidade slot 20:00 (ENG-01), Roupa / scenario_match (ENG-02), Verificação

---

## Unificação (ENG-03) — reconciliação de comportamento

| Option | Description | Selected |
|--------|-------------|----------|
| Normalizar p/ o correto | Caminho único usa SEMPRE `status==='active'`; corrige o bug latente do bulk-por-página (falas inativas deixam de vazar). Pequena mudança de comportamento. | ✓ |
| Refactor puro | Preserva cada quirk exatamente; só elimina a cópia física; bug do status fica deferred. | |

**User's choice:** Normalizar p/ o correto.
**Notes:** Divergências reais entre as 3 cópias identificadas no código: (1) page-path do Bulk sem filtro `active`; (2) intensidade por hora vs por slot; (3) dedup via DB vs Set no batch. Decisão: normalizar status; parametrizar fonte de intensidade e estado de dedup (não reconciliar hora↔slot aqui — Phase 14).

---

## Intensidade slot 20:00 (ENG-01)

**Rodada 1:**

| Option | Description | Selected |
|--------|-------------|----------|
| Só getSlotConfig | Edita só o slot config (ENG-01 estrito). | |
| Os dois lugares | Também muda hour>=16 → [3] em generateRandomPrompt. | |

**User's choice (rodada 1):** Free-text — "verifique se estamos eliminando o 4 errado pq está vazio, caso em que devemos não eliminar e preencher depois."

**Investigação:** schema `intensity_level` é `min:1, max:5` → nível 4 válido por schema. Auditoria: 0 falas nível 4, 130 nível 3. Filtro permissivo → `[3,4]` e `[3]` têm output idêntico hoje (não cai em fallback porque nível 3 existe).

**Rodada 2:**

| Option | Description | Selected |
|--------|-------------|----------|
| Manter [3,4], gap de conteúdo | NÃO eliminar o 4; slot auto-incorpora nível 4 quando existir; anotar "criar falas nível 4" como conteúdo futuro. | ✓ |
| Eliminar → [3] (req. original) | Config honesta sobre o pool atual; reverter quando criar nível 4. | |
| Deixo o agente decidir | Documentar os dois caminhos + recomendação. | |

**User's choice:** Manter [3,4], gap de conteúdo.
**Notes:** ENG-01 reinterpretado — vira "confirmar que não cai em fallback" + registrar gap de conteúdo, em vez de mudar para [3]. Diverge do success-criterion #1 do roadmap (flag pro planner).

---

## Roupa / scenario_match (ENG-02)

**Rodada 1 (confirmação):**

| Option | Description | Selected |
|--------|-------------|----------|
| Sim, random do pool | Remover morto; roupa random do pool por archetype; coerência na Phase 16. | |
| Ainda tenho dúvida | Conversar mais. | ✓ |

**User's doubt (free-text):** No modelo antigo do Weuker (tudo compartilhado, sem archetype), `scenario_match` casava roupa↔cena pra evitar combos estranhos (cara de jaleco de médico mergulhando). Questão: o modelo compartilhado não seria mais eficiente com "uma lista de quem pode usar o quê"?

**Esclarecimento dado:** `scenario_match` já está morto desde a Phase 10 (campo removido do schema) → roupa já é random por archetype hoje; remover o código morto não muda nada nem introduz risco. A "lista de quem pode usar o quê" é capacidade nova = Phase 16. Trade-off de 3 modelos apresentado (archetype-only / atributos estruturados / allowlist).

**Rodada 2:**

| Option | Description | Selected |
|--------|-------------|----------|
| Sim, prosseguir (P12) | Limpeza pura; compatibilidade registrada pra Phase 16. | ✓ |
| Resolver compat. agora | Mecanismo de compatibilidade já na Phase 12 (scope creep). | |

| Option (Modelo P16) | Description | Selected |
|--------|-------------|----------|
| Atributos estruturados | dress_code/formalidade; escala com Phase 15. | |
| Allowlist explícita | Lista de quem usa o quê; O(N×M). | |
| Deixar em aberto | Registrar pergunta + trade-off; Phase 16 decide. | ✓ |

**User's choice:** Prosseguir limpeza pura na Phase 12; modelo de compatibilidade → deixar em aberto pra Phase 16.

---

## Verificação

| Option | Description | Selected |
|--------|-------------|----------|
| Greps + smoke de geração | Greps (scenario_match=0, caminho único) + smoke real (bulk + aleatório). | ✓ |
| Só greps | Verificação estática apenas. | |

**User's choice:** Greps + smoke de geração.

---

## Claude's Discretion

- Forma/local exatos do caminho único compartilhado (helper novo vs generateRandomPrompt canônico).
- Se `getSlotConfig` precisa de algum edit ou se ENG-01 fecha sem mudança de código — confirmar via verificação ao vivo do pool em prod.

## Deferred Ideas

- Gap de conteúdo: criar falas nível 4 pro slot noturno (relaciona Phase 15).
- Modelo de compatibilidade roupa↔cena (Phase 16) — estruturado vs allowlist, em aberto.
- Reconciliação hora↔slot da fonte de intensidade → Phase 14.
