# PF-2 — FIX 1/3 — handoff de EXECUÇÃO

**Data:** 2026-08-15 · **Branch:** `pf-2-fix13` (worktree `/home/alex/projects/pf2`)
**Plano executado:** `docs/plans/PF2-fix1-3-cenario-spec.plan.md` (APROVADO em `REVISAO-PF-2026-08-15.md`)
**Estado:** código pronto e testado; **dados aplicados em STAGING**; **prod intocado**.
**Não houve push, merge nem deploy** — conforme a instrução do despacho.

Commits (na branch, nesta ordem):

| Commit | O quê |
|---|---|
| `1ae66a4` | `fix(prompt-engine)` — camera_style + environment_guard + disclaimer + factory |
| `9dd86b8` | `chore(pf-2)` — mapa de classificação + script de PATCH + rollback |
| `86e6766` | `chore(pf-2)` — PATCH aplicado em staging + amostra de prompts reais |

---

## 1. O que mudou no código

### `src/lib/promptEngine.js`

| Linha (pós-mudança) | Mudança |
|---|---|
| `:327-329` | comentário corrigido: o mapa tem **11** valores (dizia 10) e é declarado **fonte única de verdade** de `time_of_day` |
| `:345-352` | **novo** `export const LIGHT_BY_BUCKET` — luz em inglês por bucket (manhã/tarde/fim-de-tarde/noite) |
| `:366-388` | **nova** `export function buildEnvironmentGuard(scenario)` — pura, null-safe, `trim().toLowerCase()`; devolve `null` quando não há nada a dizer |
| `:151` | `buildPrompt` computa `const environmentGuard = buildEnvironmentGuard(scenario)` |
| `:209` | disclaimer `**IMPORTANT: This is a 100% fictional character. …**` logo após o título |
| `:212` | `**camera_style:** ${cameraStyle}` — a variável era computada desde a Phase 20 e **nunca emitida** |
| `:222-232` | `technical_specifications` e `negative_rules` foram **separados** em dois blocos `if (!leanMode)`, com o `environment_guard` emitido **entre** os dois e **sempre** (inclusive em `leanMode` — é dado da cena, não da spec) |

**Ordem final do prompt** (verificada por teste, lean e não-lean):
título → disclaimer → `persona_id`/`tipo` → `camera_style` → `persona` → `cenario` →
`wardrobe` → `idioma` → fala → `technical_specifications` → `environment_guard` →
`negative_rules` → `companion` (quando `speaker=companion`).

Nada mais foi tocado: `pickCompatibleTechSpec`, `SCENARIO_TYPE_TO_CAMERA_TYPE`,
`sceneBucket`, `getAdjacentBuckets`, `deriveSlotBucket`, `captionTemplates` e
`generateCaption` ficaram idênticos.

### `api/server.js` — `SCENARIOS_FACTORY`

| Linha | Mudança |
|---|---|
| `:550` | abertura deixa de dizer "graba un **selfie-video**" → "protagoniza un video vertical íntimo" |
| `:555` | some "encuadre selfie íntimo vertical" da lista de itens obrigatórios |
| `:556` | **nova** regra de COHERENCIA DE ENCUADRE por `scenario_type` (selfie só em `solo`; tracking em `movement`; POV em `vehicle`; plano do acompanhante em `situational_character`) |
| `:557` | regra de pessoas visíveis coerente com `situational_character` (exatamente 1 secundário) |
| `:569` | **nova** instrução do `CAMPO environment_type` (hunk 4.4 do plano) — o campo já era `required` no json_schema (`:614,619`), agora nasce coerente com o lugar |

### `src/lib/__tests__/promptEngine.environmentGuard.test.js` (novo)

Bundle esbuild do módulo **REAL** (padrão `generateCaption.test.js`), **sem réplica inline**.
**39 asserts**, incluindo:

- o loop do item (4) itera `Object.keys(TIME_OF_DAY_TO_BUCKET)` **importado do bundle** — os 11
  valores, nunca uma cópia — e valida bucket+luz em cada um;
- ordem dos blocos em `leanMode` e `!leanMode`, com `companionBlock` no fim;
- degradação graciosa (campos ausentes → sem linha, sem exceção);
- **(13) compatibilidade de export** — exigência do parecer da revisão (§PF-2).

### `scripts/` (novos, para dados)

- `scripts/pf2-fix-scenario-selfie.mjs` — aplicador dos PATCHes. `--dry-run` é o padrão,
  escrever exige `--commit`. Só toca `scenario_type` / `scenario_description` / `status`;
  **nunca delete**; `action=inactive` é recusada sem `--allow-inactive`. Tem **guarda de
  drift** (só escreve se o valor atual bater com o "antes" do mapa) e roda a re-auditoria
  no fim. Injeta User-Agent de browser (Cloudflare).
- `scripts/pf2-gen-classification.py` — gerador auditável do mapa (tabela explícita de casos).

