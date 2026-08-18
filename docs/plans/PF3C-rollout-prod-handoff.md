# PF-3 / PF-3B / PF-3C — rollout em PRODUÇÃO: handoff de execução

**Data:** 2026-08-18 · **Ambiente:** produção (Contabo) · **Autorização:** explícita do Alex
("liberado para prod", 18/08), escopo confirmado item a item.
Antecede: `PF3C-rollout-staging-handoff.md` (staging, 17/08).

---

## 1. 🚨 O achado que inverteu a ordem do rollout

O handoff de staging mandava **migration → falas → PATCH**. Aplicar isso em prod, na ordem escrita,
teria **criado o vazamento que o PF-3C existe para impedir**. Medido antes de tocar em qualquer coisa:

| | Prod às 10:40 de 18/08 |
|---|---|
| Código | commit `62ea854e` — **51 commits atrás** de `origin/main` |
| Bundle servido | `companion_role`: 0 · `speech_role`: 0 · `family_moment`: 0 |
| Migrations no PB | parava em `1700000016` (nem a `17` do PF-3) |

O motor de prod era anterior ao PF-3: **não conhecia papel de fala nenhum**. Importar as 15 falas de
mãe naquele estado colocaria *"Mi hijo es mi orgullo"* na boca do protagonista numa cena solo — o
pool era um só. Ativar a `Mother Selfie` sem código novo piora: o motor velho não sabe escolher spec
por papel.

**Ordem correta, executada:** código → schema → dados → prova.

---

## 2. O que foi feito, em ordem, com prova

| # | Passo | Prova |
|---|---|---|
| 0 | Backup do PB de prod | `pre-pf3-rollout-20260818.zip` — 6,5 MB, 10:41:07Z |
| 1 | Deploy do app (API do Coolify — prod não tem webhook) | deploy `wiv0hfb0m3mj45txrss5gln6`, `is_api=t`, commit `176c0097`, `finished` |
| 2 | Verificação por conteúdo | bundle `index-DRHjkFsC.js` contém `companion_role`, `speech_role`, `family_moment`; 1 container; HTTP 200 |
| 3 | Migrations `17` + `18` + `19` (`docker cp` + restart) | sha256 conferido local×container; as três `applied`, sem erro |
| 4 | Specs | `Mother Selfie` (`u6qrgey2o6zetyo`) e `Family Moment Selfie` (`rwbyjjnbp2aug3u`) **active**; `Daughter Selfie` (`050vwvicmh70doi`) → `role=daughter` |
| 5 | `import-daughter-speeches.py --commit` (PF-3, herdada) | 20 falas `PF3-D-001..020`; conferência: 20 ativas com `speech_role=daughter` |
| 6 | `import-mother-speeches.py --commit` | 15 falas `PF3-M-001..015`; conferência: 15 ativas com `speech_role=mother` |
| 7 | `patch-family-moment.py --commit` | **35 patchados**: 29 → `family_moment`, 2 → `solo`, 4 com papel. Partição bateu o esperado (29/2/4), 0 fora dos grupos |
| 8 | `import-daughter-scenarios.py --commit` (PF-3B, herdada) | 33 `DS-*`, 3 por arquétipo × 11; **0 sem arquétipo** (seriam invisíveis ao motor) |
| 9 | `patch-ai-prompt-scenarios.py --commit` (P1-b) | `content` e `default_content` = 4346 chars, iguais à constante. Cache do Express expira em 60 s (TTL) — sem restart |
| 10 | **Prova ponta-a-ponta** | §3 |

As duas descrições reescritas do §5.2 entraram: `FAM-MAG-03` (o netinho pequeno cala, o avô fala) e
`FAM-MUS-02` (filha adolescente que **cantava** → filha adulta que **fala**; a spec proíbe canto).

---

## 3. Prova ponta-a-ponta em produção

`scripts/prova-companion-role.mjs` com `PF3_PROD_READ=sim` — somente leitura, 3.000 sorteios do
motor real sobre o dado de prod:

```
dados: 11 personas | 522 cenas | 2854 falas | 187 roupas | 6 specs
falas por papel: { protagonista: 2819, daughter: 20, mother: 15 }
cenas de acompanhante: 37 (4 FAM-* com papel + 33 DS-*)

3000 sorteios | nulls: 0 | CRUZAMENTOS papel×fala: 0 | fala de acompanhante na boca do protagonista: 0

scenario_type → spec escolhida:
  2371  solo                  → Standard Veo3 Selfie
   198  situational_character → Daughter Selfie
   152  family_moment         → Family Moment Selfie
   148  vehicle               → Standard Veo3 Selfie     ← ver §4
   118  movement              → Cinematic Walk / Action
    13  situational_character → Mother Selfie
```

**✅ Invariante do §2 do plano mantida em produção.** Cena de mãe → `Mother Selfie` → fala de mãe;
cena de filha → `Daughter Selfie` → fala de filha; nenhuma fala de acompanhante na boca do
protagonista.

**Cota do formato:** acompanhante saiu de ~1% para **7,0%** (211/3.000) e `family_moment` ficou em
**5,1%** (152/3.000). Fecha com número o item 10 da pendência da PF-3B.

---

## 4. ~~Achado — falta spec `vehicle`~~ → **DIAGNÓSTICO ERRADO, corrigido em 18/08**

O texto original desta seção dizia que os 29 cenários `vehicle` caindo na `Standard Veo3 Selfie`
eram "fallback silencioso" e "a mesma classe de defeito que o PF-2 corrigiu". **Está errado.**

`src/lib/vehicleSpecGuard.js` documenta o contrário: a PF-2 manteve os 26 cenários `vehicle` com
linguagem de selfie na descrição **apoiada em** não existir spec `vehicle` ativa — sem ela o motor
cai na `standard`, que É um selfie, e tudo fica coerente. Havia até um gate read-only pronto para o
dia em que alguém criasse a spec (`scripts/pf2-guard-vehicle-spec.mjs`), e ele passava.

Ou seja: não era defeito, era decisão, e ela estava protegida. O que a seção deveria ter dito é que
faltava um FORMATO de veículo, não que havia um bug.

Resolvido em 18/08 por decisão do Alex — spec `Vehicle Selfie` com doutrina de mão ancorada.
Ver `docs/plans/VEHICLE-SELFIE-rollout-handoff.md`.

---

## 5. O que continua pendente

| # | Pendência | Condição |
|---|---|---|
| 1 | **Amostras de vídeo (8–10)**, com os casos de duas mãos e o `FAM-MUS-02` | **gate do Alex**. Só a amostra prova que o Veo não faz o familiar falar nem cantar. Se sair artefato, os cenários de duas mãos voltam a `status='inactive'` |
| 2 | **UI não expõe `companion_role`** | cenário de mãe criado pela tela nasce sem papel → conta como `daughter` |
| 3 | **O gerador por IA não conhece `companion_role`** | o prompt sincronizado no passo 9 ensina `family_moment` e `speaker`, mas não o papel — cena de mãe gerada por IA nasce como filha |
| 4 | **Spec `vehicle`** | §4 |
| 5 | Falas de IA da sessão continuam fora do caminho companion | decisão v1 da PF-3, inalterada |

---

## 6. Como reverter (produção)

Ordem inversa — **dados antes do schema**, senão os registros marcados ficam inválidos.

- **Prompt do gerador:** `content`/`default_content` anteriores em
  `pf3b-rollback/ai-prompt-scenarios-before-20260818T070209.json` (`mode=commit`).
- **Cenários patchados:** valores `_antes` em
  `pf3b-rollback/scenarios-family-before-20260818T064532.json` (`mode=commit` — os outros três do
  mesmo minuto são dry-runs e não descrevem escrita).
- **33 `DS-*`:** `PATCH status='inactive'` nos `scenario_code` com prefixo `DS-`. **Nunca DELETE.**
- **Falas:** `PATCH status='inactive'` nas 20 `PF3-D-*` e nas 15 `PF3-M-*`. **Nunca DELETE**
  (ids `c_<id>` são compartilhados com o autopost).
- **Migrations:** `migrate down 1` três vezes (19 → 18 → 17), só depois de reverter os dados.
- **Código:** deploy do commit `62ea854e` pela API do Coolify.
- **Banco inteiro:** restaurar `pre-pf3-rollout-20260818.zip` pelo admin UI do PocketBase.
