# 011 — API de leitura para os agentes: plano de implementação (v2, enxuto)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** os agentes do Alex leem páginas, personas, cenários, falas, roupas, specs e prompts do PF em JSON, com uma chave gerada numa tela do próprio PF.

**Architecture:**
- **Tela `/api-keys`:** gera a chave no browser e grava só o sha256 na coleção `api_keys`.
- **`api/v1/`:** rotas `GET` montadas no Express que já existe. Conferem a chave contra `api_keys` (cache de 60 s) e leem o PB com um usuário de serviço.
- **`src/shared/manifest.js`:** o JSON-legenda, compartilhado com o botão do app.

**Tech Stack:** Node 20 ESM, Express 4, PocketBase 0.38.2 (REST cru no servidor), React/Vite, testes Node puros.

**Spec:** `docs/plans/011-api-leitura-agentes.md` (v2).

## Global Constraints

- Ação externa (PB de staging/prod, Coolify, push, deploy) só com OK do Alex na hora. Só a Tarefa 6 tem ação externa.
- Commits com caminhos explícitos. **Nunca `git add -A`**: `package.json`, `package-lock.json`, `.claude/` e `.mcp.json` estão alterados por fora e não são desta feature.
- Rodapé dos commits:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_013CUrHF3aQYNQyshx4j313V
  ```
- `src/lib/promptEngine.js` **não é editado**.
- `src/shared/*.js`: sem React, sem `pocketbase`, sem `import.meta.env`. A API importa esses arquivos em Node.
- Push OU API no Coolify, nunca os dois no mesmo ciclo. Token: `head -1 ~/.secrets/coolify-<host>.token`.
- Scripts contra `readclarito.com` sempre com `User-Agent` próprio.
- Erro da API: `{"error":{"code","message"}}`, sem vazar senha, token ou chave.

## Review Focus

1. **Chave recém-gerada na tela** tem que funcionar no mesmo minuto, sem esperar o cache de 60 s. Teste na Tarefa 3.
2. **Chave revogada** para de funcionar em até 60 s. Teste na Tarefa 3.
3. **Injeção no filtro do PB** por `?archetype=`/`?language=`/`?status=` (aspas, `||`): o valor fica preso nas aspas. Teste na Tarefa 3.
4. **Datas impossíveis** (`2026-02-30`, só `from`, `from > to`) dão 400 com motivo. Teste na Tarefa 4.
5. **Página sem persona** no bundle dá 200 com `persona: null` e pool vazio, nunca 500. Teste na Tarefa 4.

## Arquivos

| Arquivo | Para quê |
|---|---|
| `src/shared/{package.json, dates.js, personaText.js, blocks.js, manifest.js}` | JSON-legenda + blocos do prompt (fonte única app/API) |
| `src/shared/__tests__/manifest.test.js` | oráculo congelado do JSON-legenda |
| `deploy/pocketbase/pb_migrations/1700000022_api_keys.js` | coleção `api_keys` (só admin) |
| `src/lib/apiKeyGen.js` + `src/lib/__tests__/apiKeyGen.test.js` | gerar chave + sha256 (browser e Node) |
| `src/pages/ApiKeys.jsx` | a tela |
| `api/v1/pb.js` | login do usuário de serviço + `list`/`listAll`/`getOne`/`patch` |
| `api/v1/pool.js` | regra do pool (cópia da regra do motor) + contagem do usage |
| `api/v1/router.js` | chave, validação e todas as rotas |
| `api/__tests__/v1.test.js` | testes da API com PB falso |
| `docs/API.md` | o que um agente precisa saber |

Modificados: `src/lib/dates.js`, `src/lib/personaText.js`, `src/lib/exportUtils.js`, `src/pages/ProductionQueue.jsx`, `src/App.jsx`, `src/components/Layout.jsx`, `api/server.js`, `api/env.example`, `Dockerfile`, `CLAUDE.md`.

---

### Task 1: JSON-legenda em `src/shared/` (fonte única app + API)

**Files:**
- Create: `src/shared/package.json`, `src/shared/dates.js`, `src/shared/personaText.js`, `src/shared/blocks.js`, `src/shared/manifest.js`, `src/shared/__tests__/manifest.test.js`
- Modify: `src/lib/dates.js`, `src/lib/personaText.js`, `src/lib/exportUtils.js` (bloco "JSON-vídeos export": `stripWrappingQuotes`, `parsePromptBlocks`, `buildPersonaField`), `src/pages/ProductionQueue.jsx`

**Interfaces:**
- Produces (`src/shared/manifest.js`):
  - `sceneCode(p)`, `slotMinutes(p)`, `extractCaption(text)`, `getCaption(p)`, `formatDatetimeIso(p)`, `captionTitle(p)`, `titleHook(p)`
  - `buildManifestItem(p, pageName) → {code, page, title, caption, datetime, type:'reel', ai:1}`
  - `buildPromptItem(p, {pageName, persona}) → manifesto + {status, production_date, post_slot, persona, cenario, wardrobe, speech, technical, negative, refs:{page_id, persona_id, scenario_id, outfit_id, speech_id, technical_id}}`
- Produces: `pbDateOnly` (`src/shared/dates.js`), `parsePromptBlocks`, `buildPersonaField` (`src/shared/blocks.js`), `personaAppearance` (`src/shared/personaText.js`). Os caminhos antigos em `src/lib/` reexportam.

- [ ] **Step 1: Escrever o teste (oráculo congelado)**

`src/shared/__tests__/manifest.test.js`:

```js
/**
 * manifest.test.js — o JSON-legenda tem UMA implementação (plano 011).
 * Node-puro — rode: node src/shared/__tests__/manifest.test.js
 *
 * O ORÁCULO é cópia LITERAL das funções que viviam dentro de ProductionQueue.jsx antes
 * da extração. Se buildManifestItem divergir dele, o botão do app e a API passaram a
 * dizer coisas diferentes ao yesbot.
 */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { slotMinutes, titleHook, buildManifestItem, buildPromptItem } from '../manifest.js'
import { parsePromptBlocks, buildPersonaField } from '../blocks.js'

let pass = 0, fail = 0
function test(label, fn) {
  try { fn(); console.log('PASS:', label); pass++ }
  catch (e) { console.error('FAIL:', label, '\n  ', e.message); fail++ }
}

const oracle = (() => {
  const pbDateOnly = v => (v ? String(v).slice(0, 10) : '')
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
    if (idx !== -1) return prompt.substring(idx + legacyMarker.length).trim()
    return null
  }
  const getCaption = p => p.caption || extractCaption(p.final_prompt) || ''
  function formatDatetimeIso(p) {
    const date = pbDateOnly(p.production_date)
    const time = (p.post_slot || '').split('#')[0]
    return time ? `${date}T${time}` : date
  }
  const captionTitle = p => (getCaption(p) || '').split(/\s+/).filter(Boolean).slice(0, 4).join(' ')
  function titleHook(p) {
    const caption = getCaption(p) || ''
    const inverted = caption.match(/¿[^?]*\?/)
    if (inverted) return inverted[0].trim()
    const question = caption.match(/[^.?!¿¡\n]*\?/)
    if (question && question[0].trim()) return question[0].trim()
    return captionTitle(p)
  }
  return p => ({ code: `c_${p.id}`, page: 'Pág', title: titleHook(p), caption: getCaption(p), datetime: formatDatetimeIso(p), type: 'reel', ai: 1 })
})()

const FIXTURES = [
  { id: 'a1', caption: 'Hola. ¿Me extrañaste hoy? Escríbeme.', production_date: '2026-10-14 00:00:00.000Z', post_slot: '19:30#1' },
  { id: 'a2', caption: '', final_prompt: 'x\n\n**📱 LEGENDA PARA O REELS:**\n¿Crees en segundas oportunidades?\n---\nlixo', production_date: '2026-10-14', post_slot: '08:00#2' },
  { id: 'a3', final_prompt: 'x\n**legenda_instagram:** Legado sem pergunta aqui', production_date: '2026-10-15', post_slot: '' },
  { id: 'a4', final_prompt: 'sem legenda', production_date: '2026-10-15', post_slot: '14:00#1' },
  { id: 'a5', caption: 'Dime la verdad, tú también lo sientes?', production_date: '2026-10-16', post_slot: '16:30#3' },
  { id: 'a6', caption: 'Uma frase sem pergunta nenhuma aqui', production_date: '', post_slot: '20:00#1' },
]
for (const p of FIXTURES) {
  test(`buildManifestItem == oráculo (${p.id})`, () => assert.deepEqual(buildManifestItem(p, 'Pág'), oracle(p)))
}

test('slotMinutes e titleHook', () => {
  assert.equal(slotMinutes({ post_slot: '19:30#1' }), 1170)
  assert.equal(slotMinutes({ post_slot: '' }), Number.MAX_SAFE_INTEGER)
  assert.equal(titleHook({ caption: 'Algo. ¿Tú qué piensas? Y más?' }), '¿Tú qué piensas?')
})

const FINAL = '**persona:** Tall man\n\n**cenario:** A sunny café\n\n**wardrobe:** Navy shirt\n\n**fala:**\n"Buenos días"\n\n---\n\n**technical_specifications:**\nSelfie\n\n---\n\n**negative_rules:** No people'

