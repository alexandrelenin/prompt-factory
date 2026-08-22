# Sol — a gatinha psicóloga | bíblia de personagem e kit de produção

**Criado:** 2026-08-04 · **Padrão adotado:** 2026-08-05
**Método adotado:** `IMG-SOL-00-v3` (prompt congelado) **+ imagem de referência** em toda geração.
**Padrão de qualidade:** *parecido*, não *idêntico*. Corte rápido e cena nova a cada 8s absorvem variação; o espectador reconhece, não compara frame a frame.

**Próximo passo (único):** gerar o `IMG-SOL-00-v3` 2-3× → aprovar uma → ela vira `SOL-REF-01`, a referência canônica. Nada mais depende de decisão.

---

## 1. Como a Sol foi fechada — e as três lições

Quatro rodadas de imagem até chegar aqui. Vale registrar o que cada uma ensinou, porque as três lições valem para qualquer personagem novo, não só para a Sol.

**Rodada 0 — a `SOL.png` original.** Bonita, mas com rabo espanador, orelhas grandes com tufo e leitura de raposa/esquilo. Tentativas de reusá-la em vídeo produziram **uma gata alta com silhueta de mulher adulta**.

> **Lição 1 — descrição de papel contamina descrição de corpo.** O culpado não era a referência fraca: era o texto dizendo *"young adult"*, *"anthropomorphic"*, *"standing and moving like a person"*. Três empurrões independentes na direção de anatomia humana, vencendo a referência. **O que ela é (corpo) e o que ela faz (papel, ação) nunca podem morar no mesmo campo.**

**Rodada 1 — proporção travada em número de cabeças.** 4 gerações do mesmo texto, sem referência. Altura, franja e ausência de rabo passaram nas 4; só orelha e fronteira de cor derivaram.

> **Lição 2 — silhueta se trava com número, não com adjetivo.** "Pequena", "fofa", "chibi" não restringem nada. *"Exatamente duas cabeças e meia de altura, cabeça tão larga quanto os ombros, braços até o quadril"* restringe. Foi a única mudança que matou o modo de falha "mulher alta", e matou nas 4 de 4.

**Rodada 2 — a correção ficou feia.** As 4 eram consistentes e sem graça: fundo cinza, luz uniforme, pose simétrica, cor chapada. Especificação de foto de catálogo.

> **Lição 3 — reprodutibilidade e charme puxam para lados opostos.** Tudo que torna o resultado mensurável (fundo neutro, luz uniforme, pose frontal, cor chapada) é exatamente o que tira a graça. O acordo: **travar identidade e proporção com rigor, e deixar luz, pose e enquadramento livres** — são eles que dão charme e não afetam reconhecimento.

**Rodada 3 — v2, charme de volta.** Luz quente, olhos maiores, pose com inclinação, rabo felpudo de volta, orelhas grandes mas arredondadas. Muito mais perto da original. Defeito restante: **tufos de pelo soltos abaixo do pescoço**, causados por `long` + `ragged silhouette` + `prominent ruff` somados.

**Rodada 4 — v3 (adotada).** Pelo curto e liso, bib de peito com borda lisa, e o rabo declarado como *a única parte felpuda dela*.

### Decisões de aparência (fechadas, não reabrir sem motivo)

| Traço | Decisão | Por quê |
|---|---|---|
| Rabo | **felpudo, como a original** | carrega silhueta e expressão; risco de esquilo aceito conscientemente |
| Orelhas | **grandes, ponta arredondada, sem tufo** | tamanho dá fofura, tufo dá lince — separadas de propósito |
| Pelo do corpo | **curto, denso, liso** | tufo solto no pescoço foi o defeito da v2 |
| Roupa/acessório | **nenhum, nunca** | vetado; a leitura de psicóloga vem do consultório e dos objetos que ela segura |
| Proporção | **~3 cabeças** | 2,5 virou gordinha; 3 é fofa sem chegar perto de corpo humano |

---

## 2. O bloco congelado

Campos nomeados como no prompt-factory, para que promover isto à esteira seja cópia de campo.

### 2.1 `persona`

- **`persona_name`:** Sol
- **`persona_code`:** `SOL-CAT-PSI`
- **`flow_character_handle`:** *(vazio — a consistência vem de texto congelado + referência, não do recurso Characters)*

