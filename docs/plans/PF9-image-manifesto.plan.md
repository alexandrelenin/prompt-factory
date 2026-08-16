# PF-9 — image-prompts-*.json: datetime/type (manifesto válido de foto) — PLANO

**Tarefa:** PF-9 do MASTER_PLAN · **Data:** 2026-08-15 · **Trilha:** prompt-factory 100% → yesbot
**Status:** ⏸ aguardando revisão do Alex (nada foi alterado — nem código, nem PocketBase)
**Handoff de origem:** `docs/plans/PF9-image-manifesto.handoff.md` (fonte da verdade)

> Este documento é só o PLANO. A execução (diff do ImageStudio.jsx + testes no yesbot)
> só acontece depois do Alex aprovar e despachar via `ag`.

> ✅ **Revisado em 2026-08-15** conforme o parecer PF-9 (`docs/plans/REVISAO-PF-2026-08-15.md`):
> correções 1 (datetime derivado/estimado + amostra com dois slots + política de colisão),
> 2 (teste/fixture `IMG-...` × `matchFileByCode`) e 3 (`imageTitleHook` = mesmo algoritmo do
> `titleHook` + caption sem pergunta) aplicadas em §1.2, §3, §4, §6, §7 e §8.
>
> 🔁 **2ª rodada (parecer PF-9, 2026-08-15):** caminhos corrigidos (`src/lib/facebook-publish.ts` e
> `src/workers/autopost.ts`; `workers/index.ts:456-457` é a fila DRIP, não autopost), conclusão de
> colisão/jitter reescrita conforme o código REAL (jitter determinístico de escrita + teto por tick,
> §7.4/R9) e teste §4.1 reescrito no padrão ESM do `generateCaption.test.js` (bundle esbuild
> temporário + import dinâmico, sem `require`).

---

## 1. Recomendação: origem do `datetime` = opção (b) — derivar no EXPORT, SEM migração, SEM schema

### 1.1 Avaliação das três opções (verificada no código real)

| Opção | O que é | Veredito |
|---|---|---|
| **(a) `image_slots` têm `horario`?** | **SIM** — coleção `image_slots` tem campo `horario` ("HH:MM"), usado no bulk para ciclar slots (`activeImageSlots[i % length]`, ImageStudio.jsx:415). **MAS** o record de `image_prompts` **NÃO persiste qual slot gerou cada linha** (payloads de `handleSave` :222-236 e `handleRunBulk` :439-453 não têm `slot_id` nem `post_slot`). | ❌ como fonte **por registro** — impossível recuperar a hora de cada linha sem replay frágil da ordem de geração (depende de `bulkQty`, seleção de páginas e estado dos slots ativos na época — tudo mudou desde 580). ✅ como **catálogo** de horários padrão de foto (alimenta a (b)). |
| **(b) Derivar de horários padrão de foto** | No **EXPORT**: `datetime = production_date + 'T' + horario do slot ativo do mesmo image_kind` (1º por horário; fallback fixo `'12:00'`). Zero mudança de schema, zero migração, determinístico por export. ⚠️ **Horário DERIVADO/ESTIMADO** — o record de `image_prompts` não persiste o slot que o criou, então o export NÃO recupera a hora real de geração; entrega o horário padrão do 1º slot ativo do kind (colisão possível — ver §7.3). | ✅ **RECOMENDADA** — cumpre a restrição dura do handoff ("sem migração das 580 existentes") e espelha o `formatDatetimeIso` dos vídeos. |
| **(c) Campo novo `production_datetime` no PB (PATCH schema `image_prompts`)** | Gravar a hora no save (bulk/usar slot) e ler no export. Corrige a raiz, mas **exige backfill das 580 existentes** (migração de dados) — proibido pelo handoff §4. | ❌ **descartada agora**; registrada como **evolução futura** (campo aditivo, só registros NOVOS, sem backfill: `handleSave`/`handleRunBulk` passariam a gravar `production_datetime = production_date + slot.horario`; o export passaria a preferir `r.production_datetime` quando presente). |

### 1.2 Formato e fuso

- Formato emitido: `YYYY-MM-DDTHH:MM` — **espelho exato** do `formatDatetimeIso` dos vídeos (ProductionQueue.jsx:484-488). Sem timezone/offset; o fuso é resolvido no yesbot pelo `timezone` da página (`yb_pages`).
- O contrato aceita `[T ]` e normaliza para `YYYY-MM-DD HH:MM:SS` (`normalizeManifestDatetime`, yesbot/src/lib/autopost/manifest.ts:38-48) — o `T` já é validado no teste contrato-alvo existente.