test('buildPromptItem: manifesto + blocos + status + refs', () => {
  const p = { id: 'b1', caption: '¿Hola?', production_date: '2026-10-14 00:00:00.000Z', post_slot: '19:30#1', status: 'video_ready', final_prompt: FINAL, page_id: 'pg', persona_id: 'pe', scenario_id: 'sc', outfit_id: 'ou', speech_id: 'sp', technical_id: 'te' }
  const persona = { flow_character_handle: 'carlos', appearance: 'Tall man' }
  const b = parsePromptBlocks(FINAL)
  assert.deepEqual(buildPromptItem(p, { pageName: 'El Caballero', persona }), {
    ...buildManifestItem(p, 'El Caballero'),
    status: 'video_ready', production_date: '2026-10-14', post_slot: '19:30#1',
    persona: buildPersonaField(persona), cenario: b.cenario, wardrobe: b.wardrobe, speech: b.speech,
    technical: b.technical, negative: b.negative,
    refs: { page_id: 'pg', persona_id: 'pe', scenario_id: 'sc', outfit_id: 'ou', speech_id: 'sp', technical_id: 'te' },
  })
})

test('buildPromptItem sem persona usa o bloco do prompt; refs vazias = ""', () => {
  const it = buildPromptItem({ id: 'x', final_prompt: FINAL }, { pageName: 'P', persona: null })
  assert.equal(it.persona, 'Tall man')
  assert.equal(it.refs.speech_id, '')
})