**`appearance`**
> A cute stylized 3D animated kitten character, about three heads tall. The head is big and round and slightly wider than her shoulders. The arms are short and reach to her hips. The legs are short and stubby. The torso is soft and rounded, a little taller than it is wide. She is never tall, never slim, never long-legged, and never has a human body. She is unmistakably a small domestic kitten — never a fox, never a squirrel.

> ⚠️ **Nunca reintroduza palavra de papel, idade ou humanidade neste campo** (*psychologist*, *young adult*, *anthropomorphic*, *like a person*, *human-like posture*). Foi essa contaminação que produziu a gata alta com silhueta de mulher. O que ela **faz** vive no campo de enquadramento; aqui só cabe corpo.

**`hair`** *(pelagem)*
> Short, dense, neatly groomed ginger-orange fur with a smooth clean silhouette, lying flat against her body. One clean cream-white area starts under the chin and runs down the throat, chest and belly as a smooth cream bib with a soft even edge. Cream-white muzzle. Her fur is plush and soft like short velvet, never long, never shaggy, and never sticking out in loose tufts — especially at the neck and chest, which stay smooth and flat. A soft fluffy ginger tail with a slightly darker tip curves behind her; the tail is the only fluffy part of her. A tousled chestnut-brown fringe of longer hair is swept across the top of her head.

**`beard`** *(rosto e bigodes)*
> Round flat kitten muzzle, small pink nose, three tiny freckle dots on each cheek, fine pale whiskers, and thick dark chestnut eyebrows sitting high above the eyes. A soft warm closed-mouth smile.

**`eyes`**
> Very large round amber-brown eyes that take up a large part of her face, with big dark pupils, two bright round catchlights in each eye, and long dark lashes.

**`body`**
> Large ears with clearly rounded tips, set high on the head, cream-white inside, with no tufts of fur inside them and no tufts on their edges. Rounded paw-hands able to grip a pencil and a notepad.

**`skin_texture`**
> Stylized 3D animated feature-film render, plush short fur with subsurface scattering and gentle warm rim light, groomed and clean — the surface quality of a modern animated feature, never photoreal.

**`outfit_description`**
> `none — bare fur, no clothing, no accessories of any kind`

**`negative_rules`**
> loose fur tufts, chest tufts, neck ruff, mane, shaggy fur, long fur, spiky fur strands, fly-away fur, stringy fur, matted fur, ragged silhouette, fur sticking out, tall, slim, slender, adult body, adult woman, human female body, waist, hourglass figure, long legs, long arms, realistic anatomy, anthropomorphic woman, fox, red fox, vulpine face, squirrel, chipmunk, pointed ear tips, ear tufts, lynx tufts, striped body, tabby stripes, spotted coat, patched coat, canine snout, dog muzzle, long pointed snout, human face, photorealistic, photoreal fur, live-action, real cat, uncanny realism, clothing, lab coat, shirt, dress, scarf, accessories, glasses, jewelry, collar, badge, hat, text, caption, watermark, logo, deformed hands, extra fingers, multiple characters, crowd. Never change the face. Never change the body proportions. Never make her tall or slim. Never give her a human female body. Never change the fur colour. Never add stripes. Never add ear tufts. Never add clothing or accessories of any kind.

> ⚠️ **`tail` saiu dos negativos.** Prompt que pede rabo felpudo e proíbe rabo ao mesmo tempo produz resultado aleatório. Se algum dia o rabo voltar a ser vetado, tem que sair também do campo `hair`.

### 2.2 `cenario` (congelado)

> A small warm therapy office: one soft sage-green armchair where she sits, a low wooden side table beside it, a single tall potted plant in the corner, one low wooden bookshelf against the back wall, and one window on the left with sheer curtains letting in soft daylight. Warm oak floor, a muted terracotta rug, warm neutral walls. Cozy, calm and uncluttered.

> **Seis objetos, contados de propósito.** Cada prop a mais é um vetor de deriva, e a lista curta é **conferível**: "a sala mudou" vira contagem, não sensação.

### 2.3 `technical_spec`

- **`name`:** `Sol — 3D animated vertical 8s` · **`camera_type`:** `solo`

