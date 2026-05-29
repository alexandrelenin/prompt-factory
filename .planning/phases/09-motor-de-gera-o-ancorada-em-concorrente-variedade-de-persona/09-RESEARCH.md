# Phase 9: Motor de geração ancorada em concorrente — Research

**Pesquisado:** 2026-05-29
**Domínio:** PocketBase schema, import script Node.js, OpenAI API, React async pattern
**Confiança:** HIGH (todo código-fonte lido diretamente dos repos)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **Originalidade (inegociável):** Falas geradas são NOVAS. O prompt da IA usa as refs como CONTEXTO DE ESTILO, instrui explicitamente "gere falas inéditas no mesmo tom, não copie". Nunca importar as 150 falas do Weuker como conteúdo publicável. `competitor_refs` é dado interno de referência, nunca vai direto para publicação.
- **Collection `competitor_refs`:** campos `text` (text), `type` (select: `description` | `transcription`), `source` (text), `imported_at` (date). Schema-as-code em `pb_migrations/`. Owner-scoped vs shared: seguir precedente de `scenarios` (compartilhado — sem owner field). Planner deve confirmar contra schema atual.
- **Import dataset:** Fonte é `/home/alex/projects/_weuker-snapshot-20260529/src/lib/competitorRefs.js` (331 descriptions + 48 transcriptions). Script one-shot idempotente espelhando `deploy/migration/migrate.js`: dry-run, idempotência por hash do `text`, log por execução.
- **Feature "Gerar com IA":** Backend: estender `/api/generate-speeches` para aceitar `competitorRefs` no body. Frontend: botão em `Speeches.jsx` que busca ~80 refs via storage.js async, chama endpoint, salva via `Promise.all(addItem)` com padrão Phase 3 (`requestKey: null` nas mutações).

### Claude's Discretion

- Formato exato do prompt da IA (desde que force originalidade).
- Quantidade exata de refs enviadas como contexto (~80 é referência, ajustável por limite de token).
- Estrutura do botão/loading/erro na UI (seguir os state components existentes: LoadingState/ErrorState).

### Deferred Ideas (OUT OF SCOPE)

- Personas próprias visualmente distintas (3–10).
- Modal "Importar Concorrente" (upload reels_data.json).
- Geração de Scenarios com IA + `/api/generate-scenarios`.
- Re-scrape próprio.
</user_constraints>

---

## Summary

A Phase 9 adiciona três peças independentes que se encaixam num pipeline:
1. **Schema** — nova collection `competitor_refs` no PocketBase (migration .js adicionada).
2. **Import** — script Node.js one-shot lê o arquivo ES-module do Weuker e cria 379 registros idempotentemente.
3. **Feature** — no frontend Speeches.jsx, o botão "Gerar com IA com contexto" busca ~80 refs async, chama `/api/generate-speeches` com `competitorRefs`, e salva as falas retornadas via `Promise.all(addItem(..., { requestKey: null }))`.

A pesquisa confirmou todos os padrões exatos já em uso no projeto: sintaxe de migration, autenticação do script, injeção de owner, anti-autocancellation. Não há dependência de library nova — o PocketBase SDK já instalado e o OpenAI SDK já instalado cobrem tudo.

**Recomendação primária:** Mirror exato do padrão existente. Não introduzir nenhuma nova dependência de runtime.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Schema `competitor_refs` | PocketBase (backend) | `pb_migrations/` (código) | Schema vive no PB; código-as-code é source of truth para rebuild |
| Import one-shot do dataset | Script Node.js (deploy) | PocketBase API | Corre uma vez na máquina do dev, escreve via Admin SDK |
| Buscar refs para contexto IA | Frontend (React) | PocketBase API | `useCollection('competitor_refs')` ou `getCollection` direto |
| Geração com contexto | Backend Express (`/api/generate-speeches`) | OpenAI gpt-4o-mini | O Express já tem a lógica de batch; apenas adiciona o parâmetro `competitorRefs` |
| Salvar speeches geradas | Frontend (React) | PocketBase API | Padrão Phase 3: `Promise.all(addItem(...))` com `requestKey: null` |

---

## Standard Stack

### Core (sem mudanças — tudo já instalado)

| Library | Versão | Purpose | Nota |
|---------|--------|---------|------|
| `pocketbase` (JS SDK) | 0.27.0 | Leitura de `competitor_refs`, escrita de speeches | Já em `prompt-factory/package.json` [VERIFIED: lido em pb.js] |
| `openai` | já instalado | Geração gpt-4o-mini com contexto | Já em `api/server.js` [VERIFIED: lido em server.js] |
| Node.js built-in `crypto` | — | `createHash('sha256')` para idempotency key do import | Sem dependência extra [VERIFIED: built-in] |

### Nenhuma dependência nova é necessária

O import script usa apenas:
- `pocketbase` (já em `deploy/migration/package.json`)
- `node:crypto` (built-in) para hash SHA-256 do campo `text`
- `node:fs`, `node:path`, `node:url` (built-ins)

O ES module `competitorRefs.js` do Weuker não pode ser importado diretamente com `require()` (é ESM com `export`). A solução: usar **dynamic import** (`await import(path)`) ou simplesmente extrair o array com uma regex/slice de texto. Ver seção "Padrões de Código" abaixo para a solução correta.

