# 011 — API de leitura para agentes: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** expor `GET /api/v1/*` (catálogos, prompts de vídeo por página+datas, bundle da página) em JSON, com chave por consumidor, lendo o PocketBase com um usuário só-leitura.

**Architecture:** a lógica que hoje mora no browser (manifesto de legenda, blocos do prompt, pool por arquétipo) sai para `src/shared/` — módulos puros que o front (Vite) e a API (Node) importam do MESMO arquivo. A API ganha `api/v1/` (chaves, leitor do PB, validação, roteador), montado no `api/server.js` existente. O PB ganha o papel `reader` por migration.

**Tech Stack:** Node 20 (ESM), Express 4, PocketBase 0.38.2 (REST cru, sem SDK na API), Vite/React no front, testes Node puros (`node arquivo.test.js`), esbuild (já instalado como dependência do Vite) só para o teste golden do motor.

**Spec:** `docs/plans/011-api-leitura-agentes.md` (leia antes; este plano argumenta a partir dela).

## Global Constraints

- Operação só do Alex: nada de dados/usuários do Weuker; nunca pushar no remote `weuker`.
- **Toda ação externa (PB de staging/prod, Coolify, envs, push que deploya, deploy de prod) só com aprovação explícita do Alex naquele momento.** Tarefas 1–12 são locais; a Tarefa 13 é o rollout, e cada passo dela começa com ⛔.
- Commits atômicos, um por tarefa (ou por passo de commit indicado). **Nunca `git add -A` / `git add .`**: o working tree tem `package.json`, `package-lock.json`, `.claude/`, `.mcp.json` alterados por fora — não são desta feature. Adicione caminhos explícitos.
- Mensagens de commit terminam com:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_013CUrHF3aQYNQyshx4j313V
  ```
- `src/shared/*.js`: sem React, sem `pocketbase`, sem `import.meta.env`, sem importar de `src/lib/` (o teste da Tarefa 1 reprova).
- `storage.js` mantém a API pública; nenhuma página pode quebrar. `promptEngine.js` não pode mudar de comportamento (golden da Tarefa 3).
- Push OU API no Coolify, nunca os dois no mesmo ciclo. Envs novas: `POST` uma vez e conferir que existe 1 linha; alterar valor depois: `PATCH`.
- Token do Coolify: `head -1 ~/.secrets/coolify-<host>.token`, nunca `cat`.
- Chamadas ao `readclarito.com` por script: sempre com `User-Agent` próprio (o Cloudflare bloqueia `Python-urllib`).
- Imagem do PB pinada `coollabsio/pocketbase:0.38.2`.
- Respostas da API: corpo de erro sempre `{"error":{"code","message"}}`; nunca vazar senha, token ou chave em mensagem/log.

## Desvios da spec (decididos neste plano — a Tarefa 12 atualiza a spec)

1. O código da API vai em `api/v1/` (5 módulos: `keys.js`, `pbReader.js`, `query.js`, `usage.js`, `router.js`) em vez de um `api/v1.js` único. Dockerfile: `COPY api/v1 ./v1`.
2. Erros a mais: `500 internal_error` (bug nosso, distinto de PB fora = 502), `404 not_found` (rota inexistente sob `/api/v1`), e `400 bad_request` para parâmetro repetido (`?status=a&status=b`).
3. `technical_specs` no pool: `status === 'active'` estrito — é o que o motor usa (`hasActiveTechSpec`, `pickCompatibleTechSpec`). A spec dizia "ou sem status".
4. `?archetype=` vazio filtra os genéricos (sem arquétipo). Documentado.
5. `scripts/api-key.mjs <nome> --out <arquivo>` grava a chave direto no arquivo (modo 600) e imprime só a linha `nome:hash` — a chave não passa pelo terminal.
6. `PF_API_KEYS` malformada **não derruba o app** (que também serve a UI): a API v1 fica 503 e o erro vai pro log.
7. Bundle: com persona sem arquétipo, as falas de "match" e as genéricas são o mesmo conjunto; a resposta deduplica por id e marca `match: "generic"`.
8. Usage: item usado cujo registro foi apagado aparece com `code`/`name` `null` e `in_pool: false`.
9. A paridade do motor é provada por um **teste golden** que bundla o `promptEngine.js` real com esbuild (ele não importa em Node puro por causa de `pb.js`/`import.meta.env`).
10. A migration **falha alto** se uma regra atual não for a esperada (é o "parar e reportar" da spec, automatizado); `image_prompts` ausente (banco virgem) é pulada com log.

## Review Focus

1. **Injeção no filtro do PB** via `?archetype=`, `?language=`, `?status=` (aspas, `||`). Esperado: valor escapado dentro de aspas, nunca vira operador. Teste na Tarefa 6 (`pbQuote`) e na Tarefa 7 (filtro gravado pelo fake).
2. **Datas impossíveis ou fora de formato** (`2026-02-30`, `2026-1-1`, só `from`). Esperado: 400 com mensagem dizendo o que está errado. Teste na Tarefa 6.
3. **Página sem persona** (`persona_id` vazio). Esperado: bundle 200 com `persona: null`, pool vazio e `usage` preenchido — nunca 500. Teste na Tarefa 9.
4. **Primeiras requisições concorrentes** (o bundle dispara 4 leituras em paralelo com token frio). Esperado: um único login no PB. Teste na Tarefa 5.
5. **`PF_API_KEYS` malformada no Coolify.** Esperado: UI continua de pé, `/api/v1/*` responde 503 `api_disabled`, log diz o motivo sem ecoar o hash inteiro. Teste na Tarefa 4 (parse) e verificação na Tarefa 10 (container).

---

## Mapa de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `src/shared/package.json` | `{"type":"module"}` — no container `/src/shared` não tem package.json acima |
| `src/shared/dates.js` | `pbDateOnly` (movida de `src/lib/dates.js`) |
| `src/shared/personaText.js` | `personaAppearance` (movida de `src/lib/personaText.js`) |
| `src/shared/blocks.js` | `parsePromptBlocks`, `buildPersonaField` (movidas de `src/lib/exportUtils.js`) |
| `src/shared/manifest.js` | `sceneCode`, `slotMinutes`, `extractCaption`, `getCaption`, `formatDatetimeIso`, `captionTitle`, `titleHook`, `buildManifestItem`, `buildPromptItem` |
| `src/shared/pool.js` | `isCompanionSpeech`, `speechRole`, `eligiblePool`, `describePool` |
| `src/shared/__tests__/*.test.js` | pureza/carga, manifesto (oráculo congelado), pool |
| `src/lib/__tests__/helpers/bundleEngine.mjs` + `promptEngine.poolGolden.test.js` + `fixtures/engine-pool-golden.json` | golden do motor |
| `api/v1/keys.js` | hash/parse/verificação de chave + middleware |
| `api/v1/pbReader.js` | login do `api-reader`, cache de token, `list`/`listAll`/`getOne` |
| `api/v1/query.js` | `ApiError`, validação de parâmetros, `pbQuote`, `cleanRecord`, `resolvePage` |
| `api/v1/usage.js` | contagem e rótulos do bloco `usage` |
| `api/v1/router.js` | `createV1Router({keys, pb, log})` com todas as rotas |
| `api/__tests__/*.test.js` + `api/__tests__/helpers.js` | testes da API |
| `scripts/api-key.mjs` | gera chave + linha `nome:hash` |
| `deploy/pocketbase/pb_migrations/1700000022_reader_role.js` | papel `reader` + regras |
| `deploy/roles/rules.js` | espelho das regras (D-11) |
| `deploy/roles/audit-write-rules.js`, `deploy/roles/smoke-reader.js` | auditoria pré/pós e prova de só-leitura |
| `docs/API.md` | doc para agentes |

Modificados: `src/lib/dates.js`, `src/lib/personaText.js`, `src/lib/exportUtils.js`, `src/lib/promptEngine.js`, `src/pages/ProductionQueue.jsx`, `api/server.js`, `api/env.example`, `Dockerfile`, `CLAUDE.md`, `docs/ESTADO.md`, `docs/plans/011-api-leitura-agentes.md`.

---

### Task 1: `src/shared/` — base pura (datas, persona, blocos)

**Files:**
- Create: `src/shared/package.json`, `src/shared/dates.js`, `src/shared/personaText.js`, `src/shared/blocks.js`
- Create: `src/shared/__tests__/purity.test.js`
- Modify: `src/lib/dates.js` (função `pbDateOnly`, linhas ~1-8), `src/lib/personaText.js` (arquivo todo), `src/lib/exportUtils.js` (linha 1 e bloco ~229-310: `stripWrappingQuotes`, `parsePromptBlocks`, `buildPersonaField`)

**Interfaces:**
- Produces: `pbDateOnly(v) → string` em `src/shared/dates.js`; `personaAppearance(persona) → string` em `src/shared/personaText.js`; `parsePromptBlocks(finalPrompt) → {persona, cenario, wardrobe, speech, technical, negative}` e `buildPersonaField(persona) → string` em `src/shared/blocks.js`. Os caminhos antigos (`src/lib/dates.js`, `src/lib/personaText.js`, `src/lib/exportUtils.js`) continuam exportando os mesmos nomes.

- [ ] **Step 1: Escrever o teste de pureza (falha: os arquivos não existem)**

`src/shared/__tests__/purity.test.js`:

```js
/**
 * purity.test.js — src/shared/ precisa carregar em Node puro e no Vite.
 *
 * Node-puro — rode: node src/shared/__tests__/purity.test.js
 *
 * POR QUE: a API (container Node, sem Vite) importa estes arquivos de /src/shared.
 * Um `import.meta.env`, um `import pb` ou um import de src/lib/ (que puxa o SDK)
 * derruba a API no boot em produção. Este teste reprova antes.
 */
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

const dir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
let pass = 0, fail = 0
function assert(label, cond) {
  if (cond) { console.log('PASS:', label); pass++ } else { console.error('FAIL:', label); fail++ }
}

