# PF-2 — FIX 1/3: casar spec com cenário + anti-alucinação + camera_style + disclaimer — PLANO

**Tarefa:** PF-2 do MASTER_PLAN · **Data:** 2026-08-15 · **Trilha:** prompt-factory 100%
**Fluxo:** handoff (`PF2-fix1-3-cenario-spec.handoff.md`) → **este plano** → Alex revisa e despacha
via `ag` → execução → handoff de volta → Hermes verifica e registra no painel.

> ⚠️ **ESTE É O PLANO — nada de código ainda.** O executor só começa a editar
> `promptEngine.js`/`server.js`/dados depois do OK do Alex neste documento.

---

## 1. Contexto verificado (código real, 15/08)

Confirmado no código-fonte (nada mudou desde o handoff):

- `buildPrompt()` monta o prompt em `src/lib/promptEngine.js:137-222`. O array `sections`
  (`:202-221`) **nunca emite** `camera_style` — a variável é computada em `:153-185` e morre.
- `environment_type` (indoor|outdoor) e `time_of_day` (11 valores) existem em `scenarios` e
  **nunca entram no prompt**. `TIME_OF_DAY_TO_BUCKET` (`:313-335`) só alimenta o filtro de
  slot (`sceneBucket`).
- `SCENARIOS_FACTORY` (`api/server.js:549-570`) instrui "encuadre selfie íntimo vertical" em
  **todo** cenário (`server.js:555`) e abre com "graba un selfie-video íntimo hablando a
  cámara" (`server.js:550`). O handoff cita "linha 541" — linha defasada; no arquivo atual o
  defeito está em 550/555.
- Medido em prod (12/08, estudo 06:1113-1115): **103 cenários ativos não-solo** (movement +
  vehicle + situational_character); **76 deles (74%)** têm linguagem de selfie/telefone na
  descrição — recebem spec `Cinematic Walk`/`Vehicle` com prompt contraditório.
- Template do Weuker de referência: `03-prompts-e-anotacoes.md:839-855` (linha `**camera_style:**`,
  disclaimer "100% fictional character" na linha 841, `environmentGuard` após a spec na 850).

## 2. Decisões de escopo (o que entra / o que fica de fora)

| # | Item | Entra na PF-2? | Onde |
|---|---|---|---|
| 1 | Emitir `**camera_style:**` no `sections` | ✅ | `promptEngine.js` |
| 2 | Disclaimer "100% fictional character" | ✅ | `promptEngine.js` |
| 3 | FIX 3 — `environment_type` + `time_of_day` com mapa de luz por bucket | ✅ | `promptEngine.js` |
| 4 | FIX 1 — resolver os **76 cenários** conflitantes | ✅ **por DADOS (PATCH)** | PocketBase |
| 5 | FIX 1 — de-selfizar automaticamente por regex no motor | ❌ **não** (PF-2 resolve por dados; regex automático fica para depois, se necessário) | — |
| 6 | `SCENARIOS_FACTORY` sem "encuadre selfie" em cena não-solo | ✅ | `server.js` |
| 7 | FIX 0 — remover roupa da descrição (42 cenários) | ❌ fora (PF futura) | — |
| 8 | FIX 2 — reescrever spec citando o cenário sorteado | ❌ fora (PF futura) | — |
| 9 | `CAPTION_FROM_SPEECH_TEXT` | ❌ não reverter (PF-10 decide) | — |
| 10 | `sceneBucket`/`getAdjacentBuckets`/`deriveSlotBucket` | ❌ intocados | — |

## 3. Diff 1 — `src/lib/promptEngine.js` (exato)

### 3.1 Novo export `LIGHT_BY_BUCKET` — após `TIME_OF_DAY_TO_BUCKET` (linha 325, antes de `BUCKET_ORDER`)

```diff
@@ export const TIME_OF_DAY_TO_BUCKET = { ... 'night': 'noite' } @@
+
+// PF-2 / FIX 3 — mapa de LUZ por bucket (usado pelo environment_guard).
+// Os 4 buckets de TIME_OF_DAY_TO_BUCKET → luz em inglês (o prompt é em inglês).
+export const LIGHT_BY_BUCKET = {
+  'manhã': 'early morning light — soft golden daylight',
+  'tarde': 'bright midday/afternoon light — clear natural sunlight',
+  'fim-de-tarde': 'golden hour light — warm orange-pink horizon glow',
+  'noite': 'evening/night light — cool ambient with warm artificial sources',
+}
```