// src/shared roda em Node no container: nada de Vite/React/SDK aqui.
const dir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
for (const f of readdirSync(dir).filter(f => f.endsWith('.js'))) {
  test(`${f} é puro`, () => {
    const src = readFileSync(path.join(dir, f), 'utf8')
    assert.ok(!/import\.meta\.env|from\s+['"](react|pocketbase)|from\s+['"]\.\.\/lib\//.test(src))
  })
}

console.log(`\nResult: ${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
```

Run: `node src/shared/__tests__/manifest.test.js` → Expected: `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 2: Criar `src/shared/`**

`src/shared/package.json`:

```json
{ "private": true, "type": "module" }
```

`src/shared/dates.js`:

```js
// PocketBase `date` fields read back as "2026-05-27 00:00:00.000Z"; the app compares
// plain "YYYY-MM-DD". Fixed-width slice is safe for both. (Movida de src/lib/dates.js — plano 011.)
export function pbDateOnly(v) {
  if (!v) return ''
  return String(v).slice(0, 10)
}
```

`src/shared/personaText.js`: copie **o arquivo inteiro** de `src/lib/personaText.js`, sem alterações.

`src/shared/blocks.js`: mova de `src/lib/exportUtils.js`, sem alterar o corpo, `stripWrappingQuotes` (privada), `parsePromptBlocks` e `buildPersonaField`, com seus docblocks. Topo:

```js
// Blocos do final_prompt e campo persona do JSON-vídeos — compartilhados entre o export
// do app e a API v1 (plano 011).
import { personaAppearance } from './personaText.js'
```

`src/shared/manifest.js`:

```js
// JSON-legenda (manifesto de autopost) e item de GET /api/v1/prompts — FONTE ÚNICA (plano 011).
// O botão "JSON-legenda" da Fila e a API usam estas funções; oráculo em __tests__/manifest.test.js.
import { pbDateOnly } from './dates.js'
import { parsePromptBlocks, buildPersonaField } from './blocks.js'

// Código único da cena (join manifest ↔ MP4 ↔ registro): id estável do PocketBase com prefixo c_.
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
  if (idx !== -1) return prompt.substring(idx + legacyMarker.length).trim()
  return null
}

// VAR-06/F1: legenda persistida primeiro, parse legado como fallback.
export function getCaption(p) {
  return p.caption || extractCaption(p.final_prompt) || ''
}

// "YYYY-MM-DDTHH:MM" sem fuso — o yesbot aplica o timezone da página.
export function formatDatetimeIso(p) {
  const date = pbDateOnly(p.production_date)
  const time = (p.post_slot || '').split('#')[0]
  return time ? `${date}T${time}` : date
}

// Fallback do título: 4 primeiras palavras da legenda.
export function captionTitle(p) {
  return (getCaption(p) || '').split(/\s+/).filter(Boolean).slice(0, 4).join(' ')
}

// Título do Reel: prefere "¿…?", depois qualquer frase com "?", senão as 4 primeiras palavras.
export function titleHook(p) {
  const caption = getCaption(p) || ''
  const inverted = caption.match(/¿[^?]*\?/)
  if (inverted) return inverted[0].trim()
  const question = caption.match(/[^.?!¿¡\n]*\?/)
  if (question && question[0].trim()) return question[0].trim()
  return captionTitle(p)
}

export function buildManifestItem(p, pageName) {
  return {
    code: sceneCode(p), page: pageName, title: titleHook(p), caption: getCaption(p),
    datetime: formatDatetimeIso(p), type: 'reel', ai: 1,
  }
}

// persona segue o exportVideosJson: @handle + descrição quando há registro, senão o bloco do prompt.
export function buildPromptItem(p, { pageName, persona }) {
  const b = parsePromptBlocks(p.final_prompt)
  return {
    ...buildManifestItem(p, pageName),
    status: p.status || '',
    production_date: pbDateOnly(p.production_date),
    post_slot: p.post_slot || '',
    persona: persona ? buildPersonaField(persona) : b.persona,
    cenario: b.cenario, wardrobe: b.wardrobe, speech: b.speech, technical: b.technical, negative: b.negative,
    refs: {
      page_id: p.page_id || '', persona_id: p.persona_id || '', scenario_id: p.scenario_id || '',
      outfit_id: p.outfit_id || '', speech_id: p.speech_id || '', technical_id: p.technical_id || '',
    },
  }
}
```

Run: `node src/shared/__tests__/manifest.test.js` → Expected: `0 failed`.

- [ ] **Step 3: Reexports nos caminhos antigos**

`src/lib/dates.js`: apague `pbDateOnly` e o comentário dela. No topo:

```js
// pbDateOnly mora em src/shared/dates.js (plano 011); reexport mantém os imports das páginas.
import { pbDateOnly } from '../shared/dates.js'
export { pbDateOnly }
```

`src/lib/personaText.js` passa a ter só:

```js
// personaAppearance mora em src/shared/personaText.js (plano 011).
export { personaAppearance } from '../shared/personaText.js'
```

`src/lib/exportUtils.js`: no lugar do bloco removido:

```js
// parsePromptBlocks / buildPersonaField moram em src/shared/blocks.js (plano 011).
export { parsePromptBlocks, buildPersonaField } from '../shared/blocks.js'
```

Se `grep -n personaAppearance src/lib/exportUtils.js` só mostrar o import da linha 1, apague essa linha.

- [ ] **Step 4: `ProductionQueue.jsx` passa a importar**

1. Apague as funções de módulo `sceneCode` e `slotMinutes`, com seus comentários.
2. Dentro do componente, apague `extractCaption`, `getCaption`, `formatDatetimeIso`, `captionTitle` e `titleHook`.
3. Junto aos imports:

```js
import { sceneCode, slotMinutes, getCaption, titleHook, buildManifestItem } from '../shared/manifest.js'
```

4. `exportJson` passa a ser:

```js
  // JSON-legenda: manifest de autopost. Fonte única com a API v1: src/shared/manifest.js.
  function exportJson() {
    return runExport(list => {
      const data = list.map(p => buildManifestItem(p, getPageName(p.page_id)))
      exportAsJson(JSON.stringify(data, null, 2), exportFilename('json', 'legenda'))
    })
  }
```

5. Rode `grep -n "formatDatetimeIso\|captionTitle\|extractCaption" src/pages/ProductionQueue.jsx`. Expected: nenhuma linha. Se alguma aparecer, importe o nome que ela usa.

- [ ] **Step 5: Testes existentes + build**

Run:
```bash
node src/shared/__tests__/manifest.test.js && node src/lib/__tests__/exportVideos.test.js && \
node src/lib/__tests__/exportUtils.test.js && node src/lib/__tests__/dates.test.js && npm run build
```
Expected: tudo `0 failed`, build ok.

- [ ] **Step 6: Commit**

```bash
git add src/shared/ src/lib/dates.js src/lib/personaText.js src/lib/exportUtils.js src/pages/ProductionQueue.jsx
git commit -m "refactor(shared): JSON-legenda e blocos do prompt em src/shared (fonte única app + API)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_013CUrHF3aQYNQyshx4j313V"
```

---

### Task 2: Coleção `api_keys` + tela "Chaves de API"

**Files:**
- Create: `deploy/pocketbase/pb_migrations/1700000022_api_keys.js`, `src/lib/apiKeyGen.js`, `src/lib/__tests__/apiKeyGen.test.js`, `src/pages/ApiKeys.jsx`
- Modify: `src/App.jsx` (import + rota), `src/components/Layout.jsx` (ícone + item de menu)

**Interfaces:**
- Produces:
  - coleção `api_keys {name, key_hash, key_prefix, last_used_at, created}`, com todas as regras `@request.auth.active = true && @request.auth.role = "admin"`;
  - `generateApiKey() → "pfk_" + 43 caracteres base64url`;
  - `sha256Hex(text) → Promise<hex 64>`, igual a `createHash('sha256')` do Node. A API (Tarefa 3) compara com esse formato.

- [ ] **Step 1: Teste do gerador**

`src/lib/__tests__/apiKeyGen.test.js`:

```js
// Node-puro — rode: node src/lib/__tests__/apiKeyGen.test.js
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { generateApiKey, sha256Hex } from '../apiKeyGen.js'

const k1 = generateApiKey(), k2 = generateApiKey()
assert.match(k1, /^pfk_[A-Za-z0-9_-]{43}$/)
assert.notEqual(k1, k2)
assert.equal(await sha256Hex(k1), createHash('sha256').update(k1, 'utf8').digest('hex'))
console.log('PASS: formato, aleatoriedade e sha256 igual ao do Node\n\nResult: 1 passed, 0 failed')
```

Run → Expected: `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 2: `src/lib/apiKeyGen.js`**

```js
// Chave da API v1 (plano 011): gerada no browser, só o sha256 vai para o PocketBase.
// Usa Web Crypto (browser e Node 20 têm globalThis.crypto).
export function generateApiKey() {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return 'pfk_' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('')
}
```

Run: `node src/lib/__tests__/apiKeyGen.test.js` → Expected: `0 failed`.

- [ ] **Step 3: Migration**

`deploy/pocketbase/pb_migrations/1700000022_api_keys.js`:

```js
/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000022_api_keys.js
/*
 * Chaves da API v1 de leitura (plano 011). Só o sha256 da chave é gravado; a chave
 * aparece uma vez na tela /api-keys. Tudo só admin (o servidor lê com o usuário de serviço).
 * GOTCHA: em collection NOVA, campos como objetos planos (ver 1700000006).
 */
const MID = "1700000022_api_keys";
const ADMIN = '@request.auth.active = true && @request.auth.role = "admin"';

migrate((app) => {
  const col = new Collection({
    type: "base",
    name: "api_keys",
    listRule: ADMIN, viewRule: ADMIN, createRule: ADMIN, updateRule: ADMIN, deleteRule: ADMIN,
    fields: [
      { name: "name",         type: "text", required: true, max: 64 },
      { name: "key_hash",     type: "text", required: true, max: 64 },
      { name: "key_prefix",   type: "text", max: 16 },
      { name: "last_used_at", type: "date" },
      { name: "created",      type: "autodate", onCreate: true },
    ],
    indexes: ["CREATE UNIQUE INDEX `idx_api_keys_hash` ON `api_keys` (`key_hash`)"],
  });
  app.save(col);
  console.log(`[migration ${MID}] api_keys criada`);
}, (app) => {
  app.delete(app.findCollectionByNameOrId("api_keys"));
  console.log(`[migration ${MID}] api_keys removida`);
});
```

Teste num PB descartável local. O banco virgem roda todas as migrations do repo:

```bash
docker run -d --rm --name pf-pb-mig -p 18090:8080 \
  -v "$PWD/deploy/pocketbase/pb_migrations:/app/pb_migrations" coollabsio/pocketbase:0.38.2
```

Use Monitor ou `run_in_background` para esperar o boot, depois:

```bash
docker logs pf-pb-mig 2>&1 | grep -E "1700000022|rror"
docker stop pf-pb-mig
```

Expected: `api_keys criada`, sem erro. Se o PB rejeitar o campo `created` (`autodate`), troque `sort: '-created'` na tela por `sort: '-id'`, tire o campo e registre isso no commit.

- [ ] **Step 4: A tela `src/pages/ApiKeys.jsx`**

```jsx
import { useState } from 'react'
import { addItem, deleteItem } from '../lib/storage'
import { useCollection } from '../lib/useCollection'
import { useConfirm } from '../lib/useConfirm'
import { mapPbError } from '../lib/pbError'
import { copyToClipboard } from '../lib/exportUtils'
import { generateApiKey, sha256Hex } from '../lib/apiKeyGen'
import LoadingState from '../components/LoadingState'
import ErrorState from '../components/ErrorState'
import EmptyState from '../components/EmptyState'
import { KeyRound, Copy, Trash2, Loader2 } from 'lucide-react'

const API_BASE = `${window.location.origin}/api/v1`
const fmt = d => (d ? new Date(d).toLocaleString('pt-BR') : '—')

// Chaves da API v1 de leitura (plano 011; contrato em docs/API.md). A chave aparece UMA vez;
// o banco guarda só o sha256. Revogar = apagar (o servidor esquece em até 60 s).
export default function ApiKeys() {
  const { data: keys, loading, error, refetch } = useCollection('api_keys', { sort: '-created' })
  const { confirm, modal } = useConfirm()
  const [name, setName] = useState('')
  const [newKey, setNewKey] = useState(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  if (loading) return <LoadingState label="Carregando chaves…" />
  if (error) return <ErrorState message={error.message} onRetry={refetch} />

  async function generate(e) {
    e.preventDefault()
    if (!name.trim()) return setMsg('Dê um nome (ex.: claude, yesbot)')
    setBusy(true); setMsg('')
    try {
      const key = generateApiKey()
      await addItem('api_keys', { name: name.trim(), key_hash: await sha256Hex(key), key_prefix: key.slice(0, 12) })
      setNewKey(key); setName(''); refetch()
    } catch (err) {
      setMsg(mapPbError(err))
    } finally {
      setBusy(false)
    }
  }

  async function revoke(k) {
    const ok = await confirm({ message: `Revogar a chave "${k.name}"? Quem usa para de acessar em até 1 minuto.`, danger: true, confirmLabel: 'Revogar' })
    if (!ok) return
    await deleteItem('api_keys', k.id)
    refetch()
  }

  return (
    <div className="space-y-6">
      {modal}
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><KeyRound size={22} /> Chaves de API</h1>
        <p className="text-gray-400 text-sm mt-1">
          Para seus agentes lerem páginas, personas, falas e prompts em JSON. Comece por <code>GET {API_BASE}</code>.
        </p>
      </div>

      <form onSubmit={generate} className="flex gap-2">
        <input className="input flex-1" placeholder="Nome de quem vai usar (ex.: claude)" value={name} onChange={e => setName(e.target.value)} maxLength={64} />
        <button className="btn-primary flex items-center gap-2 disabled:opacity-50" disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" />} Gerar chave
        </button>
      </form>
      {msg && <p className="text-brand-red text-sm">{msg}</p>}

      {newKey && (
        <div className="card border border-brand-green/40 space-y-3">
          <p className="font-semibold">Copie agora. Esta chave não será mostrada de novo.</p>
          <div className="flex gap-2">
            <code className="flex-1 break-all bg-dark-700 p-2 rounded">{newKey}</code>
            <button type="button" className="btn-secondary flex items-center gap-1" onClick={() => copyToClipboard(newKey)}><Copy size={16} /> Copiar</button>
          </div>
          <pre className="text-xs text-gray-400 whitespace-pre-wrap">{`curl -A meu-agente/1.0 -H "Authorization: Bearer ${newKey}" ${API_BASE}`}</pre>
          <button type="button" className="btn-secondary" onClick={() => setNewKey(null)}>Já copiei</button>
        </div>
      )}

      {!keys?.length ? (
        <EmptyState title="Nenhuma chave ainda" />
      ) : (
        <table className="w-full text-sm">
          <thead className="text-gray-400 text-left">
            <tr><th className="py-2">Nome</th><th>Chave</th><th>Criada</th><th>Último uso</th><th /></tr>
          </thead>
          <tbody>
            {keys.map(k => (
              <tr key={k.id} className="border-t border-dark-600">
                <td className="py-2">{k.name}</td>
                <td><code>{k.key_prefix}…</code></td>
                <td>{fmt(k.created)}</td>
                <td>{fmt(k.last_used_at)}</td>
                <td className="text-right">
                  <button className="p-2 hover:bg-brand-red/10 rounded-lg text-gray-400 hover:text-brand-red" onClick={() => revoke(k)} title="Revogar"><Trash2 size={16} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
```

Antes de salvar, confira três coisas em `src/pages/AIProviders.jsx` e `src/components/`:

- as classes `input`, `card` e `bg-dark-700`;
- as props de `EmptyState`;
- `confirm({ danger, confirmLabel })`.

Se algum nome for diferente, use o desse arquivo. A tela tem que seguir o visual das outras de admin.

- [ ] **Step 5: Rota e menu**

`src/App.jsx`: `import ApiKeys from './pages/ApiKeys'` e, depois da rota `/usuarios`:

```jsx
          <Route path="/api-keys" element={<ApiKeys />} />
```

`src/components/Layout.jsx`: acrescente `KeyRound` ao import do `lucide-react` e, depois do item `/usuarios`:

```js
  { path: '/api-keys', icon: KeyRound, label: 'Chaves de API', adminOnly: true },
```

- [ ] **Step 6: Build + commit**

Run: `npm run build && node src/lib/__tests__/apiKeyGen.test.js` → Expected: ok.

```bash
git add deploy/pocketbase/pb_migrations/1700000022_api_keys.js src/lib/apiKeyGen.js src/lib/__tests__/apiKeyGen.test.js src/pages/ApiKeys.jsx src/App.jsx src/components/Layout.jsx
git commit -m "feat(api-keys): coleção api_keys e tela para gerar/revogar chaves da API de leitura

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_013CUrHF3aQYNQyshx4j313V"
```

---

### Task 3: API — chave, descoberta, páginas e catálogos

**Files:**
- Create: `api/v1/pb.js`, `api/v1/router.js`, `api/__tests__/v1.test.js`

**Interfaces:**
- Produces:
  - `createPb({pbUrl, email, password, fetchImpl?}) → {list, listAll, getOne, patch}`;
  - `createV1Router({pb, now?, log?}) → express.Router`, montado em `/api/v1` na Tarefa 5;
  - em `router.js`: `ApiError`, `param`, `pbQuote`, `andFilters`, `cleanRecord`, `parseRange`, `resolvePage` e o `wrap` interno, usados pela Tarefa 4.

- [ ] **Step 1: Teste**

`api/__tests__/v1.test.js`. A Tarefa 4 acrescenta casos neste mesmo arquivo, no marcador.

```js
// Testes da API v1 (plano 011). Rode: node api/__tests__/v1.test.js
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import express from 'express'
import { createV1Router } from '../v1/router.js'

let pass = 0, fail = 0
async function test(label, fn) {
  try { await fn(); console.log('PASS:', label); pass++ }
  catch (e) { console.error('FAIL:', label, '\n  ', e.stack?.split('\n').slice(0, 3).join('\n   ')); fail++ }
}
const sha = k => createHash('sha256').update(k).digest('hex')
const KEY = 'pfk_chave_de_teste'

// PB falso: devolve os registros da coleção ignorando `filter` (grava a chamada para conferir).
function fakePb(data, { failOn } = {}) {
  const calls = []
  const rows = c => (data[c] || []).map(r => ({ collectionId: 'x', collectionName: c, ...r }))
  const boom = c => { if (failOn === c) throw Object.assign(new Error('boom interno'), { name: 'UpstreamError' }) }
  return {
    calls, data,
    async list(c, o = {}) { calls.push({ op: 'list', c, o }); boom(c); const items = rows(c); return { items, page: o.page || 1, perPage: o.perPage || 100, totalItems: items.length, totalPages: 1 } },
    async listAll(c, o = {}) { calls.push({ op: 'listAll', c, o }); boom(c); return rows(c) },
    async getOne(c, id) { calls.push({ op: 'getOne', c, id }); return rows(c).find(r => r.id === id) ?? null },
    async patch(c, id, body) { calls.push({ op: 'patch', c, id, body }); return {} },
  }
}

async function withApi(pb, fn, { now } = {}) {
  const app = express()
  app.use('/api/v1', createV1Router({ pb, now, log: () => {} }))
  const srv = app.listen(0)
  await new Promise(r => srv.once('listening', r))
  const base = `http://127.0.0.1:${srv.address().port}/api/v1`
  const get = (p, key = KEY) => fetch(base + p, { headers: key ? { Authorization: `Bearer ${key}` } : {} })
  try { await fn(get) } finally { await new Promise(r => srv.close(r)) }
}

const PG1 = 'aaaaaaaaaaaaaa1', PG2 = 'aaaaaaaaaaaaaa2'
const baseData = () => ({
  api_keys: [{ id: 'k1', name: 'claude', key_hash: sha(KEY), last_used_at: '' }],
  personas: [{ id: 'pe1', persona_code: 'RAN-01', persona_name: 'Rancho', archetype: 'ranch', owner: 'u1', appearance: 'Tall man', flow_character_handle: 'carlos' }],
  pages: [
    { id: PG1, page_name: 'El Caballero', persona_id: 'pe1', status: 'active', language: 'Spanish', owner: 'u1' },
    { id: PG2, page_name: 'Órfã', persona_id: '', status: 'inactive', language: 'Spanish', owner: 'u1' },
  ],
  speeches: [{ id: 'sp1aaaaaaaaaaaa', speech_code: 'F1', speech_text: 'Hola', language: 'Spanish', archetype: '', status: 'active' }],
})

await test('sem chave / chave errada → 401; rota inexistente → 404 JSON', () => withApi(fakePb(baseData()), async get => {
  assert.equal((await get('/pages', null)).status, 401)
  assert.equal((await get('/pages', 'pfk_errada')).status, 401)
  const r = await get('/nada')
  assert.equal(r.status, 404)
  assert.equal((await r.json()).error.code, 'not_found')
}))

await test('chave certa → 200 e last_used_at gravado (no máximo 1x por hora)', async () => {
  const pb = fakePb(baseData())
  await withApi(pb, async get => {
    assert.equal((await get('/pages')).status, 200)
    assert.equal((await get('/pages')).status, 200)
  })
  assert.equal(pb.calls.filter(c => c.op === 'patch' && c.c === 'api_keys').length, 1)
})

await test('chave recém-gerada funciona na hora (recarrega o cache num hash desconhecido)', async () => {
  const pb = fakePb(baseData())
  let t = 0
  await withApi(pb, async get => {
    assert.equal((await get('/pages')).status, 200)
    pb.data.api_keys.push({ id: 'k2', name: 'novo', key_hash: sha('pfk_nova'), last_used_at: '' })
    t = 10_000
    assert.equal((await get('/pages', 'pfk_nova')).status, 200)
  }, { now: () => t })
})

await test('chave revogada para em até 60 s', async () => {
  const pb = fakePb(baseData())
  let t = 0
  await withApi(pb, async get => {
    assert.equal((await get('/pages')).status, 200)
    pb.data.api_keys = []
    t = 61_000
    assert.equal((await get('/pages')).status, 401)
  }, { now: () => t })
})

await test('GET /api/v1 (descoberta): rotas + páginas com persona resumida', () => withApi(fakePb(baseData()), async get => {
  const b = await (await get('')).json()
  assert.ok(b.endpoints.some(e => e.path === '/api/v1/prompts'))
  assert.deepEqual(b.pages.map(p => p.page_name), ['El Caballero', 'Órfã'])
  assert.deepEqual(b.pages[0].persona, { id: 'pe1', persona_code: 'RAN-01', persona_name: 'Rancho', archetype: 'ranch' })
  assert.equal(b.pages[1].persona, null)
  assert.equal(b.pages[0].owner, undefined)
}))

await test('GET /pages: paginação e sem owner/collectionId', () => withApi(fakePb(baseData()), async get => {
  const b = await (await get('/pages?status=active')).json()
  assert.deepEqual(Object.keys(b).sort(), ['items', 'page', 'perPage', 'totalItems', 'totalPages'])
  assert.equal(b.items[0].owner, undefined)
  assert.equal(b.items[0].collectionId, undefined)
  assert.equal(b.items[0].persona.persona_code, 'RAN-01')
}))

await test('catálogo: filtros escapados; archetype vazio = genéricos; perPage > 500 → 400', async () => {
  const pb = fakePb(baseData())
  await withApi(pb, async get => {
    await get('/speeches?language=Spanish&archetype=')
    assert.equal(pb.calls.find(c => c.c === 'speeches').o.filter, '(archetype = "") && (language = "Spanish")')
    await get('/scenarios?archetype=' + encodeURIComponent('x" || owner != "'))
    assert.equal(pb.calls.find(c => c.c === 'scenarios').o.filter, '(archetype = "x\\" || owner != \\"")')
    assert.equal((await get('/outfits?perPage=501')).status, 400)
    assert.equal((await get('/personas?status=a&status=b')).status, 400)
  })
})

await test('PB fora → 502 sem detalhe interno', () => withApi(fakePb(baseData(), { failOn: 'personas' }), async get => {
  const r = await get('/personas')
  assert.equal(r.status, 502)
  const b = await r.json()
  assert.equal(b.error.code, 'upstream_error')
  assert.ok(!b.error.message.includes('boom'))
}))

// (Task 4: casos de /prompts e /pages/:ref entram AQUI)

console.log(`\nResult: ${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
```

Run: `node api/__tests__/v1.test.js` → Expected: `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 2: `api/v1/pb.js`**

```js
// Acesso ao PocketBase da API v1 (plano 011): usuário de serviço (role=admin, ativo) com
// PB_API_EMAIL/PB_API_PASSWORD. REST cru, User-Agent obrigatório (Cloudflare bloqueia UA de lib).
const UA = 'prompt-factory-api/1.0 (v1)'
const TTL = 30 * 60 * 1000

function upstream(message) {
  return Object.assign(new Error(message), { name: 'UpstreamError' })
}

export function createPb({ pbUrl, email, password, fetchImpl = fetch }) {
  let token = null, ts = 0, pending = null

  async function login() {
    if (!email || !password) throw upstream('PB_API_EMAIL/PB_API_PASSWORD não configurados')
    const r = await fetchImpl(`${pbUrl}/api/collections/users/auth-with-password`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': UA },
      body: JSON.stringify({ identity: email, password }),
    })
    if (!r.ok) throw upstream(`login do usuário de serviço falhou (HTTP ${r.status})`)
    token = (await r.json()).token
    ts = Date.now()
    return token
  }
  // Um login por vez: chamadas paralelas com token frio esperam o mesmo login.
  function getToken() {
    if (token && Date.now() - ts < TTL) return Promise.resolve(token)
    if (!pending) pending = login().finally(() => { pending = null })
    return pending
  }
  async function call(method, path, body) {
    const go = async () => fetchImpl(`${pbUrl}${path}`, {
      method,
      headers: { Authorization: await getToken(), 'User-Agent': UA, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
    let r = await go()
    if (r.status === 401) { token = null; r = await go() }
    if (r.status === 404) return null
    if (!r.ok) throw upstream(`PB respondeu HTTP ${r.status} em ${method} ${path.split('?')[0]}`)
    return r.json()
  }
  const qs = o => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')).toString()

  async function list(c, { filter, sort, page = 1, perPage = 100, fields } = {}) {
    const d = await call('GET', `/api/collections/${c}/records?${qs({ filter, sort, page, perPage, fields })}`)
    if (!d) throw upstream(`coleção ${c} não existe`)
    return d
  }
  async function listAll(c, opts = {}) {
    const out = []
    for (let page = 1; ; page++) {
      const d = await list(c, { ...opts, page, perPage: 500 })
      out.push(...d.items)
      if (!d.items.length || page >= d.totalPages) return out
    }
  }
  const getOne = (c, id) => call('GET', `/api/collections/${c}/records/${encodeURIComponent(id)}`)
  const patch = (c, id, body) => call('PATCH', `/api/collections/${c}/records/${encodeURIComponent(id)}`, body)
  return { list, listAll, getOne, patch }
}
```

- [ ] **Step 3: `api/v1/router.js` (chave, utilidades, descoberta, páginas, catálogos)**

```js
// API v1 de leitura para os agentes do Alex (plano 011). Contrato: docs/API.md.
// Só GET. Chave = sha256 conferido contra a coleção api_keys (tela /api-keys do app).
import express from 'express'
import { createHash } from 'node:crypto'

export class ApiError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code }
}
const bad = msg => new ApiError(400, 'bad_request', msg)

// Todo valor do usuário que entra num filtro do PB passa por aqui — nunca concatene cru.
export const pbQuote = v => '"' + String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'
export const andFilters = parts => parts.filter(Boolean).map(p => `(${p})`).join(' && ')

const META = new Set(['collectionId', 'collectionName', 'owner', 'expand'])
export const cleanRecord = r => r && Object.fromEntries(Object.entries(r).filter(([k]) => !META.has(k)))

export function param(v, name) {
  if (v === undefined) return undefined
  if (typeof v !== 'string') throw bad(`${name} repetido ou malformado`)
  if (v.length > 100 || /[\u0000-\u001f]/.test(v)) throw bad(`${name} inválido`)
  return v
}

function parseDate(v, name) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v || '')) throw bad(`${name} deve ser YYYY-MM-DD`)
  const d = new Date(`${v}T00:00:00Z`)
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) throw bad(`${name} não é uma data válida: ${v}`)
  return v
}

