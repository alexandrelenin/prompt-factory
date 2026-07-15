# Phase 30: IA Revisora - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-06-13
**Phase:** 30-ia-revisora
**Areas discussed:** Disparo do review em background, Critério de aprovar/reprovar, Match das palavras proibidas, Checks semânticos (REVIEW-04/05)

---

## Disparo do review em background

| Option | Description | Selected |
|--------|-------------|----------|
| Fire-and-forget no save | Endpoint /review em background ao salvar; badge depois | |
| Sweep periódico | Loop varre reviewer_pass=null a cada X min | |
| Fire-and-forget + sweep | Tempo real + rede de segurança | |
| Botão "Revisar pendentes" | Manual, Express revisa não-revisados | ✓ (1ª resposta) |

**User's choice:** Após dúvida, pediu recomendação. Recomendei botão manual (Express sem fila, controle de custo, resiliência). Decisão final → **Botão manual + palavras proibidas inline** (modelo de 2 camadas).
**Notes:** Forbidden words (determinístico, grátis) automático no save; review LLM (cara) no botão manual. Suaviza conscientemente o Success Criterion 4 (disparo manual, não automático). Local do botão ficou como discreção (recomendado: global na página do Revisor).

---

## Critério de aprovar/reprovar

| Option | Description | Selected |
|--------|-------------|----------|
| Threshold sobre a nota | flag = nota >= limite configurável (default 7) | ✓ |
| LLM decide o flag direto | LLM retorna flag holístico | |
| Você decide depois | Deferir ao planner | |

**User's choice:** Threshold sobre a nota.
**Notes:** Sub-decisões — palavra proibida = reprovação terminal pulando o LLM (✓); `score_threshold` configurável via campo aditivo em `ai_reviewer_config`, default 7 (✓); badge: só rejeitado (vermelho+nota/motivo) + pendente (sutil); aprovado não mostra nada (✓).

---

## Match das palavras proibidas

| Option | Description | Selected |
|--------|-------------|----------|
| Palavra inteira, sem case/acento | word-boundary + case/accent-insensitive | ✓ |
| Substring, sem case/acento | pega plural/variação, mas falso-positivo (disputa⊃puta) | |
| Você decide depois | Deferir | |

**User's choice:** Word-boundary + case/accent-insensitive. Lista **única** pra falas e captions (✓).
**Notes:** Espanhol tem acentos → accent-insensitive importa. Alex adiciona variantes/plurais na lista conforme necessário.

---

## Checks semânticos (REVIEW-04/05)

| Option | Description | Selected |
|--------|-------------|----------|
| Uma chamada estruturada | LLM retorna {score, reason} cobrindo repetição+coerência | ✓ |
| Chamadas separadas por dimensão | Mais granular, N× mais caro | |

**User's choice:** Uma chamada estruturada. Repetição compara com **mesma página, últimos 7 dias** (✓).
**Notes:** `max_repetition_days=7` (default da fase 26). Escopo por página (não global) reduz ruído e tokens. Desenho do prompt de coerência → researcher.

---

## Claude's Discretion

- Local exato do botão "Revisar pendentes" (recomendado: global na página do Revisor IA).
- Onde a checagem determinística de palavras proibidas roda (client vs Express).
- Alvo da review (`generated_prompts` vs `speeches`/`captions`) — confirmar no research.
- Contrato estruturado exato do retorno (json_object vs json_schema) e formato da justificativa.

## Deferred Ideas

- Override manual de rejeição → v4.1.
- Disparo automático em background ao salvar → considerado e rejeitado para v4.0.
- Revisão de scenarios/outfits → fora de escopo permanente.
- Todo `29-export-review-followups` revisado no match mas não incorporado (domínio da fase 29).
