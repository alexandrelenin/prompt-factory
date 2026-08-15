# PF-5 — Fé no vídeo: ativar as 520 falas de fé para Reels — PLANO

**Tarefa:** PF-5 do MASTER_PLAN · **Data:** 2026-08-15 · **Trilha:** prompt-factory 100%
**Status:** ⏸ aguardando revisão do Alex (nada foi alterado — nem código, nem PocketBase)
**Handoff de origem:** `docs/plans/PF5-fe-no-video.handoff.md` (fonte da verdade)
**Decisão do Alex (15/08):** ativar com **teste** — NÃO ligar tudo de uma vez.

> Este documento é só o PLANO. A execução (PATCH no PB + lote de teste) só acontece
> depois do Alex aprovar e despachar via `ag`.

---

## 1. Recomendação: mecanismo (a) — PATCH no PocketBase, SEM código

### 1.1 (b) está descartado — e o motivo é verificável no código

O caminho de dados já está 100% ligado, sem precisar tocar no motor:

```
posting_slots.emotion_categories  (PB)
  → BulkGenerator.jsx:80  slots = posting_slots.map(s => ({ ... categories: s.emotion_categories ?? [] ... }))
  → generateSlotPrompt({ emotionCategories: slot.categories, ... })   (promptEngine.js:444+)
  → ladder COH-03/D-16-06 (promptEngine.js:562-598): emoção ∩ intensidade ∩ dedup,
    com relaxamento de intensidade em camadas (emoção ∩ int±1 → emoção → pool todo)
```

Ou seja: **um PATCH em `emotion_categories` de um slot ativa as falas de fé no vídeo
sem uma linha de código, sem build, sem deploy, sem staging.** A variante (b) (mexer na
ladder para misturar fé por percentual) só se justificaria se o objetivo fosse fé
**misturada dentro do mesmo slot** — que não é o caso do teste (queremos isolar o
resultado de fé, não diluí-lo).

### 1.2 Dentro de (a), 3 variantes — só uma ativa de verdade

Análise da ladder (promptEngine.js:600-603): falas são selecionadas **específica-primeiro**
(`archetype === persona.archetype`) e só caem no pool **genérico** (sem archetype) como
top-up quando o específico esgota por dedup. As 520 de fé **não têm archetype**
(verificado: `archetype=''` em 520/520) — logo:

| Variante | Efeito real | Veredito |
|---|---|---|
| **(a2) ADICIONAR `'fé'` a um slot existente** | Fé entra no `emotionCategories`, mas as falas de fé vivem no pool genérico → só são sorteadas quando o pool específico do archetype (das outras emoções do slot) esgota por dedup. Na prática: **top-up raro, quase nunca ativa**. | ❌ descartada |
| **(a1) NOVO `posting_slot` dedicado a fé** | Ativação confiável (pool específico de `'fé'` é vazio → cai direto no genérico = as 520). Porém **+1 vídeo/dia na grade** (muda cadência e métricas de volume). | ⚠️ plano B |
| **(a3) TROCAR temporariamente `emotion_categories` de um slot existente por `['fé']`** | Mesma ativação confiável de (a1), **sem mudar cadência** (mesmo horário, mesmo nº de posts/dia). Reversível com 1 PATCH. | ✅ **RECOMENDADA** |

### 1.3 Recomendação final: troca temporária do slot **11:00**

**Slot-alvo:** `wjtdwr0zqjge1v5` — `horario: "11:00"`, `label: "11:00 — curiosidade/comentário"`,
`intensities: [2]`, `formality: "casual"`, `status: "active"`.

Por quê 11:00 (e não outro):

- **Intensidade exata:** as 520 têm `intensity_level = 2` (verificado: 520/520). O slot 11:00
  pede `[2]` → match na **camada 1** da ladder, sem relaxamento e **sem warning** do
  `checkAlerts` (que reclama quando `speechIntensity ∉ slotIntensity`).
- **Eixo comentário:** o slot é o de "curiosidade/pergunta direta" — o padrão vencedor do
  Weuker é isca de comentário por CTA de palavra-chave; é o horário certo para medir a isca.
- **Cadência intacta:** 5 vídeos/dia continuam, só muda a emoção das 11:00 durante a janela.
- **20:00 está vetado:** pede `[3,4]`; fé (2) só pegaria na camada 2 (relaxamento ±1) e todo
  post geraria o warning permanente de intensidade do `checkAlerts`.