---

## 2. Dados — o que a auditoria mostrou (e por que o escopo mudou)

Auditoria autenticada, **staging e prod** (prod: **só leitura**):

| | staging | prod |
|---|---|---|
| não-solo ativos | 70 | 103 |
| com linguagem de selfie | 58 (82%) | **77** (74%) — os "76" do estudo |
| └ `movement` | 31/39 | 31/39 |
| └ `vehicle` | 26/29 | 26/29 |
| └ `situational_character` | 1/2 | 20/35 |

Os **39 `movement` são os mesmos ids com as mesmas descrições** nos dois ambientes — o mesmo
mapa serve para os dois.

### 🔎 Achado que muda a leitura do FIX 1

**Não existe technical_spec ativa com `camera_type='vehicle'`** — nem em staging nem em prod.
As 4 ativas são `standard`, `companion`, `dialogue`, `walk`. Logo
`pickCompatibleTechSpec('vehicle', …)` cai no passo 3 e devolve **"Standard Veo3 Selfie"**.

Consequência: **os 26 cenários `vehicle` com linguagem de selfie NÃO estão em conflito hoje** —
a spec efetiva deles É a de selfie. E `situational_character` recebe a spec `companion`
("Daughter Selfie"), que é literalmente um selfie tirado pela acompanhante — caso C do plano.

**O conflito real é só com `movement`** (spec "Cinematic Walk / Action", que manda
`NEVER show any phone or device`): **31 cenários**, tratados assim —

| Caso | Qtd | Ação |
|---|---|---|
| **A. reclassify → `solo`** | 14 | descrição é selfie **estático** ("pauses", "stands at ease", "films himself" parado) → `scenario_type='solo'`, e a spec vira `standard` sozinha, sem mudança de código |
| **B. edit_desc** | 17 | cena é movimento real → sai só a frase de selfie/telefone, entra linguagem de tracking; lugar/luz/atmosfera preservados |
| **C. keep** | 39 | 26 `vehicle` + 1 `situational_character` (staging) + 12 sem linguagem de selfie |
| **D. inactive** | **0** | não propus nenhuma — decisão do Alex (ver §5) |

Mapa completo, com `old_description`/`new_description` de cada um:
**`docs/plans/PF2-fix1-3-classification.json`** (70 entradas).
Inverso pronto para rollback: **`docs/plans/PF2-fix1-3-classification.rollback.json`** (31).

### Aplicação em STAGING (feita)

```
Patched: 31 | Keep: 39 | Drift: 0 | Ausentes: 0 | Erros: 0
Re-auditoria: não-solo ativos 56 | selfie 27 {vehicle:26, situational_character:1}
              movement remanescentes (alvo 0): 0
2ª passada: "A patchear: 0 | Já no estado alvo: 31"  ← idempotente
```

Prompts montados com **dados reais de staging** (movement pós-edit, vehicle, reclassificado):
`docs/plans/evidence/PF2-amostra-prompts-staging.md`.

> Nota de medição: a re-auditoria desconta `shot on iPhone` / `filmed on iPhone` — é a
> **estética** que o próprio `SCENARIOS_FACTORY` pede ("filmado en iPhone, nunca CGI"), não
> enquadramento selfie. Era o único falso positivo restante (G15-VIN-01).

---

## 3. Testes rodados

Não existe `npm run test`. Suíte = loop Node pelos arquivos de `src/lib/__tests__/` (agora **10**):

```bash
npm ci        # o worktree estava sem node_modules
npm run build # ✓ built in 1.91s
for f in src/lib/__tests__/*.test.js; do node "$f" || exit 1; done
```

| Arquivo | Resultado |
|---|---|
| exportUtils | 16 passed, 0 failed |
| exportVideos | 20 passed, 0 failed |
| formality | 18 passed, 0 failed |
| generateCaption | 21 passed, 0 failed |
| imageEngine | 246 passed, 0 failed |
| pbFieldErrors | 12 passed, 0 failed |
| **promptEngine.environmentGuard (novo)** | **39 passed, 0 failed** |
| promptEngine.falaPool | 3 passed, 0 failed |
| promptEngine.speechLayers | 5 passed, 0 failed |
| userGuards | 17 passed, 0 failed |

Dry-run + commit + 2ª passada do script de dados: ver §2.

---

## 4. ⚠️ Achados que exigem decisão do Alex

1. **`renderTemplate` descarta o disclaimer e o `camera_style`.** O parecer da revisão previu
   que o `environment_guard` sobreviveria (e sobrevive — vai junto do bloco técnico). Mas o
   disclaimer cai no bloco `header` e o `camera_style` cai no `meta`, e `renderTemplate`
   (`src/lib/exportUtils.js:126-156`) descarta os dois blocos. O caminho **legado**
   (`formatPromptForExport`, `ProductionQueue.jsx:99-118`) preserva tudo.
   `renderTemplate` só é usado quando há registro em `export_templates`.
   **Não alterei `exportUtils.js`** — o parecer disse explicitamente que o comportamento é
   aceitável e que bastava cobrir por teste. O assert `(13)` congela o comportamento atual:
   se alguém mudar isso, o teste falha e força a decisão. Se o Alex quiser as 3 linhas no
   export por template, é uma mudança de ~2 linhas em `detectBlock` (+ revisar a paridade
   EXPORT-07) e vira um item próprio.