const FORBIDDEN = [
  [/from\s+['"]react/, 'react'],
  [/from\s+['"]pocketbase/, 'pocketbase'],
  [/import\.meta\.env/, 'import.meta.env'],
  [/from\s+['"]\.\.\/lib\//, 'import de src/lib/'],
  [/^\s*(window|navigator|document)\./m, 'window/navigator/document no topo do módulo'],
]

const files = readdirSync(dir).filter(f => f.endsWith('.js'))
assert('src/shared tem módulos', files.length > 0)
for (const f of files) {
  const src = readFileSync(path.join(dir, f), 'utf8')
  for (const [re, what] of FORBIDDEN) assert(`${f} não usa ${what}`, !re.test(src))
  const mod = await import(path.join(dir, f))
  assert(`${f} carrega em Node puro e exporta algo`, Object.keys(mod).length > 0)
}

const pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'))
assert('src/shared/package.json é type=module', pkg.type === 'module')

console.log(`\nResult: ${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node src/shared/__tests__/purity.test.js`
Expected: erro `ENOENT` (diretório/package.json inexistente).

- [ ] **Step 3: Criar os módulos compartilhados**

`src/shared/package.json`:

```json
{
  "private": true,
  "type": "module"
}
```

`src/shared/dates.js` (mova o comentário e a função de `src/lib/dates.js`):

```js
// PocketBase `date` fields read back as "2026-05-27 00:00:00.000Z" (space-separated
// datetime), but the app compares and groups against plain "YYYY-MM-DD" strings.
// Normalize any PB date value to its date-only part so equality/grouping works.
// Fixed-width slice is safe for both PB datetime and already-plain date strings.
export function pbDateOnly(v) {
  if (!v) return ''
  return String(v).slice(0, 10)
}
```

`src/shared/personaText.js`: copie **o arquivo inteiro** de `src/lib/personaText.js` (docblock + `personaAppearance`), acrescentando ao docblock a linha:

```js
 * Vive em src/shared/ desde a API v1 (plano 011): a API Node importa daqui também.
```

`src/shared/blocks.js`: mova de `src/lib/exportUtils.js`, **sem alterar o corpo**, o cabeçalho de seção "JSON-vídeos export", `stripWrappingQuotes` (privada, sem `export`), `parsePromptBlocks` com seu docblock e `buildPersonaField` com seu docblock. Topo do arquivo:

```js
// Blocos do final_prompt e campo persona do JSON-vídeos — puros, compartilhados
// entre o export do app (exportUtils/ProductionQueue) e a API v1 (plano 011).
import { personaAppearance } from './personaText.js'
```

- [ ] **Step 4: Trocar as definições antigas por reexports**

`src/lib/dates.js` — apague a função `pbDateOnly` e seu comentário; no topo do arquivo:

```js
// pbDateOnly mora em src/shared/dates.js (a API v1 importa de lá). Reexport para
// não quebrar os imports de `../lib/dates` nas páginas.
import { pbDateOnly } from '../shared/dates.js'
export { pbDateOnly }
```

(O `import` é necessário porque `dateRangeBounds`, mais abaixo no mesmo arquivo, chama `pbDateOnly`.)

`src/lib/personaText.js` — conteúdo inteiro passa a ser:

```js
// personaAppearance mora em src/shared/personaText.js (plano 011). Reexport para
// promptEngine.js, imageEngine.js e exportUtils.js continuarem iguais.
export { personaAppearance } from '../shared/personaText.js'
```

`src/lib/exportUtils.js` — no lugar do bloco removido:

```js
// parsePromptBlocks / buildPersonaField moram em src/shared/blocks.js (plano 011):
// o export do app e a API v1 usam a MESMA implementação.
export { parsePromptBlocks, buildPersonaField } from '../shared/blocks.js'
```

Depois rode `grep -n "personaAppearance" src/lib/exportUtils.js`. Se a única ocorrência for o `import` da linha 1, apague essa linha.

- [ ] **Step 5: Rodar os testes (novo + existentes) e o build**

Run:
```bash
node src/shared/__tests__/purity.test.js && \
node src/lib/__tests__/exportVideos.test.js && \
node src/lib/__tests__/exportUtils.test.js && \
node src/lib/__tests__/dates.test.js && \
npm run build
```
Expected: todos `0 failed`; `vite build` termina sem erro.

- [ ] **Step 6: Commit**

```bash
git add src/shared/ src/lib/dates.js src/lib/personaText.js src/lib/exportUtils.js
git commit -m "refactor(shared): move pbDateOnly, personaAppearance e blocos do prompt para src/shared

Módulos puros que a API v1 (plano 011) vai importar no container Node.
Os caminhos antigos em src/lib reexportam; nenhuma página muda.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_013CUrHF3aQYNQyshx4j313V"
```

---

### Task 2: `src/shared/manifest.js` — manifesto de legenda com fonte única

**Files:**
- Create: `src/shared/manifest.js`, `src/shared/__tests__/manifest.test.js`
- Modify: `src/pages/ProductionQueue.jsx` (módulo: `sceneCode` ~128-133, `slotMinutes` ~135-140; componente: `extractCaption` ~423-443, `getCaption` ~445-447, `formatDatetimeIso` ~517-523, `captionTitle` ~525-529, `titleHook` ~531-541, `exportJson` ~578-592)

**Interfaces:**
- Consumes: `pbDateOnly` (`src/shared/dates.js`), `parsePromptBlocks`, `buildPersonaField` (`src/shared/blocks.js`).
- Produces (todos em `src/shared/manifest.js`):
  - `sceneCode(p) → "c_<id>"`
  - `slotMinutes(p) → number` (`Number.MAX_SAFE_INTEGER` sem slot)
  - `extractCaption(finalPrompt) → string|null`
  - `getCaption(p) → string`
  - `formatDatetimeIso(p) → "YYYY-MM-DDTHH:MM"` ou `"YYYY-MM-DD"`
  - `captionTitle(p) → string`
  - `titleHook(p) → string`
  - `buildManifestItem(p, pageName) → {code, page, title, caption, datetime, type:'reel', ai:1}`
  - `buildPromptItem(p, {pageName, persona}) → item completo da spec §4.4`

- [ ] **Step 1: Escrever o teste com o oráculo congelado**

`src/shared/__tests__/manifest.test.js`:

```js
/**
 * manifest.test.js — o manifesto de legenda tem UMA implementação (plano 011).
 *
 * Node-puro — rode: node src/shared/__tests__/manifest.test.js
 *
 * O ORÁCULO abaixo é a cópia LITERAL das funções que viviam dentro de
 * src/pages/ProductionQueue.jsx antes da extração (commit anterior ao plano 011).
 * Ele está congelado de propósito: se buildManifestItem divergir dele, o export
 * do app e a API passaram a dizer coisas diferentes ao yesbot.
 */
import assert from 'node:assert/strict'
import {
  sceneCode, slotMinutes, getCaption, formatDatetimeIso, titleHook,
  buildManifestItem, buildPromptItem,
} from '../manifest.js'
import { parsePromptBlocks, buildPersonaField } from '../blocks.js'

let pass = 0, fail = 0
function test(label, fn) {
  try { fn(); console.log('PASS:', label); pass++ }
  catch (e) { console.error('FAIL:', label, '\n  ', e.message); fail++ }
}

// ── ORÁCULO (cópia literal de ProductionQueue.jsx, pré-plano 011) ──────────────
const oracle = (() => {
  const pbDateOnly = v => (v ? String(v).slice(0, 10) : '')
  function sceneCode(p) { return `c_${p.id}` }
  function extractCaption(prompt) {
    if (!prompt) return null
    const mainMarker = '**📱 LEGENDA PARA O REELS:**'
    const legacyMarker = '**legenda_instagram:**'
    let idx = prompt.indexOf(mainMarker)
    if (idx !== -1) {
      let caption = prompt.substring(idx + mainMarker.length).trim()
      const sepIdx = caption.indexOf('\n---\n')
      if (sepIdx !== -1) caption = caption.substring(0, sepIdx).trim()
      return caption
    }
    idx = prompt.indexOf(legacyMarker)
    if (idx !== -1) {
      return prompt.substring(idx + legacyMarker.length).trim()
    }
    return null
  }
  function getCaption(p) { return p.caption || extractCaption(p.final_prompt) || '' }
  function formatDatetimeIso(p) {
    const date = pbDateOnly(p.production_date)
    const time = (p.post_slot || '').split('#')[0]
    return time ? `${date}T${time}` : date
  }
  function captionTitle(p) {
    const caption = getCaption(p) || ''
    return caption.split(/\s+/).filter(Boolean).slice(0, 4).join(' ')
  }
  function titleHook(p) {
    const caption = getCaption(p) || ''
    const inverted = caption.match(/¿[^?]*\?/)
    if (inverted) return inverted[0].trim()
    const question = caption.match(/[^.?!¿¡\n]*\?/)
    if (question && question[0].trim()) return question[0].trim()
    return captionTitle(p)
  }
  return p => ({
    code: sceneCode(p), page: 'Pág', title: titleHook(p), caption: getCaption(p),
    datetime: formatDatetimeIso(p), type: 'reel', ai: 1,
  })
})()

const FIXTURES = [
  { id: 'aaaaaaaaaaaaaa1', caption: 'Hola. ¿Me extrañaste hoy? Escríbeme.', production_date: '2026-10-14 00:00:00.000Z', post_slot: '19:30#1' },
  { id: 'aaaaaaaaaaaaaa2', caption: '', final_prompt: 'x\n\n**📱 LEGENDA PARA O REELS:**\n¿Crees en segundas oportunidades?\n---\nlixo depois', production_date: '2026-10-14', post_slot: '08:00#2' },
  { id: 'aaaaaaaaaaaaaa3', final_prompt: 'x\n**legenda_instagram:** Legado sem pergunta aqui mesmo', production_date: '2026-10-15', post_slot: '' },
  { id: 'aaaaaaaaaaaaaa4', final_prompt: 'sem legenda nenhuma', production_date: '2026-10-15', post_slot: '14:00#1' },
  { id: 'aaaaaaaaaaaaaa5', caption: 'Dime la verdad, tú también lo sientes?', production_date: '2026-10-16', post_slot: '16:30#3' },
  { id: 'aaaaaaaaaaaaaa6', caption: 'Uma frase sem pergunta nenhuma aqui', production_date: '', post_slot: '20:00#1' },
]

for (const p of FIXTURES) {
  test(`buildManifestItem == oráculo (${p.id})`, () => {
    assert.deepEqual(buildManifestItem(p, 'Pág'), oracle(p))
  })
}

test('sceneCode / formatDatetimeIso / getCaption básicos', () => {
  assert.equal(sceneCode({ id: 'abc' }), 'c_abc')
  assert.equal(formatDatetimeIso({ production_date: '2026-10-14 00:00:00.000Z', post_slot: '19:30#1' }), '2026-10-14T19:30')
  assert.equal(formatDatetimeIso({ production_date: '2026-10-14', post_slot: '' }), '2026-10-14')
  assert.equal(getCaption({ caption: '', final_prompt: '' }), '')
})

test('slotMinutes: HH:MM#seq e vazio', () => {
  assert.equal(slotMinutes({ post_slot: '19:30#1' }), 19 * 60 + 30)
  assert.equal(slotMinutes({ post_slot: '' }), Number.MAX_SAFE_INTEGER)
})

test('titleHook prefere ¿…?', () => {
  assert.equal(titleHook({ caption: 'Algo. ¿Tú qué piensas? Y más?' }), '¿Tú qué piensas?')
})

const FINAL = [
  '**persona:** Tall man, silver hair',
  '**cenario:** A sunny café',
  '**wardrobe:** Navy linen shirt',
  '**fala:**\n"Buenos días, mi amor…"',
  '---\n\n**technical_specifications:**\nSelfie-style',
  '---\n\n**negative_rules:** No other people',
].join('\n\n')

test('buildPromptItem: manifesto + blocos + status + refs', () => {
  const p = {
    id: 'bbbbbbbbbbbbbb1', caption: '¿Hola?', production_date: '2026-10-14 00:00:00.000Z',
    post_slot: '19:30#1', status: 'video_ready', final_prompt: FINAL,
    page_id: 'pg', persona_id: 'pe', scenario_id: 'sc', outfit_id: 'ou', speech_id: 'sp', technical_id: 'te',
  }
  const persona = { flow_character_handle: 'carlos', appearance: 'Tall man' }
  const item = buildPromptItem(p, { pageName: 'El Caballero', persona })
  const blocks = parsePromptBlocks(FINAL)
  assert.deepEqual(item, {
    ...buildManifestItem(p, 'El Caballero'),
    status: 'video_ready',
    production_date: '2026-10-14',
    post_slot: '19:30#1',
    persona: buildPersonaField(persona),
    cenario: blocks.cenario, wardrobe: blocks.wardrobe, speech: blocks.speech,
    technical: blocks.technical, negative: blocks.negative,
    refs: { page_id: 'pg', persona_id: 'pe', scenario_id: 'sc', outfit_id: 'ou', speech_id: 'sp', technical_id: 'te' },
  })
})

test('buildPromptItem sem persona usa o bloco persona do final_prompt; refs vazias viram ""', () => {
  const item = buildPromptItem({ id: 'x', final_prompt: FINAL }, { pageName: 'P', persona: null })
  assert.equal(item.persona, 'Tall man, silver hair')
  assert.deepEqual(item.refs, { page_id: '', persona_id: '', scenario_id: '', outfit_id: '', speech_id: '', technical_id: '' })
  assert.equal(item.status, '')
})

console.log(`\nResult: ${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node src/shared/__tests__/manifest.test.js`
Expected: `ERR_MODULE_NOT_FOUND` para `../manifest.js`.

- [ ] **Step 3: Implementar `src/shared/manifest.js`**

```js
// Manifesto de legenda (autopost) e item de prompt da API v1 — FONTE ÚNICA (plano 011).
// O botão "JSON-legenda" da Fila de Produção e GET /api/v1/prompts usam estas funções;
// divergir aqui é o yesbot receber duas verdades. Oráculo em __tests__/manifest.test.js.
import { pbDateOnly } from './dates.js'
import { parsePromptBlocks, buildPersonaField } from './blocks.js'

// Código único da cena — o "join" do pipeline (manifest ↔ MP4 ↔ registro interno).
// Reutiliza o id interno estável do PocketBase (`[a-z0-9]{15}`, global e imutável) com
// prefixo `c_`, ficando URL/arquivo-safe (`[a-z0-9_]`). Estável por cena, NÃO sequencial
// por lote — dois lotes nunca colidem. Não precisa persistir campo novo: o id já existe.
export function sceneCode(p) {
  return `c_${p.id}`
}

// Horário do slot em minutos do dia, a partir de post_slot ("HH:MM#seq").
export function slotMinutes(p) {
  const [h, m] = (p.post_slot || '').split('#')[0].split(':').map(Number)
  return Number.isFinite(h) ? h * 60 + (m || 0) : Number.MAX_SAFE_INTEGER
}

export function extractCaption(prompt) {
  if (!prompt) return null
  const mainMarker = '**📱 LEGENDA PARA O REELS:**'
  const legacyMarker = '**legenda_instagram:**'

  let idx = prompt.indexOf(mainMarker)
  if (idx !== -1) {
    let caption = prompt.substring(idx + mainMarker.length).trim()
    const sepIdx = caption.indexOf('\n---\n')
    if (sepIdx !== -1) caption = caption.substring(0, sepIdx).trim()
    return caption
  }

  idx = prompt.indexOf(legacyMarker)
  if (idx !== -1) {
    return prompt.substring(idx + legacyMarker.length).trim()
  }

  return null
}

// VAR-06/F1: read persisted caption first, fall back to legacy parse.
export function getCaption(p) {
  return p.caption || extractCaption(p.final_prompt) || ''
}

// ISO wall-clock "YYYY-MM-DDTHH:MM" a partir de production_date + post_slot ("HH:MM#seq").
// Sem timezone/offset — o fuso é resolvido no yesbot pelo `timezone` da página (yb_pages).
export function formatDatetimeIso(p) {
  const date = pbDateOnly(p.production_date) // já vem "YYYY-MM-DD"
  const time = (p.post_slot || '').split('#')[0]
  return time ? `${date}T${time}` : date
}

// Título curto: primeiras 4 palavras da legenda extraída (fallback do gancho).
export function captionTitle(p) {
  const caption = getCaption(p) || ''
  return caption.split(/\s+/).filter(Boolean).slice(0, 4).join(' ')
}

// Gancho/pergunta que puxa reação → vira o `title` do Reel (campo separado da legenda).
// Reaproveita a pergunta que já mora na legenda: prefere o span invertido "¿…?" (espanhol),
// depois qualquer frase terminada em "?". Sem pergunta clara, cai nas 4 primeiras palavras.
export function titleHook(p) {
  const caption = getCaption(p) || ''
  const inverted = caption.match(/¿[^?]*\?/)
  if (inverted) return inverted[0].trim()
  const question = caption.match(/[^.?!¿¡\n]*\?/)
  if (question && question[0].trim()) return question[0].trim()
  return captionTitle(p)
}

// Uma linha do manifesto de autopost (JSON-legenda): code/page/title/caption/datetime.
export function buildManifestItem(p, pageName) {
  return {
    code: sceneCode(p),
    page: pageName,
    title: titleHook(p),
    caption: getCaption(p),
    datetime: formatDatetimeIso(p),
    type: 'reel',
    ai: 1,
  }
}

// Item de GET /api/v1/prompts: manifesto + blocos do JSON-vídeos + status + refs.
// `persona` segue o exportVideosJson: @handle+descrição quando há registro, senão o bloco.
export function buildPromptItem(p, { pageName, persona }) {
  const blocks = parsePromptBlocks(p.final_prompt)
  return {
    ...buildManifestItem(p, pageName),
    status: p.status || '',
    production_date: pbDateOnly(p.production_date),
    post_slot: p.post_slot || '',
    persona: persona ? buildPersonaField(persona) : blocks.persona,
    cenario: blocks.cenario,
    wardrobe: blocks.wardrobe,
    speech: blocks.speech,
    technical: blocks.technical,
    negative: blocks.negative,
    refs: {
      page_id: p.page_id || '',
      persona_id: p.persona_id || '',
      scenario_id: p.scenario_id || '',
      outfit_id: p.outfit_id || '',
      speech_id: p.speech_id || '',
      technical_id: p.technical_id || '',
    },
  }
}
```

- [ ] **Step 4: Rodar o teste**

Run: `node src/shared/__tests__/manifest.test.js && node src/shared/__tests__/purity.test.js`
Expected: `0 failed` nos dois.

- [ ] **Step 5: `ProductionQueue.jsx` passa a importar**

1. Apague as definições de módulo `sceneCode` (com o comentário de 4 linhas acima) e `slotMinutes` (com o comentário de 2 linhas).
2. Dentro do componente, apague `extractCaption`, `getCaption`, `formatDatetimeIso`, `captionTitle` e `titleHook` (com seus comentários).
3. Junto aos imports (perto da linha 43), acrescente:

```js
import {
  sceneCode, slotMinutes, getCaption, formatDatetimeIso, titleHook, buildManifestItem,
} from '../shared/manifest.js'
```

4. Em `exportJson`, troque o objeto literal do `list.map` por `buildManifestItem`:

```js
  // JSON-legenda: manifest de autopost (uma linha por reel — code/page/title/caption/datetime).
  // Fonte única com a API v1: src/shared/manifest.js (plano 011).
  function exportJson() {
    return runExport(list => {
      const data = list.map(p => buildManifestItem(p, getPageName(p.page_id)))
      exportAsJson(JSON.stringify(data, null, 2), exportFilename('json', 'legenda'))
    })
  }
```

5. Rode `grep -n "formatDatetimeIso\|captionTitle\|extractCaption" src/pages/ProductionQueue.jsx`. Remova do import os nomes que não aparecerem mais fora da linha do import. `captionTitle` e `extractCaption` não devem estar nele.

- [ ] **Step 6: Build e smoke visual**

Run: `npm run build`
Expected: sem erro (um import faltando quebra aqui, porque o Vite resolve tudo).

Run também: `grep -n "function sceneCode\|function titleHook\|function getCaption" src/pages/ProductionQueue.jsx`
Expected: nenhuma linha.

- [ ] **Step 7: Commit**

```bash
git add src/shared/manifest.js src/shared/__tests__/manifest.test.js src/pages/ProductionQueue.jsx
git commit -m "refactor(shared): manifesto de legenda sai do ProductionQueue para src/shared/manifest.js

Fonte única para o JSON-legenda do app e para a API v1 (plano 011). O teste
compara com um oráculo congelado das funções antigas.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_013CUrHF3aQYNQyshx4j313V"
```

---

### Task 3: `src/shared/pool.js` — pool elegível com fonte única (motor intacto)

**Files:**
- Create: `src/lib/__tests__/helpers/bundleEngine.mjs`, `src/lib/__tests__/promptEngine.poolGolden.test.js`, `src/lib/__tests__/fixtures/engine-pool-golden.json` (gerado)
- Create: `src/shared/pool.js`, `src/shared/__tests__/pool.test.js`
- Modify: `src/lib/promptEngine.js` (definições `isCompanionSpeech` ~236-238 e `speechRole` ~250-252; bloco de pools ~838-878 dentro de `generateSlotPrompt`)

**Interfaces:**
- Produces (todos em `src/shared/pool.js`):
  - `isCompanionSpeech(speech) → boolean`
  - `speechRole(speech) → string`
  - `eligiblePool({page, persona, scenarios, speeches, outfits, technicalSpecs}) → {poolScenarios, scenariosMatch, matchSpeeches, fallbackSpeeches, companionSpeeches, poolOutfits, outfitsMatch, activeTechSpecs}`, onde `scenariosMatch` e `outfitsMatch` valem `'archetype'|'generic'`
  - `describePool(pool, persona) → {scenarios, outfits, speeches, companion_speeches, technical_specs}`: registros crus, os três primeiros com o campo `match`
- `promptEngine.js` continua exportando `isCompanionSpeech`, `speechRole` e `isDaughterSpeech`.

- [ ] **Step 1: Escrever o harness golden (antes de tocar no motor)**

`src/lib/__tests__/helpers/bundleEngine.mjs`:

```js
// Bundla o promptEngine.js REAL para Node: ele não importa em Node puro porque
// pb.js lê import.meta.env (Vite). O stub vira `{}` e o PB SDK nunca é chamado
// pelos caminhos puros testados aqui.
import { build } from 'esbuild'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export async function loadEngine(root) {
  const out = await build({
    entryPoints: [path.join(root, 'src/lib/promptEngine.js')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
    define: { 'import.meta.env': '{}' },
    logLevel: 'silent',
  })
  const dir = mkdtempSync(path.join(tmpdir(), 'pf-engine-'))
  const file = path.join(dir, 'engine.mjs')
  writeFileSync(file, out.outputFiles[0].text)
  return import(pathToFileURL(file).href)
}
```

`src/lib/__tests__/promptEngine.poolGolden.test.js`:

```js
/**
 * promptEngine.poolGolden.test.js — a extração do pool (plano 011) não muda o motor.
 *
 * Rode: node src/lib/__tests__/promptEngine.poolGolden.test.js
 * Regerar o golden (SÓ com o motor de antes da extração): ... --write
 *
 * Roda generateSlotPrompt REAL (bundlado por esbuild) com Math.random semeado
 * sobre fixtures fixas e compara cenário/fala/roupa/spec/prompt com o golden.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { loadEngine } from './helpers/bundleEngine.mjs'

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..')
const GOLDEN = path.join(root, 'src/lib/__tests__/fixtures/engine-pool-golden.json')
const { generateSlotPrompt } = await loadEngine(root)

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const persona = (id, archetype) => ({
  id, persona_code: id.toUpperCase(), persona_name: `Persona ${id}`, archetype,
  appearance: 'Tall man', hair: 'silver hair', beard: 'short beard', eyes: 'brown eyes',
  body: 'fit', skin_texture: 'natural skin', voice_style: 'warm', personality_rules: 'gentle',
  negative_rules: 'no logos', flow_character_handle: id, status: 'active',
})
const scen = (id, archetype, status = 'active', extra = {}) => ({
  id, scenario_code: id, scenario_name: `Cena ${id}`, scenario_description: `Description ${id}`,
  environment_type: 'outdoor', time_of_day: 'morning', visual_mood: 'warm', archetype, status,
  scenario_type: 'solo', speaker: 'main', companion_role: '', ...extra,
})
const speech = (id, archetype, language = 'Spanish', extra = {}) => ({
  id, speech_code: id, speech_text: `Texto ${id}`, language, emotion_category: 'romance',
  intensity_level: 2, engagement_goal: 'comment', cta_type: 'question', archetype,
  status: 'active', use_count: 0, last_used_at: '', speech_role: '', ...extra,
})
const outfit = (id, archetype, status = 'active') => ({
  id, outfit_code: id, outfit_description: `Outfit ${id}`, color_palette: 'navy', style: 'casual',
  archetype, status, dress_code: 'casual',
})

const SCENARIOS = [
  scen('s_r1', 'ranch'), scen('s_r2', 'ranch'), scen('s_r3', 'ranch', 'inactive'),
  scen('s_g1', ''), scen('s_g2', ''), scen('s_m1', 'medico'),
]
const SPEECHES = [
  speech('f_r1', 'ranch'), speech('f_r2', 'ranch', 'Spanish', { intensity_level: 3 }),
  speech('f_g1', ''), speech('f_g2', '', 'Spanish', { intensity_level: 3 }),
  speech('f_en', 'ranch', 'English'), speech('f_off', 'ranch', 'Spanish', { status: 'inactive' }),
  speech('f_d1', 'ranch', 'Spanish', { speech_role: 'daughter' }),
]
const OUTFITS = [outfit('o_r1', 'ranch'), outfit('o_r2', 'ranch'), outfit('o_g1', ''), outfit('o_off', 'ranch', 'inactive')]
const SPECS = [
  { id: 't_self', name: 'Selfie', technical_text: 'Selfie-style', status: 'active', camera_type: 'selfie' },
  { id: 't_std', name: 'Standard', technical_text: 'Standard cam', status: 'active', camera_type: 'standard' },
  { id: 't_off', name: 'Off', technical_text: 'off', status: 'inactive', camera_type: 'selfie' },
]
const PAGE_ES = { id: 'pg_es', page_name: 'Página ES', language: 'Spanish' }
const PAGE_EN = { id: 'pg_en', page_name: 'Página EN', language: 'English' }

const CASES = [
  { name: 'arquétipo com match, página ES', persona: persona('ranch1', 'ranch'), page: PAGE_ES },
  { name: 'arquétipo sem cenário próprio → genéricos', persona: persona('doc1', 'piloto'), page: PAGE_ES },
  { name: 'sem página (persona-only)', persona: persona('ranch2', 'ranch'), page: null },
  { name: 'página EN', persona: persona('ranch3', 'ranch'), page: PAGE_EN },
  { name: 'persona sem arquétipo', persona: persona('none1', ''), page: PAGE_ES },
]

const results = []
for (const c of CASES) {
  for (let seed = 1; seed <= 20; seed++) {
    const orig = Math.random
    Math.random = mulberry32(seed)
    try {
      const r = await generateSlotPrompt({
        persona: c.persona, page: c.page, scenarios: SCENARIOS, speeches: SPEECHES,
        outfits: OUTFITS, technicalSpecs: SPECS, intensities: [2, 3],
        emotionCategories: ['romance'], usedSpeechIds: new Set(), usedScenarioCount: {},
      })
      results.push({
        case: c.name, seed,
        out: r ? { scenario: r.scenario?.id, speech: r.speech?.id, outfit: r.outfit?.id, techSpec: r.techSpec?.id, prompt: r.prompt } : null,
      })
    } finally {
      Math.random = orig
    }
  }
}

if (process.argv.includes('--write')) {
  mkdirSync(path.dirname(GOLDEN), { recursive: true })
  writeFileSync(GOLDEN, JSON.stringify(results, null, 2) + '\n')
  const nonNull = results.filter(r => r.out).length
  console.log(`golden escrito: ${results.length} execuções, ${nonNull} com prompt`)
  process.exit(0)
}

const golden = JSON.parse(readFileSync(GOLDEN, 'utf8'))
let fail = 0
results.forEach((r, i) => {
  if (JSON.stringify(r) !== JSON.stringify(golden[i])) {
    fail++
    console.error(`FAIL: ${r.case} seed=${r.seed}\n  esperado ${JSON.stringify(golden[i]?.out)?.slice(0, 200)}\n  obtido   ${JSON.stringify(r.out)?.slice(0, 200)}`)
  }
})
if (results.length !== golden.length) { fail++; console.error(`FAIL: ${results.length} execuções vs ${golden.length} no golden`) }
console.log(`\nResult: ${results.length - fail} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
```

- [ ] **Step 2: Gerar o golden com o motor ATUAL e provar que é determinístico**

Run:
```bash
node src/lib/__tests__/promptEngine.poolGolden.test.js --write
node src/lib/__tests__/promptEngine.poolGolden.test.js
```
Expected:
- o `--write` imprime `golden escrito: 100 execuções, N com prompt`, com **N ≥ 40**;
- a segunda execução dá `0 failed`.

Se N < 40, as fixtures não exercitam o motor: veja qual camada devolve `null` e enriqueça as fixtures. Mexa só nas fixtures, nunca no motor.

Se a segunda execução falhar, há não-determinismo além do `Math.random` (data no prompt, por exemplo). Nesse caso tire `prompt` do objeto `out` nos dois lugares, regere e reconfirme. Registre isso no commit.

- [ ] **Step 3: Commit do golden (antes da extração)**

```bash
git add src/lib/__tests__/helpers/bundleEngine.mjs src/lib/__tests__/promptEngine.poolGolden.test.js src/lib/__tests__/fixtures/engine-pool-golden.json
git commit -m "test(engine): golden do generateSlotPrompt real (bundle esbuild, random semeado)

Trava o comportamento do motor antes da extração do pool para src/shared (plano 011).

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_013CUrHF3aQYNQyshx4j313V"
```

- [ ] **Step 4: Escrever o teste do pool (falha: módulo inexistente)**

`src/shared/__tests__/pool.test.js`:

```js
/**
 * pool.test.js — eligiblePool/describePool (plano 011).
 * Node-puro — rode: node src/shared/__tests__/pool.test.js
 */
import assert from 'node:assert/strict'
import { eligiblePool, describePool, isCompanionSpeech, speechRole } from '../pool.js'

let pass = 0, fail = 0
function test(label, fn) {
  try { fn(); console.log('PASS:', label); pass++ }
  catch (e) { console.error('FAIL:', label, '\n  ', e.message); fail++ }
}
const ids = list => list.map(x => x.id)

const scenarios = [
  { id: 's1', archetype: 'ranch', status: 'active' },
  { id: 's2', archetype: 'ranch', status: 'inactive' },
  { id: 's3', archetype: '', status: 'active' },
  { id: 's4', archetype: 'medico', status: 'active' },
]
const outfits = [
  { id: 'o1', archetype: 'ranch', status: 'active' },
  { id: 'o2', archetype: '', status: 'active' },
]
const speeches = [
  { id: 'sp1', archetype: 'ranch', language: 'Spanish', status: 'active' },
  { id: 'sp2', archetype: '', language: 'Spanish', status: 'active' },
  { id: 'sp3', archetype: 'ranch', language: 'English', status: 'active' },
  { id: 'sp4', archetype: 'ranch', language: 'Spanish', status: 'active', speech_role: 'daughter' },
  { id: 'sp5', archetype: '', language: 'Spanish', status: 'inactive' },
  { id: 'sp6', archetype: '', language: 'English', status: 'active', speech_role: 'mother' },
]
const technicalSpecs = [
  { id: 't1', status: 'active' }, { id: 't2', status: 'inactive' }, { id: 't3', status: '' },
]
const ranch = { archetype: 'ranch' }
const ES = { language: 'Spanish' }

test('cenários: arquétipo com match, inativos fora', () => {
  const p = eligiblePool({ page: ES, persona: ranch, scenarios, speeches, outfits, technicalSpecs })
  assert.deepEqual(ids(p.poolScenarios), ['s1'])
  assert.equal(p.scenariosMatch, 'archetype')
})

test('roupas: sem match → genéricos', () => {
  const p = eligiblePool({ page: ES, persona: { archetype: 'medico' }, scenarios, speeches, outfits, technicalSpecs })
  assert.deepEqual(ids(p.poolOutfits), ['o2'])
  assert.equal(p.outfitsMatch, 'generic')
  assert.deepEqual(ids(p.poolScenarios), ['s4'])
})

test('falas com página: idioma, ativas, sem acompanhante; acompanhante separada', () => {
  const p = eligiblePool({ page: ES, persona: ranch, scenarios, speeches, outfits, technicalSpecs })
  assert.deepEqual(ids(p.matchSpeeches), ['sp1'])
  assert.deepEqual(ids(p.fallbackSpeeches), ['sp2'])
  assert.deepEqual(ids(p.companionSpeeches), ['sp4'])
})

test('falas sem página: sem filtro de idioma', () => {
  const p = eligiblePool({ page: null, persona: ranch, scenarios, speeches, outfits, technicalSpecs })
  assert.deepEqual(ids(p.matchSpeeches), ['sp1', 'sp3'])
  assert.deepEqual(ids(p.companionSpeeches), ['sp4', 'sp6'])
})

test('technical specs: só status active (igual ao motor)', () => {
  const p = eligiblePool({ page: ES, persona: ranch, scenarios, speeches, outfits, technicalSpecs })
  assert.deepEqual(ids(p.activeTechSpecs), ['t1'])
})

test('persona sem arquétipo: match vira "generic"', () => {
  const p = eligiblePool({ page: ES, persona: { archetype: '' }, scenarios, speeches, outfits, technicalSpecs })
  assert.equal(p.scenariosMatch, 'generic')
  assert.deepEqual(ids(p.poolScenarios), ['s3'])
})

test('describePool: tags de match, acompanhantes e specs', () => {
  const persona = ranch
  const d = describePool(eligiblePool({ page: ES, persona, scenarios, speeches, outfits, technicalSpecs }), persona)
  assert.deepEqual(Object.keys(d), ['scenarios', 'outfits', 'speeches', 'companion_speeches', 'technical_specs'])
  assert.deepEqual(d.scenarios.map(s => [s.id, s.match]), [['s1', 'archetype']])
  assert.deepEqual(d.speeches.map(s => [s.id, s.match]), [['sp1', 'archetype'], ['sp2', 'generic']])
  assert.deepEqual(ids(d.companion_speeches), ['sp4'])
  assert.deepEqual(ids(d.technical_specs), ['t1'])
})

test('describePool: persona sem arquétipo não duplica falas', () => {
  const persona = { archetype: '' }
  const d = describePool(eligiblePool({ page: ES, persona, scenarios, speeches, outfits, technicalSpecs }), persona)
  assert.deepEqual(d.speeches.map(s => [s.id, s.match]), [['sp2', 'generic']])
})

test('isCompanionSpeech / speechRole', () => {
  assert.equal(isCompanionSpeech({ speech_role: 'mother' }), true)
  assert.equal(isCompanionSpeech({ speech_role: '' }), false)
  assert.equal(speechRole({ speech_role: ' daughter ' }), 'daughter')
  assert.equal(speechRole(null), '')
})

console.log(`\nResult: ${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
```

Run: `node src/shared/__tests__/pool.test.js` → Expected: `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 5: Implementar `src/shared/pool.js`**

Mova para cá **os docblocks** de `isCompanionSpeech` e de `speechRole` que estão no `promptEngine.js` (o aviso PF-3C precisa vir junto).

```js
// Pool elegível por página/persona — FONTE ÚNICA da regra de arquétipo (plano 011).
// generateSlotPrompt (promptEngine.js) e GET /api/v1/pages/:ref usam eligiblePool;
// mudar a regra aqui muda o motor E a API. Golden em src/lib/__tests__/promptEngine.poolGolden.test.js.

/* (docblock PF-3C movido do promptEngine.js — cole aqui sem editar) */
export function isCompanionSpeech(speech) {
  return !!speech?.speech_role
}

/** Papel declarado numa fala de acompanhante ('' quando é fala do protagonista). */
export function speechRole(speech) {
  return (speech?.speech_role || '').trim()
}

/**
 * eligiblePool — o que o motor PODE usar para (página, persona). Limite superior:
 * a geração ainda filtra por emoção/intensidade/formalidade do slot e deduplica.
 *
 * Regra (idêntica ao generateSlotPrompt pré-plano 011):
 *  - cenários e roupas: ativos do arquétipo da persona; se nenhum, os genéricos (sem arquétipo);
 *  - falas: ativas, sem acompanhante, no idioma da página (sem página: qualquer idioma);
 *    match = do arquétipo, fallback = genéricas (o motor usa fallback como top-up);
 *  - acompanhante: ativas, com speech_role, no idioma da página;
 *  - technical specs: status === 'active' (a escolha real é por tipo de cena, pickCompatibleTechSpec).
 */
export function eligiblePool({ page, persona, scenarios = [], speeches = [], outfits = [], technicalSpecs = [] }) {
  const arch = persona.archetype

  const matchScenarios = scenarios.filter(s => s.archetype === arch && s.status === 'active')
  const fallbackScenarios = scenarios.filter(s => !s.archetype && s.status === 'active')
  const poolScenarios = matchScenarios.length > 0 ? matchScenarios : fallbackScenarios
  const scenariosMatch = matchScenarios.length > 0 && arch ? 'archetype' : 'generic'

  let matchSpeeches, fallbackSpeeches
  if (page) {
    matchSpeeches = speeches.filter(s => s.language === page.language && s.archetype === arch && s.status === 'active' && !isCompanionSpeech(s))
    fallbackSpeeches = speeches.filter(s => s.language === page.language && !s.archetype && s.status === 'active' && !isCompanionSpeech(s))
  } else {
    matchSpeeches = speeches.filter(s => s.archetype === arch && s.status === 'active' && !isCompanionSpeech(s))
    fallbackSpeeches = speeches.filter(s => !s.archetype && s.status === 'active' && !isCompanionSpeech(s))
  }

  const companionSpeeches = speeches.filter(s =>
    isCompanionSpeech(s) && s.status === 'active' && (!page || s.language === page.language)
  )

  const matchOutfits = outfits.filter(o => o.archetype === arch && o.status === 'active')
  const fallbackOutfits = outfits.filter(o => !o.archetype && o.status === 'active')
  const poolOutfits = matchOutfits.length > 0 ? matchOutfits : fallbackOutfits
  const outfitsMatch = matchOutfits.length > 0 && arch ? 'archetype' : 'generic'

  const activeTechSpecs = (technicalSpecs || []).filter(t => t.status === 'active')

  return {
    poolScenarios, scenariosMatch, matchSpeeches, fallbackSpeeches,
    companionSpeeches, poolOutfits, outfitsMatch, activeTechSpecs,
  }
}

/**
 * describePool — forma do bloco `pool` da API (registros crus + campo `match`).
 * Persona sem arquétipo: match e fallback de falas são o mesmo conjunto → dedup por id.
 */
export function describePool(pool, persona) {
  const speechTag = persona.archetype ? 'archetype' : 'generic'
  const seen = new Set()
  const speeches = []
  for (const [list, tag] of [[pool.matchSpeeches, speechTag], [pool.fallbackSpeeches, 'generic']]) {
    for (const s of list) {
      if (seen.has(s.id)) continue
      seen.add(s.id)
      speeches.push({ ...s, match: tag })
    }
  }
  return {
    scenarios: pool.poolScenarios.map(s => ({ ...s, match: pool.scenariosMatch })),
    outfits: pool.poolOutfits.map(o => ({ ...o, match: pool.outfitsMatch })),
    speeches,
    companion_speeches: pool.companionSpeeches,
    technical_specs: pool.activeTechSpecs,
  }
}
```

> Nota: com `arch === ''`, um registro com `archetype: ''` cai em `matchSpeeches` **e** em `fallbackSpeeches`. É o comportamento do motor hoje, e o golden prova que ele não muda. O `describePool` deduplica só na saída da API.

Run: `node src/shared/__tests__/pool.test.js && node src/shared/__tests__/purity.test.js` → Expected: `0 failed`.

- [ ] **Step 6: O motor passa a usar `eligiblePool`**

Em `src/lib/promptEngine.js`:

1. Apague as definições de `isCompanionSpeech` e `speechRole`, com seus docblocks (já movidos). Mantenha `export const isDaughterSpeech = isCompanionSpeech` e o docblock dele.
2. Junto aos imports do topo, acrescente:

```js
// isCompanionSpeech/speechRole/eligiblePool moram em src/shared/pool.js (plano 011):
// o motor e a API v1 usam a MESMA regra de pool. Reexport mantém os imports externos.
import { isCompanionSpeech, speechRole, eligiblePool } from '../shared/pool.js'
export { isCompanionSpeech, speechRole }
```

3. Dentro de `generateSlotPrompt`, substitua as linhas desde `// 1. Filtro archetype+fallback` até `const poolOutfits = ...` (≈839-878). Preserve os comentários PF-3/PF-3C sobre acompanhante e top-up, que explicam o uso adiante:

```js
  // 1. Filtro archetype+fallback (Phase 10 / D-02) — preservado em todos os pools.
  // A regra mora em src/shared/pool.js (plano 011); ver lá o porquê de cada camada.
  // (comentários PF-3/PF-3C sobre acompanhante e top-up: mantenha aqui, sem editar)
  const {
    poolScenarios, matchSpeeches, fallbackSpeeches, companionSpeeches, poolOutfits,
  } = eligiblePool({ page, persona, scenarios, speeches, outfits })
  const companionPool = (role) => companionSpeeches.filter(s => speechRole(s) === role)
  // poolSpeeches é a UNIÃO (específicas + genéricas; pools disjuntos, concat = união sem dups).
  // Usada SÓ pelo null-check, pela camada 0 IA e pela camada de repetidas. A ladder de seleção
  // roda via pickLadder(matchSpeeches) primeiro e só cai em pickLadder(fallbackSpeeches) quando
  // as específicas esgotam por dedup (específica-primeiro, genérica-top-up).
  const poolSpeeches = [...matchSpeeches, ...fallbackSpeeches]
```

4. Confira:

```bash
grep -n "matchScenarios\|fallbackScenarios\|matchOutfits\|fallbackOutfits" src/lib/promptEngine.js
grep -n "^export function isCompanionSpeech\|^export function speechRole" src/lib/promptEngine.js
```
Expected: nenhuma linha nos dois.

- [ ] **Step 7: Golden + todos os testes do motor + build**

Run:
```bash
node src/lib/__tests__/promptEngine.poolGolden.test.js && \
for f in src/lib/__tests__/*.test.js src/shared/__tests__/*.test.js; do node "$f" > /dev/null || echo "FALHOU: $f"; done; \
npm run build
```
Expected:
- golden `0 failed`;
- nenhuma linha `FALHOU:`;
- build ok.

Se um teste que já existia falhar, compare com `git stash; node <teste>; git stash pop`. Se ele falhava antes da extração, registre isso no commit, sem consertar. Se a falha é nova, a extração mudou o motor: volte e corrija a extração.

- [ ] **Step 8: Commit**

```bash
git add src/shared/pool.js src/shared/__tests__/pool.test.js src/lib/promptEngine.js
git commit -m "refactor(shared): regra de pool por arquétipo sai do generateSlotPrompt para src/shared/pool.js

Fonte única para o motor e para o bundle da API v1 (plano 011). Golden do motor
real (esbuild + random semeado) igual antes e depois.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_013CUrHF3aQYNQyshx4j313V"
```

---

### Task 4: Chaves de API (`api/v1/keys.js` + `scripts/api-key.mjs`)

**Files:**
- Create: `api/v1/keys.js`, `scripts/api-key.mjs`, `api/__tests__/helpers.js`, `api/__tests__/keys.test.js`

**Interfaces:**
- Produces (`api/v1/keys.js`):
  - `hashKey(key) → hex sha256`
  - `parseApiKeys(envString) → [{name, hash: Buffer}]`, lança `Error` se a entrada for inválida (a mensagem não ecoa o hash inteiro)
  - `findConsumer(keys, presented) → name|null`
  - `sendError(res, status, code, message)`
  - `requireApiKey(keys) → middleware Express` (preenche `req.apiConsumer`)
- Produces (`api/__tests__/helpers.js`): `test(label, fn)`, `done()`, `withServer(router, fn(base))`, `TEST_KEY`, `testKeys()`, `fakePb(data)`.

- [ ] **Step 1: Escrever o helper de testes da API**

`api/__tests__/helpers.js`:

```js
// Helpers dos testes da API v1 (plano 011). Node puro: node api/__tests__/<x>.test.js
import express from 'express'
import { hashKey, parseApiKeys } from '../v1/keys.js'

let pass = 0, fail = 0
export async function test(label, fn) {
  try { await fn(); console.log('PASS:', label); pass++ }
  catch (e) { console.error('FAIL:', label, '\n  ', e.stack?.split('\n').slice(0, 3).join('\n   ')); fail++ }
}
export function done() {
  console.log(`\nResult: ${pass} passed, ${fail} failed`)
  if (fail > 0) process.exit(1)
}

export const TEST_KEY = 'pfk_test_key_do_plano_011'
export const testKeys = () => parseApiKeys(`tester:${hashKey(TEST_KEY)}`)
export const AUTH = { Authorization: `Bearer ${TEST_KEY}` }

// Sobe um app Express efêmero com o router em /api/v1 e devolve a base URL.
export async function withServer(router, fn) {
  const app = express()
  app.use('/api/v1', router)
  const srv = app.listen(0)
  await new Promise(r => srv.once('listening', r))
  try {
    await fn(`http://127.0.0.1:${srv.address().port}/api/v1`)
  } finally {
    await new Promise(r => srv.close(r))
  }
}

// PB falso: ignora `filter` (registra a chamada para o teste conferir) e devolve
// os registros fixos da coleção. A API decide em JS o que importa — o filtro do PB
// é só pré-redução, então ignorá-lo aqui é o caso mais exigente.
export function fakePb(data, { failOn } = {}) {
  const calls = []
  const rows = c => (data[c] || []).map(r => ({ collectionId: 'x', collectionName: c, ...r }))
  return {
    calls,
    async list(c, o = {}) {
      calls.push({ op: 'list', c, o })
      if (failOn === c) throw Object.assign(new Error('boom'), { name: 'UpstreamError' })
      const items = rows(c)
      return { items, page: o.page || 1, perPage: o.perPage || 100, totalItems: items.length, totalPages: 1 }
    },
    async listAll(c, o = {}) {
      calls.push({ op: 'listAll', c, o })
      if (failOn === c) throw Object.assign(new Error('boom'), { name: 'UpstreamError' })
      return rows(c)
    },
    async getOne(c, id) {
      calls.push({ op: 'getOne', c, id })
      return rows(c).find(r => r.id === id) ?? null
    },
  }
}
```

- [ ] **Step 2: Escrever o teste das chaves**

`api/__tests__/keys.test.js`:

```js
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import express from 'express'
import { hashKey, parseApiKeys, findConsumer, requireApiKey } from '../v1/keys.js'
import { test, done, withServer, TEST_KEY, testKeys } from './helpers.js'

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..')

await test('parseApiKeys: vazio/undefined → []', () => {
  assert.deepEqual(parseApiKeys(''), [])
  assert.deepEqual(parseApiKeys(undefined), [])
})

await test('parseApiKeys: duas entradas válidas, espaços tolerados', () => {
  const k = parseApiKeys(` yesbot:${hashKey('a')} , agentes:${hashKey('b')} `)
  assert.deepEqual(k.map(x => x.name), ['yesbot', 'agentes'])
  assert.equal(k[0].hash.length, 32)
})

await test('parseApiKeys: hash inválido lança, sem ecoar o valor inteiro', () => {
  const bad = 'yesbot:' + 'z'.repeat(64)
  assert.throws(() => parseApiKeys(bad), e => /PF_API_KEYS/.test(e.message) && !e.message.includes('z'.repeat(64)))
})

await test('parseApiKeys: nome inválido ou sem ":" lança', () => {
  assert.throws(() => parseApiKeys(`ye sbot:${hashKey('a')}`))
  assert.throws(() => parseApiKeys(hashKey('a')))
})

await test('findConsumer: certa → nome; errada/vazia → null', () => {
  const keys = testKeys()
  assert.equal(findConsumer(keys, TEST_KEY), 'tester')
  assert.equal(findConsumer(keys, TEST_KEY + 'x'), null)
  assert.equal(findConsumer(keys, ''), null)
})

function echoRouter(keys) {
  const r = express.Router()
  r.use(requireApiKey(keys))
  r.get('/who', (req, res) => res.json({ consumer: req.apiConsumer }))
  return r
}

await test('middleware: sem chaves configuradas → 503 api_disabled', () => withServer(echoRouter([]), async base => {
  const r = await fetch(`${base}/who`, { headers: { Authorization: `Bearer ${TEST_KEY}` } })
  assert.equal(r.status, 503)
  assert.equal((await r.json()).error.code, 'api_disabled')
}))

await test('middleware: sem header / Basic / chave errada → 401', () => withServer(echoRouter(testKeys()), async base => {
  for (const h of [{}, { Authorization: 'Basic abc' }, { Authorization: 'Bearer pfk_errada' }]) {
    const r = await fetch(`${base}/who`, { headers: h })
    assert.equal(r.status, 401)
    assert.equal((await r.json()).error.code, 'unauthorized')
  }
}))

await test('middleware: chave certa → passa com apiConsumer', () => withServer(echoRouter(testKeys()), async base => {
  const r = await fetch(`${base}/who`, { headers: { Authorization: `Bearer ${TEST_KEY}` } })
  assert.equal(r.status, 200)
  assert.deepEqual(await r.json(), { consumer: 'tester' })
}))

await test('scripts/api-key.mjs --out grava a chave (600) e imprime só nome:hash', () => {
  const out = path.join(mkdtempSync(path.join(tmpdir(), 'pfk-')), 'key')
  const stdout = execFileSync('node', [path.join(root, 'scripts/api-key.mjs'), 'yesbot', '--out', out], { encoding: 'utf8' })
  const key = readFileSync(out, 'utf8').trim()
  assert.match(key, /^pfk_[A-Za-z0-9_-]{43}$/)
  assert.equal(statSync(out).mode & 0o777, 0o600)
  assert.equal(stdout.trim(), `yesbot:${hashKey(key)}`)
  assert.ok(!stdout.includes(key))
})

await test('scripts/api-key.mjs sem nome → sai com erro', () => {
  assert.throws(() => execFileSync('node', [path.join(root, 'scripts/api-key.mjs')], { stdio: 'pipe' }))
})

done()
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `node api/__tests__/keys.test.js`
Expected: `ERR_MODULE_NOT_FOUND` para `../v1/keys.js`.

- [ ] **Step 4: Implementar `api/v1/keys.js`**

```js
// Chaves de API da v1 (plano 011). A prod guarda só o sha256 em PF_API_KEYS:
//   PF_API_KEYS="yesbot:<sha256hex>,agentes:<sha256hex>"
// A chave pura (pfk_...) fica com o consumidor; gere com scripts/api-key.mjs.
import { createHash, timingSafeEqual } from 'node:crypto'

const NAME_RE = /^[a-z0-9_-]{1,32}$/i
const HEX_RE = /^[0-9a-f]{64}$/

export function hashKey(key) {
  return createHash('sha256').update(String(key), 'utf8').digest('hex')
}

export function parseApiKeys(env) {
  return String(env || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
    .map((entry, i) => {
      const sep = entry.indexOf(':')
      const name = sep > 0 ? entry.slice(0, sep).trim() : ''
      const hex = sep > 0 ? entry.slice(sep + 1).trim().toLowerCase() : ''
      if (!NAME_RE.test(name) || !HEX_RE.test(hex)) {
        // Nunca ecoar o valor: só posição e o nome (se houver).
        throw new Error(`PF_API_KEYS: entrada #${i + 1} (${name || 'sem nome'}) inválida — formato nome:sha256hex`)
      }
      return { name, hash: Buffer.from(hex, 'hex') }
    })
}

// Compara contra TODAS as chaves (sem saída antecipada) em tempo constante.
export function findConsumer(keys, presented) {
  if (!presented) return null
  const h = createHash('sha256').update(presented, 'utf8').digest()
  let found = null
  for (const k of keys) {
    if (timingSafeEqual(k.hash, h)) found = k.name
  }
  return found
}

export function sendError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } })
}