> Stylized 3D animated feature-film render, Pixar/DreamWorks-like character animation, warm soft key light with gentle warm rim light, subsurface scattering on fur, shallow depth of field with creamy bokeh, clean uncluttered composition, 9:16 vertical, 8 seconds, static camera or a very slow push-in only, character centred and framed with headroom, no on-screen text of any kind.

---

## 3. Prompts de imagem

### 3.1 `IMG-SOL-00-v3` — a canônica ⭐ *(rodar 2-3×, aprovar uma, ela vira `SOL-REF-01`)*

```
A cute stylized 3D animated kitten character, full body, standing upright on her two back legs, facing the camera with her head tilted slightly to one side. She is unmistakably a small domestic kitten — never a fox, never a squirrel.

PROPORTIONS: she is about three heads tall. The head is big and round and slightly wider than her shoulders. The arms are short and reach to her hips. The legs are short and stubby. The torso is soft and rounded, a little taller than it is wide. She is never tall, never slim, never long-legged, and never has a human body.

FACE: very large round amber-brown eyes that take up a large part of her face, with big dark pupils, two bright round catchlights in each eye, and long dark lashes. Round flat kitten muzzle, small pink nose, three tiny freckle dots on each cheek, fine pale whiskers, and thick dark chestnut eyebrows sitting high above the eyes. A soft warm closed-mouth smile.

EARS: large ears with clearly rounded tips, set high on the head, cream-white inside, with no tufts of fur inside them and no tufts on their edges.

FUR: short, dense, neatly groomed ginger-orange fur with a smooth clean silhouette, lying flat against her body. One clean cream-white area starts under the chin and runs down the throat, chest and belly as a smooth cream bib with a soft even edge. Cream-white muzzle. Her fur is plush and soft like short velvet, never long, never shaggy, and never sticking out in loose tufts — especially at the neck and chest, which stay smooth and flat.

TAIL: a soft fluffy ginger tail with a slightly darker tip, curving behind her. The tail is the only fluffy part of her.

MARKERS: a tousled chestnut-brown fringe of longer hair swept across the top of her head.

She is completely bare: no clothing, no garments, no accessories.

STYLE: stylized 3D animated feature-film render, warm soft key light from the front left, gentle warm rim light along the edges of her fur, plain warm cream background, soft ambient shadow beneath her, shallow depth of field. Cozy, charming and appealing. 3:4 vertical.

Negative: loose fur tufts, chest tufts, neck ruff, mane, shaggy fur, long fur, spiky fur strands, fly-away fur, stringy fur, matted fur, ragged silhouette, fur sticking out, tall, slim, slender, adult body, adult woman, human female body, waist, hourglass figure, long legs, long arms, realistic anatomy, anthropomorphic woman, fox, red fox, vulpine face, squirrel, chipmunk, pointed ear tips, ear tufts, lynx tufts, striped body, tabby stripes, spotted coat, patched coat, canine snout, dog muzzle, long pointed snout, human face, photorealistic, photoreal fur, live-action, real cat, uncanny realism, clothing, lab coat, shirt, dress, scarf, accessories, glasses, jewelry, collar, badge, hat, text, watermark, logo, deformed hands, extra fingers, multiple characters, grey background, cold lighting, flat even lighting.
```

> 🚫 **Não use nenhuma imagem da v2 como referência.** Elas carregam os tufos soltos que a v3 existe para eliminar — referência e texto brigariam, e o resultado vira loteria. A referência canônica tem que nascer da própria v3.

### 3.2 `IMG-SOL-02` — folha 3/4 *(encadeada à `SOL-REF-01`)*

Arraste a `SOL-REF-01` aprovada e gere:

```
Keep this exact character — same face, same eyes, same eyebrows, same tousled chestnut-brown fringe, same short smooth ginger and cream fur, same large rounded ears, same fluffy tail, same proportions — and re-render her in a three-quarter view, turned slightly to her left, head facing the same direction as the body.

Same warm cream background, same warm soft key light and gentle rim light, same clean full-body framing, completely bare with no clothing and no props. 3:4 vertical.

Negative: loose fur tufts, chest tufts, neck ruff, shaggy fur, long fur, fur sticking out, tall, slim, adult body, human female body, long legs, fox, squirrel, pointed ear tips, ear tufts, striped body, tabby stripes, canine snout, human face, photorealistic, live-action, real cat, clothing, accessories, glasses, props, text, watermark, logo, deformed hands, extra fingers, multiple characters.
```

