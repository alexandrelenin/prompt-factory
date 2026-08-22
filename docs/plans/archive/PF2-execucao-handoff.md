# PF-2 — FIX 1/3 — handoff de EXECUÇÃO

**Data:** 2026-08-15 · **Atualizado:** 2026-08-16 (correções da revisão de código)
**Branch:** `pf-2-fix13` (worktree `/home/alex/projects/pf2`)
**Plano executado:** `docs/plans/PF2-fix1-3-cenario-spec.plan.md` (APROVADO em `REVISAO-PF-2026-08-15.md`)
**Estado (16/08, fim do dia):** ✅ **PF-2 COMPLETA EM PRODUÇÃO** — código mergeado, pushado e
deployado nos dois ambientes; os 31 PATCHes aplicados em staging **e** em prod; guarda saindo
`exit 0` nos dois; watchdog do cron ligado. Resta a validação **visual** do Alex (§5, passo 4).

> ⚠️ **O deploy de prod subiu PF-2 + PF-1.** O app de prod usa `git_commit_sha=HEAD`, e entre o
> push da PF-2 (`1afa36b`, 15:25) e o disparo do deploy (16:00) a sessão da PF-1 pushou o
> trabalho dela — o HEAD do `main` já era `53f0dd3` ("merge: main (PF-2 FIX 1/3) na
> pf-1-doutrina-cta"). É a armadilha já documentada no CLAUDE.md ("sobe o `main` HEAD do
> momento, sem trava"); faltou reverificar o HEAD imediatamente antes de disparar.
> **Alex decidiu manter** (16/08). Impacto medido da PF-1 em prod: os `ai_prompts` de prod
> ainda têm os overrides ANTIGOS (nenhum contém `BAJO ESFUERZO`) e `getSystemPrompt` usa o
> override quando existe — logo a doutrina nova da PF-1 **não está em vigor** para a geração
> via IA. Ficaram ativos: o piso determinístico de legendas (`captionTemplates`, que não passa
> por override), o filtro que impede gerar `cta_type='experiencia'` (legados intactos) e o
> checkbox opt-in na tela de Falas. Nenhum dado alterado. O aceite de saída real da IA que a
> revisão exigia para a PF-1 continua pendente — é gate da PF-1, não desta tarefa.

Commits (na branch, nesta ordem):

| Commit | O quê |
|---|---|
| `1ae66a4` | `fix(prompt-engine)` — camera_style + environment_guard + disclaimer + factory |
| `9dd86b8` | `chore(pf-2)` — mapa de classificação + script de PATCH + rollback |
| `86e6766` | `chore(pf-2)` — PATCH aplicado em staging + amostra de prompts reais |
| `97e4617` | `docs(pf-2)` — este handoff |
| `ee503c1` | `fix(pf2)` — restaura `REVISAO-CODIGO-PF.handoff.md` removido por engano |
| `a18e94c` | `fix(pf2)` — **bloqueante da revisão de código**: gate `PF2_PROD_OK=sim` no script de PATCH |
| `e2d76bd` | `fix(export)` — **importante da revisão de código**: preserva disclaimer + camera_style no export por template |
| `7243a9e` | `docs(pf-2)` — este handoff, atualizado com as correções da revisão |
| `99130d3` | `feat(pf-2)` — **importante da revisão de código**: guarda da futura spec `camera_type='vehicle'` |

### Correções da revisão de código (`REVISAO-CODIGO-PF-2026-08-15.md`, §PF-2 — veredito REJEITADO)

**Os três achados estão resolvidos.**

| Achado | Gravidade | Estado |
|---|---|---|
| Script de PATCH escrevia em prod só com `--commit`, sem gate técnico | 🔴 Bloqueante | ✅ `a18e94c` — recusa `--commit` contra `prompt-factory-pb.readclarito.com` sem `PF2_PROD_OK=sim`; dry-run continua o padrão |
| `renderTemplate` descartava disclaimer e `camera_style` no export | 🟡 Importante | ✅ `e2d76bd` — ver §1, `src/lib/exportUtils.js` |
| Sem guarda para o dia em que existir spec ativa `camera_type='vehicle'` | 🟡 Importante | ✅ `99130d3` — ver §1, `src/lib/vehicleSpecGuard.js` |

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

Nada mais foi tocado: `pickCompatibleTechSpec`, `sceneBucket`, `getAdjacentBuckets`,
`deriveSlotBucket`, `captionTemplates` e `generateCaption` ficaram idênticos.

Depois, em `99130d3`, `SCENARIO_TYPE_TO_CAMERA_TYPE` **mudou de arquivo** (foi para
`vehicleSpecGuard.js`, com import + re-export aqui) — o mapa em si é byte a byte o mesmo, e
um assert compara os dois. Comportamento inalterado.

### `api/server.js` — `SCENARIOS_FACTORY`

| Linha | Mudança |
|---|---|
| `:550` | abertura deixa de dizer "graba un **selfie-video**" → "protagoniza un video vertical íntimo" |
| `:555` | some "encuadre selfie íntimo vertical" da lista de itens obrigatórios |
| `:556` | **nova** regra de COHERENCIA DE ENCUADRE por `scenario_type` (selfie só em `solo`; tracking em `movement`; POV em `vehicle`; plano do acompanhante em `situational_character`) |
| `:557` | regra de pessoas visíveis coerente com `situational_character` (exatamente 1 secundário) |
| `:569` | **nova** instrução do `CAMPO environment_type` (hunk 4.4 do plano) — o campo já era `required` no json_schema (`:614,619`), agora nasce coerente com o lugar |

### `src/lib/exportUtils.js` — preservação no export por template (`e2d76bd`)

Correção do achado **Importante** da revisão de código. `renderTemplate` montava a saída a
partir de blocos detectados no `final_prompt`, e o disclaimer caía em `header` e o
`camera_style` em `meta` — **os dois blocos que ele não emite**. Resultado: quem exporta com
um `export_templates` selecionado (`GeneratedPrompts` e `ProductionQueue`) entregava ao Veo3
um prompt **sem as duas linhas novas**. O `environment_guard` escapava por acaso de
ordenação, acumulado no bloco técnico.

| Linha (pós-mudança) | Mudança |
|---|---|
| `:113-130` | `blocks` ganha `disclaimer` e `camera_style` como blocos próprios (antes eram engolidos por `header`/`meta`) |
| `:131-136` | `detectBlock` reconhece `**IMPORTANT:` → `disclaimer` e `**camera_style:**` → `camera_style` |
| `:190-196` | novo `alwaysOn` — as duas linhas saem **sempre** que existirem no prompt, logo após o cabeçalho |
| `:223` | `body = [header, ...alwaysOn, ...bodySegments]` — mantém a ordem do prompt |

Decisão de contrato: disclaimer e `camera_style` **não são partes do template** — são
requisitos do prompt entregue ao Veo3. Por isso saem mesmo com todas as partes desligadas, e
não ganharam chave em `EXPORT_PARTS` (nada muda para templates já cadastrados no banco).
`persona_id`/`tipo` continuam fora do export, e prompt **legado** (sem as linhas novas)
exporta byte a byte como antes — os blocos ficam vazios e nada é injetado, o que preserva a
paridade EXPORT-07 (`renderTemplate(default) === formatPromptForExport + caption`).

Ordem final do export por template:

```
# 08:00 - Prompt 1
**IMPORTANT: This is a 100% fictional character. NOT a real person. Do NOT match to any real individual.**
**camera_style:** cinematic tracking shot
**persona:** … → **cenario:** → **wardrobe:** → **idioma:** → **fala:**
**technical_specifications:** … → **environment_guard:** … → **negative_rules:** …
(caption)
```

### `src/lib/vehicleSpecGuard.js` — guarda da futura spec `vehicle` (`99130d3`)

Fecha o terceiro achado da revisão. Os 26 cenários `vehicle` com linguagem de selfie foram
mantidos (`keep`) **porque hoje não existe spec ativa `camera_type='vehicle'`** — o motor cai
no fallback e entrega a `Standard Veo3 Selfie`. A condição estava só escrita no `reason` do
JSON; nada impedia cadastrar a spec e reintroduzir o defeito nos 26 de uma vez.

Módulo **puro** (sem deps de `storage`/`pb`), no padrão do `formality.js` — importável tanto
pelo bundle do app quanto por script `.mjs` em node puro:

| Export | O quê |
|---|---|
| `findSpecSelfieConflicts({technicalSpecs, scenarios})` | a regra: conflito exige **as duas pontas** — spec **ativa** de câmera não-selfie + cenário **ativo** daquele tipo com linguagem de selfie |
| `SELFIE_CAMERA_TYPES` | `standard` e `companion` são selfie **por definição** e nunca conflitam (a spec companion É um selfie da acompanhante) |
| `SELFIE_LANGUAGE_RE` / `hasSelfieLanguage()` | a regex da auditoria ganha dono único, com o desconto de `shot on iPhone` (estética que o factory pede, não enquadramento) |
| `SCENARIO_TYPE_TO_CAMERA_TYPE` | **migrado** de `promptEngine.js`, que agora importa e re-exporta — motor e guarda leem o mesmo mapa. Mesmo movimento do Plan 003 com `formality.js`; a API pública de `promptEngine` não muda |

A regra é genérica, não só `vehicle`: vale para qualquer spec ativa de câmera não-selfie
(`walk`, `vehicle`, `dialogue`). Há ainda um **aviso** (não-conflito) quando existe spec ativa
com `camera_type` vazio e nome de veículo — o buraco de "cadastrar agora, canonizar depois".

### `scripts/pf2-guard-vehicle-spec.mjs` — o gate operacional (`99130d3`)

Só leitura. Puxa `technical_specs` + `scenarios` do PocketBase, roda a função e **sai com
código 1** quando há conflito, listando código, id, tipo, câmera e a spec que passou a valer.
Serve como gate antes de promover deploy ou como cron de alerta (`--json`).

Rodado contra os bancos reais em 16/08:

```
staging → exit 0   "Câmeras não-selfie com spec ATIVA: dialogue, walk"
                   OK — nenhum cenário ativo com linguagem de selfie recebe spec não-selfie
prod    → exit 1   FALHA — 31 cenário(s) em conflito {"movement":31}
```

O `exit 1` da prod **não é falso positivo**: são exatamente os 31 `movement` do mapa, que
seguem sem PATCH em produção (passo 5 dos gates, bloqueado por aprovação). A guarda já está
medindo o estado real — quando o PATCH de prod rodar, esse comando passa a sair 0.

### `scripts/pf2-guard-watch.py` + cron do Hermes — a guarda rodando sozinha

O gate acima só protege se alguém rodar. Este watchdog é o "sozinho", no mesmo contrato dos
outros crons do Alex (`--no-agent`, **silêncio = nada entregue**):

- roda a guarda nos **dois** ambientes, compara com a execução anterior
  (`~/.hermes/cron/pf2-guard-state.json`) e **só fala quando piora**;
- **alerta** quando (a) surge câmera não-selfie nova com spec ativa **e** ela cria conflito —
  o gatilho da spec `vehicle`; (b) o número de conflitos sobe; (c) a guarda não roda (script
  ausente, credencial faltando, PB fora do ar);
- **cala** quando o quadro está igual ou melhor, inclusive na primeira execução (só grava a
  linha de base). Spec nova sobre catálogo limpo é mudança legítima, não incidente — não acorda
  ninguém.

Ponto de entrada do cron: `~/.hermes/scripts/pf2-guard-watch.py` (wrapper fino, fora do repo —
mesmo arranjo de `war-room-watch.py` → `war-room.py`; a lógica fica versionada aqui).

**Job criado e PAUSADO** — `pf2-guard-spec-cenario`, id `17d7d615ddf7`, `15 8 * * *`,
`telegram:345839028`. Está pausado de propósito: o wrapper aponta para
`/home/alex/projects/prompt-factory`, e `pf2-guard-vehicle-spec.mjs` **ainda não existe lá**
(vive na branch `pf-2-fix13`). Ligar antes do merge só produziria o alerta "guarda ausente";
ligar antes do PATCH de prod produziria alerta legítimo, porém já conhecido (os 31 `movement`).
Ativação no passo 8 dos gates (§5).

Caminhos de alerta exercitados contra os bancos reais antes de pausar: linha de base,
segunda passada silenciosa, spec nova (simulada tirando `walk` da base → alertou só a prod, que
tem os 31), conflitos subindo (5 → 31) e guarda ausente.

### `src/lib/__tests__/promptEngine.environmentGuard.test.js` (novo)

Bundle esbuild do módulo **REAL** (padrão `generateCaption.test.js`), **sem réplica inline**.
**45 asserts** (eram 39 antes da correção de export), incluindo:

- o loop do item (4) itera `Object.keys(TIME_OF_DAY_TO_BUCKET)` **importado do bundle** — os 11
  valores, nunca uma cópia — e valida bucket+luz em cada um;
- ordem dos blocos em `leanMode` e `!leanMode`, com `companionBlock` no fim;
- degradação graciosa (campos ausentes → sem linha, sem exceção);
- **(13) export** — reescrito em `e2d76bd`: antes o assert *congelava* a perda do disclaimer e
  do `camera_style` no `renderTemplate`; agora **exige a preservação** — presença nos dois
  caminhos (legado e template), ordem cabeçalho → disclaimer → camera_style → resto, ausência
  de duplicata, comportamento always-on (partes todas desligadas) e não-regressão do prompt
  legado.

### `src/lib/__tests__/vehicleSpecGuard.test.js` (novo)

**27 asserts**, node puro sobre o módulo real (sem bundle, como `formality.test.js`), com um
único uso de esbuild no item (9) para cruzar com o `promptEngine` REAL:

- (1) o estado de hoje (4 specs ativas, sem `vehicle`) → sem conflito;
- (2) **o gatilho**: com uma spec `vehicle` ativa, o cenário `vehicle` com selfie é acusado,
  nomeando a spec que passou a valer;
- (3) `solo`/`situational_character` nunca conflitam (specs de selfie);
- (4) `movement` com selfie **é** conflito hoje (a spec `walk` já existe);
- (5) spec inativa e cenário inativo não disparam nada;
- (6) `shot on iPhone` não conta; (7) entradas degeneradas não lançam; (8) o aviso da spec com
  `camera_type` vazio;
- (9) o mapa do módulo é **idêntico** ao re-exportado pelo `promptEngine`, e
  `pickCompatibleTechSpec('vehicle', …)` prova a premissa do `keep`: sem spec `vehicle` devolve
  a `standard`; com ela, devolve a `vehicle`.

### `scripts/` (novos, para dados)

- `scripts/pf2-fix-scenario-selfie.mjs` — aplicador dos PATCHes. `--dry-run` é o padrão,
  escrever exige `--commit`. Só toca `scenario_type` / `scenario_description` / `status`;
  **nunca delete**; `action=inactive` é recusada sem `--allow-inactive`. Tem **guarda de
  drift** (só escreve se o valor atual bater com o "antes" do mapa) e roda a re-auditoria
  no fim. Injeta User-Agent de browser (Cloudflare).
  **`a18e94c`:** com `PB_URL` de produção, `--commit` é recusado sem `PF2_PROD_OK=sim` no env
  (mesmo padrão do `PF1_PROD_OK` da PF-1) — o gate deixou de ser só de processo.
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

Não existe `npm run test`. Suíte = loop Node pelos arquivos de `src/lib/__tests__/` (agora **11**):

```bash
npm ci        # o worktree estava sem node_modules
npm run build # ✓ built in 1.95s
for f in src/lib/__tests__/*.test.js; do node "$f" || exit 1; done
```

Rodada mais recente — **após a correção de export (`e2d76bd`)**:

| Arquivo | Resultado |
|---|---|
| exportUtils | 16 passed, 0 failed |
| exportVideos | 20 passed, 0 failed |
| formality | 18 passed, 0 failed |
| generateCaption | 21 passed, 0 failed |
| imageEngine | 246 passed, 0 failed |
| pbFieldErrors | 12 passed, 0 failed |
| **promptEngine.environmentGuard (novo)** | **45 passed, 0 failed** (era 39 antes de `e2d76bd`) |
| promptEngine.falaPool | 3 passed, 0 failed |
| promptEngine.speechLayers | 5 passed, 0 failed |
| userGuards | 17 passed, 0 failed |
| **vehicleSpecGuard (novo)** | **27 passed, 0 failed** |

`exportUtils.test.js` continua em 16 asserts **incluindo a paridade EXPORT-07** — o fixture
dela não tem as linhas novas, então a mudança de `renderTemplate` não a afeta; a preservação
é exercitada pelo item (13) do teste novo, com o prompt real montado pelo `buildPrompt`.

Dry-run + commit + 2ª passada do script de dados: ver §2.

---

## 4. ⚠️ Achados que exigem decisão do Alex

1. ~~**`renderTemplate` descarta o disclaimer e o `camera_style`.**~~ ✅ **RESOLVIDO em `e2d76bd`**
   (16/08). Na primeira entrega eu não alterei `exportUtils.js` porque o parecer do plano
   (`REVISAO-PF-2026-08-15`) dizia que o comportamento era aceitável e bastava cobrir por
   teste — e o assert (13) apenas congelava a perda. A **revisão de código** discordou e
   classificou como *Importante*: disclaimer e estilo de câmera são requisitos novos do prompt
   entregue ao Veo3, e o caminho por template é o caminho normal em `GeneratedPrompts` e
   `ProductionQueue`. Implementado conforme §1 (`src/lib/exportUtils.js`): as duas linhas viraram blocos próprios no
   parse e saem sempre, logo após o cabeçalho. O teste (13) passou a **exigir** a preservação.
2. ~~**`camera_type='vehicle'` não existe em nenhuma spec ativa.**~~ ✅ **RESOLVIDO em `99130d3`**
   (16/08). A condição segue verdadeira — se a spec `vehicle` for criada, os **26** cenários
   `keep` viram conflito no mesmo instante —, mas deixou de depender só do `reason` no JSON:
   agora há `src/lib/vehicleSpecGuard.js` (regra pura, 27 asserts) e
   `scripts/pf2-guard-vehicle-spec.mjs` (gate só-leitura, `exit 1` no conflito). Ver §1.
   **Falta uma decisão sua, pequena:** onde pendurar o gate — rodar à mão antes de promover,
   ou virar cron/alerta. Enquanto o PATCH de prod não rodar, o comando sai **1** em produção
   (pelos 31 `movement`), então ligar como cron só faz sentido depois do passo 5 dos gates.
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
| 1 | Revisar `docs/plans/PF2-fix1-3-classification.json` (as 70 entradas) | Alex | ✅ aprovado (16/08) |
| 2 | Merge da branch `pf-2-fix13` → `main` + push | Alex | ✅ `1afa36b`, sem conflito; suíte 11/11 e build verdes no main pós-merge |
| 3 | Deploy do **staging** | — | ✅ auto-deploy do push (`v6etcxui67txarlp1n17p0l7`, webhook, 1 container, 200). Bundle servido confere por conteúdo: disclaimer, `camera_style`, `environment_guard`, `golden hour light` |
| 4 | Validação **visual**: 2-3 vídeos olhando câmera×cena, incluindo **1 `situational_character`** (o factory exige 1 secundário, mas `buildPrompt` descreve o companion genericamente — `promptEngine.js:200-202`; o contrato só se valida no vídeo) | Alex | ⏳ **ÚNICO PENDENTE** |
| 5 | PATCH em **PROD** com o mesmo mapa | Alex aprovou 16/08 | ✅ `Patched: 31, Drift: 0, Erros: 0`; 2ª passada `Já no estado alvo: 31` (idempotente); re-auditoria `movement remanescentes: 0` |
| 6 | Deploy de **prod** (API do Coolify no Contabo — 1 disparo, sem webhook) | Alex aprovou 16/08 | ✅ `w11rvjxxudghwt8vj1qxno70` → finished, commit `53f0dd3`; 200, 1 container, labels Traefik idênticos antes/depois. **Subiu PF-1 junto** — ver o aviso no topo |
| 7 | `scripts/pf2-guard-vehicle-spec.mjs` contra prod tem de sair `exit 0` | — | ✅ era `exit 1` (31 `movement`), virou **`exit 0`** depois do PATCH. Staging idem |
| 8 | **Ligar o cron da guarda** (`hermes cron resume 17d7d615ddf7`) | — | ✅ ativo, `15 8 * * *`, telegram. Linha de base gravada com **0 conflitos nos dois ambientes** — daqui pra frente ele só fala se regredir |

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
#   ... conferir "A patchear: 31 | Drift: 0" e então:
#   PF2_PROD_OK=sim PB_URL=https://prompt-factory-pb.readclarito.com \
#     node scripts/pf2-fix-scenario-selfie.mjs --map docs/plans/PF2-fix1-3-classification.json --commit
#   (sem PF2_PROD_OK=sim o script RECUSA escrever em prod — gate de `a18e94c`)

# guarda spec×cenário (só leitura; exit 1 = conflito)
PB_URL=https://staging-prompt-factory-pb.readclarito.com node scripts/pf2-guard-vehicle-spec.mjs
PB_URL=https://prompt-factory-pb.readclarito.com     node scripts/pf2-guard-vehicle-spec.mjs

# watchdog (os dois ambientes de uma vez; --watch = só fala se piorou)
python3 scripts/pf2-guard-watch.py           # relatório, para rodar à mão
python3 scripts/pf2-guard-watch.py --watch   # o que o cron executa

# ligar/desligar o cron (job já criado, hoje pausado)
hermes cron resume 17d7d615ddf7     # depois do merge + PATCH de prod
hermes cron pause  17d7d615ddf7
hermes cron run    17d7d615ddf7     # dispara no próximo tick, para conferir

# rollback (staging ou prod), se precisar
PB_URL=<url> node scripts/pf2-fix-scenario-selfie.mjs \
  --map docs/plans/PF2-fix1-3-classification.rollback.json --dry-run
```

---

## 6. Critérios de aceite do despacho

| Critério | Estado |
|---|---|
| (a) todo prompt tem `camera_style`, `environment_guard` e disclaimer | ✅ (guard só quando o cenário tem os campos — degradação prevista no plano §3.2). Desde `e2d76bd` as três linhas também **chegam ao arquivo exportado** nos dois caminhos, não só ao `final_prompt` |
| (b) nenhum cenário ativo com linguagem selfie recebe spec walk/vehicle | ✅ em **staging** (0 `movement` remanescente), agora **verificável por comando**: `pf2-guard-vehicle-spec.mjs` sai 0 em staging e 1 em prod (os 31 pendentes do gate). `vehicle` não recebe spec de veículo hoje — recebe a de selfie (§2), e a guarda protege essa premissa |
| (c) testes do módulo REAL via bundle esbuild, rodados no loop `node` | ✅ 45 asserts novos; suíte inteira verde |
| (d) `TIME_OF_DAY_TO_BUCKET` com 11 valores como fonte única | ✅ comentário corrigido + teste itera as chaves reais do bundle |
| (e) ordem dos blocos correta em lean e não-lean | ✅ asserts (9) e (10); a ordem no export por template é coberta pelo (13) |

**Fora de escopo, não tocado:** `captionTemplates`/doutrina de CTA (PF-1), `ai_prompts`,
FIX 0 (roupa na descrição), FIX 2 (spec citando o cenário), `CAPTION_FROM_SPEECH_TEXT`,
lógica de slot/bucket.

**Veredito da revisão de código a reavaliar:** o parecer de 15/08 **rejeitou** a PF-2 pelo
bloqueante do gate de produção. Os **três** achados estão resolvidos — `a18e94c` (bloqueante),
`e2d76bd` e `99130d3` (importantes). A branch está pronta para nova passada de revisão.