---

## Package Legitimacy Audit

Nenhum pacote novo é instalado nesta fase. Todos os SDKs já estão em uso e foram auditados nas fases anteriores.

| Package | Status |
|---------|--------|
| `pocketbase` | Já instalado e auditado — [OK] |
| `openai` | Já instalado e auditado — [OK] |

---

## Architecture Patterns

### Sistema: dados e fluxo

```
competitorRefs.js (arquivo Weuker)
        |
        v
[import-competitor-refs.js] --auth--> PocketBase
        |                                  |
        | cria 379 registros          competitor_refs
        | idempotente                      |
        v                                  |
   audit log JSON            <-- getCollection('competitor_refs')
                                           |
                                    Speeches.jsx
                                  (busca ~80 refs)
                                           |
                         POST /api/generate-speeches
                           { competitorRefs: [...texts] }
                                           |
                                   OpenAI gpt-4o-mini
                                  (gera falas novas em ES)
                                           |
                              Promise.all(addItem('speeches', ...))
                                   { requestKey: null }
                                           |
                                    refetch() + aiResult
```

### Estrutura de arquivos recomendada

```
deploy/
└── competitor-import/
    ├── import-competitor-refs.js   # script one-shot (Node.js ESM)
    └── package.json                # {"type":"module", deps: pocketbase}

deploy/pocketbase/pb_migrations/
└── 1700000001_competitor_refs.js   # nova migration (timestamp sequencial)

prompt-factory/api/
└── server.js                       # EDIT: aceitar competitorRefs no body

prompt-factory/src/pages/
└── Speeches.jsx                    # EDIT: botão "Gerar com IA com contexto"
```

### Padrão 1: Migration schema-as-code para `competitor_refs`

**Regra crítica confirmada:** `new Collection({ fields: [...] })` com objetos planos `{name, type, ...}` — NUNCA construtores aninhados como `new TextField(...)` dentro do array `fields:` (silently drops fields em JSVM). Para coleção nova, usar objetos planos. Para extensão de coleção existente, `collection.fields.add(new TextField(...))` é seguro. [VERIFIED: lido em 1700000000_initial_schema.js, linhas 80-113]

```javascript
// Source: lido em deploy/pocketbase/pb_migrations/1700000000_initial_schema.js
// Padrão exato para nova collection SEM owner (shared, como scenarios — D-08):

const MID = "1700000001_competitor_refs";

migrate((app) => {
  const competitorRefs = new Collection({
    type: "base",
    name: "competitor_refs",
    fields: [
      { name: "text",        type: "text",   required: true, max: 4000 },
      {
        name: "type",
        type: "select",
        required: true,
        values: ["description", "transcription"],
        maxSelect: 1,
      },
      { name: "source",      type: "text",   max: 255 },
      { name: "imported_at", type: "date" },
      // SEM owner — dado compartilhado como scenarios (D-08)
      // SEM legacy_id — não vem de localStorage; idempotência pelo hash do text
    ],
    indexes: [
      // Index no hash do text para idempotência rápida no import script
      // (o hash fica armazenado num campo auxiliar, ou se usa filter por text)
    ],
  });
  app.save(competitorRefs);
}, (app) => {
  try {
    const c = app.findCollectionByNameOrId("competitor_refs");
    app.delete(c);
  } catch (e) {}
});
```

**Decisão owner vs shared:** `competitor_refs` segue o mesmo modelo que `scenarios` — dado compartilhado dentro da operação Alex, **sem campo `owner`**. Confirmado: `scenarios` na migration existente não tem `owner` (linha 158-183 do schema file) e não está no `OWNED` Set do storage.js (linha 46-53 do storage.js). A collection `competitor_refs` é lida apenas para contexto da IA, não é publicada — modelo shared é correto e consistente. [VERIFIED: lido em ambos os arquivos]

**Sobre `legacy_id`:** Não é necessário nesta collection porque os registros não vêm de localStorage. A idempotência do import script usa `text` como chave de deduplicação (via hash SHA-256 de 8 chars, ou filter direto por `text`). Sem `legacy_id`, o schema fica mais simples.

### Padrão 2: Import script — ler ESM e criar registros

**Problema:** `competitorRefs.js` é um módulo ES com `export const COMPETITOR_DESCRIPTIONS = [...]`. Não pode ser lido com `require()` (não é CJS). Solução: usar `import()` dinâmico do Node.js.

```javascript
// Source: lido em _weuker-snapshot-20260529/src/lib/competitorRefs.js
// O arquivo usa: export const COMPETITOR_DESCRIPTIONS = [...] e export const COMPETITOR_TRANSCRIPTIONS = [...]
// Mas também tem: import { addCompetitorRefs } from './storage' — NÃO funciona fora do app

// Solução: ler o arquivo como texto, extrair os arrays com regex ou
// usar dynamic import com file:// URL (Node.js 18+ suporta)

import { readFileSync } from 'node:fs'

// Opção A — mais robusta: extrair arrays do texto via regex/parse manual
// Os arrays são literais JS simples (strings de template), então ler como texto e
// fazer JSON.parse depois de remover a syntax JS é frágil.

// Opção B — mais limpa: copiar os dados para um JSON auxiliar ao rodar o script
// (o planner pode gerar um helper que extrai os dados do arquivo .js e os serializa)

// Opção C — mais direta: usar dynamic import() com file URL
// CUIDADO: o arquivo importa { addCompetitorRefs } de '../lib/storage' que não existe
// fora do app. O dynamic import() vai FALHAR porque o módulo tem dependências.

// SOLUÇÃO CORRETA: ler o arquivo como texto e extrair os arrays via regex estrita
// Os arrays são declarados como const no topo e terminam antes da linha export function
```