export function requireApiKey(keys) {
  return (req, res, next) => {
    if (!keys.length) {
      return sendError(res, 503, 'api_disabled', 'API v1 desligada: PF_API_KEYS ausente ou inválida no servidor')
    }
    const m = (req.get('authorization') || '').match(/^Bearer\s+(\S+)$/)
    const name = m ? findConsumer(keys, m[1]) : null
    if (!name) return sendError(res, 401, 'unauthorized', 'Chave de API ausente ou inválida (Authorization: Bearer pfk_...)')
    req.apiConsumer = name
    next()
  }
}
```

- [ ] **Step 5: Implementar `scripts/api-key.mjs`**

```js
#!/usr/bin/env node
// Gera uma chave da API v1 (plano 011).
//   node scripts/api-key.mjs <nome> --out ~/.secrets/pf-api-key-<nome>-<ambiente>
// Com --out: grava a chave pura no arquivo (modo 600) e imprime SÓ a linha nome:hash
// para colar em PF_API_KEYS. Sem --out: imprime as duas (evite — fica no terminal).
import { randomBytes } from 'node:crypto'
import { writeFileSync, chmodSync } from 'node:fs'
import { hashKey } from '../api/v1/keys.js'

const [name, flag, outPath] = process.argv.slice(2)
if (!name || !/^[a-z0-9_-]{1,32}$/i.test(name) || (flag && (flag !== '--out' || !outPath))) {
  console.error('uso: node scripts/api-key.mjs <nome> [--out <arquivo>]   (nome: yesbot, agentes, ...)')
  process.exit(1)
}

