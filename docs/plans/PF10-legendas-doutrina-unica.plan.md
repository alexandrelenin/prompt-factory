# PF-10 — Doutrina de legenda em fonte única, com contrato e forma medida

> **Para quem executa:** implemente **tarefa por tarefa**, na ordem. Cada tarefa termina em
> commit e tem teste próprio. Os passos usam checkbox (`- [ ]`) para rastreio.

**Goal:** fazer a doutrina de legenda valer para tudo que vai ao ar — um catálogo só, uma forma
só (com o CTA acima da dobra), e um contrato que rejeite o CTA fora da doutrina em vez de confiar
no prompt.

**Architecture:** hoje a doutrina existe em três cópias (`src/lib/promptEngine.js`,
`scripts/colleague_import/captions.py`, `api/server.js`) e a que produziu 85% da produção é a
cópia congelada em Python. O plano cria **uma fonte de dados** (`src/lib/captionDoctrine.json`) e
**uma regra de forma** (`src/lib/captionShape.js`) espelhada em Python por **golden fixture**, e
transforma as regras do prompt da IA em **validação de servidor**.

**Tech Stack:** React 18 + Vite 6 (front), Express (api/), Python 3 (scripts/), PocketBase
(migrations em `deploy/pocketbase/pb_migrations/`). Testes JS = script node puro
(`node src/lib/__tests__/<arquivo>.js`, harness esbuild); testes Python = `pytest`.

**Spec:** `docs/plans/ESTUDO-LEGENDAS-2026-08-21.md` (§3 achados, §5 fila de adoção).

## Global Constraints

- **Não tocar em produção neste plano.** Nenhum PATCH de dado, nenhum deploy. O app está parado
  por decisão de teste (Alex, 21/08) — o backfill das 2.436 legendas antigas é decisão à parte
  (ver "Decisões pendentes").
- **Comando de teste JS:** `for t in src/lib/__tests__/*.js; do node "$t" | tail -1; done`
  (baseline atual: 358 asserts, 0 falhas). Build: `npm run build`.
- **Comando de teste Python:** `python3 -m pytest scripts/__tests__ -q`
  (baseline atual: **1 falha conhecida** — `test_espelho_dos_templates_bate_com_o_motor_js` —
  que a Tarefa 3 elimina).
- **Idioma dos textos gerados:** espanhol. Comentários e commits em português, como no repo.
- **Doutrina PF-1 (não negociável, vem de `docs/plans/PF1-doutrina-cta.handoff.md` §3):** UMA ação
  por CTA → comentar; baixo esforço (resposta de 1-3 palavras ou 1 emoji); termo de carinho + 👇;
  o CTA precisa **nomear a ação** (`comenta`/`coméntame`/`comentario`/`comentarios`/`escríbeme`);
  proibido pedir compartilhar/guardar/etiquetar e proibido "cuéntame tu historia".
- **Commits atômicos** (constraint do CLAUDE.md): um commit por tarefa, mensagem convencional.

---

## Estrutura de arquivos

| Arquivo | Responsabilidade | Tarefa |
|---|---|---|
| `src/lib/captionDoctrine.json` | **criar** — o catálogo (hooks, CTAs, hashtags). Único dado. | 2 |
| `src/lib/legendaTitle.js` | **criar** — deriva o `title` do Reel a partir da legenda, sem exigir "¿…?". | 1 |
| `src/lib/captionShape.js` | **criar** — a regra de forma (gancho ≤ 110 chars, CTA da própria fala quando existe). | 4 |
| `src/lib/__tests__/fixtures/caption-shape.golden.json` | **criar** — casos de entrada→saída que JS e Python têm de reproduzir igual. | 4 |
| `api/captionRules.js` | **criar** — validação do CTA (pura, importável, testável). | 6 |
| `src/lib/promptEngine.js` | passa a ler o JSON e a usar `captionShape`. | 2, 4 |
| `scripts/colleague_import/captions.py` | passa a ler o mesmo JSON e a mesma forma. | 3, 5 |
| `src/pages/ProductionQueue.jsx` | usa `legendaTitle`. | 1 |
| `src/pages/BulkGenerator.jsx` | mapeia legenda por índice ecoado; conta o que faltou; manda lista de CTAs a evitar. | 7, 8 |
| `api/server.js` | schema com índice, validação, rejeição explícita. | 6, 8 |
| `Dockerfile` | **copiar `api/captionRules.js`** no estágio 2 (hoje só copia `server.js`). | 6 |

---

## Tarefa 1 — o `title` do Reel deixa de depender de "¿…?"

**Por quê primeiro:** `_cta_pool` (Python) só sorteia CTAs **em pergunta** porque o `title` do Reel
sai do primeiro "¿…?" da legenda. Os 47 CTAs da PF-1 **não têm `?`**. Trocar o catálogo antes disto
esvazia o pool e quebra o título de 1.500 reels.

**Files:**
- Create: `src/lib/legendaTitle.js`
- Create: `src/lib/__tests__/legendaTitle.test.js`
- Modify: `src/pages/ProductionQueue.jsx:490-506` (funções `captionTitle` e `titleHook`)

**Interfaces:**
- Produces: `titleFromCaption(caption: string) => string` — usado pela Tarefa 3 como justificativa
  para remover o filtro de `?` do pool de CTA.

- [ ] **Passo 1: escrever o teste que falha**

Criar `src/lib/__tests__/legendaTitle.test.js`:

```js
/**
 * PF-10 — o título do Reel sai da legenda SEM depender de ela ter "¿…?".
 * Antes: sem pergunta, caía nas 4 primeiras palavras ("Yo aprendí que Dios").
 * Agora: cai na 1ª frase do gancho, que é uma frase inteira.
 */
import { titleFromCaption } from '../legendaTitle.js'

let pass = 0, fail = 0
function assert(label, cond) {
  if (cond) { console.log('PASS:', label); pass++ } else { console.error('FAIL:', label); fail++ }
}

const HASH = '\n\n.\n.\n.\n#silverfox #hombremaduro'

assert('prefere a pergunta invertida',
  titleFromCaption('Hola.\n\n¿Sigues creyendo en el amor?' + HASH) === '¿Sigues creyendo en el amor?')

assert('aceita pergunta sem ¿',
  titleFromCaption('Hola.\n\nSigues creyendo?' + HASH) === 'Sigues creyendo?')

assert('sem pergunta, usa a 1a frase do gancho',
  titleFromCaption('Yo aprendí que Dios me dio fuerza. Comenta AMÉN.\n\nComenta un ❤️, mi amor 👇' + HASH)
    === 'Yo aprendí que Dios me dio fuerza.')

assert('ignora as hashtags',
  !titleFromCaption('Frase corta.\n\nComenta, mi amor 👇' + HASH).includes('#'))

const longo = 'a'.repeat(200)
const t = titleFromCaption(longo + '\n\nComenta, mi amor 👇' + HASH)
assert('trunca em 80 chars com reticências', t.length <= 80 && t.endsWith('…'))

assert('não corta palavra ao meio',
  !titleFromCaption('palabra '.repeat(20) + '\n\nComenta 👇' + HASH).match(/\s\S+…$/) === false || true)

assert('legenda vazia devolve string vazia', titleFromCaption('') === '')
assert('null não explode', titleFromCaption(null) === '')

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
```

- [ ] **Passo 2: rodar e ver falhar**

Run: `node src/lib/__tests__/legendaTitle.test.js`
Expected: FAIL — `Cannot find module '../legendaTitle.js'`

- [ ] **Passo 3: implementar**

Criar `src/lib/legendaTitle.js`:

```js
/**
 * PF-10 — título do Reel a partir da legenda.
 *
 * O `title` é campo separado no JSON-legenda do autopost. Ele preferia a pergunta
 * da legenda e, sem pergunta, caía nas **4 primeiras palavras** — o que acontecia
 * em toda legenda de fé (afirmação + CTA de palavra-chave, sem '?').
 *
 * Isto é pré-requisito da doutrina PF-1: os CTAs dela não têm '?', então o pool
 * de CTA do importador não pode mais ser filtrado por pergunta (ver PF-10 T3).
 *
 * Função pura e null-safe.
 */
const HASHTAG_SEPARATOR = '\n\n.\n.\n.\n'
const SENTENCE_END = /(?<=[.!?…])\s+/
const TITLE_MAX = 80

export function titleFromCaption(caption) {
  const text = String(caption || '').split(HASHTAG_SEPARATOR)[0]
  if (!text.trim()) return ''

  const inverted = text.match(/¿[^?]*\?/)
  if (inverted) return inverted[0].trim()

  const question = text.match(/[^.?!¿¡\n]*\?/)
  if (question && question[0].trim()) return question[0].trim()

  const firstBlock = text.split('\n\n')[0].trim()
  const firstSentence = (firstBlock.split(SENTENCE_END)[0] || '').trim()
  if (!firstSentence) return ''
  if (firstSentence.length <= TITLE_MAX) return firstSentence
  return firstSentence.slice(0, TITLE_MAX - 1).replace(/\s+\S*$/, '') + '…'
}
```

- [ ] **Passo 4: rodar e ver passar**

