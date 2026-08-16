# PF-5 — Fé no vídeo: ativar as 520 falas de fé para Reels — PLANO (revisado 15/08)

**Tarefa:** PF-5 do MASTER_PLAN · **Data:** 2026-08-15 (reescrito após REJEIÇÃO na revisão do mesmo dia) · **Trilha:** prompt-factory 100%
**Status:** ⏸ aguardando revisão do Alex (nada foi alterado — nem código, nem PocketBase)
**Handoff de origem:** `docs/plans/PF5-fe-no-video.handoff.md` (fonte da verdade)
**Decisão do Alex (15/08):** ativar com **teste** — NÃO ligar tudo de uma vez.

> Este documento é só o PLANO. A execução (PATCH no PB + lote de teste) só acontece
> depois do Alex aprovar e despachar via `ag`.

**Por que este arquivo foi reescrito:** o parecer `docs/plans/REVISAO-PF-2026-08-15.md` §PF-5
**REJEITOU** a versão anterior com 3 correções exigidas. Elas estão todas aplicadas aqui
(ver §7). A correção nº 1 está **RESOLVIDA** antes mesmo da reescrita: o slot foi confirmado
por leitura autenticada (handoff §1.5, 15/08) — os valores citados em §1.3 vêm dessa leitura.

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

### 1.3 Recomendação final: troca temporária do slot **11:00** — dados da leitura AUTENTICADA

**Slot-alvo (confirmado por leitura autenticada read-only — token superuser no PB de prod,
15/08, handoff §1.5):**

| id | horario | label | status | intensities | emotion_categories | ambiente |
|---|---|---|---|---|---|---|
| `wjtdwr0zqjge1v5` | 11:00 | 11:00 — curiosidade/comentário | active | [2] | curiosidade, pergunta direta | PB prod |

> A leitura anônima feita durante a revisão deu 404 (regra de acesso, não inexistência);
> a leitura autenticada de 15/08 **confirmou** o record e é a fonte dos valores acima
> (id/horário/label/status/intensities/cats/ambiente). **Correção nº 1 da revisão:
> RESOLVIDA — não é necessária nova verificação.** Em execução, antes do PATCH, revalidar
> o id; se o record efetivo divergir do citado, **parar e reescrever o plano** com o
> record real (regra do parecer).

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
  `[1,2]`, conexão/vulnerabilidade — também confirmado na leitura autenticada) — também exato,
  tema "manhã = oração" combina.

**PATCH exato (execução, após aprovação):**

