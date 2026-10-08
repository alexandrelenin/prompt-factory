/**
 * Tests for generateCaption (plan 010 + decisão de 08/10/2026).
 *
 * 08/10/2026: a legenda perdeu o CTA (nenhuma fala/legenda pede ação à
 * espectadora — a Meta pune engagement bait). Legenda = gancho + hashtags; o
 * bloco (9) roda `pedeAcao` (src/lib/semPedido.js) sobre TODA legenda possível.
 *
 * Duas mudanças do plano 010 sob teste:
 *  (1) a legenda passa a usar `speech.speech_text` como gancho — o padrão que os
 *      arquivos do Weuker declaram como vencedor (fala de fé + CTA de palavra-chave),
 *      em vez do hook genérico de template;
 *  (2) a seleção vira DETERMINÍSTICA (era Math.random), então o mesmo speech sempre
 *      produz a mesma legenda — sem isso, regerar um lote muda todas as legendas.
 *
 * O caminho de template continua inteiro: sem `speech_text`, ou com a flag
 * desligada, o comportamento é o de antes (só que estável).
 *
 * Importa a função REAL via bundle esbuild — `promptEngine.js` não importa em Node
 * puro por causa da cadeia Vite (`./storage` → `./pb`). Ver HANDOFF.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pedeAcao } from '../semPedido.js'

const here = path.dirname(new URL(import.meta.url).pathname)
const root = path.resolve(here, '../../..')
const dir = mkdtempSync(path.join(tmpdir(), 'pe-'))
const bundle = path.join(dir, 'promptEngine.bundle.mjs')

execFileSync(path.join(root, 'node_modules/.bin/esbuild'), [
  path.join(root, 'src/lib/promptEngine.js'),
  '--bundle', '--format=esm', '--platform=node', `--outfile=${bundle}`,
  `--define:import.meta.env={"VITE_PB_URL":"http://localhost:8090"}`,
])

const { generateCaption, captionTemplates, formatAiCaption } = await import(bundle)

let pass = 0, fail = 0
function assert(label, condition) {
  if (condition) { console.log('PASS:', label); pass++ }
  else { console.error('FAIL:', label); fail++ }
}

const FALA = 'Le pido a Dios que el perdón sincero abre las puertas a la felicidad.'
const SEP = '\n\n.\n.\n.\n'
const withText = { id: 's1', speech_code: 'WK-FE-001', emotion_category: 'fé', speech_text: FALA }
const noText = { id: 's2', speech_code: 'F002', emotion_category: 'romance' }

// (1) a fala vira o gancho da legenda
const capA = generateCaption(withText)
assert('(1) legenda usa o texto da fala como gancho', capA.includes(FALA))
assert('(1) fala aparece no INÍCIO da legenda', capA.startsWith(FALA))

// (2) determinismo — o mesmo speech sempre dá a mesma legenda
assert('(2) determinístico: 2 chamadas iguais → legenda idêntica',
  generateCaption(withText) === generateCaption(withText))
assert('(2) determinístico também no caminho de template',
  generateCaption(noText) === generateCaption(noText))

// (3) fallback: sem speech_text, mantém o hook de template (comportamento antigo)
const capB = generateCaption(noText)
assert('(3) sem speech_text → não fica vazio', capB.trim().length > 0)
assert('(3) sem speech_text → usa hook de template, não a fala', !capB.includes(FALA))

// (4) estrutura nos dois caminhos: gancho + separador + hashtags, SEM bloco de CTA
for (const [label, cap] of [['com fala', capA], ['sem fala', capB]]) {
  assert(`(4) ${label}: tem hashtags`, /#\w+/.test(cap))
  assert(`(4) ${label}: tem o separador ".\\n.\\n."`, cap.includes('\n.\n.\n.\n'))
  assert(`(4) ${label}: antes do separador há só o gancho (sem CTA)`,
    cap.split(SEP).length === 2 && !cap.split(SEP)[0].includes('\n\n'))
}
assert('(4) com fala: o corpo é exatamente a fala', capA.split(SEP)[0] === FALA)

// (5) a flag desliga o comportamento novo sem mexer no resto
const capOff = generateCaption(withText, { fromSpeechText: false })
assert('(5) fromSpeechText:false → volta ao hook de template', !capOff.includes(FALA))
assert('(5) fromSpeechText:false → segue não-vazio e com hashtags', /#\w+/.test(capOff))

// (6) speeches diferentes não colapsam todos na mesma legenda
const variants = new Set(
  Array.from({ length: 8 }, (_, i) =>
    generateCaption({ id: `x${i}`, speech_code: `C${i}`, emotion_category: 'romance' })))
assert('(6) speeches distintos → mais de uma legenda (sem colapso)', variants.size > 1)

// (6b) fala que JÁ é pergunta: entra sozinha, sem nada depois (pergunta pura).
const jaPergunta = { id: 'q1', speech_code: 'F900', emotion_category: 'romance',
  speech_text: '¿Qué prefieres… una declaración o una acción?' }
const capQ = generateCaption(jaPergunta)
assert('(6b) fala com pergunta → corpo é só a fala', capQ.split(SEP)[0] === jaPergunta.speech_text)
assert('(6b) fala com pergunta → hashtags preservadas', /#\w+/.test(capQ))

// (6c) fala que PEDE AÇÃO (registro antigo, ainda não reescrito) não vira legenda:
// cai no gancho de template, limpo por construção.
const falaSuja = { id: 'd1', speech_code: 'F901', emotion_category: 'fé',
  speech_text: "Le pido a Dios por ti. Comenta 'YO CREO' si confías." }
const capSuja = generateCaption(falaSuja)
assert('(6c) fala que pede ação → NÃO entra na legenda', !capSuja.includes(falaSuja.speech_text))
assert('(6c) fala que pede ação → legenda sem pedido', !pedeAcao(capSuja))
assert('(6c) fala que pede ação → cai num gancho do catálogo de "fé"',
  captionTemplates['fé'].some(t => capSuja.startsWith(t.hook)))

// (6d) o CTA não volta por acidente: um template com `cta` injetado (como era na
// PF-1) não aparece na legenda.
captionTemplates['__cta_antigo__'] = [
  { hook: 'Hook de teste. ✨', cta: 'Mi amor 😘 deja tu comentario aquí 👇' },
]
const capCtaAntigo = generateCaption({ id: 'g1', speech_code: 'G1', emotion_category: '__cta_antigo__' })
delete captionTemplates['__cta_antigo__']  // devolve o catálogo ao estado real antes do bloco (9)
assert('(6d) campo cta de template é ignorado', !capCtaAntigo.includes('comentario'))

// (7) categoria desconhecida não quebra
assert('(7) emotion_category desconhecida → cai no default sem lançar',
  generateCaption({ id: 'z', emotion_category: 'inexistente' }).trim().length > 0)

// (8) speech vazio (imageEngine chama com `speech || {}`)
assert('(8) objeto vazio não lança e devolve legenda', generateCaption({}).trim().length > 0)

// ─────────────────────────────────────────────────────────────────────────
// (9) SEM PEDIDO DE AÇÃO (decisão de 08/10/2026) — substitui a doutrina de CTA
// da PF-1. NENHUMA legenda gerada, de nenhuma categoria, com ou sem fala, pede
// ação. Roda sobre o catálogo INTEIRO e sobre todos os templates de cada grupo
// (variando o seed até cobrir todos), não sobre amostras.
// ─────────────────────────────────────────────────────────────────────────
const GRUPOS = Object.keys(captionTemplates)
assert('(9) catálogo tem os 9 grupos esperados',
  GRUPOS.length === 9 &&
  ['conexão emocional', 'curiosidade', 'romance', 'sedução leve', 'vulnerabilidade',
   'nostalgia', 'pergunta direta', 'fé', 'pega'].every(g => GRUPOS.includes(g)))

const TODOS = GRUPOS.flatMap(g => captionTemplates[g].map(t => ({ g, ...t })))

for (const t of TODOS) {
  const id = `${t.g}: "${t.hook}"`
  assert(`(9) template sem campo cta — ${id}`, !('cta' in t))
  assert(`(9) gancho não pede ação — ${id}`, !pedeAcao(t.hook))
  assert(`(9) gancho cabe em 1 linha — ${id}`, !t.hook.includes('\n'))
}
assert('(9) nenhum gancho repetido no catálogo inteiro',
  new Set(TODOS.map(t => t.hook)).size === TODOS.length)

// Falas limpas de formatos diferentes: pergunta A/B, pergunta sí/no, afirmação.
const FALAS_LIMPAS = [
  '¿Café o vino?',
  '¿Me darías una oportunidad?',
  'A los 40 el amor ya no se improvisa: se elige.',
]
for (const g of GRUPOS) {
  // seed varia com speech_code → percorre até cobrir todos os templates do grupo
  const vistos = new Set()
  let semPedidoSemFala = true, semPedidoComFala = true
  for (let i = 0; i < 400 && vistos.size < captionTemplates[g].length; i++) {
    const cap = generateCaption({ id: `t${i}`, speech_code: `T-${g}-${i}`, emotion_category: g })
    vistos.add(cap.split(SEP)[0])
    if (pedeAcao(cap)) semPedidoSemFala = false
  }
  for (const [i, fala] of FALAS_LIMPAS.entries()) {
    const cap = generateCaption({ id: `f${i}`, speech_code: `F-${g}-${i}`, emotion_category: g, speech_text: fala })
    if (pedeAcao(cap)) semPedidoComFala = false
  }
  assert(`(9) "${g}": todos os templates cobertos pelo varrimento`, vistos.size === captionTemplates[g].length)
  assert(`(9) "${g}": nenhuma legenda SEM fala pede ação`, semPedidoSemFala)
  assert(`(9) "${g}": nenhuma legenda COM fala (limpa) pede ação`, semPedidoComFala)
  assert(`(9) "${g}": fala com pedido também não gera legenda com pedido`,
    !pedeAcao(generateCaption({ id: 'x', speech_code: `X-${g}`, emotion_category: g,
      speech_text: '¿Café o vino? Dímelo en los comentarios 👇' })))
}

// ─────────────────────────────────────────────────────────────────────────
// (10) formatAiCaption — legenda da IA → texto final (BulkGenerator/PromptGenerator).
// Decisão de 08/10/2026: legenda que pede ação NÃO entra; null = fica a de template.
// ─────────────────────────────────────────────────────────────────────────
const IA_OK = { hook: '¿La madurez enamora más? 😏', cta: 'Esto era para ti, mi amor 😘', hashtags: '#silverfox #amor' }
assert('(10) legenda da IA limpa → hook + fecho + separador + hashtags',
  formatAiCaption(IA_OK) === '¿La madurez enamora más? 😏\n\nEsto era para ti, mi amor 😘\n\n.\n.\n.\n#silverfox #amor')
assert('(10) cta vazio → sem bloco em branco',
  formatAiCaption({ ...IA_OK, cta: '' }) === '¿La madurez enamora más? 😏\n\n.\n.\n.\n#silverfox #amor')
assert('(10) cta que pede comentário → null (fica a de template)',
  formatAiCaption({ ...IA_OK, cta: 'Mi amor 😘 deja tu comentario aquí 👇' }) === null)
assert('(10) hook que pede ação → null',
  formatAiCaption({ ...IA_OK, hook: 'Dímelo, mi vida 😏' }) === null)
assert('(10) null/undefined (descartada no servidor) → null, sem lançar',
  formatAiCaption(null) === null && formatAiCaption(undefined) === null)

rmSync(dir, { recursive: true, force: true })
console.log('\nResult:', pass, 'passed,', fail, 'failed')
if (fail > 0) process.exit(1)
