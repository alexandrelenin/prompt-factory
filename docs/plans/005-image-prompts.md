# Prompts de Imagem — Plano de Implementação (feature ISOLADA)

> **Para workers agênticos:** use **superpowers:subagent-driven-development**. Rode as **fases em sequência (1→2→3)**. Cada task: implementer subagent → task reviewer subagent → commit atômico se aprovado. Achou erro → reescreva um prompt de correção específico e rode um fix subagent → re-review → só então commit. Coordenador (você) lança agentes conforme necessidade/capacidade. Steps usam checkbox `- [ ]`.

---

## 🔒 Constraint-mestre (LEIA ANTES DE QUALQUER TASK)

**NÃO modificar nada que já funciona.** O pipeline de vídeo (reels) fica **intocado**. Esta é uma **feature isolada**:

- **Coleções NOVAS** no PocketBase (`image_specs`, `image_gestures`, `image_slots`, `image_prompts`). **Proibido** adicionar campo/alterar schema de coleção existente (`technical_specs`, `posting_slots`, `generated_prompts`, etc.).
- **Módulo NOVO** `src/lib/imageEngine.js`. Reuso do motor de vídeo = **importar** funções puras **já exportadas** (`generateCaption`, `personaAppearance`, `sceneBucket`, `deriveSlotBucket`, `getAdjacentBuckets`, `filterByFormality`) — **read-only**. **Proibido** editar `src/lib/promptEngine.js` / `formality.js` / `personaText.js`.
- **Tela NOVA** `src/pages/ImageStudio.jsx` (+ subcomponentes novos).
- **Único toque aditivo permitido em arquivo existente:** adicionar **1 `<Route>`** em `src/App.jsx` e **1 link** em `src/components/Layout.jsx`. Nada mais. Puramente aditivo (não altera rotas/links existentes).
- **Gate de não-regressão (toda fase):** rodar os testes de vídeo existentes e confirmar que passam **idênticos**; `npm run build` verde; prod/staging 200. Se qualquer comportamento de vídeo mudou → **reverter**.
- Se alguma task **exigir** mudar comportamento existente → **PARAR e perguntar ao Alex**. Não contornar.

---

## Contexto do design (por que assim)

App gera prompts Veo3 (vídeo) + legenda ES pra Reels. Agora adiciona **prompts de imagem** para posts de foto — sem render, o app **entrega o prompt** (você cola no gerador), igual ao fluxo de vídeo.

**Fonte que guia o CONTEÚDO do prompt:** `~/projects/brain/projects/yesbot/direcao-imagens-colegas.md` (achado do Alex observando o que converte: retrato fotorrealista de silver-fox **olhando direto na câmera** + **gesto de oferta** — presente/rosa/mão-no-peito; **sem texto na imagem**; 4:5; luz quente; negativos fortes em mãos/dedos/texto; prompts **em inglês**). Dois modos: **`photo`** (o que converte) e **`quote`** (foto + frase ES sobreposta — o Alex quer testar mesmo assim).

**Mapa achado → catálogo:** persona = rosto (`@handle`); **gesto de oferta = coleção nova `image_gestures`** (o gancho nº1 de conversão); figurino = `outfits` (reusa read-only); cena/luz = `scenarios` (reusa read-only); framing fixo + negativos + aspect = `image_specs`; frase do quote = `speeches` (reusa read-only); legenda ES = `generateCaption` (reusa).

> Guardrail ético (do achado): retrato de homem **genérico/arquétipo**, nunca pessoa real/reconhecível — igual o app já faz no vídeo.

---

## Arquitetura isolada (arquivos)

| Camada | Arquivo/coleção | Novo? |
|---|---|---|
| Dados | `image_specs`, `image_gestures`, `image_slots`, `image_prompts` (PB) | **novo** |
| Lê read-only | `personas`, `pages`, `outfits`, `scenarios`, `speeches` | existente (só leitura) |
| Motor | `src/lib/imageEngine.js` | **novo** |
| Testes motor | `src/lib/__tests__/imageEngine.test.js` | **novo** |
| Tela | `src/pages/ImageStudio.jsx` (+ subcomponentes em `src/pages/image/` se precisar) | **novo** |
| Wiring | `src/App.jsx` (1 rota), `src/components/Layout.jsx` (1 link) | **aditivo** |
| Seed catálogo | `scripts/import-image-catalog.py` (specs+gestures a partir do achado) | **novo** |