export function parseRange(q, { required }) {
  const from = param(q.from, 'from'), to = param(q.to, 'to')
  if (from === undefined && to === undefined) {
    if (required) throw bad('informe from e to (YYYY-MM-DD)')
    return null
  }
  if (from === undefined || to === undefined) throw bad('informe from e to juntos')
  parseDate(from, 'from'); parseDate(to, 'to')
  if (from > to) throw bad(`from (${from}) é depois de to (${to})`)
  return { from, to }
}

function paging(q) {
  const int = (v, name, max, dflt) => {
    if (v === undefined) return dflt
    const s = param(v, name)
    if (!/^\d+$/.test(s) || +s < 1 || +s > max) throw bad(`${name} deve ser inteiro entre 1 e ${max}`)
    return +s
  }
  return { page: int(q.page, 'page', 1_000_000, 1), perPage: int(q.perPage, 'perPage', 500, 100) }
}

export function resolvePage(pages, ref) {
  if (!ref) throw bad('informe a página (id ou nome exato)')
  const byId = pages.find(p => p.id === ref)
  if (byId) return byId
  const byName = pages.filter(p => p.page_name === ref)
  if (byName.length === 1) return byName[0]
  if (byName.length > 1) throw new ApiError(400, 'ambiguous_page', `"${ref}" casa com ${byName.length} páginas; use o id`)
  throw new ApiError(404, 'page_not_found', `página não encontrada: "${ref}" (veja GET /api/v1)`)
}

