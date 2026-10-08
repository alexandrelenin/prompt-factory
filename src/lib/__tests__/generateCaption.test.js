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

const { generateCaption, captionTemplates, formatAiCaption } = await import(bundle)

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

// (6b) PF-1: fala que JÁ é pergunta AGORA recebe o CTA — porque o CTA da doutrina
// é pedido direto, sem '?'. 75,7% das falas da prod (2219/2930) caem neste caso e
// até a PF-1 saíam SEM nenhum pedido de comentário. A guarda do plano 010 (não ter
// duas perguntas seguidas) continua valendo, agora condicionada ao CTA.
const jaPergunta = { id: 'q1', speech_code: 'F900', emotion_category: 'romance',
  speech_text: '¿Qué prefieres… una declaración o una acción? Quiero saber tu opinión.' }
const SEP = '\n\n.\n.\n.\n'
const capQ = generateCaption(jaPergunta)
const corpoQ = capQ.split(SEP)[0].split('\n\n')
assert('(6b) fala com pergunta → o CTA de comentário ENTRA', corpoQ.length === 2)
assert('(6b) fala com pergunta → o CTA que entrou pede comentário',
  /coment|escríbeme/i.test(corpoQ[1]))
assert('(6b) nunca dois blocos com pergunta na mesma legenda',
  corpoQ.filter(b => b.includes('?')).length <= 1)
assert('(6b) fala com pergunta → a fala continua presente', capQ.includes(jaPergunta.speech_text))
assert('(6b) fala com pergunta → hashtags preservadas', /#\w+/.test(capQ))

// (6c) fala SEM pergunta (padrão do pool de fé) também mantém o CTA.
const capFe = generateCaption(withText)
const corpoFe = capFe.split(SEP)[0].split('\n\n')
assert('(6c) fala sem pergunta → mantém o CTA do template', corpoFe.length === 2)
assert('(6c) fala sem pergunta → CTA pede comentário', /coment|escríbeme/i.test(corpoFe[1]))

// (6d) a guarda do plano 010 não morreu: injetando um grupo temporário com CTA
// interrogativo, a fala-pergunta volta a suprimir o CTA (é o que impede a legenda
// com duas perguntas seguidas se alguém reintroduzir um CTA em pergunta).
captionTemplates['__guarda010__'] = [
  { hook: 'Hook de teste. ✨', cta: '¿Y tú qué opinas? 👇' },
]
const capGuardaQ = generateCaption({ ...jaPergunta, id: 'g1', speech_code: 'G1', emotion_category: '__guarda010__' })
const capGuardaA = generateCaption({ id: 'g2', speech_code: 'G2', emotion_category: '__guarda010__',
  speech_text: 'Hoy quiero decirte algo simple.' })
delete captionTemplates['__guarda010__']  // devolve o catálogo ao estado real antes do bloco (9)
assert('(6d) guarda 010 viva: CTA interrogativo + fala interrogativa → 1 bloco só',
  capGuardaQ.split(SEP)[0].split('\n\n').length === 1)
assert('(6d) guarda 010 não é cega: CTA interrogativo + fala afirmativa → CTA entra',
  capGuardaA.split(SEP)[0].split('\n\n').length === 2)

// (7) categoria desconhecida não quebra
assert('(7) emotion_category desconhecida → cai no default sem lançar',
  generateCaption({ id: 'z', emotion_category: 'inexistente' }).trim().length > 0)

// (8) speech vazio (imageEngine chama com `speech || {}`)
assert('(8) objeto vazio não lança e devolve legenda', generateCaption({}).trim().length > 0)

// ─────────────────────────────────────────────────────────────────────────
// (9) DOUTRINA DE CTA (PF-1) — regras medidas em +62k comentários do Weuker:
// 1 ação por CTA (comentar), baixo esforço, termo de carinho + 👇 + emoji quente.
// Estas asserções rodam sobre TODOS os CTAs do catálogo, não sobre amostras.
// ─────────────────────────────────────────────────────────────────────────
const TERMOS = ['mi amor', 'mi vida', 'mi reina', 'preciosa', 'mi cielo', 'hermosa', 'mi bella']
const QUENTES = ['😘', '❤️', '💋', '😏', '✨', '🥰']
// Multi-ação e resposta longa: as duas coisas que a doutrina proíbe.
const PROIBIDO = /guarda|guardar|comparte|compartir|etiqueta|sigue|síguem|dale like|tu historia|tu experiencia|cuéntame|cuentame/i
// Pedido explícito de comentário (o CTA não pode ser só "emoção da frase").
const PEDE_COMENTARIO = /coment|escríbeme/i

const GRUPOS = Object.keys(captionTemplates)
assert('(9) catálogo tem os 9 grupos esperados',
  GRUPOS.length === 9 &&
  ['conexão emocional', 'curiosidade', 'romance', 'sedução leve', 'vulnerabilidade',
   'nostalgia', 'pergunta direta', 'fé', 'pega'].every(g => GRUPOS.includes(g)))

const TODOS = GRUPOS.flatMap(g => captionTemplates[g].map(t => ({ g, ...t })))

for (const t of TODOS) {
  const id = `${t.g}: "${t.cta}"`
  assert(`(9) 1 ação — sem guardar/compartilhar/etiquetar/seguir — ${id}`, !PROIBIDO.test(t.cta))
  assert(`(9) pede comentário explicitamente — ${id}`, PEDE_COMENTARIO.test(t.cta))
  assert(`(9) tem a seta 👇 — ${id}`, t.cta.includes('👇'))
  assert(`(9) tem 1+ emoji quente — ${id}`, QUENTES.some(e => t.cta.includes(e)))
  assert(`(9) tem termo de carinho — ${id}`, TERMOS.some(x => t.cta.toLowerCase().includes(x)))
  assert(`(9) CTA não é pergunta (senão duplica a pergunta da fala) — ${id}`, !t.cta.includes('?'))
  assert(`(9) CTA cabe em 1 linha — ${id}`, !t.cta.includes('\n'))
  assert(`(9) hook não virou CTA — ${id}`, !PEDE_COMENTARIO.test(t.hook))
}

assert('(9) nenhum CTA repetido no catálogo inteiro',
  new Set(TODOS.map(t => t.cta)).size === TODOS.length)

// Variedade dentro do grupo: dois CTAs do mesmo grupo nunca usam o mesmo termo de
// carinho — é a regra "VARÍA el término de cariño" aplicada ao piso sem IA.
for (const g of GRUPOS) {
  const termos = captionTemplates[g].map(t => TERMOS.find(x => t.cta.toLowerCase().includes(x)))
  assert(`(9) termos de carinho distintos dentro de "${g}"`,
    new Set(termos).size === termos.length && !termos.includes(undefined))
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