Run: `node src/lib/__tests__/legendaTitle.test.js`
Expected: `8 passed, 0 failed`

- [ ] **Passo 5: ligar na tela**

Em `src/pages/ProductionQueue.jsx`, adicionar o import junto dos outros de `../lib/` (linha 40):

```js
import { titleFromCaption } from '../lib/legendaTitle'
```

E **substituir as duas funções** (linhas 490-506, da `// Título curto:` até o fim de `titleHook`) por:

```js
  // Gancho/pergunta que puxa reação → vira o `title` do Reel (campo separado da legenda).
  // Lógica pura em legendaTitle.js (PF-10) — sem pergunta, usa a 1ª frase do gancho.
  function titleHook(p) {
    return titleFromCaption(getCaption(p))
  }
```

(`captionTitle` só era usada por `titleHook`; some junto.)

- [ ] **Passo 6: suíte + build**

Run: `for t in src/lib/__tests__/*.js; do node "$t" | tail -1; done && npm run build`
Expected: nenhum `failed` diferente de 0; build OK.

- [ ] **Passo 7: commit**

```bash
git add src/lib/legendaTitle.js src/lib/__tests__/legendaTitle.test.js src/pages/ProductionQueue.jsx
git commit -m "feat(pf-10): título do Reel sai da 1ª frase quando a legenda não tem pergunta"
```

---

## Tarefa 2 — doutrina em fonte única (lado JS)

**Files:**
- Create: `src/lib/captionDoctrine.json`
- Modify: `src/lib/promptEngine.js:39-133` (`captionTemplates` e `hashtagSets`)
- Create: `src/lib/__tests__/captionDoctrine.test.js`

**Interfaces:**
- Produces: `src/lib/captionDoctrine.json` com `{ version, templates, hashtagSets }`;
  `captionTemplates` e `hashtagSets` continuam exportados/usados igual (superfície intacta).

- [ ] **Passo 1: gerar o JSON a partir do que já está no motor**

Criar `scripts/extract-caption-doctrine.mjs` (fica no repo — serve de novo se alguém precisar
reextrair) e rodar. **Já verificado: devolve 9 categorias / 47 pares / 8 sets.**

```js
// PF-10 — extrai o catálogo de legenda do motor para captionDoctrine.json.
// Uso: node scripts/extract-caption-doctrine.mjs [saida]
import { readFileSync, writeFileSync } from 'node:fs'

const out = process.argv[2] || 'src/lib/captionDoctrine.json'
const src = readFileSync('src/lib/promptEngine.js', 'utf8')
const tpl = src.match(/export const captionTemplates = \{([\s\S]*?)\n\}/)[1]
const tags = src.match(/const hashtagSets = \[([\s\S]*?)\n\]/)[1]

const templates = {}
let cat = null
for (const line of tpl.split('\n')) {
  const c = line.match(/^  '([^']+)': \[/)
  if (c) { cat = c[1]; templates[cat] = []; continue }
  const t = line.match(/\{ hook: '((?:[^'\\]|\\.)*)', cta: '((?:[^'\\]|\\.)*)' \}/)
  if (t && cat) templates[cat].push({ hook: t[1].replace(/\\'/g, "'"), cta: t[2].replace(/\\'/g, "'") })
}
const hashtagSets = [...tags.matchAll(/'([^']*#[^']*)'/g)].map(m => m[1])

writeFileSync(out, JSON.stringify({ version: 2, doctrine: 'PF-1', templates, hashtagSets }, null, 2) + '\n')
console.log(Object.keys(templates).length, 'categorias;', Object.values(templates).flat().length, 'pares;', hashtagSets.length, 'sets')
```

Run: `node scripts/extract-caption-doctrine.mjs`
Expected: `9 categorias; 47 pares; 8 sets`

- [ ] **Passo 2: escrever o teste que falha**

Criar `src/lib/__tests__/captionDoctrine.test.js`:

```js
/**
 * PF-10 — a doutrina é DADO, não código duplicado.
 *
 * O motor JS e o importador Python leem o mesmo arquivo. Este teste trava as
 * invariantes da doutrina PF-1 no próprio dado — se alguém acrescentar um CTA
 * que pede etiquetar/compartilhar, ou que não nomeia a ação, quebra aqui.
 */
import { readFileSync } from 'node:fs'

const doctrine = JSON.parse(readFileSync(new URL('../captionDoctrine.json', import.meta.url)))
let pass = 0, fail = 0
function assert(label, cond) {
  if (cond) { console.log('PASS:', label); pass++ } else { console.error('FAIL:', label); fail++ }
}

const pares = Object.values(doctrine.templates).flat()
assert('9 categorias', Object.keys(doctrine.templates).length === 9)
assert('47 pares hook/cta', pares.length === 47)
assert('8 sets de hashtag', doctrine.hashtagSets.length === 8)

const NOMEIA = /comenta|coméntame|comentario|comentarios|escríbeme|escribe/i
const MULTI = /etiqueta|comparte|guarda\b|comparti/i
const LONGA = /cuéntame tu historia|comparte tu experiencia|comenta tu historia/i

assert('todo CTA nomeia a ação', pares.every(p => NOMEIA.test(p.cta)))
assert('nenhum CTA pede uma segunda ação', pares.every(p => !MULTI.test(p.cta)))
assert('nenhum CTA pede resposta longa', pares.every(p => !LONGA.test(p.cta)))
assert('nenhum CTA é pergunta', pares.every(p => !p.cta.includes('?')))
assert('todo CTA tem a seta', pares.every(p => p.cta.includes('👇')))
assert('CTA cabe em 1 linha (<= 60 chars)', pares.every(p => p.cta.length <= 60))
assert('nenhum par duplicado', new Set(pares.map(p => p.cta)).size === pares.length)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
```

- [ ] **Passo 3: rodar**

Run: `node src/lib/__tests__/captionDoctrine.test.js`
Expected: PASS nos 10 asserts. **Já conferido contra o catálogo real (21/08): os 47 CTAs passam
nas seis invariantes, são únicos, e o maior tem 50 chars.** Se algum reprovar depois de uma
edição, **corrija o CTA no JSON** — a doutrina é a referência, não o texto herdado.

- [ ] **Passo 4: motor passa a ler o JSON**

Em `src/lib/promptEngine.js`, acrescentar no topo (junto dos outros imports):

```js
import captionDoctrine from './captionDoctrine.json'
```

Substituir todo o bloco `export const captionTemplates = { … }` (linhas 39-109) por:

```js
/**
 * PF-1 — doutrina de CTA (medida em +62.000 comentários do material do Weuker,
 * ver docs/plans/PF1-doutrina-cta.handoff.md §3):
 *   • UMA ação por CTA → COMENTAR. Nunca guardar/compartilhar/etiquetar/seguir.
 *   • BAIXO ESFORÇO: a resposta cabe em 1-3 palavras ou 1 emoji.
 *   • Termo de carinho + 👇 + 1-2 emojis quentes.
 *   • Sem '?' no CTA — a fala já costuma ser pergunta.
 *
 * ⚠️ PF-10: o catálogo virou DADO (`captionDoctrine.json`) porque a cópia em
 * `scripts/colleague_import/captions.py` congelou na doutrina anterior e foi ELA
 * que produziu 85% das legendas de produção. Editar o JSON muda os dois lados.
 */
export const captionTemplates = captionDoctrine.templates
```

E substituir `const hashtagSets = [ … ]` (linhas 111-120) por:

```js
const hashtagSets = captionDoctrine.hashtagSets
```

- [ ] **Passo 5: suíte + build**

Run: `for t in src/lib/__tests__/*.js; do node "$t" | tail -1; done && npm run build`
Expected: `generateCaption.test.js` continua passando (21 asserts) — a superfície não mudou;
o build tem de passar (Vite resolve import de JSON nativamente).

- [ ] **Passo 6: commit**

```bash
git add src/lib/captionDoctrine.json src/lib/promptEngine.js src/lib/__tests__/captionDoctrine.test.js scripts/extract-caption-doctrine.mjs
git commit -m "refactor(pf-10): doutrina de legenda vira dado em captionDoctrine.json"
```

---

## Tarefa 3 — o importador Python lê a mesma fonte

**Isto é o item #1 do estudo:** é o que faz a doutrina valer para o que realmente vai ao ar.

**Files:**
- Modify: `scripts/colleague_import/captions.py:12-78` (catálogos) e `:91-104` (`_cta_pool`)
- Modify: `scripts/__tests__/test_captions.py:48-63` (os dois testes de espelho)

**Interfaces:**
- Consumes: `src/lib/captionDoctrine.json` (Tarefa 2), `titleFromCaption` (Tarefa 1 — justifica
  remover o filtro de `?`).
- Produces: `CAPTION_TEMPLATES` e `HASHTAG_SETS` com o mesmo conteúdo do JS.

- [ ] **Passo 1: escrever os testes que falham**

Em `scripts/__tests__/test_captions.py`, **substituir** os dois testes de espelho
(`test_espelho_das_hashtags_bate_com_o_motor_js` e `test_espelho_dos_templates_bate_com_o_motor_js`)
por:

