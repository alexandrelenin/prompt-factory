# Prompts de imagem mais ligados à página — Spec de design

> **Status:** ✅ **LIVE prod+staging (2026-07-28)** — dados (19 reescritas de cena) + código (foreground) aplicados. Design + plano abaixo.
> **Origem:** feedback do Alex após um teste real — "as imagens eram nada relacionadas às páginas. Muitos velhos pintando quadros, coisa estranha."

---

## Problema (o que a investigação provou)

Debug sistemático dos dados e dos 80 prompts reais que o Alex gerou em prod (via superuser, on-host). **Não é bug de código** — o motor (`imageEngine.js`) casa cena/roupa por arquétipo corretamente e injeta a descrição física completa (nenhuma persona usa `@handle`; todas têm `appearance`). As queixas vêm de **conteúdo (seed de cenas)** + **estrutura do prompt**:

1. **"Velhos" = design proposital.** As 11 personas são "silver fox" 48–55 (detalhado no `appearance`). **Decisão do Alex: MANTER.** Fora de escopo.
2. **"Nada relacionado à página" = pools de cena fracos em 2 arquétipos.** O match funciona, mas o conteúdo varia:
   - **Fortes** (leem a profissão): `rancheiro` (curral/cavalos/celeiro), `capitao` (porto/veleiro/farol), `magnata` (penthouse/iate/boardroom), `chef` (cozinha/mercado/bistrô), `vinhateiro` (vinícola), `arquiteto` (estúdio/maquete), `musico` (jazz/vinil/violão), `carpinteiro` (oficina/marcenaria), `escritor` (máquina de escrever/biblioteca).
   - **Fracos:** `medico` (só 3/14 com pista: livros de medicina, pátio de hospital, consultório — e nenhuma saiu no teste) e `bombeiro` (só ~2/14: firehouse, red pickup; o resto é cozinha/varanda/parque/sala genéricos). Resultado: essas páginas parecem "um senhor qualquer".
3. **"Pintando quadros" = punhado de cenas que renderizam como arte.** `magnata → "Modern Art Gallery"` (telas emolduradas), `arquiteto → "Pinned Sketches Wall"` (esboços na parede), `escritor → "Paper-Strewn Desk"`. Homem maduro entre telas/desenhos → o modelo põe um pincel na mão.

## Decisões (do Alex)

| # | Decisão |
|---|---------|
| Idade das personas | **MANTER 48–55** (silver fox é o branding). Não tocar `personas`. |
| Força da profissão | **Pool misto por arquétipo**: ~7 âncora sutil + ~3 explícita + ~4 lifestyle pura (14 cenas). Mantém o clima warm/romântico do funil. |
| Cenas "artsy" | **Remover/reescrever** as que viram pintura/desenho. |
| Estrutura do prompt | **Mudar agora** (código), mesmo sem validação visual local — Alex aceitou o risco. |

## Escopo (preciso)

**Parte 1 — Reescrita de cenas (`image_scenes`, só dados):**
- **`medico`** e **`bombeiro`**: reescrever as ~8–10 cenas genéricas de cada um → âncora de profissão **mantendo warm/romântico** (ex.: médico *"warm home study, a stethoscope resting on open medical books beside a brass lamp, golden light"*; bombeiro *"a firefighter's turnout coat hung by the door of a cozy home, warm evening lamplight"*). Mira: ≥10/14 com pista clara, ~4 lifestyle preservadas.
- **De-artsy** (posando pra câmera, não criando arte): `magnata "Modern Art Gallery"`, `arquiteto "Pinned Sketches Wall"`, e revisar `escritor "Paper-Strewn Desk"`.
- **Fortes ficam intocados** (rancheiro/capitao/chef/vinhateiro/musico/carpinteiro + resto de magnata/arquiteto/escritor).
- Seed versionado em `docs/plans/008-*.draft.json` + reuso do `scripts/import-image-scenes.py` (atualiza por `scenario_code`). Snapshot "antes" salvo em scratchpad.

**Parte 2 — Estrutura do prompt (`src/lib/imageEngine.js`, código):**
- Trazer a cena pra frente pra o modelo pesá-la. Hoje: `photo of [descrição física ~80 palavras], [roupa], [gesto], [cena], [style]`. Novo (a afinar no plano): a cena/contexto entra logo após a abertura, antes/junto do sujeito, sem perder gesto de oferta nem sujeito real.
- Atualizar `src/lib/__tests__/imageEngine.test.js` (242) para a nova ordem, **preservando as asserções de comportamento** (todas as partes presentes; overlay ES no `quote`; filtro de `OVERLAY_SUPPRESSORS`; caption). Mudança mínima e reversível.

