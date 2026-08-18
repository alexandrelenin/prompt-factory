# PF-3C — rollout em STAGING: handoff de execução

**Data:** 2026-08-17 · **Ambiente:** staging (druska) · **Produção: NÃO tocada para escrita.**
Antecede: `PF3C-execucao-handoff.md` (§9.2 — "nada aplicado em ambiente nenhum"). Este documento
fecha aquela pendência **para staging**.

---

## 1. O que foi feito, em ordem

| # | Passo | Prova |
|---|---|---|
| 0 | `git push origin main` — 27 commits (`d2cecf0..176c009`) | webhook disparou **1** deploy (`is_webhook=t is_api=f`, commit `176c0097`) → `finished`. **API não foi chamada** (o par push+API é o que derruba o app em 503) |
| 1 | Deploy do app em staging | 1 container `nlcuerhphhsx5colix4qteam-163843834416`, HTTP 200; bundle servido `index-C2njBP7H.js` **contém `companion_role`** (verificação por conteúdo, não por hash local) |
| 2 | Backup do PocketBase de staging | `pre-pf3c-20260817.zip` — 5,3 MB, 16:40:52Z |
| 3 | Migrations `1700000018` + `1700000019` → `docker cp` + `docker restart` | sha256 conferido local×container antes do restart; log do boot: ambas `applied`, sem erro |
| 4 | `import-mother-speeches.py --commit` | 15 falas `PF3-M-001..015`; conferência: **15 ativas com `speech_role=mother`** |
| 5 | Semeadura dos 33 `FAM-*` (ver §2) | log em `pf3-rollback/staging-fam-seeded-20260817T124650.json` |
| 6 | `patch-family-moment.py --commit` | 33 patchados; log em `pf3-rollback/scenarios-family-before-20260817T124703.json` (`mode=commit`; o `…124655.json` é o dry-run que o precedeu) |
| 7 | Prova ponta-a-ponta (motor real × dado de staging) | §3 |

Specs criadas pelas migrations: `Family Moment Selfie` (`urifof8d0g3tpb9`) e `Mother Selfie`
(`y5ga9xp6ipmbw69`), ambas `active`; `Daughter Selfie` (`050vwvicmh70doi`) recebeu
`companion_role='daughter'`.

---

## 2. 🚨 Achado — os catálogos de staging e prod divergiram

O `patch-family-moment.py` rodou e encontrou **grupo 1 = 0** onde o plano esperava 29. A causa não
era o script: **staging não tinha um único cenário `FAM-*`** (0 registros, em qualquer status),
enquanto prod tem 33. Os 456 cenários ativos de staging eram 400 solo, 29 vehicle, 25 movement e 2
`situational_character`.

Consequência: sem cena de família, **o caminho da mãe não tinha como ser exercitado em staging** —
a spec e as 15 falas existiriam sem nenhuma cena que as sorteasse.

**Resolução (autorizada pelo Alex em 17/08):** leitura de produção — **somente leitura** — dos 33
`FAM-*`, e semeadura das cópias em staging (`scripts/seed-fam-staging.py`, idempotente por
`scenario_code`, recusa alvo que não comece com `staging-`). Os registros são novos em staging
(ids próprios); nada em prod foi escrito.

O primeiro `--commit` do PATCH (antes da semeadura) tocou só o grupo 2 — `BOM-S6` e `WKS035`,
mal-tipados como `situational_character`, → `solo`. Correto e reversível; log
`scenarios-family-before-20260817T124244.json`.

---

## 3. Prova ponta-a-ponta — motor REAL sobre o dado de staging

`scripts/prova-companion-role.mjs`: bundle esbuild de `src/lib/promptEngine.js` (o mesmo padrão dos
testes), dados puxados da API de staging, 3.000 sorteios de `generateSlotPrompt`.

```
dados: 11 personas | 489 cenas | 2080 falas | 190 roupas | 6 specs
falas por papel: { protagonista: 2045, daughter: 20, mother: 15 }
cenas de acompanhante: FAM-MUS-02:daughter  FAM-VIN-03:mother  FAM-CAR-03:mother  FAM-CHE-03:mother

3000 sorteios | nulls: 0 | CRUZAMENTOS papel×fala: 0 | fala de acompanhante na boca do protagonista: 0

scenario_type → spec escolhida:
  2528  solo                  → Standard Veo3 Selfie
   248  family_moment         → Family Moment Selfie
   120  movement              → Cinematic Walk / Action
    67  vehicle               → Standard Veo3 Selfie      ← ver §4
    28  situational_character → Mother Selfie
     9  situational_character → Daughter Selfie
```