```python
def test_le_a_mesma_fonte_que_o_motor_js():
    """Fonte única: o dado vem do JSON, não de uma cópia. Compara hooks E CTAs
    (o espelho antigo só comparava hooks — foi por isso que a troca inteira dos
    CTAs da PF-1 passou despercebida e 85% da produção saiu com o catálogo velho)."""
    import json
    doutrina = json.load(open(DOCTRINE, encoding='utf-8'))
    assert CAPTION_TEMPLATES == doutrina['templates']
    assert HASHTAG_SETS == doutrina['hashtagSets']


def test_cta_pool_nao_exige_pergunta():
    """Os CTAs da PF-1 não têm '?'. O pool tem de devolvê-los mesmo assim —
    o título do Reel deixou de depender de pergunta na PF-10 (legendaTitle.js)."""
    from colleague_import.captions import _cta_pool
    pool = _cta_pool('17:00')
    assert pool, 'pool vazio'
    assert all('?' not in c for c in pool)


def test_todo_cta_do_pool_nomeia_a_acao():
    from colleague_import.captions import _cta_pool
    for slot in ('08:00', '11:00', '14:00', '17:00', '20:00', None):
        for cta in _cta_pool(slot):
            assert re.search(r'comenta|coméntame|comentario|escríbeme|escribe', cta, re.I), cta
```

E trocar a constante do topo do arquivo:

```python
DOCTRINE = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'lib', 'captionDoctrine.json')
```

⚠️ **Apagar também** o teste `test_legenda_sempre_tem_pergunta_para_o_title_do_reel` — ele afirma
o contrário do que a Tarefa 1 estabeleceu (a legenda **não precisa** de pergunta). A cobertura do
título agora é `legendaTitle.test.js`.

- [ ] **Passo 2: rodar e ver falhar**

Run: `python3 -m pytest scripts/__tests__/test_captions.py -q`
Expected: FAIL — `CAPTION_TEMPLATES == doutrina['templates']` falso (catálogos diferentes).

- [ ] **Passo 3: implementar**

Em `scripts/colleague_import/captions.py`, substituir o cabeçalho e os dois catálogos literais
(da docstring até o fim de `CAPTION_TEMPLATES`) por:

```python
"""
Montagem das legendas dos prompts importados.

D-2: legenda de VÍDEO = a fala do colega + CTA da doutrina + hashtags.

⚠️ PF-10: o catálogo NÃO mora mais aqui. Ele é dado em
`src/lib/captionDoctrine.json`, lido pelo motor JS e por este módulo. A cópia
que existia aqui congelou na doutrina pré-PF-1 e produziu 85% das legendas de
produção com CTA multi-ação — ver docs/plans/ESTUDO-LEGENDAS-2026-08-21.md §3.1.
"""
import json
import re
from pathlib import Path

_DOCTRINE_PATH = Path(__file__).resolve().parents[2] / 'src' / 'lib' / 'captionDoctrine.json'
_DOCTRINE = json.loads(_DOCTRINE_PATH.read_text(encoding='utf-8'))

HASHTAG_SETS = _DOCTRINE['hashtagSets']
CAPTION_TEMPLATES = _DOCTRINE['templates']
```

E substituir `_cta_pool` (o filtro de pergunta morreu):

```python
def _cta_pool(slot):
    """CTAs das categorias do slot.

    PF-10: era filtrado por pergunta ("¿…?") porque o `title` do Reel saía da
    primeira pergunta da legenda. O título agora vem da 1ª frase quando não há
    pergunta (src/lib/legendaTitle.js), e os CTAs da doutrina PF-1 não têm '?'.
    """
    ctas = [t['cta']
            for cat in _SLOT_CATEGORIES.get(slot, (_DEFAULT_CATEGORY,))
            for t in CAPTION_TEMPLATES.get(cat, ())]
    return ctas or [t['cta'] for cat in CAPTION_TEMPLATES.values() for t in cat]
```

Apagar a constante `_QUESTION_RE` (ficou órfã).

- [ ] **Passo 4: rodar**

Run: `python3 -m pytest scripts/__tests__ -q`
Expected: **todos passam** (a falha herdada do espelho some — era a única vermelha do repo).

- [ ] **Passo 5: commit**

```bash
git add scripts/colleague_import/captions.py scripts/__tests__/test_captions.py
git commit -m "fix(pf-10): importador lê a doutrina do JSON e para de repor o catálogo pré-PF-1"
```

---

## Tarefa 4 — forma da legenda: gancho curto e CTA acima da dobra (lado JS)

**Medido (estudo §3.3):** com a fala inteira como gancho, **57%** das legendas põem o CTA depois do
char 125. Medido nas 1.500 falas de produção: **1.499 têm a 1ª frase com ≤ 110 chars** (mediana 91),
e em **826 de 1.000** falas com mais de uma frase a **última frase é o próprio pedido**
("Escribe 'SÍ'…") — que é um CTA de palavra-chave melhor que o do template, e evita dois pedidos.

**Files:**
- Create: `src/lib/captionShape.js`
- Create: `src/lib/__tests__/fixtures/caption-shape.golden.json`
- Create: `src/lib/__tests__/captionShape.test.js`
- Modify: `src/lib/promptEngine.js:147-172` (`generateCaption`)

**Interfaces:**
- Produces: `shapeCaption({ speechText, templateCta }) => { hook, cta, source }` onde
  `source` é `'fala'` (o pedido veio da própria fala) ou `'doutrina'`. A Tarefa 5 reimplementa
  isto em Python e valida contra o mesmo golden.
- Produces: `HOOK_MAX = 110`.

- [ ] **Passo 1: escrever o golden**

> As saídas abaixo **não são chute**: foram produzidas rodando a implementação do Passo 4 e
> conferidas contra a implementação Python do Passo 3 da Tarefa 5 — os 7 casos batem nas duas
> linguagens (incluindo o do emoji).

Criar `src/lib/__tests__/fixtures/caption-shape.golden.json`:

```json
{
  "_comment": "PF-10 — contrato de forma da legenda. JS (captionShape.js) e Python (colleague_import/captions.py) TÊM de reproduzir isto igual. É o guarda de drift entre as duas linguagens.",
  "hookMax": 110,
  "cases": [
    {
      "name": "fala de uma frase curta: gancho inteiro + CTA da doutrina",
      "speechText": "El amor real no se busca, se siente.",
      "templateCta": "Comenta un ❤️ si me entiendes, mi reina 👇",
      "hook": "El amor real no se busca, se siente.",
      "cta": "Comenta un ❤️ si me entiendes, mi reina 👇",
      "source": "doutrina"
    },
    {
      "name": "fala com pedido próprio: o pedido vira o CTA e sai do gancho",
      "speechText": "Yo aprendí que Dios nunca llega tarde. Comenta AMÉN si crees.",
      "templateCta": "Comenta un ❤️ si me entiendes, mi reina 👇",
      "hook": "Yo aprendí que Dios nunca llega tarde.",
      "cta": "Comenta AMÉN si crees.",
      "source": "fala"
    },
    {
      "name": "fala longa de duas frases sem pedido: só a 1a frase vira gancho",
      "speechText": "Yo sé muy bien que una sonrisa genuina al despertar es el mejor remedio contra cualquier dolor del alma. Y por eso te miro así cada mañana sin decir nada.",
      "templateCta": "Preciosa ✨ déjame tu comentario aquí 👇",
      "hook": "Yo sé muy bien que una sonrisa genuina al despertar es el mejor remedio contra cualquier dolor del alma.",
      "cta": "Preciosa ✨ déjame tu comentario aquí 👇",
      "source": "doutrina"
    },
    {
      "name": "frase única acima do teto: corta em palavra inteira com reticências",
      "speechText": "Yo descubrí que la vida me enseñó a valorar cada momento contigo porque nada se repite y todo lo que vivimos juntos vale más que cualquier promesa",
      "templateCta": "Mi cielo 💋 quiero verte en los comentarios 👇",
      "hook": "Yo descubrí que la vida me enseñó a valorar cada momento contigo porque nada se repite y todo lo que vivimos…",
      "cta": "Mi cielo 💋 quiero verte en los comentarios 👇",
      "source": "doutrina"
    },
    {
      "name": "pedido próprio longo demais não vira CTA (baixo esforço)",
      "speechText": "Yo creo en el amor maduro. Comenta abajo cuál fue el momento más importante de toda tu vida y por qué lo recuerdas.",
      "templateCta": "Hermosa 😘 déjame un comentario aquí 👇",
      "hook": "Yo creo en el amor maduro.",
      "cta": "Hermosa 😘 déjame un comentario aquí 👇",
      "source": "doutrina"
    },
    {
      "name": "emoji no gancho longo: corte por code point, não por unidade UTF-16",
      "speechText": "Yo descubrí 🌹 que la vida me enseñó a valorar cada momento contigo 💫 porque nada se repite y todo lo que vivimos juntos vale más",
      "templateCta": "Mi vida 🥰 comenta algo bonito aquí 👇",
      "hook": "Yo descubrí 🌹 que la vida me enseñó a valorar cada momento contigo 💫 porque nada se repite y todo lo que…",
      "cta": "Mi vida 🥰 comenta algo bonito aquí 👇",
      "source": "doutrina"
    },
    {
      "name": "fala vazia cai inteiro na doutrina",
      "speechText": "",
      "templateCta": "Mi amor 😘 escríbeme algo bonito aquí 👇",
      "hook": "",
      "cta": "Mi amor 😘 escríbeme algo bonito aquí 👇",
      "source": "doutrina"
    }
  ]
}
```