> ⚠️ **Natureza do horário (parecer PF-9, correção 1):** `datetime` é **derivado/estimado**. O registro não
> persiste qual slot gerou cada linha (payloads de `handleSave` :222-236 e `handleRunBulk` :439-453 não têm
> `slot_id` nem `post_slot`), então a hora emitida é o horário padrão de foto do 1º slot ativo do mesmo
> `image_kind` — NÃO a hora real de geração. Isso fica explícito no comentário do helper `imageSlotTime`
> (§2) e coberto no aceite (§7.3, amostra com dois slots do mesmo kind). Sem migração, é a única alternativa
> para as 580 linhas históricas — e ela não recupera a hora real.

### 1.3 Mudança de schema

**Nenhuma.** Sem PATCH no PB, sem backfill. As 580 continuam intocadas (ids `c_<id>` compartilhados com autopost).

---

## 2. Diff proposto — `src/pages/ImageStudio.jsx` (`handleExportImageJson`, linhas 247-260)

```js
// helper local (junto aos demais helpers do componente), espelhando formatDatetimeIso:
function imageSlotTime(kind) {
  // Horário DERIVADO/ESTIMADO (parecer PF-9, correção 1): o record não persiste o slot que o criou;
  // usamos o horário do 1º slot ativo do kind — `find()` retorna sempre o primeiro (lista já ordenada
  // por horario, linha 136). Colisão conhecida: com 2+ slots ativos do MESMO kind, TODAS as linhas do
  // kind caem no horário do primeiro slot (política do yesbot verificada em §7.4 — o jitter
  // determinístico de escrita espalha por item e o dispatch publica no máx. 3 por tick).
  const slot = activeImageSlots.find(s => s.image_kind === kind)
  const time = String(slot?.horario || '').match(/^\d{2}:\d{2}$/) ? slot.horario : ''
  return time || '12:00'   // fallback determinístico se não há slot ativo do kind / horário malformado
}

function handleExportImageJson() {
  if (filteredImagePrompts.length === 0) return
  const rows = filteredImagePrompts.map(r => ({
    code: r.code,
    title: imageTitleHook(r.caption),        // (3) gancho via MESMO algoritmo do titleHook de vídeo — ver §3
    page: pages.find(p => p.id === r.page_id)?.page_name || r.page_id,
    persona: r.persona_code,                  // mantido — coerceRow ignora chaves fora do contrato
    kind: r.image_kind,                       // mantido
    prompt: r.prompt,                         // mantido
    caption: r.caption,
    datetime: `${r.production_date}T${imageSlotTime(r.image_kind)}`,  // NOVO — DERIVADO/ESTIMADO — YYYY-MM-DDTHH:MM
    type: 'photo',                            // NOVO — sempre 'photo'
    production_date: r.production_date,       // mantido — não quebra consumo atual
  }))
  exportAsJson(JSON.stringify(rows, null, 2), 'image-prompts-' + new Date().toISOString().split('T')[0] + '.json')
}
```

- **`type: 'photo'` sempre** — `image_kind` `photo|quote` são posts de **foto** (quote = imagem com overlay de texto); só viraria `reel` se houvesse vídeo (não é o caso). 
- **`production_date` mantido** — o `coerceRow` do yesbot lê só as chaves de `MANIFEST_FIELDS` (file, page, type, caption, title, datetime, ai, code); chaves extras são ignoradas sem erro. Manter preserva o consumo atual (ImageStudio/ferramentas) sem risco para o manifesto.
- **`ai` (opcional, decisão Alex):** o contrato-alvo dos vídeos emite `ai: 1` (disclosure de conteúdo IA); as imagens também são geradas por IA. Recomenda-se emitir `ai: 1` para alinhar 100% com o contrato — baixo custo, mas fora do escopo mínimo do handoff (datetime + type).
- **Não quebra o consumo atual:** o export MD-imagem (`handleExportImageMd`, :263-270) usa só `prompt` + `caption`; nada mais lê a saída JSON deste botão.

## 3. `title` (gancho — MESMO algoritmo do `titleHook` de vídeo) e `caption` — alinhar com o contrato