### 3.2 Nova função pura `buildEnvironmentGuard(scenario)` — após `getAdjacentBuckets` (linha 336)

```diff
+// PF-2 / FIX 3 — guarda anti-alucinação ambiental (Weuker 03:850 / 06:1139-1153).
+// Injeta environment_type + time_of_day (luz por bucket) no prompt.
+// Função pura, sem dependências externas — testável inline (padrão do repo).
+export function buildEnvironmentGuard(scenario) {
+  const envType = String(scenario?.environment_type || '').trim().toLowerCase()
+  const tod = String(scenario?.time_of_day || '').trim().toLowerCase()
+  const bucket = TIME_OF_DAY_TO_BUCKET[tod]
+  const clauses = []
+  if (envType === 'indoor') {
+    clauses.push('Indoor environment — dry and enclosed. NEVER add rain, snow, wind, outdoor weather effects or sunlight beams.')
+  } else if (envType === 'outdoor') {
+    clauses.push('Outdoor environment — natural open-air setting, open sky, no ceiling or walls.')
+  }
+  if (bucket && LIGHT_BY_BUCKET[bucket]) {
+    clauses.push(`Time of day: ${tod} — ${LIGHT_BY_BUCKET[bucket]}.`)
+  }
+  return clauses.length > 0 ? clauses.join(' ') : null
+}
```

Comportamento: `environment_type` ausente/vazio/errado → a cláusula de ambiente some sem crash;
`time_of_day` fora dos 11 valores → só a cláusula de ambiente; ambos ausentes → `null` → linha
não emitida. **Degradação graciosa, nunca exceção.**

### 3.3 `buildPrompt()` — computar o guard (após `const caption = generateCaption(speech)`, linha 146)

```diff
   const caption = generateCaption(speech)
+
+  // PF-2 / FIX 3 — guarda ambiental (environment_type + time_of_day): os dois campos
+  // existem no banco e nunca entravam no prompt. Null-safe: cenário sem os campos
+  // → guard null → linha não emitida.
+  const environmentGuard = buildEnvironmentGuard(scenario)
```

### 3.4 `buildPrompt()` — array `sections` (linhas 202-210): disclaimer + camera_style

```diff
   const sections = [
     `# Prompt Veo3 — ${persona.persona_name} | ${scenario.scenario_name}`,
+    `**IMPORTANT: This is a 100% fictional character. NOT a real person. Do NOT match to any real individual.**`,
     `**persona_id:** ${persona.persona_code}\n**tipo:** ${tipo}`,
+    // PF-2 — cameraStyle era computado (linhas 153-185) e nunca emitido (dead code desde a Phase 20).
+    `**camera_style:** ${cameraStyle}`,
     `**persona:** ${personaBlock}`,
     `**cenario:** ${scenario.scenario_description}`,
     `**wardrobe:** ${outfit.outfit_description}`,
     `**idioma:** ${speech.language}`,
     speechBlock,
   ]
```

Valores emitidos (já existentes em `:153-185`): `selfie`, `companion selfie — both in frame`,
`cinematic close-up dialogue scene`, `cinematic tracking shot`, `in-vehicle intimate POV shot`.

### 3.5 `buildPrompt()` — bloco `!leanMode` (linhas 212-217): injetar `environment_guard`

```diff
   if (!leanMode) {
     sections.push(
       `---\n\n**technical_specifications:**\n${technicalSpec.technical_text ?? '(sem especificação técnica)'}`,
-      `---\n\n**negative_rules:** ${persona.negative_rules ?? ''}`,
     )
   }