const CATALOGS = {
  personas: { collection: 'personas', sort: 'persona_code', filters: ['status', 'archetype'] },
  scenarios: { collection: 'scenarios', sort: 'scenario_code', filters: ['status', 'archetype'] },
  outfits: { collection: 'outfits', sort: 'outfit_code', filters: ['status', 'archetype'] },
  speeches: { collection: 'speeches', sort: 'speech_code', filters: ['status', 'archetype', 'language'] },
  'technical-specs': { collection: 'technical_specs', sort: 'name', filters: ['status'] },
}

const ENDPOINTS = [
  { method: 'GET', path: '/api/v1', description: 'Esta descoberta: rotas + páginas existentes' },
  { method: 'GET', path: '/api/v1/pages', description: 'Páginas com persona resumida (?status=active)' },
  { method: 'GET', path: '/api/v1/pages/{id ou nome}', description: 'Página + persona + pool (o que o motor pode usar) + usage (o que foi usado) (?from=&to=)' },
  { method: 'GET', path: '/api/v1/prompts', description: 'Prompts de vídeo: ?from=YYYY-MM-DD&to=YYYY-MM-DD [&page=id|nome] [&status=a,b]. Itens = JSON-legenda + blocos' },
  ...Object.entries(CATALOGS).map(([r, c]) => ({ method: 'GET', path: `/api/v1/${r}`, description: `Lista de ${c.collection} (filtros: ${c.filters.join(', ')}; page, perPage até 500)` })),
]

const sha256 = s => createHash('sha256').update(s, 'utf8').digest('hex')
const HOUR = 60 * 60 * 1000