## Não-objetivos

- **Personas** (idade/aparência/handle) — intocadas.
- **Fluxo de vídeo** (`promptEngine.js` e cia.) — `imageEngine.js` é isolado; nada de vídeo muda.
- **Arquétipos fortes** — não reescrever o que já lê bem.
- **Roupas/gestos/specs** — fora de escopo (roupas já foram segmentadas por arquétipo antes).

## Validação & deploy

- `npm run build` verde + `node src/lib/__tests__/imageEngine.test.js` (242, atualizados) + revisão de diff.
- ⚠️ **Não há render de imagem neste ambiente.** A validação **visual** final (gerar 2–3 no staging e olhar) é do Alex — está explicitamente diferida, não é um check que eu consiga fechar aqui.
- **Deploy dos dados:** script de import em **staging** → Alex valida visual → **prod** (gate do Alex; write no PB on-host).
- **Deploy do código:** fluxo normal (push→staging auto; prod via API), gate do Alex.

## Critérios de sucesso

1. `medico` e `bombeiro` com ≥10/14 cenas que leem a profissão, mantendo tom warm.
2. Cenas artsy (gallery/sketches/paper-desk) não renderizam mais como "pintando/desenhando" (homem posando pra câmera).
3. Prompt com a cena em posição de maior peso; 242 testes verdes na nova ordem.
4. Motor de vídeo e personas provadamente intocados (não aparecem no diff).

---

# Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: use **superpowers:subagent-driven-development** ou **superpowers:executing-plans**. Steps usam checkbox `- [ ]`.

**Goal:** Fazer os prompts de imagem lerem a profissão/página (reescrevendo os pools fracos `medico`/`bombeiro` + de-artsy 3 cenas) e dar mais peso à cena no prompt, sem tocar personas nem vídeo.

**Architecture:** Duas frentes independentes. (1) **Dados:** um script `update-image-scenes.py` (PATCH por `scenario_name`→id, já que o `import-image-scenes.py` é insert-only e não atualiza) aplica um draft de reescrita. (2) **Código:** `buildImagePrompt` em `imageEngine.js` passa a colocar a cena logo após "Photorealistic portrait photograph", antes da descrição física; os 242 testes são atualizados pra nova ordem. Deploy: staging → validação visual do Alex → prod, gate do Alex em cada passo externo.

**Tech Stack:** PocketBase (`image_scenes`), Python (scripts de seed, stdlib só), Node (motor + testes caseiros sem framework), React/Vite (app).

## Global Constraints (valem para TODA task)

- **Personas intocadas** (idade 48–55/silver fox, appearance, handle). **Vídeo intocado** (`promptEngine.js` e cia. não aparecem no diff).
- **Arquétipos fortes intocados**: rancheiro, capitao, chef, vinhateiro, musico, carpinteiro, e o resto de magnata/arquiteto/escritor. Só `medico`, `bombeiro` e as 3 cenas artsy mudam.
- **Tom das cenas:** warm/romântico/lifestyle preservado. Âncora de profissão = **1 prop claro** (ex.: stethoscope, turnout coat), homem **posando pra câmera com as mãos livres** pro gesto de oferta — **nunca** usando ferramenta no meio da ação (nada de "pincelando", "operando", "segurando mangueira").
- **`time_of_day`** de cada cena só pode ser um valor de `VALID_TOD` (`import-image-scenes.py`): '', sunrise, morning, midday, afternoon, sunset, dusk, golden hour, twilight, early evening, evening, night.
- **Gate por task:** `node src/lib/__tests__/imageEngine.test.js` (242/0 — atualizados na Task 3) + `npm run build` verde. Dados: dry-run do script sem erro + verificação de contagem/conteúdo.
- **Sem validação visual local** (sem render de imagem). A visual final é do Alex no staging.
- **Creds PB:** `~/.secrets/pb-superuser-{staging,prod}.env` (ler com `head -1`/`source`, nunca ecoar senha). Prod = on-host (`http://10.0.1.8:8080` via `ssh contabo`); staging = URL pública `https://staging-prompt-factory-pb.readclarito.com`.

---

## Task 1: `update-image-scenes.py` — atualizador por nome

**Files:**
- Create: `scripts/update-image-scenes.py`
- Test (dry-run): usa `docs/plans/008-image-scenes-rewrite.draft.json` (Task 2)