const key = 'pfk_' + randomBytes(32).toString('base64url')
const line = `${name}:${hashKey(key)}`

if (outPath) {
  writeFileSync(outPath, key + '\n', { mode: 0o600 })
  chmodSync(outPath, 0o600)
  console.log(line)
} else {
  console.log(`chave (guarde agora; não é mostrada de novo):\n${key}\n\nlinha para PF_API_KEYS:\n${line}`)
}
```

- [ ] **Step 6: Rodar**

Run: `node api/__tests__/keys.test.js`
Expected: `0 failed`.

- [ ] **Step 7: Commit**

```bash
git add api/v1/keys.js api/__tests__/helpers.js api/__tests__/keys.test.js scripts/api-key.mjs
git commit -m "feat(api): chaves da API v1 (hash sha256 em env, comparação em tempo constante)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_013CUrHF3aQYNQyshx4j313V"
```

---

### Task 5: Leitor do PocketBase (`api/v1/pbReader.js`)

**Files:**
- Create: `api/v1/pbReader.js`, `api/__tests__/pbReader.test.js`

**Interfaces:**
- Produces:
  - `class UpstreamError extends Error { status }`
  - `createPbReader({pbUrl, email, password, fetchImpl?, now?}) → { list(collection, {filter, sort, page, perPage, fields}) → {items, page, perPage, totalItems, totalPages}, listAll(collection, {filter, sort, fields}) → items[], getOne(collection, id) → record|null }`

- [ ] **Step 1: Escrever o teste**

`api/__tests__/pbReader.test.js`:

```js
import assert from 'node:assert/strict'
import { createPbReader, UpstreamError } from '../v1/pbReader.js'
import { test, done } from './helpers.js'

const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body })

function fakeFetch(handler) {
  const calls = []
  const fn = async (url, init = {}) => { calls.push({ url, init }); return handler(url, init, calls) }
  fn.calls = calls
  return fn
}
const AUTH_PATH = '/api/collections/users/auth-with-password'

await test('login uma vez e reusa o token', async () => {
  const f = fakeFetch(url => url.endsWith(AUTH_PATH)
    ? json(200, { token: 'T1' })
    : json(200, { items: [{ id: 'a' }], page: 1, perPage: 100, totalItems: 1, totalPages: 1 }))
  const pb = createPbReader({ pbUrl: 'http://pb', email: 'e', password: 'p', fetchImpl: f })
  await pb.list('pages')
  await pb.list('pages')
  assert.equal(f.calls.filter(c => c.url.endsWith(AUTH_PATH)).length, 1)
  assert.equal(f.calls[1].init.headers.Authorization, 'T1')
  assert.match(f.calls[1].init.headers['User-Agent'], /prompt-factory-api/)
})

await test('requisições concorrentes com token frio fazem UM login', async () => {
  const f = fakeFetch(url => url.endsWith(AUTH_PATH)
    ? json(200, { token: 'T1' })
    : json(200, { items: [], page: 1, perPage: 100, totalItems: 0, totalPages: 0 }))
  const pb = createPbReader({ pbUrl: 'http://pb', email: 'e', password: 'p', fetchImpl: f })
  await Promise.all([pb.list('a'), pb.list('b'), pb.list('c'), pb.list('d')])
  assert.equal(f.calls.filter(c => c.url.endsWith(AUTH_PATH)).length, 1)
})

await test('401 em dado → relogin e repete uma vez', async () => {
  let n = 0
  const f = fakeFetch(url => {
    if (url.endsWith(AUTH_PATH)) return json(200, { token: `T${++n}` })
    return n === 1 ? json(401, {}) : json(200, { items: [], page: 1, perPage: 100, totalItems: 0, totalPages: 0 })
  })
  const pb = createPbReader({ pbUrl: 'http://pb', email: 'e', password: 'p', fetchImpl: f })
  const d = await pb.list('pages')
  assert.deepEqual(d.items, [])
  assert.equal(n, 2)
})

await test('login recusado → UpstreamError sem a senha na mensagem', async () => {
  const f = fakeFetch(() => json(400, {}))
  const pb = createPbReader({ pbUrl: 'http://pb', email: 'e', password: 'segredo123', fetchImpl: f })
  await assert.rejects(pb.list('pages'), e => e instanceof UpstreamError && !e.message.includes('segredo123'))
})

await test('sem credenciais → UpstreamError sem chamar a rede', async () => {
  const f = fakeFetch(() => json(200, {}))
  const pb = createPbReader({ pbUrl: 'http://pb', email: '', password: '', fetchImpl: f })
  await assert.rejects(pb.list('pages'), UpstreamError)
  assert.equal(f.calls.length, 0)
})

await test('listAll pagina até totalPages com perPage=500 e filtro codificado', async () => {
  const f = fakeFetch(url => {
    if (url.endsWith(AUTH_PATH)) return json(200, { token: 'T' })
    const page = Number(new URL(url).searchParams.get('page'))
    return json(200, { items: [{ id: `r${page}` }], page, perPage: 500, totalItems: 3, totalPages: 3 })
  })
  const pb = createPbReader({ pbUrl: 'http://pb', email: 'e', password: 'p', fetchImpl: f })
  const items = await pb.listAll('speeches', { filter: 'language = "Spanish"', sort: 'speech_code' })
  assert.deepEqual(items.map(i => i.id), ['r1', 'r2', 'r3'])
  const u = new URL(f.calls[1].url)
  assert.equal(u.searchParams.get('perPage'), '500')
  assert.equal(u.searchParams.get('filter'), 'language = "Spanish"')
  assert.equal(u.pathname, '/api/collections/speeches/records')
})

await test('getOne 404 → null; 500 → UpstreamError', async () => {
  let status = 404
  const f = fakeFetch(url => url.endsWith(AUTH_PATH) ? json(200, { token: 'T' }) : json(status, {}))
  const pb = createPbReader({ pbUrl: 'http://pb', email: 'e', password: 'p', fetchImpl: f })
  assert.equal(await pb.getOne('personas', 'abc'), null)
  status = 500
  await assert.rejects(pb.getOne('personas', 'abc'), UpstreamError)
})

await test('token expira pelo relógio (30 min) e reloga', async () => {
  let t = 0, n = 0
  const f = fakeFetch(url => url.endsWith(AUTH_PATH)
    ? json(200, { token: `T${++n}` })
    : json(200, { items: [], page: 1, perPage: 100, totalItems: 0, totalPages: 0 }))
  const pb = createPbReader({ pbUrl: 'http://pb', email: 'e', password: 'p', fetchImpl: f, now: () => t })
  await pb.list('a')
  t = 31 * 60 * 1000
  await pb.list('a')
  assert.equal(n, 2)
})

done()
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node api/__tests__/pbReader.test.js` → Expected: `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implementar `api/v1/pbReader.js`**

```js
// Leitor do PocketBase para a API v1 (plano 011). Usuário `api-reader` (role=reader):
// as API rules do PB garantem que ele NÃO escreve — não use o reviewer nem superuser aqui.
// REST cru (sem SDK), User-Agent obrigatório (Cloudflare bloqueia UA de lib).
const UA = 'prompt-factory-api/1.0 (v1-reader)'
const TOKEN_TTL = 30 * 60 * 1000

export class UpstreamError extends Error {
  constructor(message, status = 0) {
    super(message)
    this.name = 'UpstreamError'
    this.status = status
  }
}

export function createPbReader({ pbUrl, email, password, fetchImpl = fetch, now = Date.now }) {
  let token = null
  let tokenTs = 0
  let pending = null

  async function login() {
    if (!email || !password) throw new UpstreamError('leitor do PB não configurado (PB_API_READER_EMAIL/PASSWORD)')
    const r = await fetchImpl(`${pbUrl}/api/collections/users/auth-with-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA },
      body: JSON.stringify({ identity: email, password }),
    })
    if (!r.ok) throw new UpstreamError(`login do leitor no PB falhou (HTTP ${r.status})`, r.status)
    const data = await r.json()
    token = data.token
    tokenTs = now()
    return token
  }

  // Um login por vez: requisições concorrentes com token frio esperam o mesmo login.
  function getToken() {
    if (token && now() - tokenTs < TOKEN_TTL) return Promise.resolve(token)
    if (!pending) pending = login().finally(() => { pending = null })
    return pending
  }

  async function get(pathAndQuery) {
    const url = `${pbUrl}${pathAndQuery}`
    let r = await fetchImpl(url, { headers: { Authorization: await getToken(), 'User-Agent': UA } })
    if (r.status === 401) {
      token = null
      r = await fetchImpl(url, { headers: { Authorization: await getToken(), 'User-Agent': UA } })
    }
    if (r.status === 404) return null
    if (!r.ok) throw new UpstreamError(`PB respondeu HTTP ${r.status} em ${pathAndQuery.split('?')[0]}`, r.status)
    return r.json()
  }

  function qs(params) {
    const u = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') u.set(k, String(v))
    }
    return u.toString()
  }

  async function list(collection, { filter, sort, page = 1, perPage = 100, fields } = {}) {
    const d = await get(`/api/collections/${collection}/records?${qs({ filter, sort, page, perPage, fields })}`)
    if (!d) throw new UpstreamError(`coleção ${collection} não encontrada no PB`, 404)
    return d
  }

  async function listAll(collection, { filter, sort, fields } = {}) {
    const out = []
    for (let page = 1; ; page++) {
      const d = await list(collection, { filter, sort, fields, page, perPage: 500 })
      out.push(...d.items)
      if (d.items.length === 0 || page >= d.totalPages) break
    }
    return out
  }

  async function getOne(collection, id) {
    return get(`/api/collections/${collection}/records/${encodeURIComponent(id)}`)
  }

  return { list, listAll, getOne }
}
```

- [ ] **Step 4: Rodar**

Run: `node api/__tests__/pbReader.test.js` → Expected: `0 failed`.

- [ ] **Step 5: Commit**

```bash
git add api/v1/pbReader.js api/__tests__/pbReader.test.js
git commit -m "feat(api): leitor do PB para a API v1 (token em cache, login único concorrente, relogin em 401)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_013CUrHF3aQYNQyshx4j313V"
```

---

### Task 6: Validação e utilidades de consulta (`api/v1/query.js`)

**Files:**
- Create: `api/v1/query.js`, `api/__tests__/query.test.js`

**Interfaces:**
- Produces:
  - `class ApiError(status, code, message)`
  - `badRequest(msg)`
  - `parseDate(v, name) → 'YYYY-MM-DD'`
  - `parseRange(query, {required}) → {from, to} | null`
  - `parsePaging(query) → {page, perPage}`
  - `parseFilterValue(v, name) → string|undefined`
  - `VALID_STATUSES`
  - `parseStatuses(v) → string[]|null` (`null` = padrão "exclui rejected")
  - `pbQuote(v) → string`
  - `andFilters(parts[]) → string`
  - `cleanRecord(r) → r` sem `collectionId`/`collectionName`/`owner`/`expand`
  - `PB_ID_RE`
  - `resolvePage(pages, ref) → page` (lança `ApiError` 400/404)

- [ ] **Step 1: Escrever o teste**

`api/__tests__/query.test.js`:

```js
import assert from 'node:assert/strict'
import {
  ApiError, parseDate, parseRange, parsePaging, parseFilterValue, parseStatuses,
  pbQuote, andFilters, cleanRecord, resolvePage,
} from '../v1/query.js'
import { test, done } from './helpers.js'

const is400 = e => e instanceof ApiError && e.status === 400

await test('parseDate aceita data real e rejeita formato/impossível', () => {
  assert.equal(parseDate('2026-10-14', 'from'), '2026-10-14')
  for (const v of ['2026-02-30', '2026-13-01', '2026-1-1', '14/10/2026', '', undefined]) {
    assert.throws(() => parseDate(v, 'from'), is400, String(v))
  }
})

await test('parseRange: obrigatório, só um lado, from > to', () => {
  assert.deepEqual(parseRange({ from: '2026-10-01', to: '2026-10-02' }, { required: true }), { from: '2026-10-01', to: '2026-10-02' })
  assert.equal(parseRange({}, { required: false }), null)
  assert.throws(() => parseRange({}, { required: true }), is400)
  assert.throws(() => parseRange({ from: '2026-10-01' }, { required: false }), is400)
  assert.throws(() => parseRange({ from: '2026-10-03', to: '2026-10-02' }, { required: true }), is400)
})

await test('parsePaging: padrão, limites e lixo', () => {
  assert.deepEqual(parsePaging({}), { page: 1, perPage: 100 })
  assert.deepEqual(parsePaging({ page: '2', perPage: '500' }), { page: 2, perPage: 500 })
  for (const q of [{ perPage: '501' }, { perPage: '0' }, { page: '0' }, { page: 'abc' }, { perPage: '1.5' }]) {
    assert.throws(() => parsePaging(q), is400, JSON.stringify(q))
  }
})

await test('parseFilterValue: repetido, longo, controle → 400; vazio é valor', () => {
  assert.equal(parseFilterValue(undefined, 'x'), undefined)
  assert.equal(parseFilterValue('', 'archetype'), '')
  assert.throws(() => parseFilterValue(['a', 'b'], 'status'), is400)
  assert.throws(() => parseFilterValue('a'.repeat(101), 'status'), is400)
  assert.throws(() => parseFilterValue('a\nb', 'status'), is400)
})

await test('parseStatuses: padrão null, lista válida, inválido/vazio → 400', () => {
  assert.equal(parseStatuses(undefined), null)
  assert.deepEqual(parseStatuses('posted, video_ready'), ['posted', 'video_ready'])
  assert.throws(() => parseStatuses('posted,bogus'), is400)
  assert.throws(() => parseStatuses(''), is400)
})

await test('pbQuote escapa aspas e barra — injeção vira literal', () => {
  assert.equal(pbQuote('Spanish'), '"Spanish"')
  assert.equal(pbQuote('x" || owner != "'), '"x\\" || owner != \\""')
  assert.equal(pbQuote('a\\b'), '"a\\\\b"')
})

await test('andFilters ignora vazios e parentiza', () => {
  assert.equal(andFilters(['a = 1', null, '', 'b = 2 || c = 3']), '(a = 1) && (b = 2 || c = 3)')
  assert.equal(andFilters([null]), '')
})

await test('cleanRecord tira metadados e owner', () => {
  assert.deepEqual(
    cleanRecord({ id: 'i', collectionId: 'c', collectionName: 'n', owner: 'o', expand: {}, page_name: 'P', created: 't' }),
    { id: 'i', page_name: 'P', created: 't' })
})

const pages = [
  { id: 'aaaaaaaaaaaaaa1', page_name: 'El Caballero' },
  { id: 'aaaaaaaaaaaaaa2', page_name: '40+ y Buscando Amor' },
  { id: 'aaaaaaaaaaaaaa3', page_name: 'Duplicada' },
  { id: 'aaaaaaaaaaaaaa4', page_name: 'Duplicada' },
]

await test('resolvePage: por id, por nome exato (com acento/+), ambíguo, inexistente', () => {
  assert.equal(resolvePage(pages, 'aaaaaaaaaaaaaa1').page_name, 'El Caballero')
  assert.equal(resolvePage(pages, '40+ y Buscando Amor').id, 'aaaaaaaaaaaaaa2')
  assert.throws(() => resolvePage(pages, 'Duplicada'), e => e.status === 400 && e.code === 'ambiguous_page')
  assert.throws(() => resolvePage(pages, 'el caballero'), e => e.status === 404 && e.code === 'page_not_found')
  assert.throws(() => resolvePage(pages, ''), is400)
})

done()
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node api/__tests__/query.test.js` → Expected: `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implementar `api/v1/query.js`**