- **Problema:** hoje o export emite `title: r.title`, que é o título **interno** `"Persona | Cenário (kind)"` (ImageStudio.jsx:221/438) — não é o gancho. O contrato dos vídeos (`legenda-*.json`) usa `titleHook(p)` (ProductionQueue.jsx:499-506) e o yesbot grava `row.title` direto (yesbot/src/lib/autopost/sync.ts:376/412, sem validação de formato).
- **Algoritmo (parecer PF-9, correção 3):** `imageTitleHook(caption)` implementa a **MESMA cadeia de fallback** do `titleHook` de vídeo: (1) span invertido `¿…?`; (2) frase terminada em `?`; (3) fallback = 4 primeiras palavras da caption (equivalente ao `captionTitle`, ProductionQueue.jsx:491-494). Para garantir identidade sem réplica inline, o helper vira **módulo puro exportado** (`src/lib/imageTitleHook.js`), usado pelo export do ImageStudio e exercitado via bundle esbuild (§4.1).
- **⚠️ Não assumir pergunta em toda caption (parecer PF-9, correção 3):** a caption de imagem sai do **mesmo** `generateCaption` usado nos vídeos (imageEngine.js:51 → promptEngine.js:113-135), mas a foto comum chama `generateCaption({})` — sem `speech`, a caption monta `template.hook` + CTA e **pode não conter `¿…?` nem `?`**. O fallback (4 primeiras palavras) é parte obrigatória do algoritmo, não exceção.
- **Proposta:** `title: imageTitleHook(r.caption)` no export. ⚠️ **Muda a saída visível do JSON** (title deixa de ser o interno) — flag para a revisão do Alex.
- **`caption`:** já correta (`r.caption` = generateCaption; as 500 de fé já corrigidas via plano 010) — **sem mudança**.

## 4. Testes — `src/lib/autopost/manifest.test.mts` (yesbot)

Adicionar após o caso "contrato-alvo" existente (linha ~107) — trava o contrato ponta-a-ponta para imagem:

```ts
// --- parseManifest: contrato-alvo IMAGEM (PF-9) — photo com datetime válido passa ---
// Mesmo shape do legenda-*.json, com type='photo', datetime 'YYYY-MM-DDTHH:MM' e SEM `file`
// (a imagem não conhece o nome do arquivo gerado; o join é por `code`, matchFileByCode —
// validação do código IMG-... contra nomes de foto logo abaixo, correção 2 do parecer).
const imgOk = JSON.stringify([{
  code: 'IMG-P-abc123',
  page: 'Cartas de un Caballero',
  title: '¿Qué historia te gustaría contarme?',   // gancho extraído da caption
  caption: 'Cada historia compartida crea lazos 🤝💞',
  datetime: '2026-07-08T08:00',
  type: 'photo',
}]);
const ri = parseManifest(imgOk, 'json');
assert.equal(ri.errors.length, 0);
assert.equal(ri.rows.length, 1);
assert.equal(ri.rows[0].type, 'photo');
assert.equal(ri.rows[0].datetime, '2026-07-08 08:00:00'); // normalizado
assert.equal(ri.rows[0].file, undefined);                 // join por code

// --- date-only é REJEITADO com log claro (o gap que o PF-9 fecha) ---
const imgDateOnly = JSON.stringify([{
  code: 'IMG-P-abc123', page: 'Cartas de un Caballero', datetime: '2026-07-08',
}]);
const rd = parseManifest(imgDateOnly, 'json');
assert.equal(rd.rows.length, 0);
assert.ok(rd.errors.some((e: any) => /datetime inválido: "2026-07-08"/.test(e.message)));
console.log('parseManifest (contrato-alvo imagem PF-9): todos os casos OK');

// --- matchFileByCode: código de IMAGEM usa prefixo IMG-... (parecer PF-9, correção 2) ---
// Os nomes de imagem NÃO seguem o padrão c_... dos vídeos (ImageStudio.jsx:220 gera
// 'IMG-<persona_id>-<timestamp36>'); este fixture é a saída do export validada contra
// nomes de arquivo de foto reais — o join por prefixo precisa casar com IMG-... .
const photoFiles = ['IMG-P-abc123.jpg', 'IMG-P-abc123_01.png', 'c_a1b2_intro.mp4'];
assert.equal(matchFileByCode('IMG-P-abc123', photoFiles), 'IMG-P-abc123.jpg');
assert.equal(matchFileByCode('img-p-abc123', photoFiles), 'IMG-P-abc123.jpg'); // case-insensitive
assert.equal(matchFileByCode('IMG-P-abc123', ['IMG-P-abc1230.jpg']), null);    // fronteira de prefixo
assert.equal(matchFileByCode('IMG-P-abc123', ['c_a1b2_intro.mp4']), null);     // c_... NÃO casa IMG-...
// join ponta-a-ponta (mesmo caminho do src/lib/autopost/sync.ts:279): parse do fixture do export + match por code
const ri2 = parseManifest(JSON.stringify([{ code: 'IMG-P-abc123', page: 'Cartas de un Caballero',
  caption: 'Cada historia compartida crea lazos 🤝💞', datetime: '2026-07-08T08:00', type: 'photo' }]), 'json');
assert.equal(ri2.errors.length, 0);
assert.equal(matchFileByCode(ri2.rows[0].code, photoFiles), 'IMG-P-abc123.jpg');
console.log('matchFileByCode + parseManifest (export IMG-... PF-9): todos os casos OK');
```