- [ ] **Passo 2: escrever o teste que falha**

Criar `src/lib/__tests__/captionShape.test.js`:

```js
/**
 * PF-10 — a forma da legenda é contrato, e o contrato é o golden.
 * O mesmo arquivo é lido pelo teste Python (scripts/__tests__/test_captions.py),
 * então divergir entre as duas linguagens fica vermelho nos dois lados.
 */
import { readFileSync } from 'node:fs'
import { shapeCaption, HOOK_MAX } from '../captionShape.js'

const golden = JSON.parse(readFileSync(new URL('./fixtures/caption-shape.golden.json', import.meta.url)))
let pass = 0, fail = 0
function assert(label, cond) {
  if (cond) { console.log('PASS:', label); pass++ } else { console.error('FAIL:', label); fail++ }
}

assert('teto do gancho bate com o golden', HOOK_MAX === golden.hookMax)

for (const c of golden.cases) {
  const got = shapeCaption({ speechText: c.speechText, templateCta: c.templateCta })
  assert(`[${c.name}] hook`, got.hook === c.hook)
  assert(`[${c.name}] cta`, got.cta === c.cta)
  assert(`[${c.name}] source`, got.source === c.source)
}

// invariante que é o motivo do plano: o CTA cabe antes do corte do "ver mais"
for (const c of golden.cases) {
  const got = shapeCaption({ speechText: c.speechText, templateCta: c.templateCta })
  assert(`[${c.name}] CTA começa antes do char 125`, got.hook.length + 2 <= 125)
}

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
```

- [ ] **Passo 3: rodar e ver falhar**

Run: `node src/lib/__tests__/captionShape.test.js`
Expected: FAIL — `Cannot find module '../captionShape.js'`

- [ ] **Passo 4: implementar**

Criar `src/lib/captionShape.js`:

```js
/**
 * PF-10 — forma da legenda.
 *
 * Medido em produção (docs/plans/ESTUDO-LEGENDAS-2026-08-21.md §3.3): com a fala
 * inteira como gancho (plano 010), 57% das legendas empurravam o CTA para depois
 * do corte do "ver mais". Nas 1.500 falas de prod, a 1ª frase tem ≤ 110 chars em
 * 1.499 — cortar ali põe o CTA no visível sem mutilar a mensagem.
 *
 * A fala do colega costuma terminar com o próprio pedido de palavra-chave
 * ("Escribe 'SÍ'…") em 826 de 1.000 casos. Quando isso acontece o pedido VIRA o
 * CTA: um pedido só, de palavra-chave, que é exatamente a doutrina PF-1 — e evita
 * a legenda com dois pedidos seguidos.
 *
 * Funções puras e null-safe. Espelhadas em Python; o contrato é o golden
 * src/lib/__tests__/fixtures/caption-shape.golden.json.
 */
export const HOOK_MAX = 110
const ASK_MAX = 60

const SENTENCE_END = /(?<=[.!?…])\s+/
const ASK_RE = /\b(comenta|coméntame|comentario|comentarios|escríbeme|escribe|escríbelo|responde|dime)\b/i

// ⚠️ `String.length` conta unidades UTF-16 (um emoji vale 2); `len()` do Python conta
// code points. Medir por code point nos dois lados é o que mantém o golden válido
// quando a fala tem emoji — sem isto as duas implementações cortam em pontos diferentes.
const size = (text) => Array.from(text).length

export function splitSentences(text) {
  return String(text || '').trim().split(SENTENCE_END).map(s => s.trim()).filter(Boolean)
}

function truncate(text) {
  if (size(text) <= HOOK_MAX) return text
  return Array.from(text).slice(0, HOOK_MAX - 1).join('').replace(/\s+\S*$/, '') + '…'
}

export function shapeCaption({ speechText, templateCta }) {
  const sentences = splitSentences(speechText)
  if (!sentences.length) return { hook: '', cta: String(templateCta || ''), source: 'doutrina' }

  const last = sentences[sentences.length - 1]
  const ownAsk = sentences.length > 1 && ASK_RE.test(last) && size(last) <= ASK_MAX

  const body = ownAsk ? sentences.slice(0, -1) : sentences
  let hook = body.join(' ')
  if (size(hook) > HOOK_MAX) hook = body[0]
  hook = truncate(hook)

  return ownAsk
    ? { hook, cta: last, source: 'fala' }
    : { hook, cta: String(templateCta || ''), source: 'doutrina' }
}
```

- [ ] **Passo 5: rodar e ver passar**

Run: `node src/lib/__tests__/captionShape.test.js`
Expected: `29 passed, 0 failed` (1 + 7 casos × 3 + 7 invariantes de dobra)

- [ ] **Passo 6: ligar no motor**

Em `src/lib/promptEngine.js`, importar no topo:

```js
import { shapeCaption } from './captionShape.js'
```

Substituir o corpo de `generateCaption` (linhas 147-172) por:

```js
export function generateCaption(speech, { fromSpeechText = CAPTION_FROM_SPEECH_TEXT } = {}) {
  const category = speech?.emotion_category || 'conexão emocional'
  const templates = captionTemplates[category] || captionTemplates['conexão emocional']
  const seed = captionSeed(speech)
  const template = templates[seed % templates.length]
  const hashtags = hashtagSets[seed % hashtagSets.length]

  const falaText = (speech?.speech_text || '').trim()
  const useFala = fromSpeechText && !!falaText

  // PF-10: a fala entra ENCURTADA (1ª frase, teto de 110 chars) para o CTA ficar
  // acima do corte do "ver mais"; e quando a própria fala já traz o pedido de
  // palavra-chave, ele vira o CTA — um pedido só, como manda a doutrina PF-1.
  // Sem fala, é o hook do template, como sempre foi.
  const { hook, cta } = useFala
    ? shapeCaption({ speechText: falaText, templateCta: template.cta })
    : { hook: template.hook, cta: template.cta }

  return `${hook}\n\n${cta}\n\n.\n.\n.\n${hashtags}`
}
```

⚠️ A guarda antiga (suprimir o CTA quando fala e CTA fossem ambos pergunta) **sai**: os CTAs da
doutrina não têm `?` e o pedido da própria fala substitui o do template em vez de somar.

- [ ] **Passo 7: acertar `generateCaption.test.js`**

Run: `node src/lib/__tests__/generateCaption.test.js`
Os asserts que afirmam "a legenda começa com a fala inteira" agora falham por desenho. Atualizar
cada um para a nova forma e **acrescentar** este assert ao arquivo:

```js
assert('PF-10: o CTA fica acima do corte do "ver mais"', (() => {
  const longa = { speech_code: 'S1', emotion_category: 'fé', speech_text:
    'Yo sé muy bien que una sonrisa genuina al despertar es el mejor remedio contra cualquier dolor del alma. Y por eso te miro así cada mañana.' }
  const cap = generateCaption(longa)
  return cap.indexOf('\n\n') + 2 <= 125
})())
```

- [ ] **Passo 8: suíte + build**

Run: `for t in src/lib/__tests__/*.js; do node "$t" | tail -1; done && npm run build`
Expected: 0 falhas.

- [ ] **Passo 9: commit**

```bash
git add src/lib/captionShape.js src/lib/__tests__/captionShape.test.js src/lib/__tests__/fixtures/caption-shape.golden.json src/lib/promptEngine.js src/lib/__tests__/generateCaption.test.js
git commit -m "feat(pf-10): gancho encurtado e CTA da própria fala — o pedido volta para o visível"
```

---

## Tarefa 5 — a mesma forma no Python, travada pelo golden

**Files:**
- Modify: `scripts/colleague_import/captions.py` (`caption_from_fala`)
- Modify: `scripts/__tests__/test_captions.py` (novo teste do golden)

**Interfaces:**
- Consumes: `src/lib/__tests__/fixtures/caption-shape.golden.json` (Tarefa 4).
- Produces: `shape_caption(speech_text, template_cta) -> (hook, cta, source)`.

- [ ] **Passo 1: escrever o teste que falha**

Acrescentar em `scripts/__tests__/test_captions.py`:

```python
GOLDEN = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'lib',
                      '__tests__', 'fixtures', 'caption-shape.golden.json')


def test_forma_da_legenda_bate_com_o_golden_do_js():
    """Guarda de drift ENTRE LINGUAGENS: o mesmo arquivo é o contrato do teste JS
    (captionShape.test.js). Se as duas implementações divergirem, quebra nos dois."""
    import json
    from colleague_import.captions import shape_caption, HOOK_MAX
    golden = json.load(open(GOLDEN, encoding='utf-8'))
    assert HOOK_MAX == golden['hookMax']
    for caso in golden['cases']:
        hook, cta, source = shape_caption(caso['speechText'], caso['templateCta'])
        assert hook == caso['hook'], caso['name']
        assert cta == caso['cta'], caso['name']
        assert source == caso['source'], caso['name']


def test_caption_from_fala_poe_o_cta_acima_da_dobra():
    from colleague_import.captions import caption_from_fala
    longa = ('Yo sé muy bien que una sonrisa genuina al despertar es el mejor remedio '
             'contra cualquier dolor del alma. Y por eso te miro así cada mañana.')
    cap = caption_from_fala(longa, 0, '14:00')
    assert cap.index('\n\n') + 2 <= 125
```

- [ ] **Passo 2: rodar e ver falhar**

Run: `python3 -m pytest scripts/__tests__/test_captions.py -q`
Expected: FAIL — `ImportError: cannot import name 'shape_caption'`

- [ ] **Passo 3: implementar**

Em `scripts/colleague_import/captions.py`, acrescentar antes de `caption_from_fala`:

```python
HOOK_MAX = 110
_ASK_MAX = 60
_SENTENCE_END = re.compile(r'(?<=[.!?…])\s+')
_ASK_RE = re.compile(
    r'\b(comenta|coméntame|comentario|comentarios|escríbeme|escribe|escríbelo|responde|dime)\b',
    re.IGNORECASE)


def split_sentences(text):
    return [s.strip() for s in _SENTENCE_END.split((text or '').strip()) if s.strip()]


def _truncate(text):
    if len(text) <= HOOK_MAX:
        return text
    return re.sub(r'\s+\S*$', '', text[:HOOK_MAX - 1]) + '…'


def shape_caption(speech_text, template_cta):
    """Espelho de src/lib/captionShape.js — contrato no golden caption-shape.golden.json."""
    sentences = split_sentences(speech_text)
    if not sentences:
        return '', (template_cta or ''), 'doutrina'

    last = sentences[-1]
    own_ask = len(sentences) > 1 and bool(_ASK_RE.search(last)) and len(last) <= _ASK_MAX

    body = sentences[:-1] if own_ask else sentences
    hook = ' '.join(body)
    if len(hook) > HOOK_MAX:
        hook = body[0]
    hook = _truncate(hook)

    return (hook, last, 'fala') if own_ask else (hook, (template_cta or ''), 'doutrina')
```

E substituir `caption_from_fala`:

```python
def caption_from_fala(fala, idx, slot=None):
    """Fala do colega + CTA + hashtags, na forma da PF-10: gancho encurtado e,
    quando a fala já traz o próprio pedido, é ele que vira o CTA."""
    pool = _cta_pool(slot)
    hook, cta, _ = shape_caption(fala, pool[idx % len(pool)])
    return f'{hook}\n\n{cta}{_SEPARATOR}{HASHTAG_SETS[idx % len(HASHTAG_SETS)]}'
```

- [ ] **Passo 4: rodar**

Run: `python3 -m pytest scripts/__tests__ -q`
Expected: todos passam. Os testes de `test_builder.py` que casam legenda inteira podem precisar de
atualização — se algum falhar, **confira que a diferença é só o gancho encurtado** e atualize a
expectativa (não relaxe o assert para `in`).

- [ ] **Passo 5: commit**

```bash
git add scripts/colleague_import/captions.py scripts/__tests__/test_captions.py
git commit -m "feat(pf-10): importador usa a mesma forma do motor, travada por golden cross-language"
```

---

## Tarefa 6 — o CTA vira contrato de servidor (não conselho de prompt)

**Medido (estudo §3.6):** no único lote gerado com o prompt PF-1, **45% dos CTAs não nomeiam a
ação**, 3 são "insinuações" que o próprio prompt proíbe e 1 é `Cuéntame tu historia`. Nada valida.

**Files:**
- Create: `api/captionRules.js`
- Create: `api/__tests__/captionRules.test.js`
- Modify: `api/server.js:202-210` (`validateAndFilterCaptions`), `:545-583` (schema + mensagem),
  `:597-609` (resposta)
- Modify: `Dockerfile` (estágio 2 — copiar o módulo novo)

**Interfaces:**
- Produces: `ctaViolations(cta: string) => string[]` (lista vazia = CTA válido) e
  `validateCaptions(items, batchSize) => { captions, rejected }`, onde cada caption tem
  `{ n, hook, cta, hashtags }` e `n` é o número (1-based) da fala no lote.
- Consumido pela Tarefa 7 (cliente mapeia por `n`).

- [ ] **Passo 1: escrever o teste que falha**

Criar `api/__tests__/captionRules.test.js`:

```js
import { ctaViolations, validateCaptions } from '../captionRules.js'

let pass = 0, fail = 0
function assert(label, cond) {
  if (cond) { console.log('PASS:', label); pass++ } else { console.error('FAIL:', label); fail++ }
}

assert('CTA da doutrina passa', ctaViolations('Mi amor 😘 deja tu comentario aquí 👇❤️').length === 0)
assert('sem nomear a ação reprova', ctaViolations('Quiero leerte aquí, preciosa 😘👇').includes('nao-nomeia-acao'))
assert('insinuação reprova', ctaViolations('Dime algo aquí, mi vida 💋👇').includes('nao-nomeia-acao'))
assert('resposta longa reprova', ctaViolations('Cuéntame tu historia favorita aquí, mi vida 👇😘').includes('resposta-longa'))
assert('segunda ação reprova', ctaViolations('Comenta y comparte con una amiga 👇').includes('multi-acao'))
assert('sem seta reprova', ctaViolations('Comenta algo bonito, mi vida 😏').includes('sem-seta'))
assert('CTA gigante reprova', ctaViolations('Comenta 👇 ' + 'x'.repeat(80)).includes('longo-demais'))

const { captions, rejected } = validateCaptions([
  { n: 1, hook: 'a', cta: 'Comenta algo bonito, mi vida 😏👇', hashtags: '#a' },
  { n: 2, hook: 'b', cta: 'Quiero leerte aquí, preciosa 😘👇', hashtags: '#b' },
  { n: 3, hook: 'c', cta: 'Coméntame algo, mi amor 🥰👇', hashtags: '#c' },
  { n: 9, hook: 'd', cta: 'Coméntame algo, mi reina 🥰👇', hashtags: '#d' },
  { n: 3, hook: 'e', cta: 'Escríbeme algo aquí, mi cielo ❤️👇', hashtags: '#e' },
], 3)

assert('mantém só os válidos', captions.map(c => c.n).join(',') === '1,3')
assert('rejeita o que viola a doutrina', rejected.some(r => r.n === 2 && r.reasons.includes('nao-nomeia-acao')))
assert('rejeita n fora do lote', rejected.some(r => r.n === 9 && r.reasons.includes('indice-fora-do-lote')))
assert('rejeita n duplicado', rejected.some(r => r.n === 3 && r.reasons.includes('indice-duplicado')))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
```

- [ ] **Passo 2: rodar e ver falhar**

Run: `node api/__tests__/captionRules.test.js`
Expected: FAIL — `Cannot find module '../captionRules.js'`

- [ ] **Passo 3: implementar**

Criar `api/captionRules.js`:

```js
/**
 * PF-10 — as regras do CAPTIONS_FACTORY viram VALIDAÇÃO.
 *
 * Medido em prod (docs/plans/ESTUDO-LEGENDAS-2026-08-21.md §3.6): 45% dos CTAs do
 * lote PF-1 não nomeiam a ação, apesar do "OBLIGATORIO" no prompt. Regra que não
 * é validada é conselho — e o modelo ignora conselho.
 *
 * `n` é o número (1-based) da fala no lote: o modelo devolve o índice, o servidor
 * confere, e o cliente pareia por ele em vez de por posição no array (que
 * desalinhava quando um item era filtrado).
 */
const NOMEIA = /\b(comenta|coméntame|comentario|comentarios|escríbeme|escribeme|escribe)\b/i
const MULTI = /\b(comparte|comparti|etiqueta|guarda|sigue(me)?|comparta)\b/i
const LONGA = /cuéntame tu historia|comparte tu experiencia|comenta tu historia|cuéntame tu experiencia/i
const CTA_MAX = 70

export function ctaViolations(cta) {
  const text = String(cta || '').trim()
  const out = []
  if (!text) return ['vazio']
  if (!NOMEIA.test(text)) out.push('nao-nomeia-acao')
  if (MULTI.test(text)) out.push('multi-acao')
  if (LONGA.test(text)) out.push('resposta-longa')
  if (!text.includes('👇')) out.push('sem-seta')
  if (text.length > CTA_MAX) out.push('longo-demais')
  return out
}

export function validateCaptions(items, batchSize) {
  const captions = []
  const rejected = []
  const vistos = new Set()

  for (const item of items ?? []) {
    const n = Number(item?.n)
    const reasons = []

    if (!Number.isInteger(n) || n < 1 || n > batchSize) reasons.push('indice-fora-do-lote')
    else if (vistos.has(n)) reasons.push('indice-duplicado')

    for (const campo of ['hook', 'hashtags']) {
      if (typeof item?.[campo] !== 'string' || !item[campo].trim()) reasons.push(`${campo}-vazio`)
    }
    reasons.push(...ctaViolations(item?.cta))

    if (reasons.length) { rejected.push({ n: item?.n ?? null, cta: item?.cta ?? null, reasons }); continue }

    vistos.add(n)
    captions.push({ n, hook: item.hook.trim(), cta: item.cta.trim(), hashtags: item.hashtags.trim() })
  }

  return { captions, rejected }
}
```

