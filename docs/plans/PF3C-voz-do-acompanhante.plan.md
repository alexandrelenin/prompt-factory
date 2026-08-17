# PF-3C — Voz do acompanhante: generalizar o pool para além da filha

**Data:** 2026-08-17 · **Decisão do Alex (17/08):** *"o familiar fala em alguns cenários, certo?
o que não pode é cantar, mas a mãe dar um conselho ao filho por exemplo pode. o que não pode é
cantar ou trocar a fala."*
**Branch:** `pf-3c-voz-acompanhante` (a partir de `main`).

---

## 1. O problema

A PF-3 criou **um** pool de acompanhante: `speech_role='daughter'`, 20 falas em voz de filha
(*"Mi papá es mi ejemplo"*, *"el primer amor de una hija es su papá"*). E **uma** spec companion:
`Daughter Selfie`, que descreve *"a beautiful young woman (25-32) … showing BOTH herself and her
FATHER"*.

Só que 3 dos cenários de acompanhante são **mãe idosa com o filho adulto** (FAM-VIN-03,
FAM-CAR-03, FAM-CHE-03). Hoje eles têm duas saídas, ambas erradas:

- deixar a mãe falar → ela recebe fala de **filha** (*"Mi papá…"*), o que é **trocar a fala**;
- calar a mãe (solução conservadora aplicada em `patch-family-moment.py`) → contraria a decisão
  do Alex, que quer a mãe podendo dar um conselho ao filho.

A saída certa é **generalizar**: o acompanhante tem um **papel**, e o papel escolhe o pool de fala
**e** a spec.

---

## 2. Modelo

Três campos novos, todos SelectField opcionais e aditivos:

| Campo | Valores | Papel |
|---|---|---|
| `speeches.speech_role` | `daughter` (existe) **+ `mother`** | de quem é a voz da fala |
| `scenarios.companion_role` | `daughter` \| `mother` | quem é o acompanhante da cena |
| `technical_specs.companion_role` | `daughter` \| `mother` | para qual acompanhante a spec foi escrita |

**Default:** vazio → `daughter`. Preserva o comportamento atual sem tocar em registro existente.

**Invariante (a mesma da PF-3, generalizada):** sob spec companion, **toda fala emitida pertence
ao pool do papel do acompanhante daquela cena**. Nunca uma fala de filha na boca da mãe, nunca uma
fala de mãe na boca da filha, nunca uma fala do protagonista em qualquer das duas.

---

## 3. Código — `src/lib/promptEngine.js`

### 3.1 `resolveCompanionRole(scenario)` (novo, exportado)

```js
export function resolveCompanionRole(scenario) {
  const raw = (scenario?.companion_role || '').trim()
  return raw || 'daughter'   // default retrocompatível
}
```

### 3.2 `daughterPool` vira `companionPool(role)`

O filtro atual (`s.speech_role === 'daughter'`) passa a comparar com o papel resolvido da cena.
`isDaughterSpeech` vira **`isCompanionSpeech(speech)`** (`!!speech?.speech_role`) — é ela que
mantém **todas** as falas de acompanhante fora do pool geral, do `imageEngine`, do `ImageStudio`
e do `checkPool`. Manter `isDaughterSpeech` como alias exportado, para não quebrar import.

⚠️ **Este é o ponto de maior risco da tarefa.** Se `isCompanionSpeech` continuar olhando só
`=== 'daughter'`, as 15 falas de mãe **vazam para o pool do protagonista** e ele passa a dizer
*"Mi hijo es mi orgullo"* numa cena solo. É exatamente o vazamento que o Codex achou 5 vezes
na PF-3 — não o reintroduza.

### 3.3 `pickCompatibleTechSpec` escolhe a spec pelo papel

Hoje: primeira spec ativa com `camera_type === 'companion'`. Com duas specs companion isso vira
loteria. Passa a receber o cenário (ou o papel) e, quando o alvo é `companion`, prefere a spec
cujo `companion_role` casa; sem casar, cai na de `companion_role` vazio/`daughter`; depois no
fallback atual. **Assinatura antiga tem que continuar funcionando** — há outros chamadores.