```json
PATCH /api/collections/posting_slots/records/wjtdwr0zqjge1v5
antes:  { "emotion_categories": ["curiosidade", "pergunta direta"] }   // = leitura autenticada 15/08
depois: { "emotion_categories": ["fé"] }
// NÃO tocar: id, horario, label, intensities [2], formality, status (permanece active).
// Rollback: gravar docs/plans/PF5-rollback.json ANTES do PATCH, com o snapshot
// autenticado completo (id, horario, label, status, intensities, emotion_categories,
// ambiente) + os valores "antes" — ver §4.1.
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
| Pré-cheque por vídeo (**baseline de conteúdo**) | (i) fala não usada como **caption de imagem** na mesma página recentemente (`image_prompts` — busca pelo texto; não há link por `speech_id`); (ii) dedup 7d via `generated_prompts` (`speech_id` ∩ `page_id`); (iii) **`cta_type` NÃO é filtro de seleção**: o motor não filtra nem prioriza `cta_type` (0 referências em `promptEngine.js`; o BulkGenerator só copia o campo no payload da criação de falas IA, `BulkGenerator.jsx:249`) — portanto **registrar** o `cta_type` de cada fala sorteada no preview e medir a proporção real do lote (ver métrica 7). |

**O que observar (por vídeo, ao final da janela):**

| # | Métrica | Como medir |
|---|---|---|
| 1 | Comentários totais (**baseline de POSTAGEM**) | vs. **mediana dos últimos 20 posts REAIS da mesma página no mesmo horário**. Fonte: **engajamento real do Instagram** — `generated_prompts` **não tem métricas** (SPEC.md §generated_prompts: só guarda `page_id`, `persona_id`, `scenario_id`, `outfit_id`, `technical_spec_id`, `final_prompt`, `production_date`, `status`; HANDOFF §O A/B do 010: "o app não registra o que foi publicado"). Coletar **ANTES** do teste (script de coleta/clickthrough já existente no scratchpad, ou coleta manual aprovada pelo Alex) e salvar em `docs/plans/PF5-baseline.json`. Fallback do critério: mediana geral da página. |
| 2 | **CTA palavra-chave respondido?** | Contar comentários contendo `AMÉN`, `YO CREO`, `FE`, `GRACIAS DIOS`, `PAZ`, `VERDAD`, `SÍ` etc. (keywords do pack). **Exigido apenas nos vídeos cuja fala sorteada era `cta_type='opiniao_direta'`** — as 180 `experiencia` não trazem a isca de palavra-chave. |
| 3 | Tom | Positivo/oração vs. negativo/reclamação (amostra dos comentários). |
| 4 | Tipo | Resposta à CTA vs. elogio à aparência vs. spam (proporção). |
| 5 | Pipeline (**baseline de conteúdo**) | Vídeo renderizou ok (não caiu para imagem), legenda = fala de fé (`WK-FE-*`), prompt com 9:16. |
| 6 | Dedup/alertas (**baseline de conteúdo**) | Fala repetida na mesma página em 7d (vídeo↔vídeo e imagem↔vídeo por texto). |
| 7 | **Proporção `cta_type` real** (nova — correção nº 2) | Registrar por vídeo o `cta_type` da fala sorteada (do preview). Meta informativa: ~340/520 ≈ 65% `opiniao_direta` / 35% `experiencia`; reportar a proporção observada no relatório pós-teste. Se a mistura diluir a resposta, a preferência por 100% `opiniao_direta` fica **postergada** para uma PF com filtro de `cta_type` no motor. |

**Critério de sucesso (para escalar):**
- ≥ 5 dos 7 vídeos com comentários **≥ mediana** da página no horário (baseline de postagem, métrica 1); **e**
- ≥ 4 dos 7 vídeos com fala `opiniao_direta` e **≥ 1 comentário de CTA de palavra-chave** — se o lote tiver < 4 falas `opiniao_direta` (mistura real < 65%), exigir **≥ 50% delas**; **e**
- tom majoritariamente positivo; **e** nenhum bug de pipeline.
→ Se passar: manter o slot como fé (renomear label) ou abrir decisão de horário novo.

**Critério de reversão (imediatamente, < 24h):**
- < 2 dos 7 vídeos ≥ mediana, **ou** CTA zero na maioria dos vídeos `opiniao_direta`, **ou**
  tom negativo dominante, **ou** qualquer bug de pipeline (fala errada, vídeo não sai).
→ Reverter: PATCH inverso (`emotion_categories` → `["curiosidade", "pergunta direta"]`),
registrar resultado no MASTER_PLAN e reavaliar mecanismo (b) ou arquivar.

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

1. `docs/plans/PF5-rollback.json` — snapshot **autenticado** do slot `wjtdwr0zqjge1v5`
   (id, horario, label, status, intensities, emotion_categories, ambiente — leitura
   superuser 15/08, **correção nº 1 anexada ao rollback**) + valores "antes" do PATCH.
   Criado **ANTES** do PATCH.
2. **1 PATCH** no PB prod: `posting_slots/wjtdwr0zqjge1v5` → `emotion_categories: ["fé"]`
   (payload em §1.3). Ids `c_<id>` e `legacy_id weuker-fe-NNN` intocados.
3. `docs/plans/PF5-baseline.json` — baseline de **postagem** (mediana de comentários dos
   posts reais da página no horário) capturado antes do PATCH (**correção nº 3**).
4. **Lote de teste** de 7 dias conforme §2 (geração via BulkGenerator; sem deploy).
5. Relatório pós-teste (com a proporção `cta_type` real, métrica 7) + decisão de
   escala/reversão, registrados no MASTER_PLAN (PF-5) e no handoff de volta ao Hermes.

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
| PATCH direto no PB de prod | Erro operacional afeta a grade real | Aprovação explícita do Alex antes (restrição dura do handoff); rollback JSON pronto (com snapshot autenticado); PATCH idempotente. |
| **Mistura `cta_type` real (~35% `experiencia`) dilui a isca de palavra-chave** | Métrica 2 abaixo do esperado sem ser culpa do conteúdo | Medir a proporção real (métrica 7); exigir a CTA só nas falas `opiniao_direta` (critério proporcional); se diluir, postergar preferência para PF com filtro de `cta_type` no motor (correção nº 2). |
| **Baseline de postagem depende de coleta externa (Instagram real)** | Critério 1 sem referência justa | Coletar antes do teste (`PF5-baseline.json`); se a coleta não for aprovada, escalar só com critérios internos (pipeline, tom, CTA) e registrar a limitação no relatório (correção nº 3). |
| Baselines de horário fracos (poucos posts às 11:00 na página) | Critério de sucesso injusto | Usar mediana geral da página como fallback do critério. |
| Fila do pack campeão acaba 07/09 | Grade volta ao motor sem dados de fé | Rodar o lote AGORA via BulkGenerator (dados antes de 07/09); se preferir, agendar pós-07/09 e observar os 11:00 naturais. |

---

## 6. Correções ao handoff (verificadas ao vivo 15/08)

- Slots de vídeo reais: **08:00, 11:00, 14:00, 17:00, 20:00** (handoff citava 11:30/16:30).
- As 520 de fé: `intensity_level=2` (handoff especulava "1-2?" — é **2** exato) e
  `cta_type`: 340 `opiniao_direta` + 180 `experiencia`.

---

## 7. Correções da revisão aplicadas (REVISAO-PF-2026-08-15.md §PF-5)

| # | Correção exigida no parecer | Como este plano atende |
|---|---|---|
| 1 | Antes de qualquer PATCH, fazer e anexar ao rollback uma **leitura autenticada, read-only**, do slot alvo (`id`, `horario`, `label`, `status`, `intensities`, `emotion_categories`, ambiente); se o id não bater, reescrever o plano com o record efetivo. | ✅ **RESOLVIDA** (não exigiu re-verificação): leitura autenticada via token superuser no PB de prod, 15/08 (handoff §1.5) → `wjtdwr0zqjge1v5` = **11:00**, label "11:00 — curiosidade/comentário", **active**, intensities **[2]**, cats **[curiosidade, pergunta direta]**, **PB prod**. Citada em §1.3 e anexada ao rollback (§4.1). Em execução, revalidar o id antes do PATCH; divergindo, parar e reescrever o plano. |
| 2 | Definir como o lote de teste **garante/mede `cta_type=opiniao_direta`** — o motor NÃO filtra nem prioriza `cta_type` (a ladder seleciona por emotion_category/intensity): filtrar seleção manual, aceitar a distribuição real e registrar a proporção, ou postergar a preferência. | ✅ Opção **"aceitar a distribuição real e registrar a proporção" + postergar**: pré-cheque (iii) e métrica 7 registram o `cta_type` de cada fala sorteada (esperado ~65/35) e o critério de CTA fica proporcional aos vídeos `opiniao_direta`. **Filtro manual foi descartado com justificativa** (não altera o sorteio do BulkGenerator; 0 refs a `cta_type` em `promptEngine.js`, só cópia de campo em `BulkGenerator.jsx:249`). Preferência por 100% `opiniao_direta` → PF futura com filtro no motor. |
| 3 | Distinguir **baseline de conteúdo** de **baseline de postagem**: a mediana de comentários deve vir da fonte que tem essas métricas, não de `generated_prompts` (que só guarda prompts). | ✅ §2 separa os dois: **conteúdo** = pré-cheque/pipeline/dedup (fontes `speeches`, `image_prompts`, `generated_prompts` — que só guardam fala/prompt, uso legítimo); **postagem** = mediana de comentários de posts **reais** no Instagram (fonte com as métricas: dados reais da página, referência histórica = relatórios de engajamento Weuker com +62k comentários analisados), coletada fora do app e salva em `PF5-baseline.json`. `generated_prompts` deixou de ser citado como fonte de métrica. |

---

*Próximo passo: Alex revisa e despacha via `ag`. Nada foi executado.*