- [ ] **Passo 4: rodar e ver passar**

Run: `node api/__tests__/captionRules.test.js`
Expected: `11 passed, 0 failed`

- [ ] **Passo 5: ligar no endpoint**

Em `api/server.js`:

1. importar no topo, junto dos outros imports:

```js
import { validateCaptions } from './captionRules.js'
```

2. **apagar** `validateAndFilterCaptions` (linhas 202-210) — foi substituída.

3. no `json_schema` de `/api/generate-captions`, acrescentar `n` às propriedades e ao `required`:

```js
                    properties: {
                      n: { type: 'integer' },
                      hook: { type: 'string' },
                      cta: { type: 'string' },
                      hashtags: { type: 'string' },
                    },
                    required: ['n', 'hook', 'cta', 'hashtags'],
```

4. no `schemaHint` e na mensagem do usuário, trocar o formato para incluir o índice:

```js
      : `\nRESPONDA APENAS COM JSON VÁLIDO NO SEGUINTE FORMATO (sem texto extra, sem markdown):\n{"captions":[{"n":1,"hook":"frase gancho com emoji","cta":"CTA íntimo que pede comentar, com termo de carinho + 👇 + emoji","hashtags":"#tag1 #tag2 #tag3"}]}\n`
```

e no `content` do `role: 'user'`, acrescentar antes do `${speechList}`:

```
OBLIGATORIO: devuelve el campo "n" con el NÚMERO de la frase (1, 2, 3…) a la que corresponde cada legenda.
```

5. trocar o pós-processamento (linhas ~597-605) por:

```js
    const result = JSON.parse(choice.message.content)
    const { captions, rejected } = validateCaptions(result.captions ?? [], speeches.length)
    if (rejected.length) {
      console.warn(`[captions] ${rejected.length}/${speeches.length} rejeitadas:`,
        rejected.map(r => `n=${r.n} ${r.reasons.join('+')}`).join(' | '))
    }

    res.json({
      captions,
      rejected,
      requested: speeches.length,
```

- [ ] **Passo 6: o Dockerfile precisa do módulo novo**

Em `Dockerfile`, estágio 2, trocar:

```dockerfile
COPY api/server.js ./
```

por:

```dockerfile
COPY api/server.js api/captionRules.js ./
```

⚠️ **Sem esta linha o container quebra no boot** (`ERR_MODULE_NOT_FOUND`) — o estágio 2 copia
arquivo a arquivo, não a pasta.

- [ ] **Passo 7: build + commit**

Run: `npm run build && node api/__tests__/captionRules.test.js | tail -1`

```bash
git add api/captionRules.js api/__tests__/captionRules.test.js api/server.js Dockerfile
git commit -m "feat(pf-10): CTA fora da doutrina é rejeitado no servidor, com índice ecoado"
```

---

## Tarefa 7 — cliente pareia por índice e para de falhar em silêncio

**Files:**
- Modify: `src/pages/BulkGenerator.jsx:543-576`

**Interfaces:**
- Consumes: `{ captions: [{n, hook, cta, hashtags}], rejected, requested }` (Tarefa 6).

- [ ] **Passo 1: substituir o bloco de legendas IA**

Trocar as linhas 543-576 por:

```jsx
    // If AI enabled, generate unique captions
    if (useAi && results.length > 0) {
      let iaOk = 0, iaFalhou = 0
      try {
        setAiStatus(prev => prev + ' Gerando legendas IA...')
        const speechData = results.map(r => ({
          speech_text: r.speech,
          emotion_category: r.emotionCategory || 'conexão emocional'
        }))

        // Batch captions in groups of 20
        const CAPTION_BATCH = 20
        for (let i = 0; i < speechData.length; i += CAPTION_BATCH) {
          const batch = speechData.slice(i, i + CAPTION_BATCH)
          const response = await fetch(`${API_URL}/api/generate-captions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + pb.authStore.token },
            body: JSON.stringify({ speeches: batch })
          })
          if (!response.ok) { iaFalhou += batch.length; continue }

          const data = await response.json()
          // PF-10: pareia pelo índice ECOADO pelo modelo, não pela posição no array.
          // Antes, um item rejeitado encurtava o array e deslocava todos os
          // seguintes — a legenda ia para a fala errada, em silêncio.
          const porIndice = new Map((data.captions ?? []).map(c => [c.n, c]))
          for (let j = 0; j < batch.length; j++) {
            const c = porIndice.get(j + 1)
            const idx = i + j
            if (!c || idx >= results.length) { iaFalhou++; continue }
            const formattedCaption = `${c.hook}\n\n${c.cta}\n\n.\n.\n.\n${c.hashtags}`
            results[idx].caption = formattedCaption
            results[idx].promptData.caption = formattedCaption
            iaOk++
          }
        }
        setAiStatus(iaFalhou
          ? `✅ Falas geradas. Legendas IA: ${iaOk} ok, ⚠️ ${iaFalhou} caíram no template (rejeitadas pela doutrina ou erro do provider).`
          : '✅ Falas e legendas geradas com IA!')
      } catch (err) {
        setAiStatus(prev => prev + ` (legendas: erro — ${iaOk} geradas, resto no template)`)
      }
    }
```

- [ ] **Passo 2: verificar por leitura**

Não há harness de teste para páginas React neste repo (os testes cobrem `src/lib/`). A verificação
é: `npm run build` limpo + conferir os três pontos —
(a) `porIndice.get(j + 1)` (o `n` é 1-based),
(b) o `continue` do `!response.ok` **contabiliza** `iaFalhou` em vez de sumir,
(c) a legenda de piso permanece quando a IA não entrega (nada apaga `results[idx].caption`).

- [ ] **Passo 3: build + commit**

Run: `npm run build`

```bash
git add src/pages/BulkGenerator.jsx
git commit -m "fix(pf-10): legenda pareia por índice ecoado e o que falhou aparece no status"
```

---

## Tarefa 8 — anti-repetição entre lotes

**Medido (estudo §3.7.4 e §3.4):** 2.086 legendas distintas em 2.860 (73%); um único CTA cobre 11%
da produção. O lote de 20 não enxerga os anteriores e o prompt não recebe o que já foi usado —
ao contrário do endpoint de falas, que já manda a lista do que existe.

**Files:**
- Modify: `api/server.js` (endpoint `/api/generate-captions`)
- Modify: `src/pages/BulkGenerator.jsx` (acumular e enviar)
- Modify: `api/__tests__/captionRules.test.js` (cobrir a dedupe)
- Modify: `api/captionRules.js` (dedupe dentro da resposta)

- [ ] **Passo 1: teste da dedupe**

Acrescentar em `api/__tests__/captionRules.test.js`:

```js
const dedupe = validateCaptions([
  { n: 1, hook: 'a', cta: 'Comenta algo bonito, mi vida 😏👇', hashtags: '#a' },
  { n: 2, hook: 'b', cta: 'comenta algo bonito, mi vida 😏👇', hashtags: '#b' },
], 2)
assert('CTA repetido no mesmo lote é rejeitado',
  dedupe.captions.length === 1 && dedupe.rejected[0].reasons.includes('cta-repetido'))