## Global Constraints

- Prompt de imagem sai **em inglês**; legenda continua **ES**.
- Aspect **4:5** default (campo `aspect_ratio` na spec).
- Reuso do motor = **import read-only** de funções exportadas; nunca editar os módulos de vídeo.
- Coleções novas seguem o padrão `owner` do app (registros criados com `owner` = usuário logado). **Não** editar `storage.js`: o `imageEngine`/tela injeta `owner` explicitamente na criação (`pb.collection(x).create({ ...payload, owner: pb.authStore.record.id })`) OU usa um wrapper novo. Não tocar no `OWNED` set existente.
- Commits atômicos direto no `main` (convenção do repo). Sem push automático.
- **Gate por fase:** `npm run build` + `node src/lib/__tests__/*.js` (todos, os de vídeo inclusos, devem passar) + curl 200 em prod/staging.

---

## Provisionamento das coleções (pré-requisito da Fase 1)

Schema exato (criar no **PB admin UI** ou via migração; pode exigir o Alex se os agentes não tiverem superuser). Campos essenciais:

- **image_specs:** `name`(text), `style_text`(text — framing/mood/grade em inglês), `negative_text`(text — mãos/dedos/texto/watermark…), `aspect_ratio`(text, ex. `4:5`), `status`(select active/inactive), `owner`(relation users).
- **image_gestures:** `name`(text), `gesture_text`(text, inglês — ex. "holding a single red rose toward the camera"), `status`, `owner`.
- **image_slots:** `horario`(text HH:MM), `label`(text), `image_kind`(select photo/quote), `formality`(text, opcional), `emotion_categories`(json, p/ quote), `intensities`(json, p/ quote), `status`, `owner`.
- **image_prompts** (fila de imagem): `code`(text), `title`(text), `page_id`(text/relation), `persona_code`(text), `image_kind`(select), `prompt`(text — o prompt inglês montado), `caption`(text ES), `gesture_id`/`outfit_id`/`scenario_id`/`spec_id`(text), `production_date`(date), `status`(select), `owner`.

---

## FASE 1 — Fundação + prompt de imagem (validar a forma)

**Objetivo:** gerar 1 prompt de imagem (single), colar no gerador, confirmar que **a imagem sai boa** — sem bulk, sem tocar vídeo.

### Task 1.1 — `buildImagePrompt` (função pura, testada)

**Files:** Create `src/lib/imageEngine.js`, `src/lib/__tests__/imageEngine.test.js`

- [ ] **Step 1: Teste falhando** (`imageEngine.test.js`): `buildImagePrompt` no modo `photo` retorna `{prompt, caption}` onde `prompt` (a) começa com `Photorealistic portrait photograph`, (b) inclui `gesture.gesture_text`, (c) inclui `--ar 4:5`, (d) **não** inclui `Text overlay`; e `negative` mescla `imageSpec.negative_text` + `persona.negative_rules`. No modo `quote` com `speech`, inclui `Text overlay (Spanish...` com o `speech_text`. `caption` é string ES não-vazia.
- [ ] **Step 2: Rodar, ver falhar.** `node src/lib/__tests__/imageEngine.test.js` → FAIL (função não existe).
- [ ] **Step 3: Implementar** `buildImagePrompt` (código completo abaixo — importa `personaAppearance` e `generateCaption` read-only):