**✅ Invariante do §2 do plano mantida contra dado real:** cena de mãe → `Mother Selfie` → fala de
mãe; cena de filha → `Daughter Selfie` → fala de filha; nenhuma fala de acompanhante escapou para
a boca do protagonista.

Gate de qualidade antes do push: suíte **14/14** verde e `codex review --base 61f5d94` **limpo**
("No discrete, actionable correctness issues… internally consistent") — fecha a pendência §9.5.

---

## 4. Observações que NÃO são desta entrega (mas ficaram visíveis)

1. **Staging não tem spec `vehicle` ativa.** As 29 cenas `vehicle` caem na `Standard Veo3 Selfie`
   (67 dos 3.000 sorteios). É condição preexistente do ambiente, anterior ao PF-3C — mas vale
   conferir se prod tem a spec, porque o fallback silencioso é o mesmo padrão de defeito que o
   PF-2 corrigiu.
2. **Cota do formato acompanhante: ~1,2%** dos sorteios (37/3.000), contra 8,3% do `family_moment`.
   É o item 10 da pendência da PF-3B ("medir a cota depois de alguns ciclos") já com um número.
3. **UI ainda não expõe `companion_role`** (§9.1 do handoff anterior): cenário de mãe criado pela
   tela nasce sem papel e conta como `daughter`.

---

## 5. O que continua pendente

| # | Pendência | Condição |
|---|---|---|
| 1 | **Produção — tudo.** Migrations 18+19, 15 falas de mãe, PATCH dos 3 grupos | gate do Alex + `PF3_PROD_OK=sim`. Ordem obrigatória: migration (Mother Selfie ATIVA) → falas → PATCH |
| 2 | **Amostras de vídeo (8–10)**, com os casos de duas mãos e `FAM-MUS-02` | gate do Alex (§4 item 8/9 da PF-3B). Só a amostra prova que o Veo não faz o familiar falar/cantar |
| 3 | `import-daughter-scenarios.py` (33 `DS-*`) em staging | pendência 5 da PF-3B — não executada nesta sessão |
| 4 | `patch-ai-prompt-scenarios.py` em staging | pendência 5b (P1-b) — o gerador por IA segue com o prompt velho do banco |
| 5 | Decidir se os `FAM-*` semeados ficam em staging | hoje staging tem 33 cópias dos de prod; se atrapalharem outro teste, `PATCH status='inactive'` pelos ids do log |

**Ferramental promovido para o repo** (18/08), para que o rollout de prod não dependa de scratchpad:
`scripts/seed-fam-staging.py` (semeadura; recusa alvo que não seja staging),
`scripts/prova-companion-role.mjs` (a prova do §3; **somente leitura**, e apontar para produção
exige `PF3_PROD_READ=sim`) e o snapshot `docs/plans/PF3C-prod-fam-snapshot.json`.
A prova sai com código 1 se a invariante for violada — serve de gate automático antes de promover.

---

## 6. Como reverter (staging)

- **Dados semeados:** `PATCH status='inactive'` nos 33 ids de
  `pf3-rollback/staging-fam-seeded-20260817T124650.json`. **Nunca DELETE.**
- **PATCH dos cenários:** valores `_antes` em `pf3-rollback/scenarios-family-before-20260817T124703.json`
  (e `…124244.json` para os 2 do grupo 2). **Use os `mode=commit`** — os `…124208` e `…124655` são
  os dry-runs correspondentes e não descrevem escrita nenhuma.
- **Falas de mãe:** `PATCH status='inactive'` nas 15 `PF3-M-*`. Nunca DELETE.
- **Migrations:** `migrate down 1` (duas vezes, 19 depois 18) — **só depois** de reverter os dados,
  senão os registros marcados ficam inválidos.
- **Banco inteiro:** restaurar `pre-pf3c-20260817.zip` pelo admin UI do PocketBase.
