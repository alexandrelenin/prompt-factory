# PF-5 — Fé no vídeo: ativar as 520 falas de fé para Reels de vídeo — handoff

**Tarefa:** PF-5 do MASTER_PLAN · **Data:** 2026-08-15 · **Trilha:** prompt-factory 100%
**Fluxo:** Hermes monta handoff → **você (claude) escreve o PLANO antes de codar** → Alex revisa e
despacha via `ag` → execução → handoff de volta → Hermes verifica e registra.

> ⚠️ **NESTA ETAPA VOCÊ SÓ ESCREVE O PLANO.** Plano em
> `docs/plans/PF5-fe-no-video.plan.md`.

---

## 1. Contexto verificado (15/08 — PB ao vivo + arquivos reais do Weuker)

- **520 falas de fé no PocketBase** (coleção `speeches`, `emotion_category='fé'`,
  `legacy_id='weuker-fe-NNN'`, importadas do pack campeão do Weuker — plano 010).
- **NENHUMA slot de vídeo consome fé.** Medido ao vivo 15/08: as 5 `posting_slots` de vídeo pedem
  (08:00) conexão emocional/vulnerabilidade, (11:30) curiosidade/pergunta direta, (14:00)
  conexão/romance/nostalgia, (16:30) romance/sedução, (20:00) sedução/romance. `fé` NÃO está em
  nenhuma. Só as `image_slots` (com `emotion_categories` vazio) as consomem — ou seja, **as falas
  campeãs estão invisíveis para o vídeo**.
- **O Weuker USA fé em vídeo — confirmado no arquivo real:** o pool de VÍDEO dele é fé/oração
  (`/opt/yesmidia/conteudo_processado/espanhol/228_PROMPT-228-FALA-DE-7S-Le-pido-a-Dios-por-un-
  verdad…mp4`; os 1.107 `FALA-DE-7S` são oração/amor maduro com CTA de palavra-chave 'AMÉN'/'YO
  CREO'/'SÍ'). Padrão vencedor: 1ª pessoa + Fé/Deus + Amor maduro + CTA de palavra-chave.
- **A fila de vídeo do pack campeão acaba em 07/09** — depois disso a grade volta ao motor, que
  hoje não tem fé no vídeo. Esta tarefa prepara o terreno.

## 1.5 CONFIRMAÇÃO AUTENTICADA DO SLOT (15/08 — leitura via superuser PB prod, após REJEIÇÃO na revisão)

O GET anônimo da revisão deu 404 (regra de acesso, não inexistência). Leitura autenticada feita
em 15/08 (token superuser → `/api/collections/posting_slots/records?perPage=20`):

| id | horario | label | status | intensities | emotion_categories |
|---|---|---|---|---|---|
| cpp7he20otqnmdb | 08:00 | 08:00 — leve/conexão | active | [1,2] | conexão emocional, vulnerabilidade |
| **wjtdwr0zqjge1v5** | **11:00** | **11:00 — curiosidade/comentário** | **active** | **[2]** | **curiosidade, pergunta direta** |
| r0k129ivlq8lq3x | 14:00 | 14:00 — emocional | active | [2,3] | conexão emocional, romance, nostalgia |
| qqrambxz9uix4r5 | 17:00 | 17:00 — romântico | active | [2,3] | romance, sedução leve |
| 4kfj0yu766folrp | 20:00 | 20:00 — mais forte/sedutor | active | [3,4] | sedução leve, romance |

✅ O id `wjtdwr0zqjge1v5` EXISTE, é o 11:00, active, intensity [2] (casa com as 520 falas de fé,
todas nível 2). Horários REAIS: 08/11/14/17/20 (o estudo de 12/08 dizia 11:30/16:30 — estava
errado). A correção nº 1 da revisão está RESOLVIDA.

## 2. O objetivo

Deixar as 520 falas de fé elegíveis para Reels de VÍDEO (hoje só imagem), **com teste**:
- a decisão do Alex (15/08): ativar com alguns vídeos de teste para checar o resultado antes de
  escala — NÃO é ligar tudo de uma vez.

## 3. Escopo do plano

1. Decidir o mecanismo (avaliar os 2 e recomendar):
   - **(a) Novo `posting_slot` de vídeo** com `emotion_categories=['fé']` (ex: um horário do dia
     dedicado a fé, ou misturar nos slots existentes adicionando 'fé' a um deles) — sem código,
     só PATCH no PB (a coleção `posting_slots` tem `horario`, `label`, `emotion_categories`,
     `intensities`, `status`).
   - **(b) Pool/ladder no código** (`generateSlotPrompt`, `promptEngine.js:444+`) — mais controle
     (ex: percentual de fé por dia), mas mexe no motor.
2. Teste: propor lote piloto (ex: 5-10 vídeos de fé) e o que observar (comentários, palavra-chave
   'AMÉN'/'YO CREO' respondida?); critério para escalar ou reverter.
3. Checar interações: `intensity_level` das 520 (a 20:00 pede [3,4] — as de fé são 1-2?);
   `archetype` das falas vs personas; dedup (alguma fala de fé já usada por imagem na mesma
   página nos últimos 7 dias — `checkAlerts`, promptEngine.js:274).
4. Sem código obrigatório — se o mecanismo (a) bastar, o plano diz isso e o entregável vira
   PATCH no PB + lote de teste.

## 4. Restrições duras

- Só PATCH in place no PB (ids `c_<id>` compartilhados com autopost; `legacy_id weuker-fe-NNN`
  NÃO muda). Não tocar em outras PF.
- Nada de produção sem Alex aprovar. Teste em staging (druska) primeiro se envolver código.
- Não reativar listas frias / não disparar nada em páginas reais sem o teste aprovado.

## 5. Entregável do PLANO

- [ ] `docs/plans/PF5-fe-no-video.plan.md`: mecanismo recomendado, diffs (PB ou código), lote de
  teste com critérios de sucesso/reversão, riscos.

## 6. Ponteiros

| O quê | Onde |
|---|---|
| Falas de fé (520) | PB prod `speeches` — `emotion_category='fé'` / `legacy_id~'weuker-fe-'` |
| Slots de vídeo atuais | PB prod `posting_slots` (5 registros, campo `horario`) |
| Pack campeão / padrão vencedor | `~/projects/prompt-factory/docs/plans/010-falas-fe-weuker.json` (521) + `docs/plans/010-padrao-vencedor-legendas.md` |
| Regra do A/B quote (20 posts) | `docs/plans/010-captions-rollback.json` + handoff A/B (commit 96e4863) |
| Prova: Weuker usa fé em vídeo | estudo `07-legendas-campeas.md` §3 + ffprobe do arquivo real (15/08) |
| MASTER_PLAN | `~/projects/brain/domains/adsense-facebook/MASTER_PLAN.md` |

**Devolva o plano e pare.**