### 3.4 `classifyScenarioPool`

Passa a devolver o papel junto: `'general'` | `'companion:daughter'` | `'companion:mother'` |
`'conflict'` | `'none'`. Atualizar os dois consumidores (motor e `BulkGenerator.checkPool`), que
hoje comparam com a string `'daughter'`.

---

## 4. Migration — `1700000019_companion_role.js`

Padrão do repositório, up idempotente / down inverso. **Append nos SelectFields, nunca substituir
o array `values`** (a armadilha que a `1700000018` já documenta).

1. `speeches.speech_role` += `"mother"`.
2. `scenarios.companion_role` — SelectField novo, `required:false`, `maxSelect:1`, values `["daughter","mother"]`.
3. `technical_specs.companion_role` — idem.
4. `Daughter Selfie` → `companion_role='daughter'` (idempotente, por `name`).
5. Seed da spec **"Mother Selfie"** (`camera_type='companion'`, `companion_role='mother'`,
   `status='active'`), criada só se não existir.

**Texto da "Mother Selfie"** (espelha a Daughter Selfie, trocando quem é o acompanhante e mantendo
a regra dura de voz única):

> Aspect ratio: 9:16. Duration: 8 seconds. Camera style: Couple selfie filmed by the SON — the protagonist, a distinguished silver-haired man, holds the phone in classic selfie angle showing BOTH himself and his ELDERLY MOTHER together in frame. The mother is seated or standing close beside him, warm and dignified, her face clearly visible. SHE speaks to camera with a proud, affectionate, unhurried tone — talking about her son. The son does NOT speak — he simply smiles warmly, may rest a hand on her shoulder or hold her hand. Both look happy and natural together. Realistic iPhone selfie quality, natural ambient light, authentic environment sounds. Mother and son body language: tender, respectful, generational — NEVER romantic, NEVER couple energy, purely mother-son affection. The mother's voice is the ONLY voice — warm, mature, calm, speaking in Spanish. NEVER show any phone or device in the shot. NEVER add text, subtitles, captions or overlay. NEVER add rings, bands, watches or accessories on the son's fingers or wrists. NEVER add background music or soundtrack. NEVER have anyone sing.

---

## 5. Dados

### 5.1 `scripts/import-mother-speeches.py` — 15 falas em voz de mãe

Modelo: `import-daughter-speeches.py` (dry-run default, gate `PF3_PROD_OK=sim`, dedup por
`speech_text`, aborta no 1º insert rejeitado). Campos: `speech_code` `PF3-M-001`…`PF3-M-015`,
`language:'Spanish'`, **`speech_role:'mother'`**, `emotion_category:'conexão emocional'`,
`intensity_level:2`, `target_audience:'Mujeres 40+'`, `status:'active'`, `archetype:''`.

**Falas (novas e originais, voz de mãe idosa falando do filho adulto — nada transcrito de terceiros):**

```
PF3-M-001  Crié a un hombre bueno, y eso es lo único que quise en la vida.
PF3-M-002  Mi hijo nunca me dejó sola. Ni un solo día.
PF3-M-003  Le enseñé a trabajar, pero la ternura la trajo él solo.
PF3-M-004  Si le preguntan quién es este hombre, les digo: es mi orgullo.
PF3-M-005  Lo vi caerse muchas veces. Nunca lo vi rendirse.
PF3-M-006  Una madre sabe. Y yo sé que él tiene un corazón enorme.
PF3-M-007  Mi hijo aprendió temprano que la familia se cuida todos los días.
PF3-M-008  A su edad podría estar en cualquier parte, y está aquí, conmigo.
PF3-M-009  Dicen que los hombres buenos ya no existen. Yo crié a uno.
PF3-M-010  Él cree que me cuida. La verdad es que nos cuidamos los dos.
PF3-M-011  Nunca me pidió nada. Siempre me dio todo.
PF3-M-012  Lo mejor que hice en esta vida está sentado a mi lado.
PF3-M-013  Mi hijo no habla mucho de lo que siente, pero se le nota en todo.
PF3-M-014  Le pusieron años encima, y a mí me sigue pareciendo mi niño.
PF3-M-015  Que Dios me lo cuide, porque el mundo necesita más hombres así.
```

