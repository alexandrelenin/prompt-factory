/**
 * semPedido.test.js — detector de pedido de ação (decisão do Alex, 08/10/2026).
 *
 * Node-puro — rode: node src/lib/__tests__/semPedido.test.js
 *
 * Três coisas sob teste:
 *  (1) POSITIVOS: todo pedido de ação da lista da decisão casa (comentar,
 *      escrever, deixar emoji, dime/dímelo, cuéntame, responder, compartilhar,
 *      guardar, seguir, etiquetar, like, reagir).
 *  (2) NEGATIVOS: pergunta pura e narração NÃO casam — senão o filtro da API
 *      descarta fala boa e o gerador entrega menos do que foi pedido.
 *  (3) SINCRONIA: `api/server.js` tem cópia do bloco (o container não tem
 *      src/lib — mesmo motivo de enumSingleSource.test.js). A cópia tem de
 *      gerar a MESMA regex que a fonte.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { PEDIDO_ACAO_RE, pedeAcao } from '../semPedido.js'

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..')

let pass = 0, fail = 0
function assert(label, condition) {
  if (condition) { console.log('PASS:', label); pass++ }
  else { console.error('FAIL:', label); fail++ }
}

// ── (1) positivos ────────────────────────────────────────────────────────────
const POSITIVOS = [
  'Comenta SÍ si me entiendes',
  'COMENTA una palabra',
  'Coméntame lo primero que pienses',
  'Te leo en los comentarios',
  'Deja tu comentario aquí',
  'Quiero leer tu comentario, mi amor',
  'Escribe AMÉN si crees',
  'Escríbeme algo bonito',
  'Escríbelo aquí abajo',
  'Te espero escribiendo "yo creo"',
  'Déjame un 🖤 si estás de acuerdo',
  'Déjame saber qué piensas',
  'Déjame tu opinión',
  'Deja un ❤️ si te pasó',
  'Deja una palabra',
  '¿Eres del team A o del team B? Dímelo',
  'Dime la verdad…',
  'Dime una cosa',
  'Dilo sin miedo',
  'Cuéntame qué harías',
  'Cuéntanos tu respuesta',
  'Responde con una palabra',
  'Respóndeme sincera',
  'Comparte esto con tu amiga',
  'Compártelo si te tocó',
  'Guarda este video para después',
  'Guarda esto',
  'Sígueme para más',
  'Sigue la página',
  'Etiqueta a tu amiga',
  'Etiquétala aquí',
  'Dale like si estás de acuerdo',
  'Dale un ❤️',
  'Dale ❤️ si lo sientes',
  'Reacciona con un ❤️',
  'Mi amor 😘👇',
  // NFD (acento decomposto) também tem de casar — o banco já trouxe texto assim.
  'Déjame un comentario'.normalize('NFD'),
]
for (const t of POSITIVOS) assert(`(1) casa: "${t}"`, pedeAcao(t))

// ── (2) negativos ────────────────────────────────────────────────────────────
const NEGATIVOS = [
  'yo guardo tus palabras',
  'lo hemos compartido todo',
  'me escribiste una carta',
  'si te describe, sonríe',                // "describe" contém "escribe"
  'el amor corresponde',                   // "corresponde" contém "responde"
  '¿Te ha pasado?',
  'lo que dijiste me marcó',
  '¿Café o vino?',
  '¿Me darías una oportunidad?',
  '¿Desde qué ciudad me ves?',
  'quiero compartir mi vida contigo',
  'un hombre que comparte su tiempo',      // indicativo depois de "que"
  'ella guarda este secreto',              // indicativo depois de sujeito
  'nadie responde como tú',
  'la etiqueta no importa',                // substantivo depois de artigo
  'la vida sigue',
  'sigue adelante, mujer',
  'déjame decirte algo',
  'cuenta conmigo siempre',
  'otra dimensión del amor',               // "dime" colado em letra
  'Dios redime',
  'el corazón no miente',
  '',
]
for (const t of NEGATIVOS) assert(`(2) NÃO casa: "${t}"`, !pedeAcao(t))
assert('(2) não-string → false', !pedeAcao(null) && !pedeAcao(undefined) && !pedeAcao(42))

// Falso positivo ACEITO (ver docblock de semPedido.js): "comentario" casa sempre,
// mesmo substantivo narrativo. Se um dia isto virar NÃO, mude o docblock junto.
assert('(2) escolha documentada: "el comentario de mi madre" CASA (FP aceito)',
  pedeAcao('el comentario de mi madre'))

// A regex é sem flag g: test() com lastIndex não pode alternar resultado.
assert('(2) regex sem estado (sem flag g)', !PEDIDO_ACAO_RE.flags.includes('g'))
assert('(2) duas chamadas seguidas dão o mesmo resultado',
  pedeAcao('Comenta') === true && pedeAcao('Comenta') === true)

// ── (3) a cópia em api/server.js gera a MESMA regex ─────────────────────────
const serverSrc = readFileSync(path.join(root, 'api/server.js'), 'utf8')
const bloco = serverSrc.match(/\/\/ >>> PEDIDO_ACAO_RE.*?\n([\s\S]*?)\/\/ <<< PEDIDO_ACAO_RE/)
assert('(3) server.js tem o bloco entre os marcadores >>> / <<< PEDIDO_ACAO_RE', bloco !== null)
if (bloco) {
  // Avalia o bloco isolado: só declara constantes e a função, sem efeito colateral.
  const copia = new Function(`${bloco[1]}\nreturn { PEDIDO_ACAO_RE, pedeAcao }`)()
  assert('(3) server.js: PEDIDO_ACAO_RE.source == fonte', copia.PEDIDO_ACAO_RE.source === PEDIDO_ACAO_RE.source)
  assert('(3) server.js: PEDIDO_ACAO_RE.flags == fonte', copia.PEDIDO_ACAO_RE.flags === PEDIDO_ACAO_RE.flags)
  assert('(3) server.js: pedeAcao da cópia concorda nos positivos e negativos',
    POSITIVOS.every(t => copia.pedeAcao(t)) && NEGATIVOS.every(t => !copia.pedeAcao(t)))
}
assert('(3) server.js NÃO importa de src/lib (o container não tem)',
  !/from\s+['"][^'"]*src\/lib\/semPedido/.test(serverSrc))

console.log(`\nsemPedido.test.js: ${pass} passed, ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