Rodar com `npm test` (vitest run) no yesbot — suíte inteira verde, incluindo os casos novos acima
(`npm test` existe no yesbot e roda o `manifest.test.mts`).

### 4.1 Teste do `imageTitleHook` (prompt-factory) — parecer PF-9, correção 3

O `imageTitleHook` vira módulo puro exportado (`src/lib/imageTitleHook.js`) usado pelo export do
ImageStudio; o teste abaixo exercita o **módulo real** com o mesmo padrão do
`generateCaption.test.js` (`src/lib/__tests__/generateCaption.test.js`): **bundle esbuild temporário
criado e limpo pelo próprio teste + import dinâmico** — sem `require`, sem bundle pré-existente
(repositório ESM: `"type": "module"` no package.json). Cobrindo inclusive caption **SEM pergunta**:

```js
// src/lib/__tests__/imageTitleHook.test.js (prompt-factory — roda com `node`; lá não há `npm test`)
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const here = path.dirname(new URL(import.meta.url).pathname)
const root = path.resolve(here, '../../..')
const dir = mkdtempSync(path.join(tmpdir(), 'ith-'))
const bundle = path.join(dir, 'imageTitleHook.bundle.mjs') // bundle TEMPORÁRIO — criado e limpo aqui

execFileSync(path.join(root, 'node_modules/.bin/esbuild'), [
  path.join(root, 'src/lib/imageTitleHook.js'),
  '--bundle', '--format=esm', '--platform=node', `--outfile=${bundle}`,
])

const { imageTitleHook } = await import(bundle) // import dinâmico do módulo real

let pass = 0, fail = 0
function assert(label, condition) {
  if (condition) { console.log('PASS:', label); pass++ }
  else { console.error('FAIL:', label); fail++ }
}

// 1) caption com gancho invertido ¿…? (espanhol) → span invertido
assert('(1) ¿…? → span invertido',
  imageTitleHook('Cada historia compartida crea lazos 🤝💞\n\n¿Qué historia te gustaría contarme?') === '¿Qué historia te gustaría contarme?')
// 2) caption com pergunta sem ¿ (frase terminada em ?) → a frase da pergunta
assert('(2) frase com ? → a pergunta',
  imageTitleHook('Te gusta la idea?\n\nCuéntame abajo 👇') === 'Te gusta la idea?')
// 3) caption SEM pergunta — foto comum chama generateCaption({}) e nem toda caption tem ¿…? nem ?
//    → fallback: 4 primeiras palavras (mesmo captionTitle dos vídeos)
assert('(3) sem pergunta → 4 primeiras palavras',
  imageTitleHook('Cada historia compartida crea lazos 🤝💞') === 'Cada historia compartida crea')

rmSync(dir, { recursive: true, force: true })
console.log('\nResult:', pass, 'passed,', fail, 'failed')
if (fail > 0) process.exit(1)
```

> A cadeia é a **MESMA** do `titleHook` de vídeo (ProductionQueue.jsx:499-506): `¿…?` → frase com `?` →
> 4 primeiras palavras. Não assumir que toda caption de imagem tem `¿…?`.

## 5. Ordem / dependência da PF-7