**Interfaces:**
- Consumes: draft `[{ "match_name": str, "scenario_name": str, "scenario_description": str, "time_of_day": str }]` (+ opcional `"archetype"` só para desambiguar o match).
- Produces: script CLI com `--draft`, `--dry-run`/`--commit`, `--pb-url`, `--auth-collection`, `--creds-from-container`, `--identity/--password` (mesma assinatura de `import-image-scenes.py`). Para cada entrada: acha o registro ativo por `scenario_name == match_name` (erro se 0 ou >1), e faz **PATCH** `/api/collections/image_scenes/records/{id}` com `{scenario_name, scenario_description, time_of_day}`.

- [ ] **Step 1:** Copiar a espinha de `scripts/import-image-scenes.py` (auth, `http()`, creds, UA, `VALID_TOD`). Trocar o loop de create por: (a) GET `image_scenes?perPage=800&fields=id,scenario_name,archetype,status`; (b) indexar por `scenario_name` (só `status=active`); (c) para cada entrada do draft, resolver o id (abortar com msg clara se não achar exatamente 1); (d) validar `time_of_day ∈ VALID_TOD`; (e) `--dry-run` imprime `match_name → new scenario_name` sem escrever; `--commit` faz PATCH (method PATCH — ajustar `http()` p/ aceitar method).
- [ ] **Step 2:** `python3 scripts/update-image-scenes.py --draft docs/plans/008-image-scenes-rewrite.draft.json --dry-run` → 0 erros, lista os matches. (Depende do draft da Task 2; ordenar Task 2 antes se preferir — as duas podem ir juntas num commit.)
- [ ] **Step 3: Commit** `git add scripts/update-image-scenes.py && git commit -m "feat(scripts): update-image-scenes (PATCH por nome)"`

---

## Task 2: Draft de reescrita (medico + bombeiro + de-artsy)

**Files:**
- Create: `docs/plans/008-image-scenes-rewrite.draft.json`

**Conteúdo — regra por cena:** manter as ~4 lifestyle puras de cada arquétipo (não listar); reescrever o resto pra ter âncora de profissão. `match_name` = nome atual (ver lista abaixo); `scenario_name` pode mudar; `scenario_description` no mesmo estilo "in/at/on … , warm … light".

- [ ] **Step 1: `medico` — reescrever ~9, manter ~5 lifestyle.**
  - Manter (lifestyle): `Leafy Balcony Tea`, `Airy Living Room Plants`, `Botanical Garden Golden`, `Elegant Home Dinner`, `Reading Lamp Evening`.
  - Reescrever com âncora médica warm (match_name → nova): `Bright Kitchen Morning`, `Cafe Table Espresso`, `Tree-Lined Park Path`, `City Balcony Golden`, `Window Sunset Interior`, `Modern Lounge Night` → cenas tipo *consultório aconchegante, jaleco pendurado, estetoscópio sobre livros de medicina, pátio de hospital ao golden hour, mesa de café com jaleco casual*. Reforçar as 3 já-boas se o nome ficar mais claro (`Home Study Books`, `Consulting Corner Armchair`, `Courtyard Garden Midday`). Alvo: ≥10/14 com pista.
- [ ] **Step 2: `bombeiro` — reescrever ~9, manter ~5 lifestyle.**
  - Manter (lifestyle): `Sunny Balcony Mug`, `Breakfast Table Fruit`, `Sunlit Park Trees`, `Rooftop Plants Afternoon`, `Cozy Living Room Lamp`.
  - Reescrever com âncora bombeiro warm (turnout coat/capacete pendurado, firehouse, red engine desfocada, suspensórios de bombeiro sobre camiseta) nos: `Home Kitchen Coffee`, `Urban Rooftop Golden`, `Park Path Sunset`, `City Railing Golden`, `Candlelit Kitchen Counter`, `Fire Pit Night Garden`, `Garage Workshop Tools`. Reforçar `Firehouse Common Room`, `Red Pickup Midday`. Alvo: ≥10/14 com pista.
- [ ] **Step 3: De-artsy (3).**
  - `Modern Art Gallery` (magnata) → cena de riqueza sem telas ambíguas (ex.: *"in a refined penthouse gallery-lounge, softly lit stone walls, no artwork in frame, warm evening light"*) ou trocar por outra de magnata forte.
  - `Pinned Sketches Wall` (arquiteto) → *"in a modern architecture studio by a large window, a scale model on the desk softly out of focus, warm afternoon light"* (maquete lê arquiteto sem virar desenho).
  - `Paper-Strewn Desk` (escritor) → *"in a warm study leaning back from a leather-topped writing desk with a fountain pen and closed leather notebooks, golden lamplight"* (escritor posando, não escrevendo/rabiscando).