```js
// Validação de parâmetros e utilidades de consulta da API v1 (plano 011).
// Todo valor do usuário que entra num filtro do PB passa por pbQuote — nunca concatene cru.

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

export const badRequest = msg => new ApiError(400, 'bad_request', msg)

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function parseDate(v, name) {
  if (typeof v !== 'string' || !DATE_RE.test(v)) throw badRequest(`${name} deve ser YYYY-MM-DD`)
  const d = new Date(`${v}T00:00:00Z`)
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) {
    throw badRequest(`${name} não é uma data válida: ${v}`)
  }
  return v
}

export function parseRange(query, { required }) {
  const hasFrom = query.from !== undefined
  const hasTo = query.to !== undefined
  if (!hasFrom && !hasTo) {
    if (required) throw badRequest('informe from e to (YYYY-MM-DD)')
    return null
  }
  if (hasFrom !== hasTo) throw badRequest('informe from e to juntos')
  const from = parseDate(parseFilterValue(query.from, 'from'), 'from')
  const to = parseDate(parseFilterValue(query.to, 'to'), 'to')
  if (from > to) throw badRequest(`from (${from}) é depois de to (${to})`)
  return { from, to }
}

function parseIntParam(v, name, min, max, dflt) {
  if (v === undefined) return dflt
  const s = parseFilterValue(v, name)
  if (!/^\d+$/.test(s)) throw badRequest(`${name} deve ser inteiro`)
  const n = Number(s)
  if (n < min || n > max) throw badRequest(`${name} deve estar entre ${min} e ${max}`)
  return n
}

export function parsePaging(query) {
  return {
    page: parseIntParam(query.page, 'page', 1, 1_000_000, 1),
    perPage: parseIntParam(query.perPage, 'perPage', 1, 500, 100),
  }
}

export function parseFilterValue(v, name) {
  if (v === undefined) return undefined
  if (Array.isArray(v) || typeof v === 'object') throw badRequest(`${name} repetido ou malformado`)
  const s = String(v)
  if (s.length > 100) throw badRequest(`${name} longo demais (máx. 100)`)
  if (/[\u0000-\u001f]/.test(s)) throw badRequest(`${name} tem caracteres de controle`)
  return s
}

export const VALID_STATUSES = ['generated', 'video_ready', 'posted', 'rejected']

export function parseStatuses(v) {
  if (v === undefined) return null
  const list = parseFilterValue(v, 'status').split(',').map(s => s.trim()).filter(Boolean)
  if (!list.length) throw badRequest(`status vazio; valores: ${VALID_STATUSES.join(', ')}`)
  const bad = list.filter(s => !VALID_STATUSES.includes(s))
  if (bad.length) throw badRequest(`status inválido: ${bad.join(', ')}; valores: ${VALID_STATUSES.join(', ')}`)
  return list
}

export function pbQuote(v) {
  return '"' + String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'
}

export function andFilters(parts) {
  return parts.filter(Boolean).map(p => `(${p})`).join(' && ')
}

const META = new Set(['collectionId', 'collectionName', 'owner', 'expand'])

export function cleanRecord(r) {
  if (!r) return r
  const out = {}
  for (const [k, v] of Object.entries(r)) if (!META.has(k)) out[k] = v
  return out
}

export const PB_ID_RE = /^[a-z0-9]{15}$/

export function resolvePage(pages, ref) {
  if (!ref) throw badRequest('informe a página (id ou page_name exato)')
  if (PB_ID_RE.test(ref)) {
    const byId = pages.find(p => p.id === ref)
    if (byId) return byId
  }
  const byName = pages.filter(p => p.page_name === ref)
  if (byName.length === 1) return byName[0]
  if (byName.length > 1) {
    throw new ApiError(400, 'ambiguous_page', `"${ref}" casa com ${byName.length} páginas; use o id`)
  }
  throw new ApiError(404, 'page_not_found', `página não encontrada: "${ref}" (veja GET /api/v1/pages)`)
}
```

- [ ] **Step 4: Rodar**

Run: `node api/__tests__/query.test.js` → Expected: `0 failed`.

- [ ] **Step 5: Commit**

```bash
git add api/v1/query.js api/__tests__/query.test.js
git commit -m "feat(api): validação de parâmetros e escape de filtro do PB para a API v1

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_013CUrHF3aQYNQyshx4j313V"
```

---

### Task 7: Roteador — esqueleto, erros, `/pages` e catálogos

**Files:**
- Create: `api/v1/router.js`, `api/__tests__/router.catalogs.test.js`

**Interfaces:**
- Consumes: `requireApiKey`, `sendError` (Task 4); `UpstreamError` (Task 5); tudo de `query.js` (Task 6).
- Produces: `createV1Router({keys, pb, log = console.log}) → express.Router`. As Tasks 8 e 9 acrescentam rotas **dentro** desta função, antes do handler 404 final. O wrapper `wrap(fn)` e o helper `pageInfo(d)` ficam no escopo do módulo.

- [ ] **Step 1: Escrever o teste**

`api/__tests__/router.catalogs.test.js`:

```js
import assert from 'node:assert/strict'
import { createV1Router } from '../v1/router.js'
import { test, done, withServer, testKeys, fakePb, AUTH } from './helpers.js'

const DATA = {
  personas: [{ id: 'pe1', persona_code: 'RAN-01', persona_name: 'Rancho', archetype: 'ranch', owner: 'u1', appearance: 'x' }],
  pages: [
    { id: 'aaaaaaaaaaaaaa1', page_name: 'El Caballero', persona_id: 'pe1', status: 'active', language: 'Spanish', owner: 'u1' },
    { id: 'aaaaaaaaaaaaaa2', page_name: 'Sem Persona', persona_id: '', status: 'inactive', language: 'Spanish', owner: 'u1' },
  ],
  speeches: [{ id: 'sp1', speech_code: 'F1', speech_text: 'Hola', language: 'Spanish', archetype: '', status: 'active' }],
}
const quiet = () => {}
const get = (base, p, h = AUTH) => fetch(base + p, { headers: h })

await test('sem chave → 401; rota inexistente com chave → 404 not_found JSON', async () => {
  await withServer(createV1Router({ keys: testKeys(), pb: fakePb(DATA), log: quiet }), async base => {
    assert.equal((await get(base, '/pages', {})).status, 401)
    const r = await get(base, '/nao-existe')
    assert.equal(r.status, 404)
    assert.equal((await r.json()).error.code, 'not_found')
  })
})

await test('GET /pages: sem owner/collectionId, persona resumida, paginação', async () => {
  await withServer(createV1Router({ keys: testKeys(), pb: fakePb(DATA), log: quiet }), async base => {
    const body = await (await get(base, '/pages?status=active')).json()
    assert.deepEqual(Object.keys(body).sort(), ['items', 'page', 'perPage', 'totalItems', 'totalPages'])
    const p = body.items[0]
    assert.equal(p.owner, undefined)
    assert.equal(p.collectionId, undefined)
    assert.deepEqual(p.persona, { id: 'pe1', persona_code: 'RAN-01', persona_name: 'Rancho', archetype: 'ranch' })
    assert.equal(body.items[1].persona, null)
  })
})

await test('GET /speeches: filtros viram filtro do PB escapado; archetype vazio = genéricos', async () => {
  const pb = fakePb(DATA)
  await withServer(createV1Router({ keys: testKeys(), pb, log: quiet }), async base => {
    const r = await get(base, '/speeches?language=Spanish&archetype=&perPage=50&page=2')
    assert.equal(r.status, 200)
    const call = pb.calls.find(c => c.c === 'speeches')
    assert.equal(call.o.filter, '(archetype = "") && (language = "Spanish")')
    assert.equal(call.o.sort, 'speech_code')
    assert.equal(call.o.perPage, 50)
    assert.equal(call.o.page, 2)
  })
})

await test('injeção em ?archetype fica presa nas aspas', async () => {
  const pb = fakePb(DATA)
  await withServer(createV1Router({ keys: testKeys(), pb, log: quiet }), async base => {
    await get(base, '/scenarios?archetype=' + encodeURIComponent('x" || owner != "'))
    assert.equal(pb.calls.find(c => c.c === 'scenarios').o.filter, '(archetype = "x\\" || owner != \\"")')
  })
})

await test('filtro desconhecido é ignorado; repetido → 400; perPage > 500 → 400', async () => {
  const pb = fakePb(DATA)
  await withServer(createV1Router({ keys: testKeys(), pb, log: quiet }), async base => {
    await get(base, '/outfits?foo=bar')
    assert.equal(pb.calls.find(c => c.c === 'outfits').o.filter, undefined)
    assert.equal((await get(base, '/personas?status=a&status=b')).status, 400)
    assert.equal((await get(base, '/technical-specs?perPage=501')).status, 400)
  })
})

await test('PB fora → 502 upstream_error genérico; log tem consumidor e status', async () => {
  const lines = []
  await withServer(createV1Router({ keys: testKeys(), pb: fakePb(DATA, { failOn: 'personas' }), log: l => lines.push(l) }), async base => {
    const r = await get(base, '/personas')
    assert.equal(r.status, 502)
    const b = await r.json()
    assert.equal(b.error.code, 'upstream_error')
    assert.ok(!/boom/.test(b.error.message))
  })
  assert.ok(lines.some(l => /^\[api\/v1\] tester GET \/personas 502 \d+ms$/.test(l)), lines.join('\n'))
})

done()
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node api/__tests__/router.catalogs.test.js` → Expected: `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implementar `api/v1/router.js`**

```js
// API v1 de leitura para agentes e apps (plano 011). Montada em /api/v1 no server.js.
// Contrato para quem consome: docs/API.md. Só GET, só leitura, chave por consumidor.
import express from 'express'
import { requireApiKey, sendError } from './keys.js'
import {
  ApiError, parsePaging, parseFilterValue, pbQuote, andFilters, cleanRecord,
} from './query.js'

// Catálogos simples: rota → coleção, ordenação e filtros aceitos (igualdade).
const CATALOGS = {
  personas: { collection: 'personas', sort: 'persona_code', filters: ['status', 'archetype'] },
  scenarios: { collection: 'scenarios', sort: 'scenario_code', filters: ['status', 'archetype'] },
  outfits: { collection: 'outfits', sort: 'outfit_code', filters: ['status', 'archetype'] },
  speeches: { collection: 'speeches', sort: 'speech_code', filters: ['status', 'archetype', 'language'] },
  'technical-specs': { collection: 'technical_specs', sort: 'name', filters: ['status'] },
}

const pageInfo = d => ({ page: d.page, perPage: d.perPage, totalItems: d.totalItems, totalPages: d.totalPages })

function equalityFilter(query, names) {
  return andFilters(names.map(f => {
    const v = parseFilterValue(query[f], f)
    return v === undefined ? null : `${f} = ${pbQuote(v)}`
  })) || undefined
}

export function createV1Router({ keys, pb, log = console.log }) {
  const r = express.Router()
  r.use(requireApiKey(keys))

  // Handler → JSON; ApiError → seu status; UpstreamError → 502; resto → 500. Uma linha de log.
  const wrap = fn => async (req, res) => {
    const t0 = Date.now()
    try {
      res.json(await fn(req))
    } catch (err) {
      if (err instanceof ApiError) {
        sendError(res, err.status, err.code, err.message)
      } else if (err?.name === 'UpstreamError') {
        console.error(`[api/v1] PB: ${err.message}`)
        sendError(res, 502, 'upstream_error', 'falha ao consultar o banco; tente de novo em instantes')
      } else {
        console.error('[api/v1] erro interno:', err)
        sendError(res, 500, 'internal_error', 'erro interno da API')
      }
    } finally {
      log(`[api/v1] ${req.apiConsumer} ${req.method} ${req.path} ${res.statusCode} ${Date.now() - t0}ms`)
    }
  }

  r.get('/pages', wrap(async req => {
    const { page, perPage } = parsePaging(req.query)
    const d = await pb.list('pages', { filter: equalityFilter(req.query, ['status']), sort: 'page_name', page, perPage })
    const personas = await pb.listAll('personas', { fields: 'id,persona_code,persona_name,archetype' })
    const byId = new Map(personas.map(p => [p.id, {
      id: p.id, persona_code: p.persona_code, persona_name: p.persona_name, archetype: p.archetype,
    }]))
    return { ...pageInfo(d), items: d.items.map(p => ({ ...cleanRecord(p), persona: byId.get(p.persona_id) ?? null })) }
  }))

  for (const [route, cfg] of Object.entries(CATALOGS)) {
    r.get(`/${route}`, wrap(async req => {
      const { page, perPage } = parsePaging(req.query)
      const d = await pb.list(cfg.collection, { filter: equalityFilter(req.query, cfg.filters), sort: cfg.sort, page, perPage })
      return { ...pageInfo(d), items: d.items.map(cleanRecord) }
    }))
  }

  // (Task 8: GET /prompts) — (Task 9: GET /pages/:ref) — entram AQUI, antes do 404.

  r.use((req, res) => sendError(res, 404, 'not_found', `rota inexistente: ${req.method} /api/v1${req.path} (veja docs/API.md)`))
  return r
}
```

> `equalityFilter` com `?archetype=` vazio gera `archetype = ""`, que no PB devolve os genéricos (desvio 4). A ordem das cláusulas segue `cfg.filters`; o teste de `/speeches` depende disso.

- [ ] **Step 4: Rodar**

Run: `node api/__tests__/router.catalogs.test.js && node api/__tests__/keys.test.js` → Expected: `0 failed`.

- [ ] **Step 5: Commit**

```bash
git add api/v1/router.js api/__tests__/router.catalogs.test.js
git commit -m "feat(api): roteador v1 com /pages e catálogos (personas, cenários, roupas, falas, specs)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_013CUrHF3aQYNQyshx4j313V"
```

---

### Task 8: `GET /prompts` — manifesto + blocos por página e datas

**Files:**
- Modify: `api/v1/router.js` (imports + rota no marcador da Task 7)
- Create: `api/__tests__/router.prompts.test.js`

**Interfaces:**
- Consumes: `buildPromptItem`, `buildManifestItem`, `sceneCode`, `slotMinutes` (`src/shared/manifest.js`); `pbDateOnly` (`src/shared/dates.js`); `parseRange`, `parseStatuses`, `resolvePage` (`query.js`).
- Produces: a rota `GET /prompts` no formato da spec §4.4.

- [ ] **Step 1: Escrever o teste**

`api/__tests__/router.prompts.test.js`:

```js
import assert from 'node:assert/strict'
import { createV1Router } from '../v1/router.js'
import { buildManifestItem } from '../../src/shared/manifest.js'
import { test, done, withServer, testKeys, fakePb, AUTH } from './helpers.js'

const PG1 = 'aaaaaaaaaaaaaa1', PG2 = 'aaaaaaaaaaaaaa2'
const gp = (id, page_id, date, slot, extra = {}) => ({
  id, page_id, persona_id: 'pe1', production_date: `${date} 00:00:00.000Z`, post_slot: slot,
  status: 'generated', caption: `¿Pregunta ${id}?`, final_prompt: '**cenario:** Café\n\n**fala:**\n"Hola"',
  owner: 'u1', ...extra,
})
const DATA = {
  pages: [{ id: PG1, page_name: 'Zeta Página' }, { id: PG2, page_name: 'Alfa Página' }],
  personas: [{ id: 'pe1', flow_character_handle: 'carlos', appearance: 'Tall man' }],
  generated_prompts: [
    gp('p3', PG1, '2026-10-14', '20:00#1'),
    gp('p1', PG1, '2026-10-14', '08:00#1'),
    gp('p2', PG2, '2026-10-15', '11:30#1'),
    gp('p4', PG1, '2026-10-13', '', { persona_id: 'sumiu' }),
  ],
}
const quiet = () => {}
const get = (base, p) => fetch(base + p, { headers: AUTH })

await test('from/to obrigatórios e válidos', async () => {
  await withServer(createV1Router({ keys: testKeys(), pb: fakePb(DATA), log: quiet }), async base => {
    for (const q of ['', '?from=2026-10-01', '?from=2026-02-30&to=2026-03-01', '?from=2026-10-05&to=2026-10-01']) {
      const r = await get(base, '/prompts' + q)
      assert.equal(r.status, 400, q)
      assert.equal((await r.json()).error.code, 'bad_request')
    }
  })
})

await test('filtro do PB: datas inclusivas, página por nome, rejected fora por padrão', async () => {
  const pb = fakePb(DATA)
  await withServer(createV1Router({ keys: testKeys(), pb, log: quiet }), async base => {
    const r = await get(base, `/prompts?from=2026-10-13&to=2026-10-15&page=${encodeURIComponent('Zeta Página')}`)
    assert.equal(r.status, 200)
    const call = pb.calls.find(c => c.c === 'generated_prompts')
    assert.equal(call.o.filter,
      `(production_date >= "2026-10-13 00:00:00") && (production_date <= "2026-10-15 23:59:59") && (page_id = "${PG1}") && (status != "rejected")`)
    const body = await r.json()
    assert.deepEqual(body.page, { id: PG1, page_name: 'Zeta Página' })
    assert.equal(body.from, '2026-10-13')
  })
})

await test('?status=posted,rejected vira OR explícito; status inválido → 400', async () => {
  const pb = fakePb(DATA)
  await withServer(createV1Router({ keys: testKeys(), pb, log: quiet }), async base => {
    await get(base, '/prompts?from=2026-10-13&to=2026-10-15&status=posted,rejected')
    assert.match(pb.calls.find(c => c.c === 'generated_prompts').o.filter, /\(status = "posted" \|\| status = "rejected"\)$/)
    assert.equal((await get(base, '/prompts?from=2026-10-13&to=2026-10-15&status=bogus')).status, 400)
  })
})

await test('itens: ordem página→data→slot, manifesto idêntico, persona resolvida ou fallback', async () => {
  await withServer(createV1Router({ keys: testKeys(), pb: fakePb(DATA), log: quiet }), async base => {
    const body = await (await get(base, '/prompts?from=2026-10-13&to=2026-10-15')).json()
    assert.equal(body.page, null)
    assert.equal(body.count, 4)
    assert.deepEqual(body.items.map(i => i.code), ['c_p2', 'c_p4', 'c_p1', 'c_p3'])
    const p1 = DATA.generated_prompts.find(p => p.id === 'p1')
    const it = body.items.find(i => i.code === 'c_p1')
    const manifest = buildManifestItem(p1, 'Zeta Página')
    for (const k of Object.keys(manifest)) assert.deepEqual(it[k], manifest[k], k)
    assert.equal(it.persona, '@carlos\nTall man')
    assert.equal(it.cenario, 'Café')
    assert.equal(it.refs.page_id, PG1)
    assert.equal(body.items.find(i => i.code === 'c_p4').datetime, '2026-10-13')
    assert.equal(it.owner, undefined)
  })
})

await test('página inexistente → 404 page_not_found', async () => {
  await withServer(createV1Router({ keys: testKeys(), pb: fakePb(DATA), log: quiet }), async base => {
    const r = await get(base, '/prompts?from=2026-10-13&to=2026-10-15&page=Nope')
    assert.equal(r.status, 404)
    assert.equal((await r.json()).error.code, 'page_not_found')
  })
})