> **Encadear, nunca regerar do texto.** Duas gerações independentes do mesmo texto dão duas gatas diferentes — a folha de referência nasceria inconsistente e contaminaria tudo o que vier depois.

### 3.3 `IMG-SOL-03` — consultório vazio

```
Stylized 3D animated feature-film interior, wide establishing shot of an empty room, no characters and no animals present.

A small warm therapy office: one soft sage-green armchair, a low wooden side table beside it, a single tall potted plant in the corner, one low wooden bookshelf against the back wall, and one window on the left with sheer curtains letting in soft daylight. Warm oak floor, a muted terracotta rug, warm neutral walls. Cozy, calm and uncluttered.

Pixar/DreamWorks-like environment render, soft global illumination with warm daylight from the window, gentle ambient occlusion, shallow depth of field, clean uncluttered composition. 9:16 vertical.

Negative: people, characters, animals, cat, kitten, clutter, extra furniture, extra chairs, desk, computer, clock, wall art, posters, text, watermark, logo, photorealistic, live-action.
```

### 3.4 Teste de mão *(pendência aberta — ver §6)*

Arraste a `SOL-REF-01` e gere:

```
Keep this exact character and re-render her seated, holding a wooden clipboard in one paw-hand and a pencil in the other, writing a short note, then looking up at the camera with a small warm smile. Close-up, chest-up, warm therapy-office background out of focus. Her paw-hands must grip the objects cleanly and naturally, with no deformation.

Negative: deformed hands, extra fingers, missing fingers, fused fingers, floating objects, objects not touching her hands, broken pencil, distorted clipboard, loose fur tufts, chest tufts, shaggy fur, tall, slim, human female body, fox, squirrel, ear tufts, human face, photorealistic, live-action, clothing, accessories, text, watermark, logo, multiple characters.
```

---

## 4. Agent Instructions do projeto Flow (colar UMA vez)

Um projeto Flow só para a Sol. Isto liga o `leanMode`: specs técnicas e negativos saem de cada prompt e viram regra do projeto.

```
Every generation in this project is a stylized 3D animated feature-film shot, Pixar/DreamWorks-like character animation, warm soft key light with gentle warm rim light, subsurface scattering on fur, shallow depth of field with creamy bokeh, clean uncluttered composition, 9:16 vertical, 8 seconds, static camera or a very slow push-in only, character centred and framed with headroom, no on-screen text of any kind.

Negative rules (always apply to every generation): loose fur tufts, chest tufts, neck ruff, mane, shaggy fur, long fur, spiky fur strands, fly-away fur, stringy fur, ragged silhouette, fur sticking out, tall, slim, slender, adult body, adult woman, human female body, waist, hourglass figure, long legs, long arms, realistic anatomy, anthropomorphic woman, fox, red fox, vulpine face, squirrel, chipmunk, pointed ear tips, ear tufts, lynx tufts, striped body, tabby stripes, spotted coat, patched coat, canine snout, dog muzzle, long pointed snout, human face, photorealistic, photoreal fur, live-action, real cat, uncanny realism, clothing, lab coat, shirt, dress, scarf, accessories, glasses, jewelry, collar, badge, hat, text, caption, watermark, logo, deformed hands, extra fingers, multiple characters, crowd. Never change the face. Never change the body proportions. Never make her tall or slim. Never give her a human female body. Never change the fur colour. Never add stripes. Never add ear tufts. Never add clothing or accessories of any kind.
```

---

## 5. Template de prompt de cena

Nas seções do `buildPrompt()` (`src/lib/promptEngine.js:198`), para promoção por cópia de campo. **Sempre com `SOL-REF-01` + `IMG-SOL-02` + `IMG-SOL-03` arrastadas como ingredients.**

