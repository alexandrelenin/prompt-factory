# PF-1 — Doutrina de CTA — Handoff de EXECUÇÃO

**Branch:** `pf-1-doutrina-cta` (worktree `/home/alex/projects/pf1`) — pushada e **mergeada em `main`**
(`53f0dd3`) com autorização explícita do Alex em 16/08.
**Plano seguido:** `docs/plans/PF1-doutrina-cta.plan.md` (APROVADO em `REVISAO-PF-2026-08-15.md`).
**Data:** 2026-08-15, concluído em 2026-08-16.

## Estado em uma linha

**PF-1 no ar no staging, aceite fechado.** Fases A (código), B (PATCH `ai_prompts`), C (deploy do
staging + validação ponta a ponta) **feitas**; **falta só a Fase D — promoção da prod**, que exige
OK do Alex e tem uma ordem específica (§Gate 3: provider **antes** do deploy).

> **Provider:** o app usa **OpenCode Go** (`ai_providers` no PB). A conta OpenAI está **fora de
> uso** por decisão do Alex — não é caminho de contorno em nenhum passo deste documento.
> Cuidado: `/api/health` e `estimateCostUsd()` dizem `gpt-4o-mini` **cravado no código** e mentem
> sobre qual provider está ativo.

Leitura rápida: §3-bis (aceite fechado) · §5-bis (provider) · §Gate 3 (o que falta).

## ✅ PRODUÇÃO — promovida em 2026-08-16

| Passo | Estado |
|---|---|
| Env var `OPENCODE_GO_API_KEY` no app de prod | ✅ já existia (criada pelo Alex; mesma key do staging, conferido por hash) |
| Registro em `ai_providers` da prod | ✅ já existia — `OpenCode Zen (Alex)` / `zen/go/v1` / **`mimo-v2.5-pro`** / `all` / ativo |
| Deploy da prod | ✅ `f5oezl00j7w3oyj6xer38lvn`, API, disparo único, commit `8577a783`, `finished`. Raiz 200. |
| `ai_prompts` da prod (`captions` + `speeches`) | ✅ `content` **e** `default_content` = constantes, byte a byte |
| Health da prod | ✅ `{"model":"mimo-v2.5-pro","provider":{"ok":true,"name":"OpenCode Zen (Alex)","fallback":false}}` |
| Staging alinhado ao mesmo modelo | ✅ `mimo-v2.5-pro` nos dois ambientes |

**Rollback:** `docs/plans/pf1-rollback/prod-{captions,speeches}.before.json` (567 B / 2014 B, doutrina
velha) · commit anterior da prod: `53f0dd3671`.

**`mimo-v2.5-pro` foi a melhor escolha medida:** 257 tokens de saída, **zero de raciocínio**, 3/3 na
doutrina — cabe até no teto antigo, ao contrário de todos os outros modelos do endpoint Go.

### Ajuste fino do override na prod (3 iterações, medidas)

| Formulação da regra | Resultado |
|---|---|
| Lista **negra** ("quiero leerte" proibido por escrito) | ❌ 1 em 3 CTAs saiu **com a frase proibida** |
| Lista **branca** de 4 formas literais | ✅ 9/9 conformes, mas **variedade colapsou** (3 amostras repetindo as mesmas frases) |
| Lista branca por **palavra** + exigência de variar a construção | ✅ **9/9 conformes e 9 construções distintas** ← em vigor |

Lição registrada: proibir uma frase não impede o modelo de usá-la; exigir uma palavra funciona,
mas sem uma regra explícita de variação ele trava numa única construção.

⚠️ **Pendência menor:** a constante `CAPTIONS_FACTORY` no código da prod é a da versão anterior
(o deploy foi antes das duas últimas iterações). O comportamento **não** muda — o PB sobrescreve, e
`default_content` também já é o texto final — mas o próximo deploy da prod sincroniza o código.

⚠️ **Observação (não é falha):** o CTA gerado pode conter pergunta curta ("¿qué eliges tú?"). A
proibição de `?` vale para os templates de **piso** (onde a fala já é pergunta); para a IA nada no
requisito proíbe.

