# PF-8 — Style-guide refresh + ligar o ai_reviewer — handoff

**Tarefa:** PF-8 do MASTER_PLAN · **Data:** 2026-08-15 · **Trilha:** prompt-factory 100%
**Fluxo:** Hermes monta handoff → **você (claude) escreve o PLANO antes de mexer** → Alex revisa e
despacha via `ag` → execução → handoff de volta → Hermes verifica e registra.

> ⚠️ **NESTA ETAPA VOCÊ SÓ ESCREVE O PLANO** (`docs/plans/PF8-styleguide-reviewer.plan.md`).
> Mexer em credencial/config de produção exige aprovação do Alex.

---

## 1. Contexto verificado (12/08 estudo + health ao vivo 15/08)

- **`competitor-style-guide.json` está CONGELADO desde 2026-05-31** em produção. O refresh
  semanal (`deploy/refresh/`, hoje `deploy/_archive/refresh/`, aposentado) falha há ~9 semanas: (a) auth do PocketBase, (b) aponta para o
  **staging no druska** em vez da prod do Contabo. O style-guide é o `guideSection` anexado a 4
  dos 5 system prompts (speeches/captions/scenarios/outfits) — é o "PADRÕES DO CONCORRENTE" que
  guia a geração. Congelado = geração guiada por padrões de 31/05, sem as refs novas.
- **O revisor de IA está DESLIGADO:** `ai_reviewer_config.enabled = false` (12/08). Config:
  `score_threshold=7`, `max_repetition_days=7`, `generation_types=["speeches","captions"]`,
  `provider_id=""` (vazio → fallback), 18 forbidden_words. O revisor faz: checagem determinística
  de palavras proibidas + LLM (score 0-10) + PATCH em `reviewer_pass/reviewer_score/
  reviewer_reason`. 1 chamada por item, teto 20 por request.

## 2. O objetivo

1. Style-guide FRESCO em produção (Contabo): refresh semanal funcionando, fonte = prod.
2. Revisor LIGADO com critérios alinhados à doutrina de CTA (PF-1) — revisar legendas/falas
   antes de irem ao manifesto.

## 3. Escopo do plano

### Parte A — style-guide
1. Diagnóstico do refresh: onde está o log (`refresh.log` no druska), qual credencial quebrou
   (PB auth), por que aponta staging.
2. Correção: apontar para a prod (Contabo), credencial válida (qual env/coleção o script usa),
   e rodar 1 refresh manual de teste antes de religar o cron.
3. Verificar o resultado: `guideSection` novo (data > 31/05) no health ou no registro.

### Parte B — ai_reviewer
1. Ligar com segurança: `enabled=true`; decidir `provider_id` (vazio = fallback — hoje
   OPENAI_API_KEY do Weuker; com a PF-4/opencode-go resolvida, apontar para o provider novo se
   fizer sentido).
2. Alinhar critérios à doutrina: o system prompt do revisor (`server.js:943-963`) avalia
   coerência/originalidade/qualidade — avaliar se precisa de item de "CTA baixo esforço/1 ação"
   (vínculo com PF-1).
3. Modo gradual: ligar em `dry-run`/observação primeiro? (o fluxo atual é
   `reviewer_reason=""` → revisa; conferir se existe modo de só marcar sem bloquear).
4. Observabilidade: como ver no painel/admin o que o revisor reprovou.

## 4. Restrições duras

- Mexer em credencial/coleção de PRODUÇÃO (PB Contabo) exige aprovação explícita do Alex.
- Não ligar revisor sem decidir o provider (senão usa a chave do Weuker sem crédito → falha).
- Não tocar em outras PF. Só PATCH no PB; nada de wipe.
- O refresh do style-guide: validar em staging antes de religar o cron de prod.

## 5. Entregável do PLANO

- [ ] `docs/plans/PF8-styleguide-reviewer.plan.md`: diagnóstico do refresh (log + credencial +
  alvo), correção passo a passo, config do revisor (enabled, provider, critérios), ordem,
  verificação, riscos e rollback (desligar = `enabled:false`).

## 6. Ponteiros

| O quê | Onde |
|---|---|
| guideSection / style-guide baked | `~/projects/prompt-factory/src/lib/competitor-style-guide.json` + `api/server.js:253-258` |
| Refresh semanal | `~/projects/prompt-factory/deploy/_archive/refresh/` (aposentado em 2026-09-25; log: `ssh alex@druska grep result= ~/pb-promptfactory/refresh/refresh.log`) |
| getSystemPrompt / ai_prompts | `api/server.js:832-838` |
| ai_reviewer_config + revisor | `api/server.js:1113+` (fluxo), `:943-963` (prompt), `:969-970` (user) |
| Defeito documentado | `~/projects/weuker/yesmidia/estudo/06-nosso-prompt-factory.md` §8.3 (style-guide congelado) e §3.6 (revisor off) |
| MASTER_PLAN | `~/projects/brain/domains/adsense-facebook/MASTER_PLAN.md` |

**Devolva o plano e pare.**