```
# Prompt Veo3 — Sol | <nome do plano>

**persona_id:** SOL-CAT-PSI
**tipo:** solo

**persona:** A cute stylized 3D animated kitten character, about three heads tall; big round head slightly wider than her shoulders; short arms reaching to her hips; short stubby legs; soft rounded torso a little taller than wide; never tall, never slim, never long-legged, never a human body; unmistakably a small domestic kitten, never a fox, never a squirrel. Very large round amber-brown eyes taking up a large part of her face, big dark pupils, two bright catchlights each, long dark lashes. Round flat kitten muzzle, small pink nose, three tiny freckle dots on each cheek, fine pale whiskers, thick dark chestnut eyebrows high above the eyes. Large ears with clearly rounded tips set high on the head, cream-white inside, no tufts. Short, dense, neatly groomed ginger-orange fur lying flat, with one clean cream-white bib from under the chin down the throat, chest and belly, smooth and flat with a soft even edge — never long, never shaggy, never sticking out in loose tufts at the neck or chest. A soft fluffy ginger tail with a darker tip; the tail is the only fluffy part of her. A tousled chestnut-brown fringe swept across the top of her head.

**cenario:** A small warm therapy office: one soft sage-green armchair where she sits, a low wooden side table beside it, a single tall potted plant in the corner, one low wooden bookshelf against the back wall, and one window on the left with sheer curtains letting in soft daylight. Warm oak floor, a muted terracotta rug, warm neutral walls. Cozy, calm and uncluttered.

**wardrobe:** none — bare fur, no clothing, no accessories of any kind

**enquadramento:** <o único campo que muda entre planos — câmera, pose, ação, objeto que ela segura>

**idioma:** pt-BR

**fala:**
"<fala do plano>"
```

> **O bloco de proporção vai em todo clipe, mesmo com referência.** Em vídeo a proporção é o primeiro campo a derivar: o modelo precisa animar um corpo, e corpo animado tende a virar corpo humano.

### Planos de teste

| Plano | `enquadramento` | Fala |
|---|---|---|
| **A** | Medium shot, waist-up, camera at her eye level, seated in the armchair facing the camera, hands resting calmly, looking into the lens, slow gentle blink and small natural head movement while speaking. Static camera. | `"Eu sou a Sol, e nesta série vou apresentar alguns personagens que chegam com muita frequência ao consultório."` |
| **B** | Close-up, chest-up, slight high angle, seated in the armchair holding a wooden clipboard in one paw-hand and a pencil in the other, writing a short note then lifting her eyes to the camera with a small warm smile. Very slow push-in. | — |

O **Plano A** é o único falado: dá a leitura de lipsync e voz em pt-BR sem gastar clipe extra. É ele que decide entre talking head contínuo × locução separada + B-roll.

---

## 6. Regra de operação

- **Referência em toda geração.** Sem exceção, também nos clipes de vídeo.
- **Biblioteca curada, não histórico.** O Flow **não aprende** com gerações passadas — cada uma parte do zero. O que melhora a taxa de acerto é a pasta de aprovadas virando referência. Guardar as boas e apagar as ruins **é** o mecanismo; esperar não traz nada.
- **Padrão é "parecido".** Descarta o que não reconhece, aceita variação de luz, ângulo e detalhe de pelo.
- **Mão que segura objeto é o risco não resolvido.** Nenhuma geração até agora mostrou mão claramente capaz de agarrar — são tocos. A Sol precisa segurar caneta e prancheta. Rodar §3.4 antes de gastar vídeo.

---

## 7. Pendências

| Item | Estado |
|---|---|
| `SOL-REF-01` | aguardando: gerar `IMG-SOL-00-v3` 2-3× e aprovar uma |
| Teste de mão segurando prancheta | não rodado — risco aberto |
| **Duração do Ep.00** | a fala de apresentação (233 palavras) dá **~95s** a ~140 ppm, não 60s. Três saídas: manter inteiro (~12 clipes), enxugar para ~150 palavras (8 clipes), ou quebrar em dois vídeos de ~50s |
| **Formato** | talking head contínuo × locução + B-roll × híbrido — o Plano A decide |
| Promoção ao prompt-factory | `buildCharacterPrompt()` (`src/lib/promptEngine.js:251`) injeta `"Photorealistic character reference portrait… shot on a modern smartphone"` fixo — inutilizável para personagem 3D. Consertar antes de cadastrar a persona |
| Legenda/hashtag | `generateCaption()` é 100% romance em espanhol com `#silverfox`. Nicho novo exige motor novo — fora de escopo enquanto for laboratório |