export function createV1Router({ pb, now = Date.now, log = console.log }) {
  const r = express.Router()

  // Cache das chaves: 60 s. Hash desconhecido recarrega (no máx. a cada 5 s), então chave
  // recém-gerada na tela funciona na hora e chave revogada morre em até 60 s.
  let keys = null, loadedAt = 0, loading = null
  const reload = () => (loading ??= pb.listAll('api_keys', { fields: 'id,name,key_hash,last_used_at' })
    .then(rows => { keys = new Map(rows.map(k => [k.key_hash, k])); loadedAt = now() })
    .finally(() => { loading = null }))

  r.use(async (req, res, next) => {
    try {
      const m = (req.get('authorization') || '').match(/^Bearer\s+(\S+)$/)
      if (!m) return res.status(401).json({ error: { code: 'unauthorized', message: 'Authorization: Bearer <chave> (gere na tela Chaves de API do prompt-factory)' } })
      const hash = sha256(m[1])
      if (!keys || now() - loadedAt > 60_000) await reload()
      let k = keys.get(hash)
      if (!k && now() - loadedAt > 5_000) { await reload(); k = keys.get(hash) }
      if (!k) return res.status(401).json({ error: { code: 'unauthorized', message: 'chave inválida ou revogada' } })
      req.apiConsumer = k.name
      const last = k.last_used_at ? Date.parse(k.last_used_at) : 0
      if (now() - last > HOUR) {
        k.last_used_at = new Date(now()).toISOString()
        pb.patch('api_keys', k.id, { last_used_at: k.last_used_at }).catch(err => console.error('[api/v1] last_used_at:', err.message))
      }
      next()
    } catch (err) {
      console.error('[api/v1] chaves:', err.message)
      res.status(502).json({ error: { code: 'upstream_error', message: 'falha ao consultar o banco; tente de novo' } })
    }
  })

  const wrap = fn => async (req, res) => {
    const t0 = now()
    try {
      res.json(await fn(req))
    } catch (err) {
      if (err instanceof ApiError) res.status(err.status).json({ error: { code: err.code, message: err.message } })
      else if (err?.name === 'UpstreamError') { console.error('[api/v1] PB:', err.message); res.status(502).json({ error: { code: 'upstream_error', message: 'falha ao consultar o banco; tente de novo' } }) }
      else { console.error('[api/v1] erro:', err); res.status(500).json({ error: { code: 'internal_error', message: 'erro interno da API' } }) }
    } finally {
      log(`[api/v1] ${req.apiConsumer} ${req.method} ${req.path} ${res.statusCode} ${now() - t0}ms`)
    }
  }

  const personaSummaries = async () => new Map((await pb.listAll('personas', { fields: 'id,persona_code,persona_name,archetype' }))
    .map(p => [p.id, { id: p.id, persona_code: p.persona_code, persona_name: p.persona_name, archetype: p.archetype }]))
  const pageView = (p, personas) => ({ ...cleanRecord(p), persona: personas.get(p.persona_id) ?? null })
  const eqFilter = (q, names) => andFilters(names.map(f => {
    const v = param(q[f], f)
    return v === undefined ? null : `${f} = ${pbQuote(v)}`
  })) || undefined

  r.get('/', wrap(async () => {
    const [pages, personas] = await Promise.all([pb.listAll('pages', { sort: 'page_name' }), personaSummaries()])
    return {
      name: 'prompt-factory API v1 (somente leitura)',
      endpoints: ENDPOINTS,
      pages: pages.map(p => {
        const v = pageView(p, personas)
        return { id: v.id, page_name: v.page_name, status: v.status, language: v.language, persona: v.persona }
      }),
    }
  }))

  r.get('/pages', wrap(async req => {
    const { page, perPage } = paging(req.query)
    const d = await pb.list('pages', { filter: eqFilter(req.query, ['status']), sort: 'page_name', page, perPage })
    const personas = await personaSummaries()
    return { page: d.page, perPage: d.perPage, totalItems: d.totalItems, totalPages: d.totalPages, items: d.items.map(p => pageView(p, personas)) }
  }))

  for (const [route, cfg] of Object.entries(CATALOGS)) {
    r.get(`/${route}`, wrap(async req => {
      const { page, perPage } = paging(req.query)
      const d = await pb.list(cfg.collection, { filter: eqFilter(req.query, cfg.filters), sort: cfg.sort, page, perPage })
      return { page: d.page, perPage: d.perPage, totalItems: d.totalItems, totalPages: d.totalPages, items: d.items.map(cleanRecord) }
    }))
  }

  // (Task 4: /prompts e /pages/:ref entram AQUI, antes do 404 — usam wrap/pb do escopo)

  r.use((req, res) => res.status(404).json({ error: { code: 'not_found', message: `rota inexistente: ${req.method} /api/v1${req.path} (veja GET /api/v1)` } }))
  return r
}
```

- [ ] **Step 4: Rodar e fazer o commit**

Run: `node api/__tests__/v1.test.js` → Expected: `0 failed`.

```bash
git add api/v1/pb.js api/v1/router.js api/__tests__/v1.test.js
git commit -m "feat(api): API v1 de leitura — chave via api_keys, descoberta, páginas e catálogos

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_013CUrHF3aQYNQyshx4j313V"
```

---

### Task 4: API — `/prompts` e bundle `/pages/:ref`

**Files:**
- Create: `api/v1/pool.js`
- Modify: `api/v1/router.js` (imports + 2 rotas no marcador), `api/__tests__/v1.test.js` (casos no marcador)

**Interfaces:**
- Consumes: `buildPromptItem`, `sceneCode`, `slotMinutes` (`src/shared/manifest.js`); `pbDateOnly` (`src/shared/dates.js`); `wrap`, `param`, `parseRange`, `resolvePage`, `pbQuote`, `andFilters`, `cleanRecord`, `ApiError` (Tarefa 3).
- Produces (`api/v1/pool.js`): `eligiblePool({page, persona, scenarios, outfits, speeches, technicalSpecs}) → {scenarios, outfits, speeches, companion_speeches, technical_specs}` (cenários, roupas e falas com o campo `match`), `KINDS` e `usageOf(rows, known, inPool) → {scenarios, outfits, speeches, technical_specs}`.

- [ ] **Step 1: Testes (no marcador do `v1.test.js`)**

```js
const gp = (id, page_id, date, slot, extra = {}) => ({
  id, page_id, persona_id: 'pe1', production_date: `${date} 00:00:00.000Z`, post_slot: slot, status: 'generated',
  caption: `¿Pregunta ${id}?`, final_prompt: '**cenario:** Café\n\n**fala:**\n"Hola"',
  scenario_id: 'sc1aaaaaaaaaaaa', outfit_id: 'ou1aaaaaaaaaaaa', speech_id: 'sp1aaaaaaaaaaaa', technical_id: 'te1aaaaaaaaaaaa', ...extra,
})
const fullData = () => ({
  ...baseData(),
  scenarios: [
    { id: 'sc1aaaaaaaaaaaa', scenario_code: 'S1', scenario_name: 'Establo', archetype: 'ranch', status: 'active' },
    { id: 'sc2aaaaaaaaaaaa', scenario_code: 'S2', scenario_name: 'Velho', archetype: 'ranch', status: 'inactive' },
    { id: 'sc3aaaaaaaaaaaa', scenario_code: 'S3', scenario_name: 'Genérico', archetype: '', status: 'active' },
  ],
  outfits: [{ id: 'ou1aaaaaaaaaaaa', outfit_code: 'O1', outfit_description: 'Navy', archetype: '', status: 'active' }],
  speeches: [
    { id: 'sp1aaaaaaaaaaaa', speech_code: 'F1', speech_text: 'Hola', archetype: 'ranch', language: 'Spanish', status: 'active' },
    { id: 'sp2aaaaaaaaaaaa', speech_code: 'F2', speech_text: 'Genérica', archetype: '', language: 'Spanish', status: 'active' },
    { id: 'sp3aaaaaaaaaaaa', speech_code: 'F3', speech_text: 'Hija', archetype: 'ranch', language: 'Spanish', status: 'active', speech_role: 'daughter' },
  ],
  technical_specs: [
    { id: 'te1aaaaaaaaaaaa', name: 'Selfie', status: 'active' },
    { id: 'te2aaaaaaaaaaaa', name: 'Off', status: 'inactive' },
  ],
  generated_prompts: [
    gp('p3', PG1, '2026-10-14', '20:00#1'),
    gp('p1', PG1, '2026-10-14', '08:00#1', { scenario_id: 'sc2aaaaaaaaaaaa' }),
    gp('p2', PG2, '2026-10-15', '11:30#1', { speech_id: 'apagadoaaaaaaaa' }),
  ],
})

await test('/prompts: from/to obrigatórios e válidos', () => withApi(fakePb(fullData()), async get => {
  for (const q of ['', '?from=2026-10-01', '?from=2026-02-30&to=2026-03-01', '?from=2026-10-05&to=2026-10-01']) {
    assert.equal((await get('/prompts' + q)).status, 400, q)
  }
}))

await test('/prompts: filtro do PB, ordem página→data→slot, JSON-legenda idêntico', async () => {
  const pb = fakePb(fullData())
  await withApi(pb, async get => {
    const { buildManifestItem } = await import('../../src/shared/manifest.js')
    const b = await (await get(`/prompts?from=2026-10-13&to=2026-10-15&page=${encodeURIComponent('El Caballero')}`)).json()
    assert.equal(pb.calls.find(c => c.c === 'generated_prompts').o.filter,
      `(production_date >= "2026-10-13 00:00:00") && (production_date <= "2026-10-15 23:59:59") && (page_id = "${PG1}") && (status != "rejected")`)
    assert.deepEqual(b.page, { id: PG1, page_name: 'El Caballero' })
    // o PB falso ignora o filtro → vêm as 3; ordem: El Caballero (14/10 08:00, 20:00), depois Órfã
    assert.deepEqual(b.items.map(i => i.code), ['c_p1', 'c_p3', 'c_p2'])
    const p1 = pb.data.generated_prompts.find(p => p.id === 'p1')
    for (const [k, v] of Object.entries(buildManifestItem(p1, 'El Caballero'))) assert.deepEqual(b.items[0][k], v, k)
    assert.equal(b.items[0].persona, '@carlos\nTall man')
    assert.equal(b.items[0].cenario, 'Café')
    assert.equal((await get('/prompts?from=2026-10-13&to=2026-10-15&status=bogus')).status, 400)
    assert.equal((await get('/prompts?from=2026-10-13&to=2026-10-15&page=Nope')).status, 404)
  })
})

await test('/pages/:ref: pool pela regra do motor, acompanhante à parte, specs ativas', async () => {
  const pb = fakePb(fullData())
  await withApi(pb, async get => {
    const b = await (await get('/pages/' + encodeURIComponent('El Caballero'))).json()
    assert.equal(b.page.owner, undefined)
    assert.equal(b.persona.persona_code, 'RAN-01')
    assert.deepEqual(b.pool.scenarios.map(s => [s.scenario_code, s.match]), [['S1', 'archetype']])
    assert.deepEqual(b.pool.outfits.map(o => [o.outfit_code, o.match]), [['O1', 'generic']])
    assert.deepEqual(b.pool.speeches.map(s => [s.speech_code, s.match]), [['F1', 'archetype'], ['F2', 'generic']])
    assert.deepEqual(b.pool.companion_speeches.map(s => s.speech_code), ['F3'])
    assert.deepEqual(b.pool.technical_specs.map(t => t.name), ['Selfie'])
    assert.equal(pb.calls.find(c => c.c === 'speeches').o.sort, 'speech_code')
  })
})

await test('/pages/:ref usage: contagem, in_pool, apagado = null, faixa no filtro', async () => {
  const pb = fakePb(fullData())
  await withApi(pb, async get => {
    const u = (await (await get(`/pages/${PG1}?from=2026-10-01&to=2026-10-31`)).json()).usage
    assert.deepEqual([u.from, u.to, u.prompts], ['2026-10-01', '2026-10-31', 3])
    assert.deepEqual(u.scenarios.map(s => [s.code, s.count, s.in_pool]), [['S1', 2, true], ['S2', 1, false]])
    assert.deepEqual(u.speeches.find(s => s.id === 'apagadoaaaaaaaa'), { id: 'apagadoaaaaaaaa', code: null, name: null, count: 1, in_pool: false })
    assert.match(pb.calls.find(c => c.c === 'generated_prompts').o.filter, /page_id = "aaaaaaaaaaaaaa1".*2026-10-01 00:00:00.*2026-10-31 23:59:59/)
    assert.equal((await get(`/pages/${PG1}?from=2026-10-01`)).status, 400)
  })
})

