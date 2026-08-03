/**
 * Tests for generateCaption (plan 010).
 *
 * Duas mudanças sob teste:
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

const here = path.dirname(new URL(import.meta.url).pathname)
const root = path.resolve(here, '../../..')
const dir = mkdtempSync(path.join(tmpdir(), 'pe-'))
const bundle = path.join(dir, 'promptEngine.bundle.mjs')

execFileSync(path.join(root, 'node_modules/.bin/esbuild'), [
  path.join(root, 'src/lib/promptEngine.js'),
  '--bundle', '--format=esm', '--platform=node', `--outfile=${bundle}`,
  `--define:import.meta.env={"VITE_PB_URL":"http://localhost:8090"}`,
])

const { generateCaption } = await import(bundle)

let pass = 0, fail = 0
function assert(label, condition) {
  if (condition) { console.log('PASS:', label); pass++ }
  else { console.error('FAIL:', label); fail++ }
}

const FALA = "Le pido a Dios que el perdón sincero abre las puertas a la felicidad. Comenta 'YO CREO' si confías."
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

// (4) estrutura preservada nos dois caminhos: gancho + CTA + separador + hashtags
for (const [label, cap] of [['com fala', capA], ['sem fala', capB]]) {
  assert(`(4) ${label}: tem hashtags`, /#\w+/.test(cap))
  assert(`(4) ${label}: tem o separador ".\\n.\\n."`, cap.includes('\n.\n.\n.\n'))
  assert(`(4) ${label}: tem um CTA entre gancho e separador`,
    cap.split('\n\n').length >= 3)
}

// (5) a flag desliga o comportamento novo sem mexer no resto
const capOff = generateCaption(withText, { fromSpeechText: false })
assert('(5) fromSpeechText:false → volta ao hook de template', !capOff.includes(FALA))
assert('(5) fromSpeechText:false → segue não-vazio e com hashtags', /#\w+/.test(capOff))

// (6) speeches diferentes não colapsam todos na mesma legenda
const variants = new Set(
  Array.from({ length: 8 }, (_, i) =>
    generateCaption({ id: `x${i}`, speech_code: `C${i}`, emotion_category: 'romance' })))
assert('(6) speeches distintos → mais de uma legenda (sem colapso)', variants.size > 1)

// (6b) fala que JÁ é pergunta não ganha um segundo CTA em pergunta.
// 96% do catálogo antigo (2174/2260 em prod) cai neste caso.
const jaPergunta = { id: 'q1', speech_code: 'F900', emotion_category: 'romance',
  speech_text: '¿Qué prefieres… una declaración o una acción? Quiero saber tu opinión.' }
const SEP = '\n\n.\n.\n.\n'
const capQ = generateCaption(jaPergunta)
// corpo = tudo antes do separador; com CTA duplicado teria 2 blocos separados por '\n\n'
assert('(6b) fala com pergunta → sem CTA de pergunta duplicado',
  capQ.split(SEP)[0].split('\n\n').length === 1)
assert('(6b) fala com pergunta → a fala continua presente', capQ.includes(jaPergunta.speech_text))
assert('(6b) fala com pergunta → hashtags preservadas', /#\w+/.test(capQ))

// (6c) fala SEM pergunta (padrão do pool de fé) mantém o CTA em pergunta.
const capFe = generateCaption(withText)
assert('(6c) fala sem pergunta → mantém o CTA do template',
  capFe.replace(FALA, '').includes('?'))

// (7) categoria desconhecida não quebra
assert('(7) emotion_category desconhecida → cai no default sem lançar',
  generateCaption({ id: 'z', emotion_category: 'inexistente' }).trim().length > 0)

// (8) speech vazio (imageEngine chama com `speech || {}`)
assert('(8) objeto vazio não lança e devolve legenda', generateCaption({}).trim().length > 0)

rmSync(dir, { recursive: true, force: true })
console.log('\nResult:', pass, 'passed,', fail, 'failed')
if (fail > 0) process.exit(1)