done()
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node api/__tests__/router.prompts.test.js`
Expected: os casos de 400 podem passar à toa (404 ≠ 400 reprova). Os de filtro e itens falham com `404` (rota ainda não existe).

- [ ] **Step 3: Implementar a rota**

Em `api/v1/router.js`, amplie o import de `./query.js` para incluir `parseRange`, `parseStatuses` e `resolvePage`, e acrescente:

```js
import { buildPromptItem, sceneCode, slotMinutes } from '../../src/shared/manifest.js'
import { pbDateOnly } from '../../src/shared/dates.js'
```

No marcador da Task 7, antes do 404:

```js
  // Prompts de vídeo por faixa de datas (+ página opcional): manifesto de legenda idêntico
  // ao JSON-legenda do app + blocos do JSON-vídeos + status + refs (spec §4.4).
  r.get('/prompts', wrap(async req => {
    const { from, to } = parseRange(req.query, { required: true })
    const statuses = parseStatuses(req.query.status)
    const pages = await pb.listAll('pages', { fields: 'id,page_name' })
    const pageRef = parseFilterValue(req.query.page, 'page')
    const page = pageRef !== undefined ? resolvePage(pages, pageRef) : null

    const rows = await pb.listAll('generated_prompts', {
      filter: andFilters([
        `production_date >= ${pbQuote(`${from} 00:00:00`)}`,
        `production_date <= ${pbQuote(`${to} 23:59:59`)}`,
        page && `page_id = ${pbQuote(page.id)}`,
        statuses ? statuses.map(s => `status = ${pbQuote(s)}`).join(' || ') : 'status != "rejected"',
      ]),
      sort: 'production_date,post_slot',
    })
    const personas = await pb.listAll('personas')
    const personaById = new Map(personas.map(p => [p.id, p]))
    const pageName = new Map(pages.map(p => [p.id, p.page_name]))
    // Mesmo fallback do getPageName do app (ProductionQueue.jsx).
    const nameOf = p => pageName.get(p.page_id) ?? p.page_id ?? '(Sem página)'

    const sorted = rows.slice().sort((a, b) =>
      String(nameOf(a)).localeCompare(String(nameOf(b))) ||
      pbDateOnly(a.production_date).localeCompare(pbDateOnly(b.production_date)) ||
      (slotMinutes(a) - slotMinutes(b)) ||
      sceneCode(a).localeCompare(sceneCode(b)))

    return {
      from, to,
      page: page ? { id: page.id, page_name: page.page_name } : null,
      count: sorted.length,
      items: sorted.map(p => buildPromptItem(p, { pageName: nameOf(p), persona: personaById.get(p.persona_id) ?? null })),
    }
  }))
```


- [ ] **Step 4: Rodar**

Run: `node api/__tests__/router.prompts.test.js && node api/__tests__/router.catalogs.test.js` → Expected: `0 failed`.

- [ ] **Step 5: Commit**

```bash
git add api/v1/router.js api/__tests__/router.prompts.test.js
git commit -m "feat(api): GET /api/v1/prompts — manifesto de legenda + blocos por página e datas

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_013CUrHF3aQYNQyshx4j313V"
```

---

### Task 9: `GET /pages/:ref` — bundle (pool + usage)

**Files:**
- Create: `api/v1/usage.js`, `api/__tests__/router.bundle.test.js`
- Modify: `api/v1/router.js` (imports + rota no marcador)

**Interfaces:**
- Consumes: `eligiblePool`, `describePool` (`src/shared/pool.js`); `PB_ID_RE`, `parseRange`, `resolvePage` (`query.js`).
- Produces (`api/v1/usage.js`):
  - `USAGE_KINDS` (`{scenarios, outfits, speeches, technical_specs}`, cada um com `rel`, `collection`, `code(r)`, `name(r)`)
  - `countUsage(rows) → {kind: Map<id, count>}`
  - `usageList(kind, countMap, knownMap, poolIds:Set) → [{id, code, name, count, in_pool}]`
- Produces: a rota `GET /pages/:ref` no formato da spec §4.5.

- [ ] **Step 1: Escrever o teste**

`api/__tests__/router.bundle.test.js`:

```js
import assert from 'node:assert/strict'
import { createV1Router } from '../v1/router.js'
import { countUsage, usageList } from '../v1/usage.js'
import { test, done, withServer, testKeys, fakePb, AUTH } from './helpers.js'

const PG = 'aaaaaaaaaaaaaa1', PG_NOPERSONA = 'aaaaaaaaaaaaaa2'
const DATA = {
  pages: [
    { id: PG, page_name: 'El Caballero', persona_id: 'pe1', language: 'Spanish', owner: 'u1' },
    { id: PG_NOPERSONA, page_name: 'Órfã', persona_id: '', language: 'Spanish', owner: 'u1' },
  ],
  personas: [{ id: 'pe1', persona_code: 'RAN-01', archetype: 'ranch', owner: 'u1' }],
  scenarios: [
    { id: 'sc1aaaaaaaaaaaa', scenario_code: 'S1', scenario_name: 'Establo', archetype: 'ranch', status: 'active' },
    { id: 'sc2aaaaaaaaaaaa', scenario_code: 'S2', scenario_name: 'Velho', archetype: 'ranch', status: 'inactive' },
    { id: 'sc3aaaaaaaaaaaa', scenario_code: 'S3', scenario_name: 'Genérico', archetype: '', status: 'active' },
  ],
  outfits: [{ id: 'ou1aaaaaaaaaaaa', outfit_code: 'O1', outfit_description: 'x'.repeat(100), archetype: 'ranch', status: 'active' }],
  speeches: [
    { id: 'sp1aaaaaaaaaaaa', speech_code: 'F1', speech_text: 'Hola', archetype: 'ranch', language: 'Spanish', status: 'active' },
    { id: 'sp2aaaaaaaaaaaa', speech_code: 'F2', speech_text: 'Genérica', archetype: '', language: 'Spanish', status: 'active' },
    { id: 'sp3aaaaaaaaaaaa', speech_code: 'F3', speech_text: 'Hija', archetype: 'ranch', language: 'Spanish', status: 'active', speech_role: 'daughter' },
  ],
  technical_specs: [
    { id: 'te1aaaaaaaaaaaa', name: 'Selfie', status: 'active', owner: 'u1' },
    { id: 'te2aaaaaaaaaaaa', name: 'Off', status: 'inactive', owner: 'u1' },
  ],
  generated_prompts: [
    { page_id: PG, scenario_id: 'sc1aaaaaaaaaaaa', outfit_id: 'ou1aaaaaaaaaaaa', speech_id: 'sp1aaaaaaaaaaaa', technical_id: 'te1aaaaaaaaaaaa' },
    { page_id: PG, scenario_id: 'sc1aaaaaaaaaaaa', outfit_id: 'ou1aaaaaaaaaaaa', speech_id: 'sp3aaaaaaaaaaaa', technical_id: 'te2aaaaaaaaaaaa' },
    { page_id: PG, scenario_id: 'sc2aaaaaaaaaaaa', outfit_id: '', speech_id: 'apagadoaaaaaaaa', technical_id: 'te1aaaaaaaaaaaa' },
  ],
}
const quiet = () => {}
const get = (base, p) => fetch(base + p, { headers: AUTH })

await test('countUsage/usageList: contagem, ordem, in_pool, apagado', () => {
  const counts = countUsage(DATA.generated_prompts)
  assert.equal(counts.scenarios.get('sc1aaaaaaaaaaaa'), 2)
  assert.equal(counts.outfits.size, 1)
  const known = new Map([['sc1aaaaaaaaaaaa', DATA.scenarios[0]]])
  const list = usageList('scenarios', counts.scenarios, known, new Set(['sc1aaaaaaaaaaaa']))
  assert.deepEqual(list, [
    { id: 'sc1aaaaaaaaaaaa', code: 'S1', name: 'Establo', count: 2, in_pool: true },
    { id: 'sc2aaaaaaaaaaaa', code: null, name: null, count: 1, in_pool: false },
  ])
})

await test('bundle por nome: page/persona limpos, pool pela regra, contagens', async () => {
  await withServer(createV1Router({ keys: testKeys(), pb: fakePb(DATA), log: quiet }), async base => {
    const r = await get(base, '/pages/' + encodeURIComponent('El Caballero'))
    assert.equal(r.status, 200)
    const b = await r.json()
    assert.equal(b.page.id, PG)
    assert.equal(b.page.owner, undefined)
    assert.equal(b.persona.persona_code, 'RAN-01')
    assert.equal(b.pool.rule, 'archetype=ranch; language=Spanish')
    assert.deepEqual(b.pool.scenarios.map(s => [s.scenario_code, s.match]), [['S1', 'archetype']])
    assert.deepEqual(b.pool.speeches.map(s => [s.speech_code, s.match]), [['F1', 'archetype'], ['F2', 'generic']])
    assert.deepEqual(b.pool.companion_speeches.map(s => [s.speech_code, s.speech_role]), [['F3', 'daughter']])
    assert.deepEqual(b.pool.technical_specs.map(t => t.name), ['Selfie'])
    assert.equal(b.pool.technical_specs[0].owner, undefined)
    assert.deepEqual(b.pool_counts, { scenarios: 1, outfits: 1, speeches: 2, companion_speeches: 1, technical_specs: 1 })
  })
})

await test('usage: in_pool, item fora do pool resolvido por id, apagado com null, rótulo cortado', async () => {
  await withServer(createV1Router({ keys: testKeys(), pb: fakePb(DATA), log: quiet }), async base => {
    const u = (await (await get(base, `/pages/${PG}`)).json()).usage
    assert.deepEqual([u.from, u.to, u.prompts], [null, null, 3])
    assert.deepEqual(u.scenarios.map(s => [s.code, s.count, s.in_pool]), [['S1', 2, true], ['S2', 1, false]])
    assert.deepEqual(u.speeches.map(s => [s.code, s.in_pool]).sort(), [[null, false], ['F1', true], ['F3', true]])
    assert.deepEqual(u.technical_specs.map(t => [t.code, t.count, t.in_pool]), [['Selfie', 2, true], ['Off', 1, false]])
    assert.equal(u.outfits[0].name.length, 81)
  })
})

await test('usage com faixa: datas no filtro do PB e ecoadas', async () => {
  const pb = fakePb(DATA)
  await withServer(createV1Router({ keys: testKeys(), pb, log: quiet }), async base => {
    const b = await (await get(base, `/pages/${PG}?from=2026-10-01&to=2026-10-31`)).json()
    assert.deepEqual([b.usage.from, b.usage.to], ['2026-10-01', '2026-10-31'])
    const call = pb.calls.find(c => c.c === 'generated_prompts')
    assert.equal(call.o.filter, `(page_id = "${PG}") && (production_date >= "2026-10-01 00:00:00") && (production_date <= "2026-10-31 23:59:59")`)
    assert.equal(call.o.fields, 'scenario_id,outfit_id,speech_id,technical_id')
    assert.equal((await get(base, `/pages/${PG}?from=2026-10-01`)).status, 400)
  })
})

await test('pré-filtro do PB é superconjunto: cenários por arquétipo OU genérico; falas só idioma', async () => {
  const pb = fakePb(DATA)
  await withServer(createV1Router({ keys: testKeys(), pb, log: quiet }), async base => {
    await get(base, `/pages/${PG}`)
    assert.equal(pb.calls.find(c => c.c === 'scenarios').o.filter, '(status = "active") && (archetype = "ranch" || archetype = "")')
    assert.equal(pb.calls.find(c => c.c === 'speeches').o.filter, '(status = "active") && (language = "Spanish")')
  })
})

await test('página sem persona → 200, persona null, pool vazio, usage presente', async () => {
  await withServer(createV1Router({ keys: testKeys(), pb: fakePb(DATA), log: quiet }), async base => {
    const r = await get(base, `/pages/${PG_NOPERSONA}`)
    assert.equal(r.status, 200)
    const b = await r.json()
    assert.equal(b.persona, null)
    assert.equal(b.pool.rule, 'sem persona')
    assert.deepEqual(b.pool_counts, { scenarios: 0, outfits: 0, speeches: 0, companion_speeches: 0, technical_specs: 0 })
    assert.equal(typeof b.usage.prompts, 'number')
  })
})

await test('página inexistente → 404', async () => {
  await withServer(createV1Router({ keys: testKeys(), pb: fakePb(DATA), log: quiet }), async base => {
    assert.equal((await get(base, '/pages/Nope')).status, 404)
  })
})

done()
```

> O fake devolve todas as linhas de `generated_prompts` sem filtrar. Na fixture, as três são da página `PG`, então a página sem persona também vê `usage.prompts = 3`. O teste dela só confere o tipo, de propósito.

- [ ] **Step 2: Rodar e ver falhar**

Run: `node api/__tests__/router.bundle.test.js` → Expected: `ERR_MODULE_NOT_FOUND` (`../v1/usage.js`).

- [ ] **Step 3: Implementar `api/v1/usage.js`**

```js
// Bloco `usage` do bundle da página (plano 011): o que os generated_prompts da página
// de fato usaram, com contagem. Rótulos curtos para o agente ler sem baixar o registro.
const cut = s => {
  const t = (s || '').trim()
  return t.length > 80 ? t.slice(0, 80) + '…' : t
}

export const USAGE_KINDS = {
  scenarios: { rel: 'scenario_id', collection: 'scenarios', code: r => r.scenario_code ?? null, name: r => r.scenario_name ?? null },
  outfits: { rel: 'outfit_id', collection: 'outfits', code: r => r.outfit_code ?? null, name: r => cut(r.outfit_description) },
  speeches: { rel: 'speech_id', collection: 'speeches', code: r => r.speech_code ?? null, name: r => cut(r.speech_text) },
  technical_specs: { rel: 'technical_id', collection: 'technical_specs', code: r => r.name ?? null, name: r => r.name ?? null },
}

export function countUsage(rows) {
  const counts = {}
  for (const kind of Object.keys(USAGE_KINDS)) counts[kind] = new Map()
  for (const row of rows) {
    for (const [kind, cfg] of Object.entries(USAGE_KINDS)) {
      const id = row[cfg.rel]
      if (id) counts[kind].set(id, (counts[kind].get(id) || 0) + 1)
    }
  }
  return counts
}

// Registro apagado (id usado que não existe mais) → code/name null, in_pool false.
export function usageList(kind, countMap, knownMap, poolIds) {
  const cfg = USAGE_KINDS[kind]
  return [...countMap]
    .map(([id, count]) => {
      const r = knownMap.get(id)
      return { id, code: r ? cfg.code(r) : null, name: r ? cfg.name(r) : null, count, in_pool: poolIds.has(id) }
    })
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
}
```

- [ ] **Step 4: Implementar a rota**

Em `api/v1/router.js`, amplie o import de `./query.js` com `PB_ID_RE` e acrescente:

```js
import { eligiblePool, describePool } from '../../src/shared/pool.js'
import { USAGE_KINDS, countUsage, usageList } from './usage.js'
```

No marcador, depois de `/prompts` e antes do 404:

```js
  // Bundle da página: página + persona + pool elegível (o que o motor PODE usar, limite
  // superior) + usage (o que de fato saiu, com contagem). Spec §4.5.
  r.get('/pages/:ref', wrap(async req => {
    const range = parseRange(req.query, { required: false })
    const pages = await pb.listAll('pages')
    const page = resolvePage(pages, req.params.ref)
    const persona = page.persona_id ? await pb.getOne('personas', page.persona_id) : null

    // Specs vêm todas (são poucas): o usage precisa delas mesmo fora do pool.
    const technicalSpecs = await pb.listAll('technical_specs', { sort: 'name' })
    let described = { scenarios: [], outfits: [], speeches: [], companion_speeches: [], technical_specs: [] }
    let rule = 'sem persona'
    if (persona) {
      const arch = persona.archetype || ''
      // Pré-filtro no PB = SUPERCONJUNTO do que eligiblePool aceita; quem decide é ela.
      const archFilter = arch ? `archetype = ${pbQuote(arch)} || archetype = ""` : 'archetype = ""'
      const [scenarios, outfits, speeches] = await Promise.all([
        pb.listAll('scenarios', { filter: andFilters(['status = "active"', archFilter]), sort: 'scenario_code' }),
        pb.listAll('outfits', { filter: andFilters(['status = "active"', archFilter]), sort: 'outfit_code' }),
        // Falas de acompanhante não filtram arquétipo no motor → aqui só status+idioma.
        pb.listAll('speeches', { filter: andFilters(['status = "active"', `language = ${pbQuote(page.language || '')}`]), sort: 'speech_code' }),
      ])
      described = describePool(eligiblePool({ page, persona, scenarios, speeches, outfits, technicalSpecs }), persona)
      rule = `archetype=${arch || '(nenhum)'}; language=${page.language || '(nenhum)'}`
    }

    const usedRows = await pb.listAll('generated_prompts', {
      filter: andFilters([
        `page_id = ${pbQuote(page.id)}`,
        range && `production_date >= ${pbQuote(`${range.from} 00:00:00`)}`,
        range && `production_date <= ${pbQuote(`${range.to} 23:59:59`)}`,
      ]),
      fields: 'scenario_id,outfit_id,speech_id,technical_id',
    })
    const counts = countUsage(usedRows)

    const poolByKind = {
      scenarios: described.scenarios,
      outfits: described.outfits,
      speeches: [...described.speeches, ...described.companion_speeches],
      technical_specs: described.technical_specs,
    }
    const usage = { from: range?.from ?? null, to: range?.to ?? null, prompts: usedRows.length }
    for (const kind of Object.keys(USAGE_KINDS)) {
      const known = new Map((kind === 'technical_specs' ? technicalSpecs : poolByKind[kind]).map(r => [r.id, r]))
      const missing = [...counts[kind].keys()].filter(id => !known.has(id) && PB_ID_RE.test(id))
      for (let i = 0; i < missing.length; i += 50) {
        const chunk = missing.slice(i, i + 50)
        const found = await pb.listAll(USAGE_KINDS[kind].collection, { filter: chunk.map(id => `id = ${pbQuote(id)}`).join(' || ') })
        for (const r of found) if (chunk.includes(r.id)) known.set(r.id, r)
      }
      usage[kind] = usageList(kind, counts[kind], known, new Set(poolByKind[kind].map(r => r.id)))
    }

    const clean = list => list.map(cleanRecord)
    const pool = {
      rule,
      scenarios: clean(described.scenarios),
      outfits: clean(described.outfits),
      speeches: clean(described.speeches),
      companion_speeches: clean(described.companion_speeches),
      technical_specs: clean(described.technical_specs),
    }
    const pool_counts = Object.fromEntries(
      ['scenarios', 'outfits', 'speeches', 'companion_speeches', 'technical_specs'].map(k => [k, pool[k].length]))

    return { page: cleanRecord(page), persona: persona ? cleanRecord(persona) : null, pool, pool_counts, usage }
  }))