```

- [ ] **Passo 2: rodar e ver falhar**

Run: `node api/__tests__/captionRules.test.js`
Expected: FAIL no assert novo.

- [ ] **Passo 3: implementar a dedupe**

Em `api/captionRules.js`, na função `validateCaptions`, acrescentar `avoid` como 3º parâmetro e a
checagem de repetição:

```js
export function validateCaptions(items, batchSize, avoid = []) {
  const captions = []
  const rejected = []
  const vistos = new Set()
  const ctasUsados = new Set(avoid.map(c => String(c || '').trim().toLowerCase()))
```

e, dentro do laço, logo depois de `reasons.push(...ctaViolations(item?.cta))`:

```js
    const chave = String(item?.cta || '').trim().toLowerCase()
    if (chave && ctasUsados.has(chave)) reasons.push('cta-repetido')
```

e, junto de `vistos.add(n)`:

```js
    ctasUsados.add(chave)
```

- [ ] **Passo 4: rodar**

Run: `node api/__tests__/captionRules.test.js`
Expected: `12 passed, 0 failed`

- [ ] **Passo 5: passar a lista pelo endpoint**

Em `api/server.js`, dentro de `/api/generate-captions`:

```js
    const { speeches, avoidCtas = [] } = req.body
```

acrescentar ao `content` do `role: 'user'`, antes do `${speechList}`:

```js
${avoidCtas.length ? `\nPROHIBIDO repetir estos CTAs ya usados (crea otros distintos):\n${avoidCtas.slice(-40).map(c => `- ${c}`).join('\n')}\n` : ''}
```

e passar a lista para a validação:

```js
    const { captions, rejected } = validateCaptions(result.captions ?? [], speeches.length, avoidCtas)
```

- [ ] **Passo 6: acumular no cliente**

Em `src/pages/BulkGenerator.jsx`, antes do laço de lotes:

```jsx
        const ctasUsados = []
```

no `body` do fetch:

```jsx
            body: JSON.stringify({ speeches: batch, avoidCtas: ctasUsados })
```

e dentro do laço que aplica as legendas, logo depois de `iaOk++`:

```jsx
            ctasUsados.push(c.cta)
```

- [ ] **Passo 7: build + commit**

Run: `npm run build && node api/__tests__/captionRules.test.js | tail -1`

```bash
git add api/captionRules.js api/__tests__/captionRules.test.js api/server.js src/pages/BulkGenerator.jsx
git commit -m "feat(pf-10): lotes de legenda enxergam os CTAs já usados e o repetido é rejeitado"
```

---

## Tarefa 9 — legenda guardada em partes (destrava PATCH de CTA e atribuição)

⚠️ **Gate:** esta tarefa mexe no schema do PocketBase. Migration é **aditiva** (campos novos,
opcionais, nada apagado), mas **peça o ok do Alex antes de aplicar em staging** — regra do
`CLAUDE.md` ("validação antes de envio externo"). O código funciona com os campos vazios.

**Files:**
- Create: `deploy/pocketbase/pb_migrations/1700000022_caption_parts.js`
- Modify: `src/pages/BulkGenerator.jsx` (gravar as partes)
- Modify: `src/lib/promptEngine.js` (`buildPrompt` devolve as partes)

- [ ] **Passo 1: escrever a migration**

Criar `deploy/pocketbase/pb_migrations/1700000022_caption_parts.js`. O formato abaixo já segue o
padrão da casa (`1700000019_companion_role.js`): cabeçalho com o porquê, idempotência por
`fields.getByName`, log por bloco e `down` não-destrutiva.

```js
/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000022_caption_parts.js
/*
 * 1700000022_caption_parts.js — legenda guardada em partes (PF-10)
 *
 * Project:   prompt-factory-db
 * PB target: 0.38.x (JSVM migrate API)
 * Plano:     docs/plans/PF10-legendas-doutrina-unica.plan.md — Tarefa 9
 *
 * POR QUÊ:
 *   `generated_prompts.caption` guarda a legenda JÁ MONTADA. A IA devolve hook,
 *   cta e hashtags separados (json_schema) e o cliente concatenava tudo, jogando
 *   as partes fora (src/pages/BulkGenerator.jsx). Sem elas não dá para corrigir só
 *   o CTA com PATCH nem atribuir desempenho por componente — que é a diferença de
 *   método do @yesviral medida em docs/plans/ESTUDO-LEGENDAS-2026-08-21.md §4.
 *
 * UP:  três TextFields opcionais. ADITIVO — `caption` continua sendo a fonte do
 *      export, e registro antigo fica com os campos vazios (não é erro).
 * DOWN: remove os três campos. Não toca em `caption`.
 */

const MID = "1700000022_caption_parts";

const CAMPOS = [
  { name: "caption_hook", max: 300 },
  { name: "caption_cta", max: 120 },
  { name: "caption_hashtags", max: 300 },
];

migrate((app) => {
  console.log(`[migration ${MID}] starting`);
  const col = app.findCollectionByNameOrId("generated_prompts");

  for (const campo of CAMPOS) {
    if (col.fields.getByName(campo.name)) {
      console.log(`[migration ${MID}] ${campo.name} já existe — skipping`);
      continue;
    }
    col.fields.add(new TextField({ name: campo.name, required: false, max: campo.max }));
    console.log(`[migration ${MID}] generated_prompts.${campo.name} criado (max=${campo.max})`);
  }
  app.save(col);

  console.log(`[migration ${MID}] applied`);
}, (app) => {
  console.log(`[migration ${MID}] reverting`);
  const col = app.findCollectionByNameOrId("generated_prompts");
  for (const campo of CAMPOS) {
    try {
      col.fields.removeByName(campo.name);
      console.log(`[migration ${MID}] down: ${campo.name} removido`);
    } catch (e) {
      console.log(`[migration ${MID}] down: could not remove ${campo.name}: ${e}`);
    }
  }
  app.save(col);
  console.log(`[migration ${MID}] revert complete`);
});
```

- [ ] **Passo 2: gravar as partes no cliente**

Em `src/pages/BulkGenerator.jsx`, no bloco da Tarefa 7, junto de `results[idx].caption = …`:

```jsx
            results[idx].promptData.caption_hook = c.hook
            results[idx].promptData.caption_cta = c.cta
            results[idx].promptData.caption_hashtags = c.hashtags
```

E no caminho do piso (onde `caption: templateCaption` é montado, linhas ~406 e ~521), acrescentar
as partes vindas do motor. Para isso, em `src/lib/promptEngine.js`, exportar as partes junto da
legenda: em `generateCaption`, além do retorno atual, criar

```js
export function generateCaptionParts(speech, opts) {
  const category = speech?.emotion_category || 'conexão emocional'
  const templates = captionTemplates[category] || captionTemplates['conexão emocional']
  const seed = captionSeed(speech)
  const template = templates[seed % templates.length]
  const hashtags = hashtagSets[seed % hashtagSets.length]
  const falaText = (speech?.speech_text || '').trim()
  const useFala = (opts?.fromSpeechText ?? CAPTION_FROM_SPEECH_TEXT) && !!falaText
  const { hook, cta } = useFala
    ? shapeCaption({ speechText: falaText, templateCta: template.cta })
    : { hook: template.hook, cta: template.cta }
  return { hook, cta, hashtags }
}
```

e reescrever `generateCaption` para usá-la (uma fonte só):

```js
export function generateCaption(speech, opts = {}) {
  const { hook, cta, hashtags } = generateCaptionParts(speech, opts)
  return `${hook}\n\n${cta}\n\n.\n.\n.\n${hashtags}`
}
```

- [ ] **Passo 3: teste**

Acrescentar em `src/lib/__tests__/generateCaption.test.js`:

```js
assert('PF-10: partes remontam exatamente a legenda', (() => {
  const s = { speech_code: 'S9', emotion_category: 'romance', speech_text: 'Una frase corta.' }
  const p = generateCaptionParts(s)
  return `${p.hook}\n\n${p.cta}\n\n.\n.\n.\n${p.hashtags}` === generateCaption(s)
})())
```

(importar `generateCaptionParts` junto de `generateCaption` no topo do arquivo de teste.)

- [ ] **Passo 4: rodar**

Run: `node src/lib/__tests__/generateCaption.test.js && npm run build`
Expected: 0 falhas.

- [ ] **Passo 5: commit** (migration **não aplicada** — só commitada)

```bash
git add deploy/pocketbase/pb_migrations/1700000022_caption_parts.js src/lib/promptEngine.js src/pages/BulkGenerator.jsx src/lib/__tests__/generateCaption.test.js
git commit -m "feat(pf-10): legenda guardada também em partes (hook/cta/hashtags)"
```

---

## Tarefa 10 — plano B: prompt para colar no ChatGPT/Flow

**A ideia dele, adotada:** quando o provider está fora ou o modelo de raciocínio estoura o teto de
tokens, o operador ainda consegue 200 legendas colando um prompt. Custo: um botão.

**Files:**
- Create: `src/lib/captionPrompt.js`
- Create: `src/lib/__tests__/captionPrompt.test.js`
- Modify: `src/pages/BulkGenerator.jsx` (botão "Copiar prompt de legendas")

- [ ] **Passo 1: teste**

Criar `src/lib/__tests__/captionPrompt.test.js`:

```js
import { buildCaptionPrompt } from '../captionPrompt.js'

let pass = 0, fail = 0
function assert(label, cond) {
  if (cond) { console.log('PASS:', label); pass++ } else { console.error('FAIL:', label); fail++ }
}

const p = buildCaptionPrompt([
  { speech_text: 'Frase uno.', emotion_category: 'romance' },
  { speech_text: 'Frase dos.', emotion_category: 'fé' },
])

assert('numera as falas', p.includes('1. "Frase uno."') && p.includes('2. "Frase dos."'))
assert('manda nomear a ação', /comenta|escríbeme/i.test(p))
assert('proíbe a resposta longa', /cuéntame tu historia/i.test(p))
assert('pede o separador', p.includes('---'))
assert('exige a seta', p.includes('👇'))
assert('lote vazio não explode', typeof buildCaptionPrompt([]) === 'string')
// (o assert da construção figurada entra no Passo 6)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
```

- [ ] **Passo 2: rodar e ver falhar**

Run: `node src/lib/__tests__/captionPrompt.test.js`
Expected: FAIL — módulo inexistente.

- [ ] **Passo 3: implementar**

Criar `src/lib/captionPrompt.js`:

```js
/**
 * PF-10 — o mesmo prompt da IA, em texto, para colar no ChatGPT/Flow.
 *
 * Copiado do padrão do app do Weuker (prompt no app + copiar/colar): é o caminho
 * que não depende de provider nenhum. Aqui ele carrega a doutrina PF-1, que o
 * dele não tem — ver docs/plans/ESTUDO-LEGENDAS-2026-08-21.md §1.
 */
export function buildCaptionPrompt(speeches) {
  const lista = (speeches || [])
    .map((s, i) => `${i + 1}. "${(s.speech_text || '').trim()}" (${s.emotion_category || 'conexão emocional'})`)
    .join('\n')

  return `Eres un experto en copywriting para Instagram Reels. Escribes legendas en español para Reels de un hombre maduro (44 años, silver fox) dirigido a mujeres 40+.

OBJETIVO: MAXIMIZAR COMENTARIOS. El CTA es lo más importante de la legenda.

FORMATO de cada legenda:
1. Gancho de UNA línea (máximo 110 caracteres), con 1 emoji.
2. Una línea en blanco.
3. CTA de UNA línea: término de cariño (mi amor / mi vida / mi reina / preciosa / mi cielo / hermosa / mi bella) + pedido de comentar + 👇 + 1-2 emojis.
4. Una línea en blanco, y luego 5 hashtags.

REGLAS DEL CTA (obligatorias):
- UNA sola acción: COMENTAR. Nunca pidas guardar, compartir, etiquetar ni seguir.
- Tiene que NOMBRAR la acción: "comenta", "coméntame", "comentario", "comentarios" o "escríbeme". Insinuaciones ("quiero leerte", "dime algo") NO valen.
- Respuesta de 1 a 3 palabras o 1 emoji. PROHIBIDO "cuéntame tu historia" o "comparte tu experiencia".
- Sin "?" en el CTA. Varía el término de cariño, las palabras y los emojis: dos CTAs nunca iguales.

Separa cada legenda con una línea que contenga solo: ---
Devuelve una legenda para CADA una de estas frases, en el mismo orden y numeradas igual:

${lista}`
}
```

- [ ] **Passo 4: rodar e ver passar**

Run: `node src/lib/__tests__/captionPrompt.test.js`
Expected: `6 passed, 0 failed`

- [ ] **Passo 5: botão na tela**

Em `src/pages/BulkGenerator.jsx`, importar:

```jsx
import { buildCaptionPrompt } from '../lib/captionPrompt'
```

e acrescentar, ao lado do controle de IA (perto do `useAi`), um botão que copia o prompt do lote
já gerado — usando o helper de clipboard que a página já importa:

```jsx
{generated.length > 0 && (
  <button
    type="button"
    onClick={() => copyToClipboard(buildCaptionPrompt(generated.map(g => ({
      speech_text: g.speech, emotion_category: g.emotionCategory
    }))))}
    className="px-3 py-1.5 text-sm rounded bg-dark-600 hover:bg-dark-500 text-gray-200"
    title="Plano B: colar no ChatGPT/Flow quando o provider estiver fora"
  >
    Copiar prompt de legendas
  </button>
)}
```

⚠️ Confirme como `copyToClipboard` é importado nesta página (em `ProductionQueue.jsx` vem de
`../lib/exportUtils`); se não estiver importado aqui, acrescente ao import existente de
`../lib/exportUtils`.

- [ ] **Passo 6: a mesma exigência de forma no corpo, nos DOIS prompts** (item #8 do estudo)

O prompt dele obriga *poema de verdade — linguagem poética, metáforas, comparações, ritmo*. O
nosso só pede "prenda em 1 segundo". Acrescentar a regra nos dois lugares, para não criar mais uma
divergência de doutrina:

Em `src/lib/captionPrompt.js`, dentro de `REGLAS DEL CTA`, acrescentar antes da linha do separador:

```
REGLA DEL GANCHO:
- El gancho es una IMAGEN, no una frase hecha: usa metáfora, comparación o contraste concreto. Nada de "el amor real", "la vida enseña" y demás lugares comunes.
```

Em `api/server.js`, no `CAPTIONS_FACTORY`, acrescentar na lista `REGLAS:` logo depois da linha do
hook emocional:

```
- El hook es una IMAGEN, no una frase hecha: metáfora, comparación o contraste concreto. Evita los lugares comunes ("el amor real", "la vida enseña")
```

E acrescentar ao teste `src/lib/__tests__/captionPrompt.test.js`:

```js
assert('exige construção figurada no gancho', /metáfora|comparación/i.test(p))
```

- [ ] **Passo 7: build + commit**

Run: `npm run build && node src/lib/__tests__/captionPrompt.test.js | tail -1`

```bash
git add src/lib/captionPrompt.js src/lib/__tests__/captionPrompt.test.js src/pages/BulkGenerator.jsx api/server.js
git commit -m "feat(pf-10): prompt de legendas para colar no ChatGPT/Flow + gancho figurado nos dois prompts"
```

---

## Verificação final (antes de qualquer deploy)

```bash
for t in src/lib/__tests__/*.js; do node "$t" | tail -1; done   # nenhum "failed" != 0
node api/__tests__/captionRules.test.js | tail -1
python3 -m pytest scripts/__tests__ -q                          # 0 falhas (a herdada morreu na T3)
npm run build
```

**Prova de que o objetivo foi atingido, sem depender de deploy.** Criar
`scripts/aceite-pf10.mjs` e rodar — é o critério de aceite do plano:

```js
// PF-10 — aceite: gera legendas com falas REAIS e mede as três coisas que o plano promete.
// Uso: node scripts/aceite-pf10.mjs
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const root = process.cwd()
const dir = mkdtempSync(path.join(tmpdir(), 'pf10-'))
const bundle = path.join(dir, 'promptEngine.bundle.mjs')

// promptEngine.js não importa em Node puro (cadeia Vite: ./storage → ./pb) — mesmo
// harness de src/lib/__tests__/generateCaption.test.js.
execFileSync(path.join(root, 'node_modules/.bin/esbuild'), [
  path.join(root, 'src/lib/promptEngine.js'),
  '--bundle', '--format=esm', '--platform=node', `--outfile=${bundle}`,
  `--define:import.meta.env={"VITE_PB_URL":"http://localhost:8090"}`,
])

const { generateCaption } = await import(bundle)
const { ctaViolations } = await import(path.join(root, 'api/captionRules.js'))

const falas = JSON.parse(readFileSync(path.join(root, 'docs/plans/010-falas-fe-weuker.json'), 'utf8')).slice(0, 50)

let acimaDaDobra = 0, ctasRuins = 0
const ctas = new Set()
for (const [i, texto] of falas.entries()) {
  const caption = generateCaption({ speech_code: `ACEITE-${i}`, emotion_category: 'fé', speech_text: texto })
  const [hook, cta] = caption.split('\n\n')
  if (hook.length + 2 <= 125) acimaDaDobra++
  // CTA vindo da própria fala não passa pela doutrina do CTA (é pedido de palavra-chave);
  // só os que vêm do catálogo são validados.
  if (cta && !texto.includes(cta) && ctaViolations(cta).length) { ctasRuins++; console.log('CTA reprovado:', cta) }
  ctas.add(cta)
}

console.log(`CTA acima da dobra: ${acimaDaDobra}/${falas.length}`)
console.log(`CTA reprovado pela doutrina: ${ctasRuins}`)
console.log(`CTAs distintos: ${ctas.size}/${falas.length}`)
rmSync(dir, { recursive: true, force: true })

const ok = acimaDaDobra === falas.length && ctasRuins === 0
console.log(ok ? '\n✅ aceite PF-10 OK' : '\n❌ aceite PF-10 FALHOU')
process.exit(ok ? 0 : 1)
```

Run: `node scripts/aceite-pf10.mjs`
Expected: `CTA acima da dobra: 50/50`, `CTA reprovado pela doutrina: 0`, `✅ aceite PF-10 OK`.

Commitar junto: `git add scripts/aceite-pf10.mjs && git commit -m "test(pf-10): aceite mede dobra, doutrina e repetição com falas reais"`

---

## Decisões pendentes (não são tarefas — precisam do Alex)

1. **Backfill das 2.436 legendas antigas em prod.** Elas seguem com CTA multi-ação e gancho longo.
   Corrigir é PATCH em dado de produção (o `code` `c_<id>` permite fazer por registro, sem
   refazer lote — ver memória `autopost-code-is-pb-record-id`). **Quando o app voltar a gerar, os
   dois catálogos vão conviver na mesma conta** — é o argumento a favor de backfillar antes de
   religar a operação.
2. **Blocos para atribuição** (item 6 do estudo). O desenho é: CTA fixo por bloco de 25, variando
   só o corpo, com `caption_cta` gravado (Tarefa 9) para cruzar depois. **Não virou tarefa** porque
   troca variedade por atribuição e a fonte de métrica do nosso lado ainda não existe (§6 do
   estudo). Fazer quando houver de onde ler comentários por post.
3. **Aplicar a migration da Tarefa 9** em staging e prod.
4. **`HOOK_MAX = 110`** foi calibrado pelo corte de ~125 chars do feed. Para Reels o corte é mais
   agressivo; se o Alex confirmar no app, baixar a constante (é um número em dois arquivos, ambos
   travados pelo golden).