await test('/pages/:ref sem persona → 200, persona null, pool vazio', () => withApi(fakePb(fullData()), async get => {
  const r = await get(`/pages/${PG2}`)
  assert.equal(r.status, 200)
  const b = await r.json()
  assert.equal(b.persona, null)
  assert.deepEqual(b.pool.scenarios, [])
  assert.equal(typeof b.usage.prompts, 'number')
  assert.equal((await get('/pages/Nope')).status, 404)
}))
```

Run: `node api/__tests__/v1.test.js` → Expected: os casos novos falham (`404`, a rota ainda não existe).

- [ ] **Step 2: `api/v1/pool.js`**

```js
// Pool e usage do bundle da página (plano 011).
// ⚠️ A regra de eligiblePool é CÓPIA da de generateSlotPrompt (src/lib/promptEngine.js,
// "1. Filtro archetype+fallback"). O motor não importa em Node (pb.js usa import.meta.env),
// então a API mantém a cópia. Mudou a regra lá? Mude aqui também.
const isCompanion = s => !!s?.speech_role

export function eligiblePool({ page, persona, scenarios, outfits, speeches, technicalSpecs }) {
  const arch = persona.archetype || ''
  const pick = list => {
    const match = list.filter(x => x.archetype === arch && x.status === 'active')
    const tag = match.length && arch ? 'archetype' : 'generic'
    return (match.length ? match : list.filter(x => !x.archetype && x.status === 'active')).map(x => ({ ...x, match: tag }))
  }
  const ok = s => s.language === page.language && s.status === 'active'
  const seen = new Set()
  const general = [
    ...speeches.filter(s => ok(s) && !isCompanion(s) && s.archetype === arch).map(s => ({ ...s, match: arch ? 'archetype' : 'generic' })),
    ...speeches.filter(s => ok(s) && !isCompanion(s) && !s.archetype).map(s => ({ ...s, match: 'generic' })),
  ].filter(s => !seen.has(s.id) && seen.add(s.id))
  return {
    scenarios: pick(scenarios),
    outfits: pick(outfits),
    speeches: general,
    companion_speeches: speeches.filter(s => ok(s) && isCompanion(s)),
    technical_specs: technicalSpecs.filter(t => t.status === 'active'),
  }
}

const cut = s => { const t = (s || '').trim(); return t.length > 80 ? t.slice(0, 80) + '…' : t }
export const KINDS = {
  scenarios: { rel: 'scenario_id', collection: 'scenarios', code: r => r.scenario_code, name: r => r.scenario_name },
  outfits: { rel: 'outfit_id', collection: 'outfits', code: r => r.outfit_code, name: r => cut(r.outfit_description) },
  speeches: { rel: 'speech_id', collection: 'speeches', code: r => r.speech_code, name: r => cut(r.speech_text) },
  technical_specs: { rel: 'technical_id', collection: 'technical_specs', code: r => r.name, name: r => r.name },
}

// rows = generated_prompts da página; known[kind] = Map id→registro; inPool[kind] = Set de ids.
export function usageOf(rows, known, inPool) {
  const out = {}
  for (const [kind, cfg] of Object.entries(KINDS)) {
    const counts = new Map()
    for (const row of rows) if (row[cfg.rel]) counts.set(row[cfg.rel], (counts.get(row[cfg.rel]) || 0) + 1)
    out[kind] = [...counts].map(([id, count]) => {
      const r = known[kind].get(id)
      return { id, code: r ? cfg.code(r) ?? null : null, name: r ? cfg.name(r) ?? null : null, count, in_pool: inPool[kind].has(id) }
    }).sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
  }
  return out
}
```

- [ ] **Step 3: As duas rotas em `router.js`**

Imports no topo:

```js
import { buildPromptItem, sceneCode, slotMinutes } from '../../src/shared/manifest.js'
import { pbDateOnly } from '../../src/shared/dates.js'
import { eligiblePool, usageOf, KINDS } from './pool.js'
```

No marcador da Tarefa 3:

```js
  const STATUSES = ['generated', 'video_ready', 'posted', 'rejected']
  const POOL_SORT = { scenarios: 'scenario_code', outfits: 'outfit_code', speeches: 'speech_code' }
  const dateBounds = ({ from, to }) => [`production_date >= ${pbQuote(`${from} 00:00:00`)}`, `production_date <= ${pbQuote(`${to} 23:59:59`)}`]

  // Prompts de vídeo: JSON-legenda do app (mesmo código) + blocos + status + refs.
  r.get('/prompts', wrap(async req => {
    const range = parseRange(req.query, { required: true })
    const st = param(req.query.status, 'status')
    const statuses = st === undefined ? null : st.split(',').map(s => s.trim()).filter(Boolean)
    if (statuses && (!statuses.length || statuses.some(s => !STATUSES.includes(s)))) {
      throw new ApiError(400, 'bad_request', `status válidos: ${STATUSES.join(', ')}`)
    }
    const pages = await pb.listAll('pages', { fields: 'id,page_name' })
    const ref = param(req.query.page, 'page')
    const page = ref === undefined ? null : resolvePage(pages, ref)
    const rows = await pb.listAll('generated_prompts', {
      filter: andFilters([
        ...dateBounds(range),
        page && `page_id = ${pbQuote(page.id)}`,
        statuses ? statuses.map(s => `status = ${pbQuote(s)}`).join(' || ') : 'status != "rejected"',
      ]),
      sort: 'production_date,post_slot',
    })
    const personas = new Map((await pb.listAll('personas')).map(p => [p.id, p]))
    const names = new Map(pages.map(p => [p.id, p.page_name]))
    const nameOf = p => names.get(p.page_id) ?? p.page_id ?? '(Sem página)' // mesmo fallback do app
    rows.sort((a, b) => String(nameOf(a)).localeCompare(String(nameOf(b))) ||
      pbDateOnly(a.production_date).localeCompare(pbDateOnly(b.production_date)) ||
      (slotMinutes(a) - slotMinutes(b)) || sceneCode(a).localeCompare(sceneCode(b)))
    return {
      ...range,
      page: page ? { id: page.id, page_name: page.page_name } : null,
      count: rows.length,
      items: rows.map(p => buildPromptItem(p, { pageName: nameOf(p), persona: personas.get(p.persona_id) ?? null })),
    }
  }))

  // Bundle: página + persona + pool (o que o motor PODE usar) + usage (o que foi usado).
  r.get('/pages/:ref', wrap(async req => {
    const range = parseRange(req.query, { required: false })
    const page = resolvePage(await pb.listAll('pages'), req.params.ref)
    const persona = page.persona_id ? await pb.getOne('personas', page.persona_id) : null
    const technicalSpecs = await pb.listAll('technical_specs', { sort: 'name' })
    let pool = { scenarios: [], outfits: [], speeches: [], companion_speeches: [], technical_specs: [] }
    if (persona) {
      const [scenarios, outfits, speeches] = await Promise.all(
        Object.entries(POOL_SORT).map(([c, sort]) => pb.listAll(c, { filter: 'status = "active"', sort })))
      pool = eligiblePool({ page, persona, scenarios, outfits, speeches, technicalSpecs })
    }
    const rows = await pb.listAll('generated_prompts', {
      filter: andFilters([`page_id = ${pbQuote(page.id)}`, ...(range ? dateBounds(range) : [])]),
      fields: 'scenario_id,outfit_id,speech_id,technical_id',
    })
    // registros conhecidos: o pool (+ todas as specs); os usados fora do pool vêm por id
    const known = {
      scenarios: new Map(pool.scenarios.map(x => [x.id, x])),
      outfits: new Map(pool.outfits.map(x => [x.id, x])),
      speeches: new Map([...pool.speeches, ...pool.companion_speeches].map(x => [x.id, x])),
      technical_specs: new Map(technicalSpecs.map(x => [x.id, x])),
    }
    for (const [kind, cfg] of Object.entries(KINDS)) {
      const missing = [...new Set(rows.map(row => row[cfg.rel]))].filter(id => id && !known[kind].has(id) && /^[a-z0-9]{15}$/.test(id))
      for (let i = 0; i < missing.length; i += 50) {
        const chunk = missing.slice(i, i + 50)
        for (const rec of await pb.listAll(cfg.collection, { filter: chunk.map(id => `id = ${pbQuote(id)}`).join(' || ') })) {
          if (chunk.includes(rec.id)) known[kind].set(rec.id, rec)
        }
      }
    }
    const inPool = {
      scenarios: new Set(pool.scenarios.map(x => x.id)),
      outfits: new Set(pool.outfits.map(x => x.id)),
      speeches: new Set([...pool.speeches, ...pool.companion_speeches].map(x => x.id)),
      technical_specs: new Set(pool.technical_specs.map(x => x.id)),
    }
    const clean = Object.fromEntries(Object.entries(pool).map(([k, v]) => [k, v.map(cleanRecord)]))
    return {
      page: cleanRecord(page),
      persona: persona ? cleanRecord(persona) : null,
      pool: clean,
      pool_counts: Object.fromEntries(Object.entries(clean).map(([k, v]) => [k, v.length])),
      usage: { from: range?.from ?? null, to: range?.to ?? null, prompts: rows.length, ...usageOf(rows, known, inPool) },
    }
  }))