1. **PF-7 antes do uso real** — o `listManifests()` (drive.ts:90-95) trata **qualquer** `.json/.csv` da pasta monitorada como manifesto candidato. Hoje o `image-prompts-*.json` **já é uma bomba** (sem `datetime` → todas as linhas caem com `datetime inválido` → `parse_error` + move para `_Erros`). Após PF-9 ele vira manifesto **válido** — comportamento intencional, mas só depois que a PF-7 proteger a pasta contra insumos de chaves portuguesas (`videos-*.json`).
2. **Tensão com a PF-7 (que lista `image-prompts-*.json` como "nunca manifesto"):** resolve-se pela **sequência** — PF-7 (filtro de schema: aceitar só arquivos com `code|file|page` + log claro p/ chaves em português) protege contra o lixo; PF-9 promove o `image-prompts-*.json` a manifesto legítimo (ele passa no filtro por ter `code`+`page`+`datetime`). 
3. **Regra operacional mantida (igual aos vídeos hoje):** não colocar `image-prompts-*.json` na pasta monitorada do Drive até o **autopost de foto ser ativado** (decisão manual do Alex; hoje nunca foi ativado). O PF-9 apenas destrava o caminho — não liga nada.
4. **Deploy:** mudança de teste/código toca o repo yesbot (manifest.test.mts) → segue o fluxo normal do yesbot (staging → aprovação Alex → prod, nunca direto). O export do prompt-factory segue o fluxo do prompt-factory. Ordem de deploy: **PF-7 (yesbot) primeiro, depois PF-9**.

## 6. Riscos

| # | Risco | Mitigação |
|---|---|---|
| R1 | Hora derivada ≠ slot original de geração (perde a intenção do horário) | Determinística; **declarada como derivada/estimada** no código (§2) e no plano (§1.2); autopost de foto inativo hoje; hora editável no JSON antes de dropar na pasta; evolução (c) registrada para quando houver necessidade real. |
| R2 | Mudar `title` para o gancho altera a saída visível do JSON | Baixo: o JSON é o próprio manifesto e o MD export não usa `title`. Flag para a revisão do Alex (§3). |
| R3 | Duplicidade `production_date` × `datetime` no mesmo objeto | Sem conflito: `coerceRow` ignora `production_date`; `datetime` é a fonte canônica do autopost. Documentar no código. |
| R4 | Sem slot ativo do kind (ou `horario` malformado) → fallback `12:00` | Fallback explícito e determinístico; opcional: alerta na UI quando cair no fallback. |
| R5 | PF-9 em prod antes da PF-7 → image-prompts na pasta monitorada vira **import real** de fotos (pior que o erro atual) | Ordem de deploy PF-7 → PF-9 (§5); regra operacional de pasta; fluxo de postagem de foto segue manual. |
| R6 | 580 registros sem migração → horas "fictícias" | Aceitável: derivado e determinístico; nada de reimport (ids `c_<id>` compartilhados). |
| R7 | `image_kind='quote'` também vira `type:'photo'` | Decisão explícita: quote é imagem postada (foto). Revisar apenas se quote um dia virar vídeo/reel. |
| R8 | Produção sem aprovação | Restrição dura: staging (druska) para validar; nada de prod sem Alex aprovar plano E código. |
| R9 | Colisão: várias imagens do mesmo kind caem no MESMO `datetime` (`find()` → 1º slot) | Política **verificada** no código real (§7.4): (1) **jitter determinístico de escrita** espalha o `scheduled_time` por item (`src/lib/autopost/jitter.ts:46-71`, teto default 25 min em `src/lib/autopost/sync.ts:30-36`, aplicado em :373/:424-427; `'0'` desliga) — ⚠️ **REDUZ colisões, não garante timestamps distintos** (offsets inteiros de hashes distintos podem coincidir); (2) no dispatch (`src/workers/autopost.ts:551-615`) ordenação `scheduled_time ASC` + decisão por item (janela 90 min, `src/lib/autopost/dispatch.ts:20-31`) + teto `maxConcurrentPublish()` (default **3 por tick** de 30s) — ⚠️ **limita a 3 disparos por tick, não serializa um a um**. Aceite em staging: registrar os `scheduled_time` resultantes do lote de mesmo horário e aceitar explicitamente ou ajustar a política em caso de colisão real |

## 7. Verificação (staging) — inclui o aceite das correções do parecer PF-9