- Alternativa aceitável (se o Alex preferir não mexer no 11:00): **08:00** (`cpp7he20otqnmdb`,
  `[1,2]`, conexão/vulnerabilidade) — também exato, tema "manhã = oração" combina.

**PATCH exato (execução, após aprovação):**

```json
PATCH /api/collections/posting_slots/records/wjtdwr0zqjge1v5
antes:  { "emotion_categories": ["curiosidade", "pergunta direta"] }
depois: { "emotion_categories": ["fé"] }
// NÃO tocar: id, horario, label, intensities [2], formality, status (permanece active).
// Guardar o valor "antes" num arquivo de rollback (docs/plans/PF5-rollback.json) antes do PATCH.
```

Se o teste aprovar em escala, a decisão posterior (manter 11:00 como slot de fé e renomear
o label para "11:00 — fé/oração", trocar outro horário, ou criar slot novo) fica para a
revisão pós-teste.

---

## 2. Lote de teste (design)

**Objetivo:** 5-10 vídeos de fé com observação isolada, antes de qualquer escala.

| Item | Definição |
|---|---|
| Janela | **7 dias** (1 vídeo/dia às 11:00 = **7 vídeos**; dentro do 5-10 pedido). Opcional: 2ª página para 14 vídeos. |
| Página-alvo | **1 página** — decisão do Alex. Sugestões (todas Spanish, ativas): `c2c48c4t5f0mwo7` "Para Mujeres que Merecen Más" (já consome fé em imagem — 16/08) ou a página com maior engajamento atual. |
| Geração | **BulkGenerator no app** (dados de prod, sem deploy). Conferir no preview que o `speech_code` da fala é `WK-FE-xxx` (= pool de fé) e que a legenda traz a fala + CTA. |
| Pré-cheque por vídeo | (i) fala não usada como **caption de imagem** na mesma página recentemente (`image_prompts` — busca pelo texto; não há link por `speech_id`); (ii) dedup 7d via `generated_prompts` (`speech_id` ∩ `page_id`); (iii) priorizar as **340** falas com `cta_type='opiniao_direta'` (têm CTA de palavra-chave; as 180 `experiencia` são menos ideais). |

**O que observar (por vídeo, ao final da janela):**

| # | Métrica | Como medir |
|---|---|---|
| 1 | Comentários totais | vs. **mediana dos últimos 20 posts da mesma página no mesmo horário** (baseline capturado ANTES do teste, em `generated_prompts`). |
| 2 | **CTA palavra-chave respondido?** | Contar comentários contendo `AMÉN`, `YO CREO`, `FE`, `GRACIAS DIOS`, `PAZ`, `VERDAD`, `SÍ` etc. (keywords do pack; 340/520 com CTA) — a isca fisgou? |
| 3 | Tom | Positivo/oração vs. negativo/reclamação (amostra dos comentários). |
| 4 | Tipo | Resposta à CTA vs. elogio à aparência vs. spam (proporção). |
| 5 | Pipeline | Vídeo renderizou ok (não caiu para imagem), legenda = fala de fé (`WK-FE-*`), prompt com 9:16. |
| 6 | Dedup/alertas | Fala repetida na mesma página em 7d (vídeo↔vídeo e imagem↔vídeo por texto). |

**Critério de sucesso (para escalar):**
- ≥ 5 dos 7 vídeos com comentários **≥ mediana** da página no horário; **e**
- ≥ 4 dos 7 com **≥ 1 comentário de CTA de palavra-chave** (AMÉN/YO CREO/…); **e**
- tom majoritariamente positivo; **e** nenhum bug de pipeline.
→ Se passar: manter o slot como fé (renomear label) ou abrir decisão de horário novo.

**Critério de reversão (imediatamente, < 24h):**
- < 2 dos 7 vídeos ≥ mediana, **ou** CTA zero na maioria, **ou** tom negativo dominante,
  **ou** qualquer bug de pipeline (fala errada, vídeo não sai).
→ Reverter: PATCH inverso (`emotion_categories` → valores originais), registrar resultado
no MASTER_PLAN e reavaliar mecanismo (b) ou arquivar.

---

## 3. Interações checadas (ao vivo, 15/08 — leitura no PB prod)