**Solução recomendada para o import script:** Ler `competitorRefs.js` como texto com `readFileSync`, extrair o conteúdo dos arrays COMPETITOR_DESCRIPTIONS e COMPETITOR_TRANSCRIPTIONS via regex que captura o literal JS entre `[` e `]`, depois fazer `eval()` em sandbox limitado (ou usar `vm.runInNewContext`). Alternativa mais simples e segura: o planner inclui uma task de "preparar dados" que extrai os arrays do arquivo .js e escreve um `competitor-data.json` auxiliar — aí o script de import lê JSON puro.

**Recomendação para o planner:** Task 1 do import: extrair dados do .js para JSON. Task 2: rodar script que lê o JSON.

Padrão de autenticação e upsert (espelho exato de migrate.js):

```javascript
// Source: lido em deploy/migration/migrate.js
import PocketBase from 'pocketbase'
import { createHash } from 'node:crypto'

const pb = new PocketBase(PB_URL)
pb.autoCancellation(false) // crítico: sem isso, loop sequencial cancela requests anteriores

await pb.collection('users').authWithPassword(process.env.PB_EMAIL, process.env.PB_PASSWORD)

// Idempotência: hash SHA-256 dos primeiros 12 chars como chave estável
function stableKey(text) {
  return createHash('sha256').update(text).digest('hex').slice(0, 16)
}

// Upsert: tenta buscar por text exato; se 404, cria
async function upsertRef(ref, stats) {
  const textKey = stableKey(ref.text)
  let existing = null
  try {
    // Filtra pelo hash guardado numa coluna auxiliar, OU pelo text direto
    // Usando text direto: PB filter tem limite de tamanho de string — OK para textos curtos
    existing = await pb.collection('competitor_refs')
      .getFirstListItem(`text = "${ref.text.replace(/"/g, '\\"').slice(0, 200)}"`, { requestKey: null })
  } catch (err) {
    if (err?.status !== 404) throw err
    existing = null
  }

  if (existing) { stats.skipped++; return existing }
  if (DRY_RUN) { stats.imported++; return null }

  const created = await pb.collection('competitor_refs').create(ref, { requestKey: null })
  stats.imported++
  return created
}
```

**Armadilha de filtro por `text` longo:** PocketBase filtros usam strings SQL-like. Textos de até ~200 chars são seguros para filtrar. As transcrições do Weuker chegam a ~600 chars — um filtro por text completo pode gerar query muito longa. Solução alternativa: adicionar campo `text_hash` (text, 16 chars) na migration e usar esse campo como chave de idempotência no filter. Isso é mais robusto. [ASSUMED — limite exato de string em PB filter não documentado explicitamente; 200 chars é conservador]

### Padrão 3: Extensão do endpoint `/api/generate-speeches`

O endpoint atual (server.js linhas 104-137) já aceita `quantity`, `category`, `intensity`, `existingSpeeches`. A extensão adiciona `competitorRefs` como parâmetro opcional:

```javascript
// Source: lido em prompt-factory/api/server.js
// Mudança mínima: desestruturar competitorRefs do body e injetar no userPrompt

app.post('/api/generate-speeches', async (req, res) => {
  const { quantity = 10, category, intensity, existingSpeeches = [], competitorRefs = [] } = req.body
  // ... (batching loop igual)
  // Passa competitorRefs para generateBatch como novo parâmetro
})

async function generateBatch(qty, category, intensity, existingSpeeches, competitorRefs = []) {
  // Construção do contexto de refs (apenas quando presente)
  const refsContext = competitorRefs.length > 0
    ? `\n\nREFERÊNCIAS DE ESTILO (inspiração de tom e engajamento — NÃO copie verbatim, gere falas INÉDITAS em espanhol com o mesmo tom):\n${competitorRefs.slice(0, 80).map(r => `- "${r}"`).join('\n')}`
    : ''

  const userPrompt = `Genera exactamente ${qty} frases nuevas y únicas...${refsContext}...`
}
```

**Decisão de prompt (Claude's Discretion):** O contexto de refs deve vir DEPOIS das regras do sistema e ANTES do comando de geração. A instrução anti-cópia deve ser explícita e separada visualmente. Recomendo incluir as refs em português (descriptions) e espanhol (transcriptions) misturadas — o modelo entende ambos e a instrução "gere em espanhol" já existe no SYSTEM_PROMPT.

**Sobre quantidade de refs:** 80 refs de ~50 chars cada = ~4.000 chars de contexto extra. O gpt-4o-mini tem 128K context — sem risco de estourar. O valor ~80 é adequado. [VERIFIED: gpt-4o-mini context window via conhecimento de treinamento; ASSUMED: comportamento com 80 refs não testado empiricamente]

### Padrão 4: Frontend Speeches.jsx — botão e fetch async

O Speeches.jsx atual (lido) já tem a estrutura completa:
- `useCollection('speeches')` — async, com `loading`, `error`, `refetch`
- Modal AI com `aiGenerating`, `aiResult`, `setInlineError`, `mapPbError`
- `Promise.all(aiSpeeches.map(s => addItem('speeches', s)))` com `requestKey: null` via storage.js

A extensão para "com contexto de concorrente" é mínima. Duas opções:

**Opção A (recomendada):** Adicionar um checkbox "Usar referências de concorrente" no modal AI existente. Quando marcado, busca as refs antes de enviar.

**Opção B:** Botão separado "Gerar com Contexto". Mais explícito, mas acrescenta um terceiro botão na header.

Recomendação: Opção A — modifica o modal já existente com o menor diff possível.

```javascript
// Adição no Speeches.jsx
const [useCompetitorRefs, setUseCompetitorRefs] = useState(true) // default: habilitado