+  // PF-2 / FIX 3 — guarda ambiental SEMPRE emitida (é dado da cena, não da spec):
+  // em leanMode a spec sai do prompt, mas clima/luz não podem sair junto.
+  if (environmentGuard) {
+    sections.push(`---\n\n**environment_guard:** ${environmentGuard}`)
+  }
+  if (!leanMode) {
+    sections.push(`---\n\n**negative_rules:** ${persona.negative_rules ?? ''}`)
+  }
```

**Ordem final do prompt:** título → disclaimer → persona_id/tipo → camera_style → persona →
cenario → wardrobe → idioma → fala → technical_specifications → environment_guard →
negative_rules → (companionBlock, se houver).

Nenhuma outra função do arquivo muda (`pickCompatibleTechSpec`, `SCENARIO_TYPE_TO_CAMERA_TYPE`,
`sceneBucket` etc. ficam intocados). `isSelfie` continua sem uso visível — fora de escopo.

## 4. Diff 2 — `api/server.js` — `SCENARIOS_FACTORY` (linhas 549-570)

### 4.1 Abertura (linha 550) — tirar o selfie do padrão

```diff
-Diseñas ESCENARIOS/ambientes donde un hombre maduro (silver fox, 45-57 años) graba un selfie-video íntimo hablando a cámara, dirigido a mujeres 40+.
+Diseñas ESCENARIOS/ambientes donde un hombre maduro (silver fox, 45-57 años) protagoniza un video vertical íntimo hablando a cámara, dirigido a mujeres 40+.
```

### 4.2 Regra de encuadre (linha 555) — selfie só em `solo` + coerência spec↔cena

```diff
-- Incluye: lugar, iluminación, atmósfera, encuadre selfie íntimo vertical, estética premium pero realista (filmado en iPhone, nunca CGI).
+- Incluye: lugar, iluminación, atmósfera, estética premium pero realista (filmado en iPhone, nunca CGI).
+- COHERENCIA DE ENCUADRE con el CAMPO scenario_type: el encuadre selfie vertical íntimo (protagonista con el teléfono en mano hablando a cámara) SOLO para scenario_type='solo'. Para 'movement' describe la cámara cinematográfica externa siguiendo al protagonista (tracking shot). Para 'vehicle' describe POV interior del vehículo. Para 'situational_character' describe el plano del acompañante junto al protagonista. En estos tres casos NUNCA menciones selfie, teléfono, cámara en mano, ni que el protagonista se graba a sí mismo — describe el AMBIENTE y la LUZ, no el equipo de captura.
```

### 4.3 Regra de pessoas (linha 556) — coerência com `situational_character`

```diff
-- Nada de texto en pantalla, nada de otras personas visibles, nada explícito.
+- Nada de texto en pantalla, nada explícito. Personas visibles: para 'solo'/'movement'/'vehicle' NINGUNA; para 'situational_character' exactamente UN personaje secundario (familia/amigo/colega) presente y coherente con la escena.
```

### 4.4 (Reforço do FIX 3) instrução de `environment_type` — antes do `CAMPO scenario_type` (linha 568)

```diff
+CAMPO environment_type: elige 'indoor' (interior: casa, taller, cabina, clínica, estudio) u 'outdoor' (exterior: campo, calle, lago, montaña, puerto) — SIEMPRE coherente con el lugar descrito.
+
 CAMPO scenario_type: classifica o tipo de cena. ...
```

> Os hunks 4.1-4.3 são o escopo do handoff; o 4.4 é barato (1 linha de prompt) e garante que o
> `environment_type` (que o FIX 3 passa a usar) seja coerente com o lugar. Se o Alex preferir
> mínimo absoluto, o 4.4 pode ficar de fora sem prejuízo do resto.

## 5. Dados — PocketBase (identificação + PATCH in place)

### 5.1 Query de identificação (staging, depois prod)

Creds: `~/.secrets/pb-superuser-{staging,prod}.env`. Staging PB público:
`https://staging-prompt-factory-pb.readclarito.com` (Cloudflare → **sempre** `User-Agent` de
browser, padrão dos scripts do repo).