1. `npm test` no yesbot — suíte inteira verde, incluindo os casos novos do parser e do `matchFileByCode` (§4).
2. Exportar um lote real de `image-prompts-*.json` no staging e rodar o parse local com o `manifest.ts` (ou colar no teste): 0 erros, `type='photo'`, `datetime` `YYYY-MM-DDTHH:MM` normalizado.
3. **Aceite — correção 1, amostra com DOIS slots ativos do mesmo kind:** com **dois slots ativos do MESMO `image_kind`** (ex.: `photo` com `horario` 08:00 e 12:00) e N linhas desse kind no lote, o export deriva **todas** as linhas do horário do **1º slot** (08:00) — `activeImageSlots.find()` retorna sempre o primeiro (lista ordenada por horario, ImageStudio.jsx:136) — e o JSON sai com várias linhas com o **mesmo `datetime`**. Registrar esse resultado como comportamento esperado do aceite e conferir o comentário de "derivado/estimado" no helper.
4. **Aceite — correção 1, política de colisão/jitter no yesbot (VERIFICADA no código real, 2ª rodada):** o tratamento de linhas com o mesmo `datetime`, com referências confirmadas:
   - **Escrita:** `row.datetime` vira `scheduled_time` no INSERT do manifest (`yesbot/src/lib/autopost/sync.ts:406-413`) e o **jitter determinístico** desloca em seguida o horário por item — `jitteredWallTime` (`sync.ts:45-69`) → `jitteredEpoch` (`yesbot/src/lib/autopost/jitter.ts:46-71`; hash item+dia + página+dia; amplitude ≤ min(teto `AUTOPOST_JITTER_MAX_MINUTES`, default 25 min, `sync.ts:30-36`, 40% da folga da grade)); aplicado na criação (`sync.ts:424-427`) e no backfill (`sync.ts:373`); `'0'` desliga.
   - **Dispatch** (`yesbot/src/workers/autopost.ts:551-615`): varre `ORDER BY i.scheduled_time ASC` com `LIMIT 50` (:560-561), decide **por item** via `decideDispatch` (`yesbot/src/lib/autopost/dispatch.ts:20-31` — `wait`/`missed`/`publish`; janela de atraso default 90 min, :7) e publica no máximo `maxConcurrentPublish()` — default **3 por tick** de 30 s (`autopost.ts:548,565,594`; `dispatch.ts:40-43`) — com guarda de corrida por UPDATE (:597-600).
   - **Publicação:** sem `scheduledEpoch` o post sai imediatamente; quem decide o minuto é o nosso worker (`yesbot/src/lib/facebook-publish.ts:23-25`).
   - ⚠️ `yesbot/src/workers/index.ts:456-457` **NÃO é autopost** — é a fila de *drip* (`yb_drip_queue`, `processDripQueue`, index.ts:439-460); a conclusão da 1ª rodada apoiou-se nela por engano.
   **Conclusão (3ª rodada):** não é "todos saem na mesma varredura, sem jitter", mas também não há
   garantia de timestamps distintos. O jitter determinístico (default ±25 min, ≤ 40% da folga da
   grade) **REDUZ** colisões — offsets inteiros de hashes distintos ainda podem coincidir; e o teto
   `maxConcurrentPublish()` **limita a 3 disparos por tick**, não serializa um a um. Aceite em
   staging: registrar os `scheduled_time` resultantes do lote de mesmo horário e aceitar
   explicitamente OU ajustar a política em caso de colisão real. Decisão: **manter a política
   atual do yesbot** — R9 atualizado.
5. Rodar o teste do `imageTitleHook` no prompt-factory (`node src/lib/__tests__/imageTitleHook.test.js` ou o loop dos `src/lib/__tests__/*.test.js`), cobrindo caption **SEM pergunta** — foto comum chama `generateCaption({})` e nem toda caption tem `¿…?` (§4.1).
6. Confirmar que o MD export e o consumo atual do JSON continuam intactos.
7. Backwards: `legenda-*.json` (vídeos) continua passando sem mudança de schema (PF-7 restrição dura).

## 8. Arquivos tocados (quando aprovado)

- `prompt-factory/src/lib/imageTitleHook.js` — **novo**: helper puro exportado com o MESMO algoritmo do `titleHook` de vídeo (¿…? → ? → 4 primeiras palavras), usado pelo export (fonte única, testável via bundle).
- `prompt-factory/src/pages/ImageStudio.jsx` — `handleExportImageJson` + helper `imageSlotTime` (datetime derivado/estimado) + uso do `imageTitleHook` (sem mudança de schema no PB).
- `prompt-factory/src/lib/__tests__/imageTitleHook.test.js` — **novo**: mesmo padrão do `generateCaption.test.js` (ESM): bundle esbuild **temporário** criado e limpo pelo próprio teste + import dinâmico, cobrindo caption com ¿…?, com ? e SEM pergunta.
- `yesbot/src/lib/autopost/manifest.test.mts` — casos novos: photo válido / date-only rejeitado + `matchFileByCode` com códigos `IMG-...` (fixture do export).