| Interação | Achado | Impacto |
|---|---|---|
| `intensity_level` das 520 | **Todas = 2** (520/520) | 11:00 `[2]` = camada 1 exata ✓. 20:00 `[3,4]` = vetado (relaxamento + warning permanente). |
| `archetype` falas vs personas | 520 **sem archetype** (`''`); 11 personas ativas com archetypes (rancheiro, magnata, médico…) | Fé é pool genérico → serve **todas** as páginas Spanish; com slot dedicado `['fé']` o pool específico é vazio e cai direto no genérico = **ativação confiável** (ladder 600-603). |
| Dedup `checkAlerts` (promptEngine.js:274-305) | Regra = `speech_id` ∩ `page_id` nos últimos **7 dias** (+ cenário 2×/dia, + intensidade fora do slot) | **Só roda no PromptGenerator (prompt único); o BulkGenerator NÃO chama `checkAlerts` (0 refs).** No lote bulk o dedup é só o `usedSpeechIds` da própria run (D-11, cross-page). |
| Cross-format imagem↔vídeo | `image_prompts` grava `speech_id: null` (580 registros) → **não há link** de fala por id; mas as captions de imagem recentes (16/08) mostram falas de fé em uso (ex. "Comenta 'VERDAD'…", "Escribe 'PAZ'…") | Gap real, não rastreável por id hoje; mitigar no lote por **busca de texto** nas captions da página. `generated_prompts`: **0** falas de fé nos últimos 7d (vídeo nunca usou fé). |
| Consumo atual | Só `image_slots` (sem filtro de emoção) consomem fé | Ativar o 11:00 **não** tira fé da imagem; competição irrelevante (pool de 520, lote de 7). |

---

## 4. Entregável (mecanismo (a) basta — e basta)

**SEM código, SEM commit.** O entregável da execução é:

1. `docs/plans/PF5-rollback.json` — snapshot dos valores originais do slot `wjtdwr0zqjge1v5`
   (criado ANTES do PATCH).
2. **1 PATCH** no PB prod: `posting_slots/wjtdwr0zqjge1v5` → `emotion_categories: ["fé"]`
   (payload em §1.3). Ids `c_<id>` e `legacy_id weuker-fe-NNN` intocados.
3. **Lote de teste** de 7 dias conforme §2 (geração via BulkGenerator; sem deploy).
4. Relatório pós-teste + decisão de escala/reversão, registrados no MASTER_PLAN (PF-5) e
   no handoff de volta ao Hermes.

Reversão total = PATCH inverso de (2) (restaurar `["curiosidade", "pergunta direta"]`);
as falas, se um dia precisarem sair do PB, são apagadas por filtro
`emotion_category='fé'` (rollback já documentado no plano 010).

---

## 5. Riscos

| Risco | Impacto | Mitigação |
|---|---|---|
| Slot 11:00 perde "curiosidade/pergunta direta" durante a janela | Identidade do horário muda por 7 dias | Janela curta, 1 slot só, reversível em 1 PATCH. |
| Fala de fé repetida em imagem da mesma página (7d) | Comentário "já vi isso" / canibalização | Pré-cheque por texto das captions; priorizar falas não usadas. |
| Fé em página que não combina (todas as 11 páginas ficam elegíveis) | Tom errado em escala | Teste em 1 página; decisão de escopo pós-teste (filtro por página não existe hoje — registrar como aberto se escalar). |
| Todas as 520 são intensity 2 e Spanish | Sem fé à noite (20:00) sem relaxamento/aviso | Aceito; não usar 20:00. Futuro: importar falas de fé [3,4] se Alex quiser noite. |
| PATCH direto no PB de prod | Erro operacional afeta a grade real | Aprovação explícita do Alex antes (restrição dura do handoff); rollback JSON pronto; PATCH idempotente. |
| Baselines de horário fracos (poucos posts às 11:00 na página) | Critério de sucesso injusto | Usar mediana geral da página como fallback do critério. |
| Fila do pack campeão acaba 07/09 | Grade volta ao motor sem dados de fé | Rodar o lote AGORA via BulkGenerator (dados antes de 07/09); se preferir, agendar pós-07/09 e observar os 11:00 naturais. |

---

## 6. Correções ao handoff (verificadas ao vivo 15/08)

- Slots de vídeo reais: **08:00, 11:00, 14:00, 17:00, 20:00** (handoff citava 11:30/16:30).
- As 520 de fé: `intensity_level=2` (handoff especulava "1-2?" — é **2** exato) e
  `cta_type`: 340 `opiniao_direta` + 180 `experiencia`.

---

*Próximo passo: Alex revisa e despacha via `ag`. Nada foi executado.*