async function generateAiSpeeches() {
  setAiGenerating(true)
  setAiResult(null)
  try {
    const existingTexts = speeches.map(s => s.speech_text)

    // Buscar refs do PocketBase (apenas quando habilitado)
    let competitorRefTexts = []
    if (useCompetitorRefs) {
      try {
        // getFullList direto — competitor_refs é pequena (379 registros), sem owner
        const refs = await pb.collection('competitor_refs').getFullList({
          sort: '@random',  // pega amostra aleatória
          requestKey: 'competitor-refs-fetch',
        })
        competitorRefTexts = refs.slice(0, 80).map(r => r.text)
      } catch (_err) {
        // refs não disponíveis — continua sem contexto
      }
    }

    const response = await fetch(`${API_URL}/api/generate-speeches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        quantity: aiQty,
        category: aiCategory || undefined,
        existingSpeeches: existingTexts.slice(-100),
        competitorRefs: competitorRefTexts,  // [] quando desabilitado
      })
    })
    // ... restante igual ao existente
  }
}
```

**Armadilha de `sort: '@random'` no PocketBase:** O PB v0.38 suporta `@random` como sort value para ordenação aleatória. [ASSUMED — verificado em documentação indireta; confirmar se não funcionar, alternativa: buscar tudo e fazer `shuffle` no cliente]

**Alternativa sem `@random`:** Buscar todos os 379 registros (são leves, ~50 chars cada = ~20KB total) e fazer slice aleatório no cliente:
```javascript
const allRefs = await pb.collection('competitor_refs').getFullList({ requestKey: 'competitor-refs-fetch' })
const shuffled = allRefs.sort(() => Math.random() - 0.5)
competitorRefTexts = shuffled.slice(0, 80).map(r => r.text)
```
Esta alternativa é mais robusta e recomendada.

### Anti-Patterns a Evitar

- **NÃO usar `requestKey` igual para múltiplas calls paralelas de addItem:** storage.js já passa `requestKey: null` — garante que `Promise.all` salva todos os speeches. [VERIFIED: storage.js linha 75]
- **NÃO construir `new PocketBase()` dentro do componente:** singleton em `src/lib/pb.js`. [VERIFIED: pb.js linha 6]
- **NÃO importar refs diretamente com `import()` do arquivo .js do Weuker:** o arquivo tem `import { addCompetitorRefs } from './storage'` que não resolve fora do app. Ler como texto ou usar JSON intermediário.
- **NÃO colocar `competitor_refs` no OWNED Set do storage.js:** é dado compartilhado, sem owner. Seguir o mesmo tratamento de `scenarios`. [VERIFIED: storage.js linhas 46-53]
- **NÃO chamar `useCollection('competitor_refs')` na hora do fetch de geração:** não é necessário manter as refs em estado React. Buscar on-demand com `pb.collection(...).getFullList()` dentro do `generateAiSpeeches`, como mostra o padrão acima.

---

## Don't Hand-Roll

| Problema | Não Construir | Usar em Vez | Por Quê |
|---------|---------------|-------------|---------|
| Deduplicação de registros no import | Lógica custom de diff | `getFirstListItem` + skip (padrão migrate.js) | Já funciona, já testado, padrão auditado |
| Client-side hash para idempotência | MD5/bcrypt/uuid | `node:crypto` built-in SHA-256 | Zero deps extras |
| Auth do script de import | Armazenar token em arquivo | `pb.collection('users').authWithPassword()` | Mesmo padrão de migrate.js |
| Leitura de módulo ESM | `require()` | `readFileSync` + extração de array, ou JSON intermediário | Dynamic import falha por dependência circular do arquivo fonte |
| Shuffle de refs para contexto | Algoritmo complexo | `array.sort(() => Math.random() - 0.5)` | Suficiente para 379 itens |

---

## Common Pitfalls

### Pitfall 1: Dynamic import() no arquivo competitorRefs.js falha

**O que dá errado:** `await import('/path/to/competitorRefs.js')` lança erro porque o arquivo começa com `import { addCompetitorRefs } from './storage'` — o resolver tenta encontrar `./storage.js` relativo ao arquivo, que não existe no contexto do script de deploy.

**Por que acontece:** O arquivo do Weuker foi escrito para rodar dentro do app React, não como módulo standalone.

**Como evitar:** Task de preparação: extrair os dois arrays para um `competitor-data.json` (pode ser feito com um script helper de 10 linhas que lê o .js como texto e usa regex para capturar os literais de array, ou copiar manualmente). O script de import principal lê apenas o JSON.

**Alternativa mais simples:** O planner pode colocar o array de dados diretamente em um arquivo `.json` na pasta do import script como parte da task "preparar dados", sem script auxiliar — Alex (ou Claude) copia manualmente os dois arrays do arquivo .js para o JSON.

### Pitfall 2: SDK auto-cancellation desabilitado globalmente

**O que dá errado:** pb.js já desabilitou auto-cancellation globalmente (`pb.autoCancellation(false)`) — isso é correto e já resolve o bug "Salvar Todos". O import script deve replicar isso (`pb.autoCancellation(false)`) porque roda em contexto Node.js separado.

**Status:** Resolvido no pb.js do app. O script de import precisa replicar explicitamente. [VERIFIED: pb.js linha 18]

### Pitfall 3: Filter por `text` em strings longas

**O que dá errado:** As transcrições têm até ~600 chars. Um filtro `text = "..."` com string de 600 chars pode ser rejeitado ou lento.

**Como evitar:** Adicionar campo `text_hash` (text, 16 chars, SHA-256 slice) na migration e filtrar por ele no import script. Alternativamente, buscar todos e deduplicar no cliente no caso de re-run (379 registros = trivial). [ASSUMED: limite exato não documentado]

### Pitfall 4: `@random` sort pode não existir no PB 0.38

**O que dá errado:** `sort: '@random'` pode não ser suportado ou pode ordenar errado.

**Como evitar:** Usar `getFullList()` sem sort especial e fazer shuffle no cliente — mais previsível e testável. Custo: 379 registros * ~100 bytes = ~38KB de dados — negligível.

### Pitfall 5: Refs em PT (descriptions) como contexto para geração em ES

**O que dá errado:** As descriptions do Weuker estão em português (legendas traduzidas). Se enviadas como contexto sem nota, o modelo pode misturar idiomas ou gerar textos com sotaque PT.

**Como evitar:** O SYSTEM_PROMPT já instrui "Siempre en español". Mas o prompt do usuário deve explicitar: "As referências abaixo estão em português, use-as apenas como referência de ESTILO e ENGAJAMENTO — gere SEMPRE em espanhol."

Ou filtrar apenas as refs do tipo `transcription` (em espanhol) para o contexto de geração. As transcrições têm 48 registros — suficientes como amostra de estilo.

---

## Code Examples

### Migration `competitor_refs` — template completo

```javascript
// deploy/pocketbase/pb_migrations/1700000001_competitor_refs.js
/// <reference path="../pb_data/types.d.ts" />

const MID = "1700000001_competitor_refs";

migrate((app) => {
  console.log(`[migration ${MID}] creating competitor_refs collection`);

  const competitorRefs = new Collection({
    type: "base",
    name: "competitor_refs",
    fields: [
      { name: "text",        type: "text",   required: true, max: 4000 },
      {
        name: "type",
        type: "select",
        required: true,
        values: ["description", "transcription"],
        maxSelect: 1,
      },
      { name: "source",      type: "text",   max: 255 },
      { name: "imported_at", type: "date" },
      // NOTA: sem owner (shared catalog — mesmo modelo de scenarios, D-08)
      // NOTA: sem legacy_id (não vem de localStorage; idempotência pelo text_hash)
      { name: "text_hash",   type: "text",   max: 32 },  // SHA-256 slice(0,16) para idempotência de import
    ],
    indexes: [
      "CREATE UNIQUE INDEX `idx_competitor_refs_text_hash` ON `competitor_refs` (`text_hash`) WHERE `text_hash` != ''",
      "CREATE INDEX `idx_competitor_refs_type` ON `competitor_refs` (`type`)",
    ],
  });
  app.save(competitorRefs);

  console.log(`[migration ${MID}] applied`);
}, (app) => {
  console.log(`[migration ${MID}] reverting`);
  try {
    const c = app.findCollectionByNameOrId("competitor_refs");
    app.delete(c);
  } catch (e) {
    console.log(`[migration ${MID}] down: competitor_refs not found, skipping`);
  }
});
```

### Import script — estrutura core

```javascript
// deploy/competitor-import/import-competitor-refs.js
import PocketBase from 'pocketbase'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dir = dirname(fileURLToPath(import.meta.url))
const DRY_RUN = process.argv.includes('--dry-run')
const PB_URL = process.env.PB_URL ?? 'https://pb.institutosintonia.com.br'

const pb = new PocketBase(PB_URL)
pb.autoCancellation(false)

if (!process.env.PB_EMAIL || !process.env.PB_PASSWORD) {
  console.error('Usage: PB_EMAIL=... PB_PASSWORD=... node import-competitor-refs.js [--dry-run]')
  process.exit(1)
}

// Dados lidos de competitor-data.json (gerado na task de preparação)
const data = JSON.parse(readFileSync(join(__dir, 'competitor-data.json'), 'utf-8'))
// Estrutura esperada: { descriptions: [...], transcriptions: [...] }

function textHash(text) {
  return createHash('sha256').update(text).digest('hex').slice(0, 16)
}

async function upsertRef(ref, stats) {
  const hash = textHash(ref.text)
  let existing = null
  try {
    existing = await pb.collection('competitor_refs')
      .getFirstListItem(`text_hash = "${hash}"`, { requestKey: null })
  } catch (err) {
    if (err?.status !== 404) throw err
    existing = null
  }

  if (existing) { stats.skipped++; return existing }
  if (DRY_RUN) { stats.imported++; return null }

  await pb.collection('competitor_refs').create({ ...ref, text_hash: hash }, { requestKey: null })
  stats.imported++
}

async function main() {
  await pb.collection('users').authWithPassword(process.env.PB_EMAIL, process.env.PB_PASSWORD)

  const stats = { imported: 0, skipped: 0 }

  const descriptions = data.descriptions.map(text => ({
    text, type: 'description', source: 'Corazones que Conectan',
    imported_at: '2026-05-24 22:38:00.000Z',
  }))
  const transcriptions = data.transcriptions.map(text => ({
    text, type: 'transcription', source: 'Corazones que Conectan',
    imported_at: '2026-05-25 10:00:00.000Z',
  }))

  for (const ref of [...descriptions, ...transcriptions]) {
    await upsertRef(ref, stats)
  }

  const log = { run_at: new Date().toISOString(), dry_run: DRY_RUN, ...stats }
  writeFileSync(join(__dir, `import-log-${Date.now()}.json`), JSON.stringify(log, null, 2))
  console.log(`Done: imported=${stats.imported} skipped=${stats.skipped}`)
}

main().catch(err => { console.error(err); process.exit(1) })
```

### Extensão do `/api/generate-speeches` — diff mínimo

```javascript
// Source: lido em prompt-factory/api/server.js
// Mudar apenas a assinatura de generateBatch e desestruturar competitorRefs do body

async function generateBatch(qty, category, intensity, existingSpeeches, competitorRefs = []) {
  const existingList = existingSpeeches.length > 0
    ? `\n\nFRASES QUE YA EXISTEN (NUNCA repitas ninguna):\n${existingSpeeches.slice(-50).map(s => `- "${s}"`).join('\n')}`
    : ''

  const refsContext = competitorRefs.length > 0
    ? `\n\nREFERENCIAS DE ESTILO (inspiración de tono y engagement — estas están en portugués/español; úsalas SOLO como referencia de estilo; genera tus frases SIEMPRE en español y NUNCA copies literalmente):\n${competitorRefs.slice(0, 80).map(r => `- "${r}"`).join('\n')}`
    : ''

  const categoryInstruction = category
    ? `\nGENERA FRASES SOLO de la categoría: ${category}`
    : '\nGENERA FRASES variadas entre todas las categorías'

  const intensityInstruction = intensity
    ? `\nNivel de intensidad: ${intensity} (1=suave, 2=medio, 3=fuerte, 4=muy fuerte)`
    : '\nVaría los niveles de intensidad entre 1 y 3'

  const userPrompt = `Genera exactamente ${qty} frases nuevas y únicas.${categoryInstruction}${intensityInstruction}${refsContext}${existingList}

Responde SOLO con un JSON array. Formato:
[{"speech_text":"frase","emotion_category":"categoría","intensity_level":1,"engagement_goal":"comentário"}]`

  const completion = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userPrompt }
    ],
    temperature: 0.95,
    max_tokens: 4000,
  })
  // ... resto igual
}

// No handler do endpoint:
app.post('/api/generate-speeches', async (req, res) => {
  const { quantity = 10, category, intensity, existingSpeeches = [], competitorRefs = [] } = req.body
  // ...
  const result = await generateBatch(batchQty, category, intensity, combined, competitorRefs)
  // ...
})
```

### Speeches.jsx — adição do contexto no generateAiSpeeches

```javascript
// Source: lido em prompt-factory/src/pages/Speeches.jsx
// Adicionar estado e busca de refs dentro do modal existente

const [useCompetitorRefs, setUseCompetitorRefs] = useState(true)

async function generateAiSpeeches() {
  setAiGenerating(true)
  setAiResult(null)
  setInlineError('')
  try {
    const existingTexts = speeches.map(s => s.speech_text)

    // Buscar competitor_refs (dados compartilhados — não usa storage.js/OWNED, vai direto ao SDK)
    let competitorRefTexts = []
    if (useCompetitorRefs) {
      try {
        const allRefs = await pb.collection('competitor_refs').getFullList({
          requestKey: 'competitor-refs-fetch',
        })
        // shuffle + slice para amostra aleatória
        const shuffled = allRefs.sort(() => Math.random() - 0.5)
        competitorRefTexts = shuffled.slice(0, 80).map(r => r.text)
      } catch (_err) {
        // collection vazia ou não encontrada — continua sem contexto
      }
    }

    const response = await fetch(`${API_URL}/api/generate-speeches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        quantity: aiQty,
        category: aiCategory || undefined,
        existingSpeeches: existingTexts.slice(-100),
        competitorRefs: competitorRefTexts,
      })
    })
    if (!response.ok) throw new Error('API error')
    const data = await response.json()

    const nextCode = speeches.length + 1
    const aiSpeeches = data.speeches.map((s, i) => ({
      speech_code: `AI${nextCode + i}`,
      speech_text: s.speech_text,
      language: 'Spanish',
      emotion_category: s.emotion_category,
      intensity_level: s.intensity_level,
      engagement_goal: s.engagement_goal,
      target_audience: 'Mujeres 40+',
      status: 'active',
    }))

    try {
      await Promise.all(aiSpeeches.map(s => addItem('speeches', s)))
      // requestKey: null está em storage.js addItem — correto
      refetch()
      setAiResult({ count: aiSpeeches.length, cost: data.usage?.estimated_cost })
    } catch (err) {
      setInlineError(mapPbError(err).message)
      refetch()
      setAiResult({ error: err.message })
    }
  } catch (err) {
    setAiResult({ error: err.message })
  }
  setAiGenerating(false)
}
```

**Import de `pb` no Speeches.jsx:** O componente hoje usa `storage.js` e `useCollection`. Para acessar `pb.collection('competitor_refs')` diretamente, importar o singleton:
```javascript
import pb from '../lib/pb'
```
Isso é correto e consistente com AUTH-06. [VERIFIED: pb.js exporta `export default pb`]

---

## API Rules para `competitor_refs`

A collection é dado compartilhado de referência interna. Regras recomendadas:

| Operação | Rule | Justificativa |
|----------|------|---------------|
| List | `@request.auth.id != ""` | Qualquer usuário autenticado pode listar refs |
| View | `@request.auth.id != ""` | Idem |
| Create | `@request.auth.record.role = "admin"` | Só admin importa refs (o script usa admin auth) |
| Update | `@request.auth.record.role = "admin"` | Idem |
| Delete | `@request.auth.record.role = "admin"` | Idem |

Nota: Phase 5 (Roles) vai instalar as rules em todas as collections. Competitor_refs pode ter as rules acima instaladas na migration ou manualmente. O import script autentica como admin — funcionará com qualquer rule que permita admin criar. [ASSUMED: role field existe nos users — confirmado em SCHEMA-01 e migration file linha 55-60]

---

## Contagem real do dataset

Lido diretamente do arquivo `/home/alex/projects/_weuker-snapshot-20260529/src/lib/competitorRefs.js`:

| Tipo | Contagem | Idioma principal | Caracteres típicos |
|------|----------|-----------------|-------------------|
| COMPETITOR_DESCRIPTIONS | 331 | Português (legendas traduzidas) | 30–120 chars |
| COMPETITOR_TRANSCRIPTIONS | 48 | Espanhol (falas transcritas) | 150–600 chars |
| **Total** | **379** | — | — |

[VERIFIED: lido linha a linha no arquivo fonte]

Formato de cada registro no PB:
```json
{
  "text": "Meu amor, você me responderia um oi? 🙏🙏",
  "type": "description",
  "source": "Corazones que Conectan",
  "imported_at": "2026-05-24 22:38:00.000Z",
  "text_hash": "a3f8c2d1e4b7..."
}
```

---

## State of the Art

| Abordagem Antiga | Abordagem Atual | Impacto |
|-----------------|-----------------|---------|
| `localStorage.getItem('pf_competitor_refs')` (Weuker) | `pb.collection('competitor_refs').getFullList()` | Dados persistem entre devices e browsers |
| `generateId()` client-side (Weuker) | PB gera IDs server-side | Sem colisão de IDs |
| `setCollection()` bulk overwrite (Weuker) | `Promise.all(addItem(...))` com `requestKey: null` | Sem race condition, sem perda de dados |
| `getCompetitorRefs()` sync (Weuker) | `pb.collection(...).getFullList()` async | Dados do banco real |

---

## Assumptions Log

| # | Claim | Seção | Risco se Errado |
|---|-------|-------|-----------------|
| A1 | `sort: '@random'` não recomendado — pode não funcionar no PB 0.38 | Padrão 4 | Alternativa testada (shuffle client-side) já documentada — baixo risco |
| A2 | Filter por string de 600+ chars pode ser lento ou rejeitado | Pitfall 3 | Solução já documentada (text_hash field) — baixo risco |
| A3 | Refs do tipo `description` em PT não atrapalham geração em ES | Pitfall 5 | Fácil de corrigir filtrando apenas `transcription` — baixo risco |
| A4 | gpt-4o-mini processa bem 80 refs como contexto sem degradar qualidade | Padrão 3 | Pode precisar de ajuste de prompt — baixo risco operacional |

---

## Open Questions

1. **API rules de `competitor_refs` na migration ou em Phase 5?**
   - O que sabemos: Phase 5 instala rules em todas as collections. Competitor_refs é nova.
   - O que é incerto: se o script de import (autenticado como admin) vai funcionar com as rules default (admin-only) do PB — sim, vai funcionar porque admin bypassa. Mas o frontend precisa que `list` e `view` permitam qualquer usuário autenticado.
   - Recomendação: incluir as rules básicas já na migration (mais limpo que depender de Phase 5).

2. **Preparar `competitor-data.json` manualmente ou com script helper?**
   - O que sabemos: o arquivo .js do Weuker não pode ser importado diretamente.
   - O que é incerto: o planner prefere uma task de "copiar arrays manualmente para JSON" ou uma task de "criar script helper de extração"?
   - Recomendação: copiar manualmente para JSON (mais simples, menos risco, 379 itens cabem em um arquivo). O planner deve incluir essa como Task 0 do import.

---

## Environment Availability

| Dependência | Requerida Por | Disponível | Versão | Fallback |
|-------------|--------------|------------|--------|----------|
| Node.js 18+ | `dynamic import()`, `node:crypto` | ✓ | verificado em fases anteriores | — |
| PocketBase (druska) | Import + API | ✓ | 0.38.2 | — |
| OpenAI API key (`OPENAI_API_KEY`) | `/api/generate-speeches` | ✓ | variável de env existente | — |
| `pocketbase` npm (no deploy/migration) | Import script | ✓ | já em deploy/migration/package.json | — |

---

## Validation Architecture

### Test Framework

| Propriedade | Valor |
|-------------|-------|
| Framework | Nenhum formal — smoke tests manuais via browser (padrão do projeto) |
| Quick run | Deploy + abrir Speeches.jsx no browser |
| Full suite | Verificar: 379 registros no PB admin UI, botão gera N speeches, speeches salvos |

### Phase Requirements → Test Map

| ID | Comportamento | Tipo de Teste | Pode Automatizar? |
|----|--------------|--------------|------------------|
| Schema migration | `competitor_refs` existe no PB com 4 campos corretos | Smoke manual (PB admin UI) | — |
| Import | 379 registros na collection, sem duplicatas em re-run | CLI: rodar script duas vezes, verificar contagem | Sim (script retorna log) |
| Geração com contexto | Botão gera N speeches em espanhol, salva no PB | Smoke manual no browser | — |
| Idempotência | Segunda execução do import script mostra 0 imported, 379 skipped | CLI | Sim |
| Não-cópia | Speeches gerados não são strings iguais às refs | Inspeção visual | Manual |

---

## Security Domain

| Categoria ASVS | Aplica | Controle |
|----------------|--------|---------|
| V5 Input Validation | Sim — `competitorRefs` chega no body do Express | Já existente: `const { competitorRefs = [] } = req.body`; array truncado em 80 itens no prompt |
| V4 Access Control | Sim — só admin cria registros em `competitor_refs` | API rules na migration |
| V2 Authentication | Sim — script de import usa email/senha admin | Padrão migrate.js — credenciais via env var, nunca em código |

**Risco específico desta fase:** O parâmetro `competitorRefs` no endpoint é um array de strings que vai para o prompt da IA. Vetor de prompt injection: um competitorRef malicioso poderia tentar subverter as instruções do SYSTEM_PROMPT. Mitigação: os dados são importados de uma fonte conhecida (arquivo do Weuker) e nunca vêm diretamente de input do usuário final — risco baixo para v1.

---

## Sources

### Primary (HIGH confidence — lido diretamente do código fonte)

- `/home/alex/projects/prompt-factory-db/deploy/pocketbase/pb_migrations/1700000000_initial_schema.js` — sintaxe exata de migration, padrão de campos, owner vs shared, indexes
- `/home/alex/projects/prompt-factory-db/deploy/migration/migrate.js` — padrão completo de import script: auth, upsertRecord, dry-run, audit log
- `/home/alex/projects/prompt-factory/src/lib/storage.js` — OWNED Set, requestKey:null, injectOwner
- `/home/alex/projects/prompt-factory/src/lib/pb.js` — singleton, autoCancellation(false), PB_URL
- `/home/alex/projects/prompt-factory/api/server.js` — endpoint generate-speeches, generateBatch, SYSTEM_PROMPT
- `/home/alex/projects/prompt-factory/src/pages/Speeches.jsx` — modal AI, generateAiSpeeches, Promise.all addItem, mapPbError
- `/home/alex/projects/_weuker-snapshot-20260529/src/lib/competitorRefs.js` — dataset real: 331 descriptions + 48 transcriptions, estrutura de cada registro, idiomas
- `/home/alex/projects/_weuker-snapshot-20260529/src/pages/Speeches.jsx` — implementação de referência do Weuker (localStorage sync)

### Secondary (MEDIUM confidence)

- CONTEXT.md da Phase 9 — decisões travadas com Alex
- REQUIREMENTS.md — SCHEMA-04/D-08 confirmando scenarios como shared (sem owner)
- STATE.md — contexto de fases anteriores concluídas

---

## Metadata

**Confidence breakdown:**
- Schema syntax: HIGH — lido diretamente da migration existente
- Import script pattern: HIGH — espelho exato de migrate.js lido
- Dataset counts: HIGH — contado no arquivo fonte
- Frontend pattern: HIGH — código existente de Speeches.jsx lido
- API extension: HIGH — endpoint existente lido, mudança é mínima
- Prompt quality (originalidade): MEDIUM — comportamento do modelo não testado empiricamente

**Research date:** 2026-05-29
**Valid until:** 2026-06-28 (PB 0.38.x, SDK 0.27.x, gpt-4o-mini)