- [ ] **Step 4:** Rodar dry-run (Task 1 Step 2) contra este draft; ajustar até 0 erros de match/`time_of_day`.
- [ ] **Step 5: Commit** `git add docs/plans/008-image-scenes-rewrite.draft.json && git commit -m "content(imagens): draft de reescrita de cenas medico/bombeiro + de-artsy"`

---

## Task 3: Foreground da cena no `buildImagePrompt` + testes

**Files:**
- Modify: `src/lib/imageEngine.js` (a montagem de `parts` em `buildImagePrompt`)
- Modify: `src/lib/__tests__/imageEngine.test.js` (asserções de ordem)

**Interfaces:**
- Consumes: `buildImagePrompt({ persona, scenario, outfit, gesture, imageSpec, speech, kind })` (assinatura **inalterada**).
- Produces: prompt com a cena logo após a abertura. Comportamento preservado: todas as partes presentes; overlay ES no `quote`; filtro `OVERLAY_SUPPRESSORS`; caption; `--ar`.

- [ ] **Step 1: Ler os testes** que assertam a ordem/substrings do positive em `imageEngine.test.js` (achar os que quebram com a nova ordem).
- [ ] **Step 2: Novo `parts`** em `buildImagePrompt` (cena foregrounded, fallback quando `scenario` é null):

```js
const setting = scenario?.scenario_description
const opening = setting
  ? `Photorealistic portrait photograph ${setting}, of ${subject}`
  : `Photorealistic portrait photograph of ${subject}`
const parts = [
  opening,
  outfit?.outfit_description,
  gesture?.gesture_text,
  imageSpec?.style_text,
  `${aspect} vertical portrait --ar ${aspect}`,
].filter(Boolean)
```
(Remove a linha antiga do `scenario?.scenario_description` do meio; o resto de `buildImagePrompt` — quote overlay, negative, caption, cabeçalho — fica igual.)

- [ ] **Step 3:** Atualizar as asserções que checavam a cena no meio → checar a cena logo após "photograph". Manter TODAS as asserções de comportamento (partes presentes, overlay, negative filtrado, caption). Não afrouxar teste — reescrever a expectativa de ordem.
- [ ] **Step 4: Gate** `node src/lib/__tests__/imageEngine.test.js` → 242/0; `npm run build` verde.
- [ ] **Step 5: Commit** `git add src/lib/imageEngine.js src/lib/__tests__/imageEngine.test.js && git commit -m "feat(imagens): foreground da cena no prompt de imagem"`

---

## Task 4: Deploy (gate do Alex em cada passo externo)

- [ ] **Step 1 (GATE Alex):** Dados no **staging**:
```bash
source ~/.secrets/pb-superuser-staging.env
python3 scripts/update-image-scenes.py --commit \
  --draft docs/plans/008-image-scenes-rewrite.draft.json \
  --pb-url https://staging-prompt-factory-pb.readclarito.com --auth-collection _superusers
```
Verificar: cenas alvo com nova descrição; contagem total inalterada (é update, não insert).
- [ ] **Step 2 (GATE Alex):** Código no staging: `git push origin main` (auto-deploy). Smoke: 200 + bundle novo.
- [ ] **Step 3 (GATE Alex — validação VISUAL):** Alex gera 2–3 imagens no staging (médico + bombeiro + uma ex-artsy) e confirma que leem a profissão e não viram "pintando quadros". **Sem OK do Alex, não promove.**
- [ ] **Step 4 (GATE Alex):** Dados no **prod** (on-host):
```bash
ssh contabo  # rodar o update-image-scenes.py com --pb-url http://10.0.1.8:8080 e creds superuser prod
```
- [ ] **Step 5 (GATE Alex):** Código no prod: deploy API Contabo. Smoke: root+app+PB 200, 1 container.
- [ ] **Step 6:** Atualizar `HANDOFF.md` (o que está no ar) + status do 008; commit `docs`.

## Self-review (cobertura do spec)

| Requisito do spec | Task |
|---|---|
| Pool misto medico/bombeiro (≥10/14 cued, ~4 lifestyle) | Task 2 (Steps 1–2) |
| De-artsy (gallery/sketches/paper-desk) | Task 2 (Step 3) |
| Foreground da cena no prompt | Task 3 |
| 242 testes verdes na nova ordem | Task 3 (Steps 3–4) |
| Personas/vídeo/arquétipos-fortes intocados | Global Constraints (todas as tasks) |
| Validação visual = Alex no staging | Task 4 (Step 3) |
| Deploy staging→prod gated | Task 4 |
| Mecanismo de update (import é insert-only) | Task 1 |