### 5.2 `scripts/patch-family-moment.py` — ajustar a partição (o script JÁ existe)

Hoje ele manda os **33** `FAM-*` para `family_moment`. Passam a ser **29**; quatro saem do grupo:

| Cenário | Vai para | Por quê |
|---|---|---|
| **FAM-VIN-03**, **FAM-CAR-03**, **FAM-CHE-03** | ficam `situational_character`, `speaker='companion'`, **`companion_role='mother'`** | a mãe volta a falar, agora com pool próprio |
| **FAM-MUS-02** | fica `situational_character`, `speaker='companion'`, `companion_role='daughter'` | filha fala; **remover o canto** e trocar `teenage daughter` por filha adulta (a spec exige 25-32) |
| **FAM-MAG-03** (neto pequeno) | → `family_moment`, familiar calado | criança pequena entregando fala de venda para mulher 40+ não fecha (decisão do Alex) |

**Descrições:** manter só a reescrita de `FAM-MAG-03` (calar o neto). As 3 da mãe **voltam ao
texto original** — ela fala de novo, então a reescrita que a calava sai. `FAM-MUS-02` recebe
descrição nova: filha **adulta**, **sem cantar**, falando à câmera.

Sugestão para FAM-MUS-02 (revisar antes de aplicar):

> At sunset by a grand piano, a handsome musician rests one hand on the keys while his adult daughter leans in beside him, both bathed in amber light. She holds the phone at arm's length and speaks warmly to the camera about him while he smiles quietly, saying nothing.

---

## 6. Testes (contra o módulo REAL via bundle esbuild)

Arquivo novo `src/lib/__tests__/promptEngine.companionRole.test.js` (ou estender o da PF-3):

- `resolveCompanionRole`: vazio → `'daughter'`; `'mother'` explícito vence; null-safe.
- cena `companion_role='mother'` → sorteia **só** falas `speech_role='mother'`, nunca `daughter`,
  nunca do pool geral.
- cena `companion_role='daughter'` (ou vazio) → **só** `daughter`. **Sem regressão da PF-3.**
- **fail-closed:** papel sem pool → `null` (nunca cai em outro pool nem no masculino).
- **vazamento:** cena `solo` nunca emite fala com `speech_role` preenchido (nem `daughter` nem
  `mother`) — o teste (j) da PF-3, generalizado.
- `pickCompatibleTechSpec` escolhe `Mother Selfie` para cena de mãe e `Daughter Selfie` para filha.
- `classifyScenarioPool` devolve `companion:mother` / `companion:daughter` corretamente.
- `checkPool` do Bulk conta o pool certo por papel.

**Prova vermelho→verde obrigatória em cada teste novo.**

---

## 7. Regras duras

- Só a branch `pf-3c-voz-acompanhante`. **NÃO mergeie, NÃO pushe, NÃO deploye.**
- **NÃO rode nada contra produção nem staging** — nem dry-run. Para validar, suba um PocketBase
  local (`ghcr.io/coollabsio/pocketbase:0.38.2`), como as etapas anteriores fizeram.
- PocketBase: só PATCH/INSERT. **NUNCA DELETE, NUNCA wipe.**
- **NINGUÉM CANTA.** Nenhuma descrição de cenário e nenhuma spec pode pedir canto, e a
  "Mother Selfie" traz `NEVER have anyone sing` explícito.
- Não toque na doutrina de CTA (PF-1) nem na PF-6.
- Suíte inteira verde + `npm run build` antes de terminar.