```bash
set -a; . ~/.secrets/pb-superuser-staging.env; set +a
PB=https://staging-prompt-factory-pb.readclarito.com

# 1a) token de superuser
TOKEN=$(curl -s -X POST "$PB/api/collections/_superusers/auth-with-password" \
  -H 'Content-Type: application/json' -H 'User-Agent: pf-audit/1.0' \
  -d "{\"identity\":\"$PB_SUPERUSER_EMAIL\",\"password\":\"$PB_SUPERUSER_PASSWORD\"}" | jq -r .token)

# 1b) total de não-solo ativos (esperado ~103 em prod; conferir no staging)
curl -s -G "$PB/api/collections/scenarios/records" \
  -H "Authorization: $TOKEN" -H 'User-Agent: pf-audit/1.0' \
  --data-urlencode 'filter=status = "active" && (scenario_type = "movement" || scenario_type = "vehicle" || scenario_type = "situational_character")' \
  --data-urlencode 'perPage=1' --data-urlencode 'fields=id' | jq .totalItems

# 1c) dump de auditoria dos não-solo ativos
curl -s -G "$PB/api/collections/scenarios/records" \
  -H "Authorization: $TOKEN" -H 'User-Agent: pf-audit/1.0' \
  --data-urlencode 'filter=status = "active" && (scenario_type = "movement" || scenario_type = "vehicle" || scenario_type = "situational_character")' \
  --data-urlencode 'perPage=500' \
  --data-urlencode 'fields=id,scenario_code,scenario_name,scenario_type,scenario_description,environment_type,time_of_day' \
  | jq -c '.items[]' > /tmp/pf2-non-solo.jsonl
```

Os **~76 conflitantes** = filtro de linguagem selfie/telefone **client-side** (o `~` do PB só
faz contains e não dá regex; a auditoria do estudo 06:582 usou regex em Python):

```python
SELFIE_LANG = re.compile(
    r'\b(selfie|selfies|phone|iphone|smartphone|webcam|mirror|vlog|reel|'
    r'filming|filmed|films|recording|footage|handheld)\b'
    r'|camera held|holds? his phone|captures? (the moment|himself)|films himself',
    re.IGNORECASE,
)
```

(Regex do estudo + `films`/`captures`/`handheld`, que pegam os exemplos reais "films himself"
e "captures the moment on his phone".) Saída esperada: breakdown por `scenario_type` +
lista `{id, scenario_code, scenario_name}` — **rodar em staging E prod** antes de decidir
(as contagens podem divergir entre os ambientes).

Antes de **inativar** qualquer registro, checar uso recente:
`generated_prompts` dos últimos 7 dias agrupados por `scenario_id` (fetch `production_date >=
"<hoje-7d> 00:00:00"`, agregação client-side) — não inativar cena em rotação ativa.

### 5.2 Estratégia PATCH in place — por caso (não tratar os 76 como bloco único)

| Caso | Evidência na descrição | Decisão | Efeito colateral automático |
|---|---|---|---|
| **A. Reclassificar → `solo`** | `scenario_type` diz movement/vehicle, mas a descrição é selfie **estático** (sem movimento/veículo real) | `PATCH scenario_type='solo'` | `pickCompatibleTechSpec` passa a dar a spec `standard` (selfie) — coerente, **sem mudança de código** |
| **B. Editar descrição** | Cena é genuinamente não-solo (movimento/veículo real) com frases de selfie | `PATCH scenario_description` — remover **só** as frases de selfie/telefone ("camera held at selfie angle", "close selfie", "films himself", "on his phone"), preservando lugar/luz/atmosfera | Spec walk/vehicle continua; descrição para de brigar com ela |
| **C. Manter** | `situational_character` com "companion selfie" (filha com telefone em selfie clássico, ambos no quadro) | **keep** — selfie é o estilo da spec `companion`; o conflito real é só com walk/vehicle | nada |
| **D. Inativar** | Duplicata do mesmo lugar/mood ou descrição irrecuperável | `PATCH status='inactive'` — **SÓ com OK explícito do Alex**, e só após checar uso nos últimos 7 dias | some do pool de sorteio |

### 5.3 Amostra do artefato de classificação (os 4 reais do estudo + 2 placeholders)

O executor gera `docs/plans/PF2-fix1-3-classification.json` completo (os 76) após rodar a
auditoria; **Alex revisa o arquivo inteiro antes de qualquer PATCH**. Formato:

```json
[
  { "id": "c_<id>", "scenario_code": "R05", "scenario_type": "movement",
    "action": "edit_desc",
    "old_description": "…relaxed stride, camera held at selfie angle…",
    "new_description": "…relaxed stride, cinematic camera tracking alongside…" },
  { "id": "c_<id>", "scenario_code": "CAR13", "scenario_type": "vehicle",
    "action": "edit_desc",
    "old_description": "…intimate contemplative mood, close selfie…",
    "new_description": "…intimate contemplative mood, seated in the driver's seat…" },
  { "id": "c_<id>", "scenario_code": "G15-ARQ-13", "scenario_type": "movement",
    "action": "reclassify", "scenario_type_new": "solo",
    "reason": "descrição é selfie estático (films himself), sem movimento real" },
  { "id": "c_<id>", "scenario_code": "MED-S5", "scenario_type": "movement",
    "action": "edit_desc",
    "old_description": "…a mature man captures the moment on his phone…",
    "new_description": "…a mature man walking through…" },
  { "id": "c_<id>", "scenario_code": "<DAUGHTER>", "scenario_type": "situational_character",
    "action": "keep", "reason": "companion selfie coerente com spec companion — fora do conflito walk/vehicle" },
  { "id": "c_<id>", "scenario_code": "<DUP>", "scenario_type": "vehicle",
    "action": "inactive", "reason": "duplicata de <código> — aguardando OK do Alex" }
]
```

### 5.4 Regras duras dos dados

- **Só PATCH** nos campos `scenario_type`, `scenario_description`, `status`. **Nunca delete**
  (ids `c_<id>` são compartilhados com o autopost — handoff §3).
- Nunca tocar `id`, `scenario_code`, `persona_id`, `environment_type`, `time_of_day`,
  `visual_mood`, `categoria_variedade`.
- Execução via script one-shot no padrão `scripts/retag-scenarios.mjs` (PocketBase SDK,
  `PB_URL`/`PB_ADMIN_EMAIL`/`PB_ADMIN_PASSWORD`, flags `--map <json>`/`--dry-run`/`--commit`,
  valida enum e logs o que vai mudar). **Staging primeiro com `--dry-run` → Alex aprova →
  `--commit`; prod só depois.**

## 6. Testes (`src/lib/__tests__/`)

### 6.1 Afetados (nenhum quebra esperada)

Os testes atuais **não importam** `promptEngine` — replicam a lógica pura inline (padrão
documentado em `falaPool`/`speechLayers`) para evitar dependência de PocketBase/storage.
Logo, a mudança do `buildPrompt` não os afeta:

- `promptEngine.falaPool.test.js` — replica a ladder de falas → sem impacto.
- `promptEngine.speechLayers.test.js` — replica camadas de seleção → sem impacto.
- `generateCaption.test.js`, `formality.test.js`, `imageEngine.test.js`, demais — sem impacto.

Rodar a suíte inteira mesmo assim (`npm run build && npm run test`).

### 6.2 Novos asserts — `src/lib/__tests__/promptEngine.environmentGuard.test.js` (novo arquivo)

Mesmo padrão inline (replicar `buildEnvironmentGuard` + `LIGHT_BY_BUCKET` +
`TIME_OF_DAY_TO_BUCKET` e a montagem mínima do `sections` com as 3 linhas novas):

1. `indoor` → guard contém `NEVER add rain, snow, wind` e **não** contém `Outdoor`.
2. `outdoor` + `sunset` → guard contém `golden hour light`.
3. `outdoor` + `night` → guard contém `evening/night light`; `outdoor` + `morning` → `early morning light`.
4. Os 11 valores de `time_of_day` → bucket correto e sem exceção (loop).
5. `time_of_day` desconhecido/`""` → só cláusula de ambiente, sem crash.
6. `environment_type` ausente/vazio → guard `null` → linha `**environment_guard:**` **não** emitida.
7. Montagem: contém o disclaimer exato `**IMPORTANT: This is a 100% fictional character. NOT a real person. Do NOT match to any real individual.**`.
8. Montagem: `**camera_style:**` correto por `camera_type` — `walk`→`cinematic tracking shot`,
   `vehicle`→`in-vehicle intimate POV shot`, `companion`→`companion selfie — both in frame`,
   `standard`/vazio→`selfie`.
9. `leanMode`: `technical_specifications` ausente **mas** `environment_guard` presente (quando guard ≠ null).
10. `!leanMode`: `negative_rules` continua presente.