```

- [ ] **Step 4: Rodar e fazer o commit**

Run: `node api/__tests__/v1.test.js` → Expected: `0 failed`.

```bash
git add api/v1/pool.js api/v1/router.js api/__tests__/v1.test.js
git commit -m "feat(api): /api/v1/prompts (JSON-legenda + blocos) e /api/v1/pages/:ref (pool + usage)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_013CUrHF3aQYNQyshx4j313V"
```

---

### Task 5: Ligar no servidor, Dockerfile e documentação

**Files:**
- Create: `docs/API.md`
- Modify: `api/server.js`, `Dockerfile`, `api/env.example`, `CLAUDE.md`

- [ ] **Step 1: `api/server.js`**

Import no topo, junto aos outros:

```js
import { createV1Router } from './v1/router.js'
import { createPb } from './v1/pb.js'
```

Logo depois do handler `app.get('/api/health', …)`:

```js
// API v1 de leitura para os agentes (plano 011; contrato em docs/API.md; chaves na tela /api-keys).
app.use('/api/v1', createV1Router({
  pb: createPb({ pbUrl: PB_URL, email: process.env.PB_API_EMAIL, password: process.env.PB_API_PASSWORD }),
}))
```

- [ ] **Step 2: `Dockerfile`**

No estágio 2, depois de `COPY api/server.js ./`:

```dockerfile
# API v1 (plano 011): /app/v1 importa '../../src/shared/x.js' → /src/shared
COPY api/v1 ./v1
COPY src/shared /src/shared
```

- [ ] **Step 3: `api/env.example`**

```bash
# API v1 de leitura (plano 011): usuário de serviço do PocketBase (role=admin, active)
PB_API_EMAIL=
PB_API_PASSWORD=
```

- [ ] **Step 4: Prova no container**

```bash
docker build -t pf-api-v1 . && docker run -d --rm --name pf-api-v1 -p 3997:3050 pf-api-v1
```

Espere o boot (Monitor ou `run_in_background`). Depois:

```bash
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3997/api/v1
curl -s -o /dev/null -w '%{http_code}\n' -H 'Authorization: Bearer pfk_x' http://127.0.0.1:3997/api/v1
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3997/prompt-factory/
docker logs pf-api-v1 2>&1 | grep -c ERR_MODULE_NOT_FOUND
docker stop pf-api-v1
```

Expected:
- `401`;
- `502` (sem `PB_API_*`, o login do serviço falha, o que prova que a rota e o `/src/shared` carregaram dentro do container);
- `200`;
- `0`.

Sem Docker local: pare e avise.

- [ ] **Step 5: `docs/API.md`**

````markdown
# API de leitura do prompt-factory

Para os agentes do Alex lerem dados do PF em JSON. Só leitura.

1. **Gere uma chave** no app, em **Chaves de API** (menu de admin). Copie na hora: ela não aparece de novo.
2. **Chame** com `Authorization: Bearer <chave>` e um `User-Agent` próprio. O Cloudflare bloqueia o padrão de bibliotecas, como `Python-urllib`.
3. **Comece pela descoberta**, que lista as rotas e as páginas existentes:

```bash
curl -s -A meu-agente/1.0 -H "Authorization: Bearer $CHAVE" https://prompt-factory.readclarito.com/api/v1
```

| Rota | O que devolve |
|---|---|
| `GET /api/v1` | rotas + páginas existentes |
| `GET /api/v1/pages` | páginas com persona resumida (`?status=active`) |
| `GET /api/v1/pages/{id ou nome}` | página + persona + `pool` + `usage` (`?from=&to=`) |
| `GET /api/v1/prompts?from=YYYY-MM-DD&to=YYYY-MM-DD[&page=][&status=]` | prompts de vídeo |
| `GET /api/v1/personas`, `scenarios`, `outfits`, `speeches`, `technical-specs` | listas (`?status=`, `?archetype=` (vazio = genéricos), `?language=` só em falas, `page`, `perPage` até 500) |

**Prompts.**

- Cada item traz os 7 campos do botão "JSON-legenda" da Fila, gerados pelo mesmo código: `code, page, title, caption, datetime, type, ai`.
- Traz também `status`, `production_date`, `post_slot`, os blocos do prompt (`persona, cenario, wardrobe, speech, technical, negative`) e os ids em `refs`.
- `code` = `c_<id>`, a chave que amarra legenda, vídeo e post.
- Por padrão exclui `rejected`.

**Bundle da página.**

- `pool` é o que o motor **pode** usar na página. É limite superior: na geração, o motor ainda filtra por emoção e slot.
  - cenários e roupas: os do arquétipo da persona; se não houver nenhum, os genéricos. O campo `match` diz qual dos dois;
  - falas: as do idioma da página;
  - `companion_speeches`: as de acompanhante;
  - specs: as ativas.
- `usage` é o que de fato foi usado, com `count`.
  - `in_pool: false` = o item foi usado mas saiu do pool;
  - `code: null` = o registro foi apagado.

**Erros:** `{"error":{"code","message"}}`.

- `400 bad_request`;
- `401 unauthorized` (chave inválida ou revogada);
- `404 page_not_found` / `not_found`;
- `502 upstream_error` (banco indisponível; tente de novo).

**Revogar:** apague a chave na tela. Ela para de funcionar em até 1 minuto.
````

- [ ] **Step 6: `CLAUDE.md`, na seção "Ambientes"**

```markdown
- **API de leitura** para os agentes: `https://prompt-factory.readclarito.com/api/v1` (contrato em **`docs/API.md`**). Chaves geradas na tela **Chaves de API** (`/api-keys`, coleção `api_keys`, só o hash). O servidor lê com o usuário de serviço `PB_API_EMAIL`/`PB_API_PASSWORD` (runtime). O JSON-legenda vive em `src/shared/manifest.js`, compartilhado com o botão da Fila.
```

- [ ] **Step 7: Commit**

```bash
git add api/server.js Dockerfile api/env.example docs/API.md CLAUDE.md
git commit -m "feat(api): monta /api/v1 no servidor, copia src/shared no container e documenta a API

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_013CUrHF3aQYNQyshx4j313V"
```

---

### Task 6: Colocar no ar (sessão principal, cada passo ⛔ com OK do Alex)

- [ ] **Step 1: Pré-checagem (só leitura)**
  - todos os testes (`for f in src/shared/__tests__/*.test.js src/lib/__tests__/*.test.js api/__tests__/*.test.js; do node "$f" >/dev/null || echo FALHOU $f; done`) e `npm run build`;
  - quantos commits a prod está atrás de `origin/main`. O deploy de prod leva todos junto: mostre a lista ao Alex.
- [ ] **Step 2: ⛔ PBs (staging e prod)**
  1. Aplicar `1700000022_api_keys.js`: `docker cp` para `/app/pb_migrations` do container do PB e `docker restart`, conforme `deploy/pocketbase/README.md`. Conferir `api_keys criada` no log.
  2. Criar o usuário de serviço `pf-api@pf.local` (`role=admin`, `active=true`), com senha `openssl rand -base64 24`, via superuser.
  3. Testar o login dele.
- [ ] **Step 3: ⛔ Envs `PB_API_EMAIL`/`PB_API_PASSWORD` (runtime) nos dois apps**
  - staging `nlcuerhphhsx5colix4qteam` e prod `marv90lu59ix8894wbjzqaqe`;
  - pela UI do Coolify, ou um `POST` por chave;
  - conferir 1 linha por chave em `environment_variables`.
- [ ] **Step 4: ⛔ `git push origin main`**
  - deploya o staging; não chamar a API neste ciclo;
  - acompanhar a fila (`application_id='11'`) até `finished`;
  - na tela `/api-keys` do staging, gerar uma chave de teste;
  - `curl` em `/api/v1`, `/prompts` e `/pages/<página>`;
  - revogar e confirmar `401` em até 1 minuto.
- [ ] **Step 5: ⛔ Deploy de prod pela API do Coolify do Contabo**
  - conferir antes que nenhum deploy está em voo (`application_id='6'`);
  - depois: 1 container, `/prompt-factory/` → `200`;
  - o Alex gera a chave dele na tela da prod;
  - verificação por conteúdo: o `diff` entre o "JSON-legenda" baixado da Fila e `/api/v1/prompts` do mesmo dia e página, comparando os 7 campos ordenados por `code`, tem que sair vazio.
- [ ] **Step 6: Fechar**
  - uma linha em `docs/ESTADO.md` com o `curl` que prova `/api/v1` respondendo `401` sem chave;
  - commit + push. Esse push deploya o staging: espere terminar.