2. **`camera_type='vehicle'` não existe em nenhuma spec ativa.** Se um dia for criada uma spec
   `vehicle`, os **26** cenários `vehicle` marcados como `keep` viram conflito no mesmo instante
   (selfie × POV de veículo). O `reason` de cada um no JSON já registra isso.
3. **Duplicatas textuais** encontradas entre os `movement`: `WKS090`≡`WKS055` e `WKS115`≡`WKS080`
   (descrição idêntica). Foram **editadas** (não inativadas) e marcadas com `flag` no JSON.
   Inativar é caso D do plano — exige OK explícito **e** checagem de uso em `generated_prompts`
   dos últimos 7 dias, que **não** rodei porque não propus nenhum `inactive`.
4. **`situational_character` em prod tem 35 registros** (staging só 2). Todos `keep` pela regra
   do caso C, mas o pool de prod é bem maior que o de staging — vale o olho do Alex na validação
   visual (§5, item 4).

---

## 5. O que falta (gates)

| # | Passo | Quem | Estado |
|---|---|---|---|
| 1 | Revisar `docs/plans/PF2-fix1-3-classification.json` (as 70 entradas) | Alex | pendente |
| 2 | Merge/push da branch `pf-2-fix13` → `main` | Alex | **não feito** (instrução do despacho) |
| 3 | Deploy do **staging** (API-only, app `nlcuerhphhsx5colix4qteam`) — o código novo ainda **não** está no ar; hoje só os dados de staging estão corrigidos | Alex | pendente |
| 4 | Validação **visual** em staging: 2-3 vídeos olhando câmera×cena, incluindo **1 `situational_character`** (o factory exige 1 secundário, mas `buildPrompt` descreve o companion genericamente — `promptEngine.js:200-202`; o contrato só se valida no vídeo) | Alex | pendente |
| 5 | Auditoria + PATCH em **PROD** com o **mesmo mapa** (`--dry-run` → `--commit`) — os 31 ids existem lá e as descrições batem | Alex aprova, depois executar | **bloqueado por aprovação** |
| 6 | Deploy de **prod** (manual, API/UI do Coolify — sobe o `main` HEAD) | Alex | **bloqueado por aprovação** |

Comandos prontos:

```bash
# staging (já aplicado — reexecutar é no-op)
set -a; . ~/.secrets/pb-superuser-staging.env; set +a
PB_URL=https://staging-prompt-factory-pb.readclarito.com \
  node scripts/pf2-fix-scenario-selfie.mjs --map docs/plans/PF2-fix1-3-classification.json --dry-run

# PROD — só depois do OK explícito do Alex
set -a; . ~/.secrets/pb-superuser-prod.env; set +a
PB_URL=https://prompt-factory-pb.readclarito.com \
  node scripts/pf2-fix-scenario-selfie.mjs --map docs/plans/PF2-fix1-3-classification.json --dry-run
#   ... conferir "A patchear: 31 | Drift: 0" e então trocar --dry-run por --commit

# rollback (staging ou prod), se precisar
PB_URL=<url> node scripts/pf2-fix-scenario-selfie.mjs \
  --map docs/plans/PF2-fix1-3-classification.rollback.json --dry-run
```

---

## 6. Critérios de aceite do despacho

| Critério | Estado |
|---|---|
| (a) todo prompt tem `camera_style`, `environment_guard` e disclaimer | ✅ (guard só quando o cenário tem os campos — degradação prevista no plano §3.2) |
| (b) nenhum cenário ativo com linguagem selfie recebe spec walk/vehicle | ✅ em **staging** (0 `movement` remanescente). Em prod: pendente do gate. `vehicle` não recebe spec de veículo hoje — recebe a de selfie (§2) |
| (c) testes do módulo REAL via bundle esbuild, rodados no loop `node` | ✅ 39 asserts novos; suíte inteira verde |
| (d) `TIME_OF_DAY_TO_BUCKET` com 11 valores como fonte única | ✅ comentário corrigido + teste itera as chaves reais do bundle |
| (e) ordem dos blocos correta em lean e não-lean | ✅ asserts (9) e (10) |

**Fora de escopo, não tocado:** `captionTemplates`/doutrina de CTA (PF-1), `ai_prompts`,
FIX 0 (roupa na descrição), FIX 2 (spec citando o cenário), `CAPTION_FROM_SPEECH_TEXT`,
lógica de slot/bucket.