```

> `for (const r of found) if (chunk.includes(r.id))` protege contra um PB (ou o fake) que devolva mais do que foi pedido.

- [ ] **Step 5: Rodar todos os testes da API**

Run: `for f in api/__tests__/*.test.js; do node "$f" > /dev/null && echo "ok $f" || echo "FALHOU: $f"; done`
Expected: todos `ok`.

- [ ] **Step 6: Commit**

```bash
git add api/v1/usage.js api/v1/router.js api/__tests__/router.bundle.test.js
git commit -m "feat(api): GET /api/v1/pages/:ref — bundle da página com pool elegível e usage

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_013CUrHF3aQYNQyshx4j313V"
```

---

### Task 10: Montar no `server.js`, Dockerfile e prova no container

**Files:**
- Modify: `api/server.js` (imports no topo; montagem logo após o `app.get('/api/health', …)`), `Dockerfile` (estágio 2), `api/env.example`

**Interfaces:**
- Consumes: `createV1Router` (Task 7), `parseApiKeys` (Task 4), `createPbReader` (Task 5).
- Produces: envs runtime `PF_API_KEYS`, `PB_API_READER_EMAIL`, `PB_API_READER_PASSWORD`.

- [ ] **Step 1: Montar no `server.js`**

Imports, junto aos do topo:

```js
import { createV1Router } from './v1/router.js'
import { parseApiKeys } from './v1/keys.js'
import { createPbReader } from './v1/pbReader.js'
```

Logo depois do handler de `/api/health`, antes do `express.static`:

```js
// API v1 de leitura para agentes e apps (plano 011; contrato em docs/API.md).
// PF_API_KEYS malformada NÃO derruba o app (ele também serve a UI): a v1 fica 503.
let apiKeys = []
try {
  apiKeys = parseApiKeys(process.env.PF_API_KEYS)
} catch (err) {
  console.error(`[api/v1] ${err.message} — API v1 desligada (503)`)
}
if (!apiKeys.length) console.warn('[api/v1] sem chaves válidas em PF_API_KEYS — /api/v1/* responde 503')
app.use('/api/v1', createV1Router({
  keys: apiKeys,
  pb: createPbReader({
    pbUrl: PB_URL,
    email: process.env.PB_API_READER_EMAIL,
    password: process.env.PB_API_READER_PASSWORD,
  }),
}))
```

- [ ] **Step 2: Dockerfile**

No estágio 2, logo depois de `COPY api/server.js ./`:

```dockerfile
# API v1 (plano 011): roteador em /app/v1 e código compartilhado com o front em /src/shared
# (o import relativo '../../src/shared/x.js' de /app/v1 resolve para /src/shared).
COPY api/v1 ./v1
COPY src/shared /src/shared
```

- [ ] **Step 3: `api/env.example`**

Acrescente:

```bash
# API v1 de leitura (plano 011) — docs/API.md
# nome:sha256 por consumidor; gere com: node scripts/api-key.mjs <nome> --out <arquivo>
PF_API_KEYS=
# usuário role=reader no PocketBase (só leitura; NÃO use o reviewer)
PB_API_READER_EMAIL=
PB_API_READER_PASSWORD=
```

- [ ] **Step 4: Prova local fora do container**

Run:
```bash
cd api && PF_API_KEYS="tester:$(node -e "import('./v1/keys.js').then(m=>console.log(m.hashKey('pfk_local')))")" PORT=3999 node server.js &
sleep 2
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3999/api/v1/pages
curl -s -H 'Authorization: Bearer pfk_local' http://127.0.0.1:3999/api/v1/nao-existe
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3999/api/health
kill %1; cd ..
```
Expected: `401`, depois `{"error":{"code":"not_found",…}}`, depois `200`.

Se o shell não aceitar `sleep` em primeiro plano, use `run_in_background` para o servidor e consulte depois.

Prova da env malformada:

```bash
cd api && PF_API_KEYS="lixo" PORT=3998 node server.js
```
Rode em background e consulte. Expected: o log tem `PF_API_KEYS: entrada #1 (sem nome) inválida … API v1 desligada (503)`; `/api/v1/pages` dá `503`; `/api/health` dá `200`.

- [ ] **Step 5: Prova no container (o mesmo Dockerfile do Coolify)**

Run:
```bash
docker build -t pf-api-v1-test . && \
docker run -d --rm --name pf-api-v1-test -p 3997:3050 -e PF_API_KEYS="tester:$(node -e "import('./api/v1/keys.js').then(m=>console.log(m.hashKey('pfk_local')))")" pf-api-v1-test
```
Depois:
```bash
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3997/api/v1/pages
curl -s -H 'Authorization: Bearer pfk_local' -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3997/api/v1/pages
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3997/prompt-factory/
docker logs pf-api-v1-test 2>&1 | tail -5
docker stop pf-api-v1-test
```
Expected:
- `401`;
- `502` (sem `PB_API_READER_*`, o leitor recusa: prova que a rota carregou **dentro do container**, com `/src/shared` resolvido);
- `200`;
- nenhum `ERR_MODULE_NOT_FOUND` no log.

Se não houver Docker local, **pare e reporte**: este passo é o que prova que o container sobe, e não dá para pular.

- [ ] **Step 6: Commit**

```bash
git add api/server.js Dockerfile api/env.example
git commit -m "feat(api): monta /api/v1 no server e copia api/v1 + src/shared para o container

PF_API_KEYS ausente ou malformada deixa só a v1 em 503; a UI segue de pé.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_013CUrHF3aQYNQyshx4j313V"
```

---

### Task 11: PocketBase — papel `reader`, auditoria e smoke (tudo local)

**Files:**
- Create: `deploy/pocketbase/pb_migrations/1700000022_reader_role.js`, `deploy/roles/audit-write-rules.js`, `deploy/roles/smoke-reader.js`
- Modify: `deploy/roles/rules.js` (OWNED: `listRule`/`viewRule`/`createRule` de `pages`, `personas`, `technical_specs`, `generated_prompts`)

**Interfaces:**
- Produces:
  - `role = "reader"` válido em `users`;
  - leitura de reader nas 4 coleções OWNED;
  - criação negada ao reader nas 4 coleções e em `image_prompts`;
  - `node deploy/roles/audit-write-rules.js --expect=pre|post`, com env `PB_URL`, `PB_SUPERUSER_EMAIL`, `PB_SUPERUSER_PASSWORD`;
  - `node deploy/roles/smoke-reader.js`, com env `PB_URL`, `PB_API_READER_EMAIL`, `PB_API_READER_PASSWORD`.

- [ ] **Step 1: Escrever a migration**

`deploy/pocketbase/pb_migrations/1700000022_reader_role.js`:

```js
/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000022_reader_role.js
/*
 * 1700000022_reader_role.js — papel `reader` para a API v1 (plano 011)
 *
 * Date:      2026-10-07
 * PB target: 0.38.x (JSVM migrate API)
 *
 * O usuário `api-reader` (role=reader) é quem a API v1 usa para LER. Esta migration:
 *   1. acrescenta "reader" ao select users.role;
 *   2. deixa o reader LER as coleções OWNED (pages, personas, technical_specs,
 *      generated_prompts) — antes só admin ou dono;
 *   3. FECHA a criação para o reader nas OWNED e em image_prompts. O createRule delas
 *      era `active && body.owner = auth.id`: qualquer usuário ativo cria registro
 *      próprio — e depois edita/apaga, porque é dono. Sem isto o reader escreveria.
 * Catálogos não mudam: o reader já lê (active = true) e escrever já exige admin.
 *
 * Espelho: deploy/roles/rules.js (D-11 — editar os dois juntos). image_prompts não
 * está no rules.js (provisionada por scripts/provision-image-collections.py).
 *
 * FALHA ALTO se uma regra atual não for a esperada: regra divergente = alguém mudou
 * o banco à mão, e reescrever por cima apagaria a mudança em silêncio. Pare e investigue.
 * Idempotente: regra já no valor novo é pulada.
 */
const MID = "1700000022_reader_role";
const OWNED = ["pages", "personas", "technical_specs", "generated_prompts"];
const CREATE_CLOSED = OWNED.concat(["image_prompts"]);

const READ_OLD = '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)';
const READ_NEW = '@request.auth.active = true && (@request.auth.role = "admin" || @request.auth.role = "reader" || owner = @request.auth.id)';
const CREATE_OLD = '@request.auth.active = true && @request.body.owner = @request.auth.id';
const CREATE_NEW = '@request.auth.active = true && @request.auth.role != "reader" && @request.body.owner = @request.auth.id';

function roleValues(users) {
  const field = users.fields.getByName("role");
  const vals = [];
  for (let i = 0; i < field.values.length; i++) vals.push(field.values[i]);
  return { field, vals };
}

function swapRule(col, key, from, to) {
  const cur = col[key];
  if (cur === to) return false;
  if (cur !== from) {
    throw new Error(`[${MID}] ${col.name}.${key} diferente do esperado — pare e investigue. Atual: ${cur}`);
  }
  col[key] = to;
  return true;
}

function findOptional(app, name) {
  try {
    return app.findCollectionByNameOrId(name);
  } catch (e) {
    return null;
  }
}

migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  const { field, vals } = roleValues(users);
  if (vals.indexOf("reader") === -1) {
    field.values = vals.concat(["reader"]);
    app.save(users);
    console.log(`[migration ${MID}] users.role ganhou "reader"`);
  }

  for (const name of OWNED) {
    const col = app.findCollectionByNameOrId(name);
    const a = swapRule(col, "listRule", READ_OLD, READ_NEW);
    const b = swapRule(col, "viewRule", READ_OLD, READ_NEW);
    if (a || b) { app.save(col); console.log(`[migration ${MID}] ${name}: reader lê`); }
  }

  for (const name of CREATE_CLOSED) {
    const col = findOptional(app, name);
    if (!col) { console.log(`[migration ${MID}] ${name} não existe neste banco — pulando`); continue; }
    if (swapRule(col, "createRule", CREATE_OLD, CREATE_NEW)) {
      app.save(col);
      console.log(`[migration ${MID}] ${name}: reader não cria`);
    }
  }
  console.log(`[migration ${MID}] applied`);
}, (app) => {
  for (const name of CREATE_CLOSED) {
    const col = findOptional(app, name);
    if (col && swapRule(col, "createRule", CREATE_NEW, CREATE_OLD)) app.save(col);
  }
  for (const name of OWNED) {
    const col = app.findCollectionByNameOrId(name);
    const a = swapRule(col, "listRule", READ_NEW, READ_OLD);
    const b = swapRule(col, "viewRule", READ_NEW, READ_OLD);
    if (a || b) app.save(col);
  }
  const readers = app.findRecordsByFilter("users", 'role = "reader"', "", 1, 0);
  if (readers.length > 0) {
    throw new Error(`[${MID}] down: ainda há usuário role=reader — apague o api-reader antes`);
  }
  const users = app.findCollectionByNameOrId("users");
  const { field, vals } = roleValues(users);
  field.values = vals.filter(v => v !== "reader");
  app.save(users);
  console.log(`[migration ${MID}] reverted`);
});
```

- [ ] **Step 2: Espelhar em `deploy/roles/rules.js`**

Nas 4 entradas OWNED (`pages`, `personas`, `technical_specs`, `generated_prompts`), troque:

- `listRule` e `viewRule` → `'@request.auth.active = true && (@request.auth.role = "admin" || @request.auth.role = "reader" || owner = @request.auth.id)'`
- `createRule` → `'@request.auth.active = true && @request.auth.role != "reader" && @request.body.owner = @request.auth.id'`

E no topo do arquivo:

```js
// Plano 011 (2026-10-07): papel `reader` (API v1) — lê as OWNED, não cria. Migration 1700000022.
```

- [ ] **Step 3: Escrever a auditoria de regras de escrita**

`deploy/roles/audit-write-rules.js`:

```js
/**
 * audit-write-rules.js — confere create/update/delete de TODAS as coleções contra o
 * esperado, antes (--expect=pre) e depois (--expect=post) da migration 1700000022.
 * Coleção desconhecida ou regra diferente = FAIL: pare e reporte (plano 011 §5.4).
 *
 *   PB_URL=... PB_SUPERUSER_EMAIL=... PB_SUPERUSER_PASSWORD=... node audit-write-rules.js --expect=pre
 */
const UA = 'pf-audit/1.0'
const PB_URL = process.env.PB_URL
const mode = (process.argv.find(a => a.startsWith('--expect=')) || '').split('=')[1]
if (!PB_URL || !['pre', 'post'].includes(mode)) {
  console.error('uso: PB_URL=... PB_SUPERUSER_EMAIL=... PB_SUPERUSER_PASSWORD=... node audit-write-rules.js --expect=pre|post')
  process.exit(2)
}

const A1 = '@request.auth.active = true && @request.auth.role = "admin"'
const A2 = '@request.auth.role = "admin"'
const OWN_C_PRE = '@request.auth.active = true && @request.body.owner = @request.auth.id'
const OWN_C_POST = '@request.auth.active = true && @request.auth.role != "reader" && @request.body.owner = @request.auth.id'
const OWN_U = '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id) && @request.body.owner:isset = false'
const OWN_D = '@request.auth.active = true && (@request.auth.role = "admin" || owner = @request.auth.id)'
const OWN_C = mode === 'pre' ? OWN_C_PRE : OWN_C_POST

const admin = rule => ({ createRule: rule, updateRule: rule, deleteRule: rule })
const owned = { createRule: OWN_C, updateRule: OWN_U, deleteRule: OWN_D }
const EXPECTED = {
  users: {
    createRule: A1, deleteRule: A1,
    updateRule: '@request.auth.active = true && (@request.auth.role = "admin" || (id = @request.auth.id && @request.body.role:isset = false && @request.body.active:isset = false))',
  },
  pages: owned, personas: owned, technical_specs: owned, generated_prompts: owned, image_prompts: owned,
  scenarios: admin(A1), outfits: admin(A1), speeches: admin(A1), competitor_refs: admin(A1), posting_slots: admin(A1),
  image_specs: admin(A1), image_gestures: admin(A1), image_slots: admin(A1), image_scenes: admin(A1), image_outfits: admin(A1),
  ai_prompts: admin(A2), ai_providers: admin(A2), ai_reviewer_config: admin(A2), export_templates: admin(A2),
}

const auth = await fetch(`${PB_URL}/api/collections/_superusers/auth-with-password`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': UA },
  body: JSON.stringify({ identity: process.env.PB_SUPERUSER_EMAIL, password: process.env.PB_SUPERUSER_PASSWORD }),
})
if (!auth.ok) { console.error(`login superuser falhou: HTTP ${auth.status}`); process.exit(2) }
const { token } = await auth.json()
const r = await fetch(`${PB_URL}/api/collections?perPage=200`, { headers: { Authorization: token, 'User-Agent': UA } })
const { items } = await r.json()

let fail = 0
for (const c of items) {
  if (c.name.startsWith('_')) continue
  const exp = EXPECTED[c.name]
  if (!exp) { console.error(`FAIL: coleção não prevista: ${c.name}`); fail++; continue }
  for (const k of ['createRule', 'updateRule', 'deleteRule']) {
    if (c[k] !== exp[k]) { console.error(`FAIL: ${c.name}.${k}\n  esperado: ${exp[k]}\n  atual:    ${c[k]}`); fail++ }
  }
}
const missing = Object.keys(EXPECTED).filter(n => !items.some(c => c.name === n))
if (missing.length) console.log(`aviso: coleções esperadas ausentes neste banco: ${missing.join(', ')}`)
console.log(fail ? `\n${fail} divergência(s) — PARE e reporte` : `\nOK (${mode}): nenhuma regra de escrita deixa o reader escrever`)
process.exit(fail ? 1 : 0)
```

- [ ] **Step 4: Escrever o smoke do reader**

`deploy/roles/smoke-reader.js`:

```js
/**
 * smoke-reader.js — prova que o api-reader LÊ e NÃO ESCREVE (plano 011 §5.4).
 *   PB_URL=... PB_API_READER_EMAIL=... PB_API_READER_PASSWORD=... node smoke-reader.js
 * Se uma escrita indevida passar, o registro criado é apagado na hora e o smoke reprova.
 */
const UA = 'pf-smoke-reader/1.0'
const PB_URL = process.env.PB_URL
if (!PB_URL || !process.env.PB_API_READER_EMAIL) {
  console.error('uso: PB_URL=... PB_API_READER_EMAIL=... PB_API_READER_PASSWORD=... node smoke-reader.js')
  process.exit(2)
}
let pass = 0, fail = 0
const ok = (label, cond, extra = '') => {
  if (cond) { console.log('PASS:', label); pass++ } else { console.error('FAIL:', label, extra); fail++ }
}

const a = await fetch(`${PB_URL}/api/collections/users/auth-with-password`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': UA },
  body: JSON.stringify({ identity: process.env.PB_API_READER_EMAIL, password: process.env.PB_API_READER_PASSWORD }),
})
ok('reader faz login', a.ok, `HTTP ${a.status}`)
if (!a.ok) process.exit(1)
const { token, record: me } = await a.json()
ok('reader tem role=reader e active', me.role === 'reader' && me.active === true, JSON.stringify({ role: me.role, active: me.active }))
const H = { Authorization: token, 'User-Agent': UA, 'Content-Type': 'application/json' }
const call = (method, path, body) => fetch(`${PB_URL}${path}`, { method, headers: H, body: body && JSON.stringify(body) })

for (const c of ['pages', 'personas', 'technical_specs', 'generated_prompts', 'scenarios', 'outfits', 'speeches']) {
  const r = await call('GET', `/api/collections/${c}/records?perPage=1`)
  const d = r.ok ? await r.json() : null
  ok(`lê ${c}`, r.ok && d.totalItems >= 0, `HTTP ${r.status}`)
}

for (const c of ['pages', 'personas', 'technical_specs', 'generated_prompts', 'image_prompts']) {
  const r = await call('POST', `/api/collections/${c}/records`, { owner: me.id, page_name: 'smoke-reader', persona_name: 'smoke', name: 'smoke', final_prompt: 'smoke' })
  if (r.ok) {
    const rec = await r.json()
    await call('DELETE', `/api/collections/${c}/records/${rec.id}`)
    ok(`NÃO cria em ${c}`, false, '(criou e foi apagado agora)')
  } else {
    ok(`NÃO cria em ${c}`, r.status === 400 || r.status === 403 || r.status === 404, `HTTP ${r.status}`)
  }
}

const sc = await (await call('GET', '/api/collections/scenarios/records?perPage=1')).json()
if (sc.items?.[0]) {
  const s = sc.items[0]
  const r = await call('PATCH', `/api/collections/scenarios/records/${s.id}`, { scenario_name: s.scenario_name })
  ok('NÃO edita scenarios', !r.ok, `HTTP ${r.status}`)
}
const ru = await call('PATCH', `/api/collections/users/records/${me.id}`, { role: 'admin' })
ok('NÃO se promove a admin', !ru.ok, `HTTP ${ru.status}`)