---

## 1. O que mudou (arquivo por arquivo)

### `src/lib/promptEngine.js`
| Onde | Mudança |
|---|---|
| `captionTemplates` (era 23-75, agora 23-105 com o docblock) | Reescrito por inteiro e **exportado** (`export const`). Todos os **42 CTAs** trocados: 1 ação (comentar), baixo esforço, termo de carinho + 👇 + 1-2 emojis quentes, sem `?`. Saíram todos os "guarda/comparte/etiqueta/cuéntame tu historia". Dois grupos **novos**: `fé` (5 CTAs — maior categoria da prod, 520 falas, antes caía no fallback) e `pega` (5 CTAs — Modo Pega da UI). Total: **9 grupos**. |
| hooks | Só **2** hooks mudaram, os dois que eram pergunta (`curiosidade` #5 e `sedução leve` #2) — com o CTA entrando sempre, ficariam duas perguntas na mesma legenda. Os outros 25 hooks antigos estão idênticos (conferido por diff de hooks). |
| `generateCaption`, regra de anexação (era :132, agora :164-165) | `const ctaIsQuestion = /\?/.test(template.cta)` e `parts = useFala && ctaIsQuestion && /\?/.test(falaText) ? [hook] : [hook, template.cta]`. **Efeito:** as 75,7% de falas com `?` (2219/2930 na prod) voltam a receber CTA. A guarda do plano 010 continua viva, agora condicionada ao CTA (teste 6d prova). |
| `CAPTION_FROM_SPEECH_TEXT` | **NÃO tocado** (segue `true`) — é a PF-10 que decide. |

### `src/lib/__tests__/generateCaption.test.js`
- import passa a trazer `captionTemplates`;
- **(6b)/(6c) reescritos** (a semântica mudou por decisão D-2), **(6d) novo** (guarda do 010),
  **bloco (9) novo** com ~390 asserts sobre o catálogo inteiro (1 ação, pede comentário, 👇,
  emoji quente, termo de carinho, sem `?`, sem `\n`, sem CTA repetido, termos distintos por grupo).
- Baseline **21 → 413 asserts**.

### `api/server.js`
| Linha (nova) | Mudança |
|---|---|
| 144-149 | `VALID_CTA_TYPES` perde `'experiencia'` → `['pergunta_ab','opiniao_direta','desafio']` + comentário explicando que o valor **continua** no `SelectField` do PB (279 legados). |
| 292-305 | Bloco `CALL TO ACTION EMBUTIDO` do `SPEECHES_FACTORY` reescrito: sai `experiencia`, entram BAJO ESFUERZO, PROHIBIDO (histórias longas / "cuéntame tu experiencia") e "a ÚNICA ação é COMENTAR". Sai a linha antiga *"NUNCA uses CTAs explícitos tipo 'comenta abajo'…"* (proibia o que a doutrina manda); a proibição de like/guardar/compartir/seguir foi preservada na frase nova. Fecha com cláusula **PRECEDENCIA** contra o `guideSection` (D-7). |
| 308 / 440 | `generateBatch(..., pegaMode = false, commentFocus = false)` e a chamada passando `commentFocus`. |
| 328-333 | `commentFocusInstruction` novo (6 formatos de gatilho + regras de baixo esforço), ativo só com `commentFocus && !pegaMode`. |
| 340 | `userPrompt` recebe `${commentFocusInstruction}` **antes** de `${pegaInstruction}`. |
| 363 | `cta_type` do `json_schema` passa a referenciar `VALID_CTA_TYPES` (as duas listas não podem mais divergir). |
| 420 | destructuring do body com `commentFocus = false` (retrocompatível com chamadores antigos). |
| 465-491 | `CAPTIONS_FACTORY` reescrito (2050 bytes): OBJETIVO = maximizar comentários, ESTILO DO CTA obrigatório, 1 ação, baixo esforço, variação de termo/palavras/emoji, PROIBIDO resposta longa, cláusula PRECEDENCIA. |
| 503 / 543 | `schemaHint` e o `content` do user prompt de `/api/generate-captions` alinhados ao CTA íntimo com termo de carinho + 👇. |

### `src/pages/Speeches.jsx`
- estado `commentFocus` nascendo **ligado** (:40);
- `commentFocus` no body do `POST /api/generate-speeches` (:74);
- toggle **"Foco em comentários"** abaixo do Modo Pega + aviso de que o Pega tem precedência (:425-440).

### Fora do escopo — **não** tocados (de propósito)
`camera_style` / `environment_guard` (PF-2), `CAPTION_FROM_SPEECH_TEXT` (PF-10),
`SelectField cta_type` do PocketBase, `src/pages/GeneratedPrompts.jsx:262` (badge dos legados),
`scripts/import-faith-speeches.py`, `hashtagSets`, formato de saída da legenda,
`competitor-style-guide.json`, migrations do PB.

---

## 2. Testes rodados (evidência)

Não existe `npm run test` neste repo — a suíte roda arquivo a arquivo com `node`.
⚠️ O worktree veio **sem `node_modules`**; foi preciso `npm ci` antes (o teste bundla
`promptEngine.js` com esbuild).

```
$ for f in src/lib/__tests__/*.test.js; do echo "== $f"; node "$f" | tail -2; done
exportUtils.test.js .............. 16 passed, 0 failed
exportVideos.test.js ............. 20 passed, 0 failed
formality.test.js ................ 18 passed, 0 failed
generateCaption.test.js .......... 413 passed, 0 failed   (baseline era 21)
imageEngine.test.js .............. 246 passed, 0 failed   (idêntico antes/depois — conferido com git stash)
pbFieldErrors.test.js ............ 12 passed, 0 failed
promptEngine.falaPool.test.js .... 3 passed, 0 failed
promptEngine.speechLayers.test.js  5 passed, 0 failed
userGuards.test.js ............... 17 passed, 0 failed

$ npm run build      → ✓ built in 1.8s (bundle contém "Foco em comentários": 1 ocorrência)
$ node --check api/server.js  → ok
$ checagens estáticas do plano (Tasks 3/4/5) → todas true
```

Inspeção humana de 4 legendas reais (Task 2 Step 6) — cada uma com **um** pedido de comentário,
sem pergunta duplicada, CTA não repete a fala. Exemplo (fé):

```
Le pido a Dios que el perdón sincero abre las puertas a la felicidad.

Mi vida 🥰 escríbeme "yo creo" aquí 👇

.
.
.
#silverfox #hombremaduro #amorverdadero #romantico #mujerfuerte
```

**Observação honesta:** o piso é determinístico por seed, então em casos como
`romance` + fala "¿una declaración o una acción?" o CTA que calha é `Comenta "sí" si lo sientes`
— obedece à doutrina (1 ação, baixo esforço), mas não casa semanticamente com a pergunta A/B da
fala. É limitação conhecida do piso sem IA (o piso não lê a fala); quando a IA está ativa, ela
sobrescreve. Não é regressão — antes desses casos saíam **sem CTA nenhum**.

---

## 3. PocketBase — o que já está aplicado

| Ambiente | Registro | id | Estado |
|---|---|---|---|
| **staging** | `ai_prompts.captions` | `tuqmssgmvujp6jo` | ✅ **PATCH aplicado** — `content` e `default_content` = `CAPTIONS_FACTORY` (2050 B), verificado byte a byte relendo do servidor |
| **staging** | `ai_prompts.speeches` | `hd6mw891f8nznoj` | ✅ **PATCH aplicado** — `content` e `default_content` = `SPEECHES_FACTORY` (2298 B), idem |
| **prod** | `ai_prompts.captions` | `5lnfnjku2sc2a6b` | ⛔ **NÃO tocado** — gate do Alex |
| **prod** | `ai_prompts.speeches` | `wsgob7wdmjii9an` | ⛔ **NÃO tocado** — gate do Alex |

Antes do PATCH os dois registros de staging tinham `content == default_content` (567 B e 2014 B);
o estado prévio está salvo em `docs/plans/pf1-rollback/staging-{captions,speeches}.before.json`.

**Ferramenta:** `docs/plans/pf1-rollback/apply-ai-prompts.py` — extrai o texto **das constantes de
`api/server.js`** (fonte única, nada digitado à mão), faz `PATCH` in place (nunca POST/delete) de
`content` **e** `default_content`, e refaz o pós-check byte a byte relendo do servidor.

```bash
python3 docs/plans/pf1-rollback/apply-ai-prompts.py staging          # dry-run (só compara)
python3 docs/plans/pf1-rollback/apply-ai-prompts.py staging --yes    # aplica  (JÁ FOI FEITO)
```

> ⚠️ Como o **código ainda não subiu** para o staging, "Restaurar padrão" na tela `/ai-prompts`
> hoje devolveria o `default_content` — que já é a doutrina **nova** (foi patcheado junto). Ou seja,
> o botão está seguro. Mas o `CAPTIONS_FACTORY` do **container** de staging ainda é o texto antigo:
> se alguém esvaziar o `content`, o Express cai no factory **velho** até o deploy.

---

## 3-bis. ACEITE FECHADO NO STAGING (2026-08-16, pós-deploy)

`main` = `53f0dd3` (merge da PF-1 sobre o `1afa36b` da PF-2). Deploy `b33o8z3ja0c6hznmmwrpocav`,
`is_webhook=t`, **um único** (sem o par push+API), `finished` 15:33. Bundle servido tem
`Foco em comentários` (PF-1) **e** `camera_style` (PF-2).

**Legendas — `POST /api/generate-captions`, 3 falas — 3/3 ESTRITO, 3/3 únicos:**
```
Déjame un comentario con un 'amén', mi amor 😘👇❤️
Comenta 'declaración' o 'acción', preciosa 💋👇😘
Escríbeme un 🔥 si ya lo sentiste, mi vida 😍👇🥰
```
2213 tokens de saída — cabe no teto novo (3100) e **não** caberia no antigo (600).
Os CTAs casam com a fala (o A/B virou "declaración o acción"; a de fé virou "amén").

**Falas — `POST /api/generate-speeches` com `commentFocus:true` — 6/6, zero `experiencia`.**
Primeira execução com o parâmetro de fato no código. Gatilhos: enquete binária
("¿café tranquilo o vino y conversación?"), 1 palavra ("Comenta 'sí'", "Dímela").

| Critério de aceite | Estado final |
|---|---|
| (a) nenhuma legenda pede mais de UMA ação | ✅ piso (413 asserts) + IA (3/3 pelo app) |
| (b) toda legenda tem CTA de baixo esforço | ✅ idem |
| (c) ajuste fino do override antes de promover | ✅ exercido (commit `ef75dde`) e revalidado |
| (d) `CAPTION_FROM_SPEECH_TEXT` intacto | ✅ |
| (e) testes passam | ✅ **822 asserts / 11 arquivos**, 0 falhas (inclui os 72 da PF-2) |

---

## 4. O que falta (gates)

### ~~Gate 1 — staging (código)~~ ✅ FEITO (2026-08-16)
Branch pushada, merge do `main` (PF-2) sem conflito, suíte verde nas duas frentes, push em `main`
→ webhook deployou. Verificado por conteúdo no bundle servido, não por hash local.

### Gate 1 (original) — staging (código)
- [ ] `git push` da branch / merge em `main` → o staging **deploya sozinho** (GitHub App).
      **Não** disparar o curl da API no mesmo ciclo (push OU API, nunca os dois — 503 registrado no `CLAUDE.md`).
- [ ] Confirmar na fila do Coolify que rodou o deploy do **push** (`is_webhook=t`, `status=finished`).
- [ ] Provar **por conteúdo** (hash local não serve): `grep -c 'Foco em comentários'` no bundle servido.

### ~~Gate 2 — aceite do modelo em staging~~ ✅ FEITO (ver §3-bis)
> **Decisão de provider (2026-08-16): o prompt-factory usa OpenCode Go. A OpenAI está fora** —
> não é opção de contorno em lugar nenhum deste documento. O provider vive em `ai_providers`;
> o `OPENAI_FALLBACK` do código é só a rede de segurança que ninguém quer acionar (ela leva a
> 429 silencioso, porque aquela chave não tem crédito e não vai ter).

- [x] `POST /api/generate-captions` no staging e ler os 3 CTAs: uma só ação, termo de carinho + 👇 +
      1-2 emojis, nada de história/experiência, sem repetição entre si.
      **Isto já pode ser feito ANTES do deploy** — o override do PB já está no ar (é o ponto do D-1).
      Rodado neste ciclo: ver §5 abaixo.
- [ ] `POST /api/generate-speeches` com `commentFocus:true` — **só depois do Gate 1**, porque o
      parâmetro é código novo. Aceite: 6 de 6 voltam, nenhum `cta_type='experiencia'`, gatilho
      respondível em 1-3 palavras.
- [ ] Salvar um lote pela UI `/falas` (prova de que o PB aceita os `cta_type` gerados, sem 400).
- [ ] Gerar um lote no `/bulk` e olhar 5 legendas: **toda** legenda com bloco de CTA, nenhuma com
      duas perguntas.
- [ ] Se algum critério vier vermelho: **ajustar o override no PB e repetir** (60s de cache do
      Express). Critério verde é requisito **antes** de promover.

### Gate 3 — produção (**só com OK explícito do Alex**)

> 🚨 **Ordem importa na prod.** O `main` já contém a PF-1, então o próximo deploy manual da prod
> sobe este código. Mas a prod tem `ai_providers` **vazia**, ou seja, ainda cai no `OPENAI_FALLBACK`
> — e essa chave não tem crédito nem vai ter (decisão: **o provider é OpenCode Go**). Se só o
> código subir, a geração de IA na prod segue falhando com 429.
>
> **Sequência da prod (nesta ordem):**
> 1. Criar `OPENCODE_GO_API_KEY` no app de prod pelo Coolify do **Contabo** (uuid
>    `marv90lu59ix8894wbjzqaqe`) — POST em `/applications/{uuid}/envs` **sem** `is_build_time`
>    (o POST rejeita esse campo; ele cria a var runtime + o espelho de preview).
> 2. `PF1_PROD_OK=sim python3 docs/plans/pf1-rollback/apply-provider.py prod --yes`
>    (cria o registro `OpenCode Go` / `deepseek-v4-pro` / `generation_type=all`).
> 3. Deploy da prod pela API (disparo único) — o mesmo deploy que faz a env var valer.
> 4. Os dois `ai_prompts` (passo abaixo) e a revalidação do aceite.
- [ ] Snapshot da prod (`docs/plans/pf1-rollback/prod-*.before.json`) + anotar o commit atual da prod.
- [ ] Deploy da prod pela **API** do Coolify (uuid `marv90lu59ix8894wbjzqaqe`), disparo único.
- [ ] PATCH dos dois `ai_prompts` da prod — comando **pronto, NÃO executado**:
      ```bash
      PF1_PROD_OK=sim python3 docs/plans/pf1-rollback/apply-ai-prompts.py prod --yes
      ```
      (o script recusa a prod sem `PF1_PROD_OK=sim`; envia `content` + `default_content` da mesma
      constante e refaz o pós-check byte a byte)
- [ ] Repetir as validações do Gate 2 contra a prod e atualizar `docs/plans/HANDOFF.md`.

---

## 5-bis. Provider trocado para OpenCode Zen (2026-08-16, autorizado pelo Alex)

Como a chave OpenAI está sem crédito **nos dois ambientes** (é a mesma chave — hash idêntico),
o Alex optou por usar o **OpenCode Zen** (`opencode go`) no staging. O que foi feito:

| Passo | Resultado |
|---|---|
| Key salva em `~/.secrets/opencode-zen.key` | pelo Alex |
| `GET /zen/v1/models` | ✅ 62 modelos; ids **sem** o prefixo `opencode/` |
| Env var `OPENCODE_API_KEY` no app de staging (Coolify) | ✅ uuid `ln74l10rxn227w0aw45qfn4x` (+ espelho de preview `ij2j8xfuuhvzkuualqulteku` — **não é duplicata**, é o mesmo padrão do `PB_REVIEWER_*`). O 1º POST falhou (`is_build_time` não é aceito no POST) e **não criou nada**. |
| Deploy | ✅ `do2y718u3dsu0xdrrtrrvqyn`, **um único** disparo pela API, sem push no ciclo. `finished`. |
| Registro `ai_providers` staging | ✅ `7pkbzkxqtmwxsa0` — base_url `https://opencode.ai/zen/v1`, `env_key_name=OPENCODE_API_KEY`, `generation_type=all`, ativo. Pós-check: o filtro do servidor acha o registro. |
| Prod | ⛔ intocada (nenhum provider, mesma chave OpenAI sem crédito) |

**Validação da doutrina contra a API do Zen, com o prompt REAL da PF-1** (system = `content` do PB
+ `guideSection`, idêntico ao que `api/server.js:543` monta):

- Legendas — `nemotron-3-ultra-free` e `deepseek-v4-flash-free`: **3/3 CTAs cumprem a doutrina
  inteira** (1 ação, pede comentar, 👇, emoji quente, termo de carinho variado, sem repetição).
  ✅ critérios (a) e (b) do aceite, **agora no caminho de IA** — e sem precisar ajustar o override
  (critério c não exigiu ajuste fino).
- Falas com o bloco `commentFocus` — `nemotron-3-ultra-free`, lote de 15: **15/15 sobreviveram** ao
  `validateAndFilterSpeeches`. ✅ **o risco R-3 não se materializou**.

### Aceite rodado PELO APP de staging (não só contra a API do provider)

| Rota | Resultado |
|---|---|
| `POST /api/generate-speeches` (6 falas) | ✅ **6/6 voltaram**, nenhum `cta_type='experiencia'`, todas com gatilho de baixo esforço ("Dime una", "dime una palabra"). ⚠️ o `commentFocus:true` do body foi **ignorado** — o container roda o `main` HEAD, que ainda não tem o parâmetro; a qualidade veio do `SPEECHES_FACTORY` novo no PB. O bloco `commentFocus` em si só foi provado **offline** (15/15). |
| `POST /api/generate-captions` (3 falas) | ❌ `finish_reason=length` — `max_tokens=600` não cabe modelo de raciocínio. |
| `POST /api/generate-captions` (12 falas → `max_tokens=2400`) | ✅ 12 legendas. **12/12 CTAs únicos**, zero cópia dos exemplos do prompt, mas **3/12 não pediam comentário explicitamente** ("deja tu huella aquí 👇", "quiero leerte aquí 👇", "déjame tu señal 👇"). |

**Ajuste fino do override (critério (c) do aceite, exercido de verdade):** o `CAPTIONS_FACTORY`
ganhou a regra *"El CTA DEBE contener EXPLÍCITAMENTE un verbo de comentar/escribir… Insinuaciones
como 'deja tu huella'… NO valen"* (commit `ef75dde`), e o PB de staging foi reaplicado **a partir da
mesma constante** (`content` e `default_content` byte a byte). A revalidação ficou pendente do free
tier liberar — ver estado no fim desta seção.

**Descoberta operacional:** legendas em lote pequeno **não funcionam** com esses modelos, porque
`max_tokens` é `n*200`. Lote de 12+ dá margem. Com provider não-raciocinador (ou OpenAI) o problema
não existe.

### Correção do Alex: o endpoint certo é **OpenCode Go**, não Zen (2026-08-16)

O Alex trocou a config no staging: `base_url` → `https://opencode.ai/zen/go/v1`,
`env_key_name` → `OPENCODE_GO_API_KEY` (key nova, já no container), e o `model`.
A key do plano **Go** dá 26 modelos de código; nos modelos pay-per-token do `zen/v1`
ela responde `CreditsError` igual à antiga. Estado final do registro `7pkbzkxqtmwxsa0`:

```
base_url  = https://opencode.ai/zen/go/v1
model     = deepseek-v4-pro
env_key   = OPENCODE_GO_API_KEY
tipo      = all      is_active = true
```

**Por que este modelo:** todos os modelos do endpoint Go são de **raciocínio** (é um gateway
para agentes de código). Medido com o prompt real da PF-1:

| Modelo | saída total | raciocínio | veredito |
|---|---|---|---|
| `deepseek-v4-pro` | 1702 | 1455 | ✅ **escolhido** — 3/3 CTAs na doutrina |
| `kimi-k2.5` | 3100 (estourou) | — | ❌ raciocina sem limite |
| `minimax-m2.5` | 1677 | 1466 | ❌ CTA fora da doutrina |
| `kimi-k3` | — | — | ❌ rejeita `temperature: 0.9` (só aceita 1) |
| `qwen3.7-max` | — | — | ❌ upstream 503 |

### Estado do aceite (medido pelo app de staging, salvo onde indicado)

| Critério | Estado |
|---|---|
| (a) nenhuma legenda pede mais de UMA ação | ✅ piso: 413 asserts · IA: 3/3 e 12/12 CTAs sem multi-ação |
| (b) toda legenda tem CTA de baixo esforço | ✅ mesma evidência |
| (c) ajuste fino do override antes de promover | ✅ **exercido**: 3/12 CTAs vinham com insinuação → regra do verbo explícito (commit `ef75dde`) → 3/3 na revalidação |
| (d) `CAPTION_FROM_SPEECH_TEXT` intacto | ✅ |
| (e) testes passam | ✅ 413 asserts + suíte inteira |
| falas sem `cta_type='experiencia'` | ✅ 6/6 pelo app, duas rodadas, dois modelos |
| **legendas pelo app** | ⚠️ **só depois do deploy** — ver abaixo |

⚠️ **Legendas ainda falham no staging até o código subir.** O container roda o `main` HEAD,
que tem o teto antigo (`speeches.length * 200` = 600 para 3 legendas) — e só o raciocínio come
~1455. O commit `51ee56f` sobe o teto para `n*200 + 2500` (máx. 8000); com ele, o mesmo prompt e
o mesmo modelo devolveram **3/3 CTAs na doutrina** (provado offline, no orçamento pós-fix).
`generate-speeches` nunca sofreu disso: teto fixo de 4000.

**⚠️ O que NÃO está resolvido (bloqueio de billing, não de código):**

1. **Saldo zero no workspace do Zen** — todo modelo pago responde
   `CreditsError: Insufficient balance` (`opencode.ai/workspace/wrk_01KTPDK8KAH2S6EGHBT7K9AGWF/billing`).
   Só o free tier funciona.
2. **Free tier é instável** — `FreeUsageLimitError` depois de poucas chamadas; `laguna-s-2.1-free`
   com endpoint fora do ar.
3. **Orçamento de tokens do app é apertado para esses modelos.** `/api/generate-captions` usa
   `max_tokens: min(n*200, 4000)` (`api/server.js:515`) = 600 para 3 legendas → os modelos free
   devolvem `finish_reason=length` e o app trata como erro. Modelos de **raciocínio**
   (`nemotron-*`, `hy3-free`, `big-pickle`) queimam o orçamento pensando e falham sempre.
   `/api/generate-speeches` não sofre disso: usa `max_tokens: 4000` fixo (`api/server.js:372`).

**Como ficou resolvido:** endpoint `zen/go/v1` com a key do plano Go do Alex + `deepseek-v4-pro`
+ o teto de tokens do commit `51ee56f`. **Recarregar OpenAI não é caminho** — decisão do Alex,
a conta está fora de uso.

**Candidatas a PF futura (dívida deixada pela troca de provider):**
- `max_tokens` configurável por provider — hoje é constante e foi calibrado para um modelo sem
  raciocínio; o `+2500` do `51ee56f` é folga fixa, não solução geral.
- `estimateCostUsd()` (`api/server.js:68-72`) tem o preço do gpt-4o-mini cravado → o custo
  exibido está errado com o OpenCode Go.
- `/api/health` (`api/server.js:1373`) devolve `model: 'gpt-4o-mini'` **literal**, o que faz
  parecer que o app está na OpenAI quando não está. Deveria ler o provider ativo.
- `OPENAI_FALLBACK` virou uma rede de segurança que só produz 429 silencioso: se o registro for
  desativado ou a env var sumir, o app degrada sem dizer por quê. Falhar alto seria melhor.

Script: `docs/plans/pf1-rollback/apply-provider.py` (dry-run por padrão; prod exige `PF1_PROD_OK=sim`).

---

## 5. Aceite do modelo — **BLOQUEADO por falta de créditos no provider**

Tentei rodar o aceite do Gate 2 (legendas) **sem deploy**, já que o override do PB está no ar.
6 tentativas ao longo de ~4 min, todas com `{"error":"provider rate limit — tente novamente em instantes"}`.

Log do container de staging (`nlcuerhphhsx5colix4qteam-143601876199` no druska) diz o motivo real:

```
[provider] no active provider for type=captions — using OpenAI fallback
Error generating captions: RateLimitError: 429 You have no credits remaining.
  type: 'insufficient_quota'
```

Ou seja: **a chave OpenAI do staging está sem crédito** e a coleção `ai_providers` não tem provider
ativo para `captions` (cai no fallback do env). **Nada disso tem relação com a PF-1** — nenhuma
legenda de IA sai do staging hoje, com ou sem a doutrina nova.

**Consequência para o aceite:** os critérios (a) "nenhuma legenda pede mais de uma ação" e
(b) "toda legenda tem CTA de baixo esforço" estão **provados para o piso** (413 asserts sobre os 42
CTAs do catálogo + inspeção humana), mas **não** para a saída da IA. O critério (c) — ajuste fino do
override até o modelo obedecer — **não pôde nem começar**. Antes de qualquer promoção:
**cadastrar o provider OpenCode Go** (feito em 2026-08-16, ver §5-bis) e então rodar os passos do Gate 2.

---

## 6. Rollback

| Camada | Como voltar |
|---|---|
| Prompt no PB de staging | `PATCH` com `content`/`default_content` de `docs/plans/pf1-rollback/staging-<key>.before.json` (⚠️ **não** use "Restaurar padrão" enquanto o código não subir — ver aviso do §3) |
| Código (branch não mergeada) | nada a fazer — nada foi pushado |
| Código já deployado | redeploy do commit anterior (staging) / `git_commit_sha=<sha>` + API (prod) |
| Só a regra de anexação (D-2) | reverter 2 linhas de `src/lib/promptEngine.js` |

## 7. Notas / desvios do plano

1. **`npm ci` foi necessário** (worktree sem `node_modules`); o plano não previa. O postinstall do
   esbuild fica pendente de aprovação do npm, mas o binário funciona (0.25.12).
2. **`imageEngine.test.js` tem 246 asserts**, não 242 como diz a tabela do plano — o número já era
   246 antes das mudanças (conferido com `git stash`). Nenhum teste se moveu.
3. **`grep -n "experiencia" api/server.js` não fica vazio**, ao contrário do que o plano esperava:
   sobram 6 ocorrências, todas legítimas — o texto **novo** proíbe "cuéntame tu experiencia" /
   "compartir una experiencia personal", e o `pegaInstruction` (não tocado) fala de EXPERIENCIA
   como tema. O que importa: `grep "'experiencia'"` só acha o comentário — **nenhum valor de enum
   sobrou**.
4. **Task 7 e Task 8 não executadas** — exigem push/aprovação, fora do mandato.
5. Um `__pycache__` entrou num commit e foi removido no commit seguinte.

## 8. Commits da branch

```
52e38e7 chore(pf1): snapshot de rollback do ai_prompts de staging + script de PATCH
7612475 feat(pf1): modo foco em comentarios na geracao de falas (gatilho de baixo esforco)
b592006 feat(pf1): aposenta cta_type=experiencia na geracao (banco e UI dos legados intactos)
c8ea2a0 feat(pf1): CAPTIONS_FACTORY passa a exigir 1 acao (comentar) e baixo esforco
810c534 fix(pf1): legenda de fala-pergunta volta a ter CTA de comentario (75,7% do catalogo)
eed5857 feat(pf1): CTAs de piso com 1 acao (comentar) e baixo esforco + grupos fe/pega
```