## 7. Ordem de execução

| # | Passo | Gate |
|---|---|---|
| 1 | `promptEngine.js` (hunks 3.1-3.5) + `server.js` (hunks 4.1-4.4) | — |
| 2 | Novo teste `promptEngine.environmentGuard.test.js`; `npm run build && npm run test` verde | suíte verde |
| 3 | Auditoria **staging** (query §5.1) → `PF2-fix1-3-classification.json` com os 76 → `--dry-run` | **Alex revisa o JSON** |
| 4 | PATCH **staging** (`--commit`) → re-auditoria: 0 conflitos restantes (ou N `keep` aprovados) | — |
| 5 | Commit do código (Conventional Commits, ex.: `fix(prompt-engine): emit camera_style + environment_guard + disclaimer`) + push `main` → webhook Coolify → staging (app `nlcuerhphhsx5colix4qteam`, `staging-prompt-factory.readclarito.com`) | deploy staging ok |
| 6 | Verificação em staging (§9) — prompts de teste, diff antes/depois | Alex valida amostra |
| 7 | Auditoria **prod** (mesma query, `~/.secrets/pb-superuser-prod.env`) → PATCH prod do MESMO JSON aprovado → deploy prod (gate Alex) → verificação amostral | **Alex aprova plano E código** |
| 8 | Handoff de volta + registro no MASTER_PLAN/painel (Hermes) | — |

## 8. Riscos e mitigações

| Risco | Prob/Impacto | Mitigação |
|---|---|---|
| Saída do prompt muda → vídeos Veo3 mudam (3 linhas novas) | certa/médio | Gerar amostra em staging e comparar before/after de 3 cenários antes do prod (§9) |
| `environment_type`/`time_of_day` ausentes ou com typo nos 489 | médio/baixo | Guard degrada para `null` sem crash; normalização `trim().toLowerCase()` |
| Reclassificar p/ `solo` troca a spec (standard vs walk/vehicle) | médio/médio | Revisão registro-a-registro; amostra aprovada pelo Alex antes do PATCH |
| PATCH errado nos 76 | baixo/alto | Só campos permitidos (§5.4); `--dry-run`; nunca delete |
| Inativar cena em rotação ativa | baixo/médio | Checar `generated_prompts` 7 dias antes de qualquer `inactive` |
| Contagens do staging ≠ prod (76 é medição de prod) | médio/baixo | Rodar auditoria em AMBOS; classificar pelo código real de cada ambiente |
| `situational_character` com selfie ser tratado como conflito | certo/médio | Não tratar os 76 como bloco único — caso C (keep) é decisão explícita |
| Cloudflare bloqueando script sem UA de browser | médio/baixo | `User-Agent` de browser em todas as chamadas (padrão dos scripts) |
| `~` do PB com contains trazer falsos positivos | baixo/baixo | Regex client-side com word-boundaries; breakdown por `scenario_type` |

## 9. Verificação em staging (druska)

1. `npm run build && npm run test` — suíte verde (local e/ou CI).
2. Deploy staging via push `main` (webhook Coolify) → `staging-prompt-factory.readclarito.com`.
3. Auditoria PB staging (§5.1): esperado ~103 não-solo ativos → ~76 com linguagem selfie;
   imprimir breakdown por `scenario_type`.
4. Gerar prompts de teste (UI staging ou endpoint de geração) cobrindo: `solo`, `movement`,
   `vehicle`, `situational_character` — conferir em cada um:
   - linha `**camera_style:**` presente com o valor correto;
   - linha `**environment_guard:**` com bucket de luz correto (ex.: `sunset` → golden hour);
   - disclaimer na 2ª linha;
   - cenas não-solo **sem** "selfie"/"phone" no bloco `**cenario:**` (pós-PATCH).
5. Diff antes/depois de 3 prompts (git do commit anterior vs novo) — exemplo do contraste esperado:

```text
ANTES (movement, hoje):
**tipo:** cinematic walk (câmera acompanha protagonista em movimento)
**cenario:** … relaxed stride, camera held at selfie angle …
**technical_specifications:** … Cinematic tracking shot …

DEPOIS (movement, pós-fix):
**IMPORTANT: This is a 100% fictional character. NOT a real person. Do NOT match to any real individual.**
**tipo:** cinematic walk (câmera acompanha protagonista em movimento)
**camera_style:** cinematic tracking shot
**cenario:** … relaxed stride, cinematic camera tracking alongside …
**technical_specifications:** …
**environment_guard:** Outdoor environment — natural open-air setting, open sky, no ceiling or walls. Time of day: sunset — golden hour light — warm orange-pink horizon glow.
```

6. Re-auditoria: 0 ativos não-solo com linguagem selfie (ou N `keep` aprovados).
7. Validação **visual** final (2-3 vídeos gerados no staging olhando a câmera×cena) — do Alex,
   como no plano 008; não é check que o executor fecha sozinho.

## 10. O que NÃO fazer

- ❌ Nada de `delete`/wipe no PocketBase — **só PATCH** (§5.4).
- ❌ Não implementar de-selfizing automático por regex no `promptEngine.js` (fora do PF-2).
- ❌ Não reverter `CAPTION_FROM_SPEECH_TEXT` (decisão da PF-10).
- ❌ Não tocar FIX 0 (roupa na descrição) nem FIX 2 (spec citando cenário) — PF futuras.
- ❌ Não editar `ai_prompts` (coleção) — isso é PF-1.
- ❌ Não mexer em `sceneBucket`/`getAdjacentBuckets`/`deriveSlotBucket` (lógica de slot intacta).
- ❌ Nada em prod sem Alex aprovar **plano E código** (handoff §4).
- ❌ Não commitar nada nesta etapa de planejamento (o executor commita só após o OK).

## 11. Critérios de sucesso

1. Todo prompt gerado tem `**camera_style:**`, `**environment_guard:**` (quando o cenário tem
   os campos) e o disclaimer na 2ª linha.
2. `environment_guard` indoor proíbe clima externo; outdoor carrega a luz do bucket certo.
3. Re-auditoria: 0 cenários ativos não-solo com linguagem selfie (após PATCH aprovado).
4. `SCENARIOS_FACTORY` não pede mais selfie em cena não-solo (cenários novos já nascem coerentes).
5. `npm run build && npm run test` verde.
6. Amostra visual do Alex em staging: nenhum vídeo com câmera×cena contraditórios.

## 12. Ponteiros

| O quê | Onde |
|---|---|
| Handoff (fonte da verdade do escopo) | `docs/plans/PF2-fix1-3-cenario-spec.handoff.md` |
| buildPrompt / sections | `src/lib/promptEngine.js:137-222` |
| cameraStyle dead code | `src/lib/promptEngine.js:153-185` (computa) vs `:202-221` (não emite) |
| TIME_OF_DAY_TO_BUCKET | `src/lib/promptEngine.js:313-335` |
| SCENARIO_TYPE_TO_CAMERA_TYPE / pickCompatibleTechSpec | `src/lib/promptEngine.js:346-353` / `:370-397` |
| SCENARIOS_FACTORY (selfie em tudo) | `api/server.js:549-570` (defeito em 550/555/556) |
| Template do Weuker (camera_style, disclaimer, environmentGuard) | `~/projects/weuker/yesmidia/estudo/03-prompts-e-anotacoes.md:839-855` |
| GAP FIX 1/3 + números dos 76 | `~/projects/weuker/yesmidia/estudo/06-nosso-prompt-factory.md` §7 (itens 3-5) e `:1113-1153` |
| Precedente de PATCH em lote (retag) | `scripts/retag-scenarios.mjs` (padrão do script de dados) |
| Creds PB | `~/.secrets/pb-superuser-{staging,prod}.env` |
| Staging app / PB | `staging-prompt-factory.readclarito.com` / `staging-prompt-factory-pb.readclarito.com` (Coolify `nlcuerhphhsx5colix4qteam` em druska; deploy por push `main`) |
| MASTER_PLAN (controle) | `~/projects/brain/domains/adsense-facebook/MASTER_PLAN.md` (PF-2 em `:189-191`) |
| Precedente de plano com validação diferida p/ Alex | `docs/plans/008-image-scene-relevance.md` |

**Devolva o plano e pare.**