```js
import { personaAppearance } from './personaText.js'
import { generateCaption } from './promptEngine.js' // reuso read-only (legenda ES)

export function buildImagePrompt({ persona, scenario, outfit, gesture, imageSpec, speech = null, kind = 'photo' }) {
  const handle = (persona?.flow_character_handle || '').trim()
  const subject = handle ? `@${handle}` : personaAppearance(persona)
  const aspect = imageSpec?.aspect_ratio || '4:5'

  const parts = [
    `Photorealistic portrait photograph of ${subject}`,
    outfit?.outfit_description,
    gesture?.gesture_text,          // gancho de oferta voltado ao espectador
    scenario?.scenario_description, // cena + luz
    imageSpec?.style_text,          // framing/mood/grade fixos (inglês)
    `${aspect} vertical portrait --ar ${aspect}`,
  ].filter(Boolean)
  let positive = parts.join(', ')

  if (kind === 'quote' && speech?.speech_text) {
    positive += `\n\nText overlay (Spanish, elegant, high-contrast, centered): "${speech.speech_text}"`
  }

  const negative = [imageSpec?.negative_text, persona?.negative_rules].filter(Boolean).join(', ')
  const caption = generateCaption(speech || {})

  const prompt = [
    `# Prompt de Imagem — ${persona?.persona_name ?? ''} | ${scenario?.scenario_name ?? ''} (${kind})`,
    positive,
    `Negative: ${negative}`,
  ].join('\n\n')

  return { prompt, caption }
}
```
- [ ] **Step 4: Rodar, ver passar.** `node src/lib/__tests__/imageEngine.test.js` → PASS.
- [ ] **Step 5: Gate de não-regressão + commit.** `node src/lib/__tests__/exportVideos.test.js && node src/lib/__tests__/promptEngine.falaPool.test.js && npm run build` (vídeo idêntico). Commit: `feat(image): buildImagePrompt puro (inglês, 4:5, photo/quote)`.

### Task 1.2 — Seed do catálogo de imagem (a partir do achado)

**Files:** Create `scripts/import-image-catalog.py`

- [ ] Popular `image_gestures` com os 4+ gestos do achado (presente c/ laço, rosa vermelha, mão no peito, escuta inclinado — textos em inglês). Popular `image_specs` com 1 spec padrão: `style_text` = o bloco fixo do achado (looking directly into the camera, warm gentle smile, soft warm golden-hour lighting, shallow depth of field, creamy bokeh, cozy intimate romantic mood, cinematic warm color grade, natural detailed skin texture, high detail); `negative_text` = o negativo do achado (young man, child, text, caption, watermark, logo, deformed hands, extra fingers, distorted face, cartoon, 3d render, sunglasses, hat, multiple people, crowd); `aspect_ratio`=`4:5`. Seguir o padrão de `scripts/import-outfits.py` (creds reviewer, bate direto no container). **Read-only nas coleções de vídeo.**
- [ ] Rodar o seed; conferir contagem. Commit: `chore(image): seed inicial de gestures + spec (do achado dos colegas)`.

### Task 1.3 — Tela nova: geração single

**Files:** Create `src/pages/ImageStudio.jsx`; Modify (aditivo) `src/App.jsx`, `src/components/Layout.jsx`

- [ ] Página nova espelhando o padrão de `PromptGenerator.jsx`: escolhe página/persona; seletor de `kind` (photo/quote); dropdowns de gesto/roupa/cenário/spec (lidos read-only via `useCollection`), e uma fala se `quote`. Botão "Gerar" → `buildImagePrompt` → mostra o prompt + legenda → botão "Salvar na fila" → cria em `image_prompts` (com `owner`). Botão "Copiar".
- [ ] Wiring **aditivo**: 1 `<Route path="/imagens" element={<ImageStudio/>}>` em `App.jsx`; 1 link "Imagens" em `Layout.jsx`. **Não** alterar rotas/links existentes.
- [ ] **Verificação (skill `verify`/`run`):** subir o app, abrir `/imagens`, gerar um prompt photo e um quote, salvar, confirmar registro em `image_prompts`. Navegar às telas de vídeo e confirmar que **nada mudou**.
- [ ] Gate de não-regressão + commit: `feat(image): tela ImageStudio com geração single + rota`.

### Task 1.4 — Export básico (JSON-imagem) na tela de imagem

**Files:** Modify `src/pages/ImageStudio.jsx` (a própria tela nova)

- [ ] Seção "Fila de imagem": lista `image_prompts` do filtro (página/data) + botão **`JSON-imagem`**: 1 objeto por prompt `{code, title, page, persona, kind, prompt, caption, production_date}`. Espelha o espírito do `JSON-vídeos`, mas **dentro da tela nova** (não tocar `ProductionQueue.jsx`).
- [ ] Verificação: exportar, validar JSON. Gate + commit: `feat(image): export JSON-imagem na tela de imagem`.

**✅ Fim da Fase 1:** você gera/valida prompts de imagem single. Vídeo intocado.

---

## FASE 2 — Slots de imagem + bulk (reuso do motor, isolado)

**Objetivo:** gerar imagens em lote pelos slots de imagem, reusando a coerência do motor — sem tocar `BulkGenerator.jsx` nem `generateSlotPrompt`.

### Task 2.1 — `generateImageSlotPrompt` (seleção, reusa helpers exportados)

**Files:** Modify `src/lib/imageEngine.js`; Modify `src/lib/__tests__/imageEngine.test.js`

- [ ] Nova função pura que recebe pools já carregados (persona, scenarios, outfits, gestures, imageSpecs, speeches?) + params de slot (image_kind, formality, emotionCategories, intensities, usedScenarioCount, slotBucket) e faz: filtro archetype de cenário (reimplementar localmente — 3 linhas — ou importar helper se exportado), sub-filtro de bucket via `sceneBucket`/`getAdjacentBuckets` (import read-only), formalidade de roupa via `filterByFormality` (import), sorteio de gesto, e — só se `kind==='quote'` — seleção de fala (ladder simples de emoção/intensidade). Chama `buildImagePrompt`. Retorna `{scenario, outfit, gesture, speech?, imageSpec, prompt, caption}` ou `null` se pool insuficiente.
- [ ] TDD: testes de pool insuficiente → null; photo não exige fala; quote exige fala; respeita formalidade/bucket. Gate + commit.

### Task 2.2 — image_slots + bulk na tela de imagem

**Files:** Modify `src/pages/ImageStudio.jsx` (aba de bulk + gestão de slots de imagem, tudo na tela nova)

- [ ] Sub-seção "Slots de imagem": CRUD simples de `image_slots` (horario, label, kind, formality, emotion_categories/intensities p/ quote). Sub-seção "Bulk": escolhe páginas + qtd/datas → percorre `image_slots` ativos chamando `generateImageSlotPrompt`, salva em `image_prompts`. Espelha a lógica de laço do `BulkGenerator` mas **em código novo**, sem importar/alterar o `BulkGenerator`.
- [ ] Verificação: gerar um lote de imagem; conferir variedade (gestos rotacionando). Gate + commit.

**✅ Fim da Fase 2:** bulk de imagem funcionando, isolado.

---

## FASE 3 — Polir fila/export da tela de imagem

- [ ] Task 3.1: filtros (página/data/kind) + badge kind na fila de imagem; export `MD-imagem` (formato colável). Tudo dentro de `ImageStudio.jsx`. Gate + commit.
- [ ] Task 3.2: (se útil) marcar "usado" / status na `image_prompts`; contadores. Gate + commit.

**✅ Fim da Fase 3:** operação de imagem redonda, 100% isolada dos vídeos.

---

## Self-review do plano vs constraints

- **Isolamento:** toda entrega é arquivo/coleção nova; único toque existente = rota+link aditivos (Task 1.3), revisado explicitamente. ✅
- **Reuso sem modificação:** `imageEngine` importa `generateCaption`/`personaAppearance`/`sceneBucket`/`filterByFormality` read-only; nunca edita módulos de vídeo. ✅
- **Não-regressão:** gate por task roda os testes de vídeo + build; qualquer mudança de comportamento de vídeo = reverter. ✅
- **Achado incorporado:** photo+gesto, inglês, 4:5, negativos de mão/texto, quote opcional — conteúdo vem de `direcao-imagens-colegas.md`. ✅
- **Provisionamento de schema** pode exigir o Alex (superuser) — marcado como pré-requisito. ⚠️