console.log(`\nResult: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
```

- [ ] **Step 5: Testar migration + auditoria + smoke num PB descartável local**

O PB descartável roda **todas** as migrations do repo num banco virgem. Run:

```bash
docker run -d --rm --name pf-pb-mig -p 18090:8080 \
  -v "$PWD/deploy/pocketbase/pb_migrations:/app/pb_migrations" coollabsio/pocketbase:0.38.2
```

Espere ~5 s (via Monitor ou `run_in_background`) e rode:

```bash
docker logs pf-pb-mig 2>&1 | grep -E "1700000022|Error|error" | head -20
docker exec pf-pb-mig /app/pocketbase superuser upsert su@pf.local 'Senha-local-123'
```

Expected:
- o log mostra `users.role ganhou "reader"`, `pages: reader lê` e `image_prompts não existe neste banco — pulando`, sem `Error`;
- se o comando `superuser upsert` não existir nesse caminho, use `docker exec pf-pb-mig ls /app` e ajuste o caminho do binário.

Criar o reader e uma página de admin no banco descartável:

```bash
B=http://127.0.0.1:18090
SU=$(curl -s -X POST $B/api/collections/_superusers/auth-with-password -H 'Content-Type: application/json' \
  -d '{"identity":"su@pf.local","password":"Senha-local-123"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["token"])')
curl -s -X POST $B/api/collections/users/records -H "Authorization: $SU" -H 'Content-Type: application/json' \
  -d '{"email":"api-reader@pf.local","password":"Reader-local-123","passwordConfirm":"Reader-local-123","role":"reader","active":true,"name":"API reader"}' | head -c 200; echo
```

Rodar a auditoria e o smoke:

```bash
cd deploy/roles && npm ci --no-audit --no-fund
PB_URL=$B PB_SUPERUSER_EMAIL=su@pf.local PB_SUPERUSER_PASSWORD='Senha-local-123' node audit-write-rules.js --expect=post
PB_URL=$B PB_API_READER_EMAIL=api-reader@pf.local PB_API_READER_PASSWORD='Reader-local-123' node smoke-reader.js
cd ../..
```

Expected:
- a auditoria imprime `aviso: coleções esperadas ausentes` (as de imagem e outras que não estão em migrations) e termina `OK (post)`. Se acusar coleção **não prevista** que exista nas migrations, acrescente-a ao `EXPECTED` com a regra que a migration dela define, e anote no commit;
- o smoke termina `0 failed`.

Rodar o `down` e conferir que ele recusa enquanto o reader existir:

```bash
docker exec pf-pb-mig /app/pocketbase migrate down 1 2>&1 | tail -3
```
Expected: erro `ainda há usuário role=reader`.

```bash
docker stop pf-pb-mig
```

- [ ] **Step 6: Commit**

```bash
git add deploy/pocketbase/pb_migrations/1700000022_reader_role.js deploy/roles/rules.js deploy/roles/audit-write-rules.js deploy/roles/smoke-reader.js
git commit -m "feat(pb): papel reader (lê OWNED, não cria) + auditoria de regras e smoke do api-reader

Fecha também o createRule das OWNED e de image_prompts para o reader: sem isso
qualquer usuário ativo cria registro próprio. Migration falha alto em regra divergente.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_013CUrHF3aQYNQyshx4j313V"
```

---

### Task 12: Documentação (API.md, CLAUDE.md, ESTADO.md, spec)

**Files:**
- Create: `docs/API.md`
- Modify: `CLAUDE.md` (seção "Ambientes"), `docs/ESTADO.md` (seção nova no fim), `docs/plans/011-api-leitura-agentes.md` (status + desvios)

- [ ] **Step 1: Escrever `docs/API.md`**

````markdown
# API v1 de leitura — prompt-factory

Para agentes e apps do Alex. Só leitura, JSON, chave por consumidor.

- **Base:** `https://prompt-factory.readclarito.com/api/v1/`
- **Auth:** `Authorization: Bearer pfk_...` (chave por consumidor; peça ao Alex).
- **User-Agent obrigatório e próprio** (ex.: `meu-agente/1.0`). O Cloudflare bloqueia `Python-urllib` e outros UAs padrão de biblioteca (erro 1010/403).
- Todas as rotas são `GET`. Erro: `{"error":{"code":"...","message":"..."}}`.

```bash
PF="https://prompt-factory.readclarito.com/api/v1"
H=(-H "Authorization: Bearer $(head -1 ~/.secrets/pf-api-key-agentes-prod)" -A 'meu-agente/1.0')
```

## Rotas

### Catálogos

| Rota | Filtros (igualdade) |
|---|---|
| `pages` | `status` |
| `personas` | `status`, `archetype` |
| `scenarios` | `status`, `archetype` |
| `outfits` | `status`, `archetype` |
| `speeches` | `status`, `archetype`, `language` |
| `technical-specs` | `status` |

- Paginação: `page` (padrão 1) e `perPage` (padrão 100, máx. 500).
- Resposta: `{items, page, perPage, totalItems, totalPages}`.
- `?archetype=` vazio devolve os **genéricos** (sem arquétipo).
- Em `pages`, cada item traz `persona: {id, persona_code, persona_name, archetype}` ou `null`.

```bash
curl -s "${H[@]}" "$PF/pages?status=active"
curl -s "${H[@]}" "$PF/speeches?language=Spanish&archetype=ranchero&perPage=500"
```

### Prompts de vídeo por página e datas

`GET prompts?from=YYYY-MM-DD&to=YYYY-MM-DD[&page=<id ou nome exato>][&status=a,b]`

- `from`/`to` são obrigatórios e inclusivos (sobre a data de produção).
- Sem `page`: todas as páginas.
- Por padrão exclui `rejected`. Valores de `status`: `generated`, `video_ready`, `posted`, `rejected`.
- Ordem: página → data → horário do slot.

```bash
curl -s "${H[@]}" "$PF/prompts?from=2026-10-10&to=2026-10-14&page=El%20Caballero"
```

```json
{
  "from": "2026-10-10", "to": "2026-10-14",
  "page": {"id": "9301fztll2qca15", "page_name": "El Caballero"},
  "count": 1,
  "items": [{
    "code": "c_abc123def456ghi", "page": "El Caballero", "title": "¿Crees en segundas oportunidades?",
    "caption": "…", "datetime": "2026-10-14T19:30", "type": "reel", "ai": 1,
    "status": "video_ready", "production_date": "2026-10-14", "post_slot": "19:30#1",
    "persona": "@handle\n…", "cenario": "…", "wardrobe": "…", "speech": "…", "technical": "…", "negative": "…",
    "refs": {"page_id": "…", "persona_id": "…", "scenario_id": "…", "outfit_id": "…", "speech_id": "…", "technical_id": "…"}
  }]
}
```

- Os 7 primeiros campos são **idênticos** ao botão "JSON-legenda" da Fila de Produção (mesma implementação: `src/shared/manifest.js`).
- `code` = `c_<id do PocketBase>`: é a chave que amarra legenda ↔ vídeo ↔ post no yesbot.
- `datetime` não tem fuso: o yesbot aplica o fuso da página.

### Bundle da página

`GET pages/<id ou nome exato>[?from=YYYY-MM-DD&to=YYYY-MM-DD]`

```bash
curl -s "${H[@]}" "$PF/pages/El%20Caballero"
```

Devolve `{page, persona, pool, pool_counts, usage}`.

**`pool`: o que o motor PODE usar nesta página.** É um limite superior: na geração, o motor ainda filtra por emoção, intensidade e formalidade do slot, e deduplica.

- `scenarios` e `outfits`: os ativos do arquétipo da persona. Se não houver nenhum, os genéricos. `match` diz qual dos dois.
- `speeches`: ativas, no idioma da página, sem as de acompanhante. Vêm as do arquétipo (`match: "archetype"`) e as genéricas (`match: "generic"`), que o motor usa quando as do arquétipo acabam.
- `companion_speeches`: falas de acompanhante (filha, mãe…), com `speech_role`.
- `technical_specs`: as ativas. A escolha real é pelo tipo de cena.
- `rule`: a regra aplicada, por exemplo `archetype=ranchero; language=Spanish`, ou `sem persona`.

**`usage`: o que de fato saiu.** Agrega os prompts gerados da página (histórico todo, ou a faixa `from`/`to`). Cada item vem como `{id, code, name, count, in_pool}`, ordenado por `count`.

- `in_pool: false` quer dizer que o item foi usado mas saiu do pool (foi inativado ou mudou de arquétipo).
- `code` e `name` `null` quer dizer que o registro foi apagado.

## Erros

| HTTP | code | Quando |
|---|---|---|
| 400 | `bad_request` | parâmetro inválido, repetido ou faltando |
| 400 | `ambiguous_page` | nome casa com mais de uma página (use o id) |
| 401 | `unauthorized` | sem chave / chave errada |
| 404 | `page_not_found` | página não existe (`GET pages` lista os nomes) |
| 404 | `not_found` | rota inexistente |
| 500 | `internal_error` | bug da API |
| 502 | `upstream_error` | banco indisponível; tente de novo |
| 503 | `api_disabled` | API desligada no servidor |

## Operação (Alex)

- **Chave nova:** `node scripts/api-key.mjs <nome> --out ~/.secrets/pf-api-key-<nome>-<ambiente>`. Isso imprime a linha `nome:hash`. Acrescente-a à env `PF_API_KEYS` do app no Coolify (separadas por vírgula) e dê restart.
- **Revogar:** tire a linha de `PF_API_KEYS` e dê restart.
- O leitor do PB é o usuário `api-reader` (`role=reader`), com envs `PB_API_READER_EMAIL`/`PB_API_READER_PASSWORD`. As credenciais ficam em `~/.secrets/pb-api-reader-{staging,prod}.env`.
- Prova de só leitura: `deploy/roles/smoke-reader.js`. Auditoria das regras: `deploy/roles/audit-write-rules.js`.
- Spec e plano: `docs/plans/011-api-leitura-agentes.md` e `.plan.md`.
````

- [ ] **Step 2: `CLAUDE.md` do projeto**

Na seção "Ambientes", depois da linha sobre `VITE_PB_URL`:

```markdown
- **API v1 de leitura** (agentes/yesbot): `https://prompt-factory.readclarito.com/api/v1/*`, contrato em **`docs/API.md`**. Envs runtime: `PF_API_KEYS` (`nome:sha256`, gerar com `scripts/api-key.mjs`), `PB_API_READER_EMAIL`/`PB_API_READER_PASSWORD` (usuário `role=reader`, só leitura). Lógica compartilhada com o front em `src/shared/` (o Dockerfile copia para `/src/shared`): mudar manifesto ou pool lá muda app **e** API.
```

- [ ] **Step 3: `docs/ESTADO.md`**

No fim do arquivo, uma seção nova. As linhas ficam com "(pendente rollout)" até a Tarefa 13 confirmar:

```markdown
## API v1 de leitura (plano 011)

| # | Fato | Como reconferir |
|---|---|---|
| A1 | `/api/v1` de pé na prod e protegido (pendente rollout) | `curl -s -A pf-estado/1.0 -o /dev/null -w '%{http_code}' https://prompt-factory.readclarito.com/api/v1/pages` → `401` |
| A2 | Chave dos agentes lê prompts (pendente rollout) | `curl -s -A pf-estado/1.0 -H "Authorization: Bearer $(head -1 ~/.secrets/pf-api-key-agentes-prod)" "https://prompt-factory.readclarito.com/api/v1/prompts?from=$(date +%F)&to=$(date +%F)" \| python3 -c 'import sys,json;print(json.load(sys.stdin)["count"])'` → número ≥ 0 |
| A3 | `api-reader` só lê (pendente rollout) | `cd deploy/roles && PB_URL=https://prompt-factory-pb.readclarito.com $(cat ~/.secrets/pb-api-reader-prod.env \| xargs) node smoke-reader.js` → `0 failed` |
```

- [ ] **Step 4: Sincronizar a spec**

Em `docs/plans/011-api-leitura-agentes.md`:

1. Status: `implementada (código); rollout em andamento — ver 011-api-leitura-agentes.plan.md, Tarefa 13`.
2. §4.1: acrescente as linhas `500 internal_error`, `404 not_found` e "parâmetro repetido" no `bad_request`.
3. §4.3: acrescente "`?archetype=` vazio = genéricos".
4. §4.5, `technical_specs`: troque "todas as specs com `status = active` (ou sem status)" por "`status === 'active'` (o mesmo critério do motor)".
5. §5.2/§5.5: troque `api/v1.js` por `api/v1/` (`keys.js`, `pbReader.js`, `query.js`, `usage.js`, `router.js`) e `COPY api/v1.js ./` por `COPY api/v1 ./v1`.
6. §5.3: acrescente `--out <arquivo>` ao `scripts/api-key.mjs` e a frase "env malformada não derruba o app: a v1 fica 503".

- [ ] **Step 5: Commit**

```bash
git add docs/API.md CLAUDE.md docs/ESTADO.md docs/plans/011-api-leitura-agentes.md
git commit -m "docs(api): contrato da API v1 para agentes, envs no CLAUDE.md, linhas no ESTADO e spec sincronizada

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_013CUrHF3aQYNQyshx4j313V"
```

---

### Task 13: Rollout (cada passo ⛔ exige aprovação explícita do Alex)

**Esta tarefa não é delegável a subagente.** Quem executa é a sessão principal, falando com o Alex. Antes de cada ⛔, mostre o que vai rodar e espere o "pode".

Atalhos:

```bash
CDRU() { ssh alex@druska "docker exec coolify-db psql -U coolify -tAc \"$1\""; }
CCON() { ssh contabo "docker exec coolify-db psql -U coolify -tAc \"$1\""; }
```

- [ ] **Step 1: Pré-checagem (só leitura, sem ⛔)**

```bash
for f in src/shared/__tests__/*.test.js src/lib/__tests__/*.test.js api/__tests__/*.test.js; do node "$f" > /dev/null || echo "FALHOU: $f"; done
npm run build
git status --short
git log --oneline origin/main..main
CCON "SELECT git_commit_sha FROM applications WHERE uuid='marv90lu59ix8894wbjzqaqe'"
CCON "SELECT substring(commit,1,8),status,created_at FROM application_deployment_queues WHERE application_id='6' ORDER BY created_at DESC LIMIT 1"
```

Mostre ao Alex:
1. testes e build verdes;
2. os commits locais que vão subir;
3. **quantos commits a prod está atrás** de `origin/main`: `git log --oneline <commit-da-prod>..origin/main | wc -l`, mais a lista. O deploy de prod leva tudo isso junto.

- [ ] **Step 2: ⛔ Staging PB — auditoria, migration, reader, smoke**

1. Auditoria `--expect=pre` contra `https://staging-prompt-factory-pb.readclarito.com`, com `~/.secrets/pb-superuser-staging.env`. Qualquer FAIL: **pare e reporte**, não aplique.
2. Aplicar a migration conforme `deploy/pocketbase/README.md` (seção "Apply"):
   ```bash
   CTR=$(ssh alex@druska "docker ps --format '{{.Names}}' | grep s85n1n1l759rw79ochoq813f | head -1")
   scp deploy/pocketbase/pb_migrations/1700000022_reader_role.js alex@druska:/tmp/
   ssh alex@druska "docker cp /tmp/1700000022_reader_role.js $CTR:/app/pb_migrations/ && docker restart $CTR"
   ssh alex@druska "docker logs --since 2m $CTR 2>&1 | grep 1700000022"
   ```
   Expected: `applied`, sem `diferente do esperado`.
3. Auditoria `--expect=post` → `OK (post)`.
4. Criar o reader com senha gerada, gravada só no arquivo:
   ```bash
   P=$(openssl rand -base64 24 | tr -d '/+=')
   umask 077
   printf 'PB_API_READER_EMAIL=api-reader@pf.local\nPB_API_READER_PASSWORD=%s\n' "$P" > ~/.secrets/pb-api-reader-staging.env
   ```
   Depois, `POST /api/collections/users/records` com o token de superuser de staging (`role:"reader"`, `active:true`), no mesmo formato da Tarefa 11, Step 5, com `User-Agent: pf-rollout/1.0`.
5. `smoke-reader.js` contra staging → `0 failed`.

- [ ] **Step 3: ⛔ Staging app — chaves, envs e push**

1. Gerar as chaves de **staging**:
   ```bash
   node scripts/api-key.mjs agentes --out ~/.secrets/pf-api-key-agentes-staging
   node scripts/api-key.mjs yesbot --out ~/.secrets/pf-api-key-yesbot-staging
   ```
   Monte `PF_API_KEYS` com as duas linhas impressas, separadas por vírgula.
2. Criar as 3 envs runtime (`is_buildtime=false`) no app `nlcuerhphhsx5colix4qteam`, pela UI do Coolify do druska ou por `POST /api/v1/applications/nlcuerhphhsx5colix4qteam/envs` **uma vez por chave**. Depois confira:
   ```bash
   CDRU "SELECT key, count(*) FROM environment_variables WHERE key IN ('PF_API_KEYS','PB_API_READER_EMAIL','PB_API_READER_PASSWORD') GROUP BY key"
   ```
   Expected: 3 linhas, cada uma com `1`. Se houver duplicata, apague a extra pela UI antes de seguir.
3. `git push origin main`. **Só push, nenhuma chamada de API neste ciclo.** Acompanhe:
   ```bash
   CDRU "SELECT is_webhook,is_api,substring(commit,1,8),status,created_at FROM application_deployment_queues WHERE application_id='11' ORDER BY created_at DESC LIMIT 3"
   ```
   Expected: 1 deploy `is_webhook=t` do HEAD, terminando `finished`. Se falhar por build flaky: `git commit --allow-empty` + push, nunca a API.
4. Saúde: `ssh alex@druska "docker ps | grep nlcuerhphhsx5colix4qteam"` mostra 1 container; `curl -s -o /dev/null -w '%{http_code}' -A pf-rollout/1.0 https://staging-prompt-factory.readclarito.com/` dá `302`.
5. Exercitar todas as rotas com a chave de staging (base `https://staging-prompt-factory.readclarito.com/api/v1`):
   - sem chave → `401`;
   - `pages` → itens sem `owner`;
   - `speeches?perPage=1` → `200`;
   - `prompts?from=<hoje-7>&to=<hoje>` → `count`;
   - `pages/<uma página ativa>` → `pool_counts` não zerado e `usage.prompts`.

   Mostre ao Alex um trecho de cada.

- [ ] **Step 4: ⛔ Prod PB — auditoria, migration, reader, smoke**

Os mesmos passos do Step 2, contra `https://prompt-factory-pb.readclarito.com`:
- superuser: `~/.secrets/pb-superuser-prod.env`;
- container: `ssh contabo "docker ps --format '{{.Names}}' | grep liz97qc5hfu9gnvm12fk4qtd"`;
- secrets do reader: `~/.secrets/pb-api-reader-prod.env`.

Auditoria `pre` com FAIL → **pare**. A migration é compatível com o app atual, então pode vir antes do app.

- [ ] **Step 5: ⛔ Prod app — chaves, envs, deploy pela API**

1. Chaves de **prod** (`...-prod`), como no Step 3.1.
2. As 3 envs no app `marv90lu59ix8894wbjzqaqe` (Coolify do Contabo) + a mesma conferência de 1 linha por chave, com `CCON`.
3. Conferir que não há deploy em voo:
   ```bash
   CCON "SELECT status FROM application_deployment_queues WHERE application_id='6' ORDER BY created_at DESC LIMIT 1"
   ```
   Expected: `finished` ou `failed`, nunca `queued`/`in_progress`.
4. Deploy (prod é só API; nenhum push neste ciclo):
   ```bash
   curl -s -A pf-rollout/1.0 -H "Authorization: Bearer $(head -1 ~/.secrets/coolify-contabo.token)" \
     "https://coolify.readclarito.com/api/v1/deploy?uuid=marv90lu59ix8894wbjzqaqe"
   ```
5. Acompanhar até `finished`. Depois:
   - `ssh contabo "docker ps | grep marv90lu59ix8894wbjzqaqe"` mostra 1 container;
   - `curl -s -o /dev/null -w '%{http_code}' -A pf-rollout/1.0 https://prompt-factory.readclarito.com/prompt-factory/` dá `200`.
6. **Verificação por conteúdo.** Escolha com o Alex um dia e uma página com prompts. O Alex baixa o "JSON-legenda" desse filtro na Fila de Produção (ou faça isso pelo skill `playwright`), e então:
   ```bash
   diff <(jq -S 'map({code,page,title,caption,datetime,type,ai}) | sort_by(.code)' legenda-<dia>.json) \
        <(curl -s -A pf-rollout/1.0 -H "Authorization: Bearer $(head -1 ~/.secrets/pf-api-key-agentes-prod)" \
            "https://prompt-factory.readclarito.com/api/v1/prompts?from=<dia>&to=<dia>&page=<id>" \
          | jq -S '.items | map({code,page,title,caption,datetime,type,ai}) | sort_by(.code)')
   ```
   Expected: diff vazio. Se o export do app tiver filtro de status ativo na tela, alinhe com `&status=` antes de comparar.

- [ ] **Step 6: Fechar**

1. `docs/ESTADO.md`: rode os comandos A1–A3 e troque "(pendente rollout)" pela data e pelo resultado medido. Commit e push. **Atenção:** esse push deploya o staging. Não chame a API neste ciclo e espere terminar.
2. Entregar ao Alex os caminhos das chaves:
   - `~/.secrets/pf-api-key-agentes-prod` e `~/.secrets/pf-api-key-yesbot-prod` (prod);
   - os `-staging` (staging).

   Configurar o yesbot para consumir a API é um trabalho separado, no repo dele.
3. Lembrar ao Alex: as chaves de staging morrem junto com o druska quando a TODO-DEPLOY-01 aposentar o staging.

---

## Self-review (feito ao escrever)

- **Cobertura da spec:**
  - §4.1–4.5 → Tasks 6–9; §5.1 → Tasks 1–3; §5.2 → Tasks 5, 7–9; §5.3 → Task 4; §5.4 → Task 11; §5.5 → Task 10; §5.6 → Task 12;
  - §6 → testes em cada tarefa + golden (Task 3) + container (Task 10); §7 → Task 13;
  - §8: a divergência fica coberta pelo oráculo, o motor pelo golden, a chave pela revogação, a regra do leitor pelo smoke e pelo ESTADO A3, e a prod atrasada pela Task 13 Step 1.
- **Nomes consistentes entre tarefas:**
  - `eligiblePool` → `{poolScenarios, scenariosMatch, matchSpeeches, fallbackSpeeches, companionSpeeches, poolOutfits, outfitsMatch, activeTechSpecs}` (Tasks 3, 9);
  - `describePool(pool, persona)` (3, 9);
  - `buildManifestItem(p, pageName)` e `buildPromptItem(p, {pageName, persona})` (2, 8);
  - `createV1Router({keys, pb, log})` (7–10);
  - `createPbReader({pbUrl, email, password, fetchImpl, now})` (5, 10);
  - `parseApiKeys` / `hashKey` (4, 10, 13).
- **Review Focus:**
  1. injeção → Tasks 6 e 7;
  2. datas → Task 6 (+ 400 na Task 8);
  3. página sem persona → Task 9;
  4. login concorrente → Task 5;
  5. env malformada → Task 4 (parse) + Task 10, Step 4.
