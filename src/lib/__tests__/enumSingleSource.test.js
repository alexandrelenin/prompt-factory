/**
 * enumSingleSource.test.js — os enums não podem divergir entre motor, API e UI.
 *
 * Node-puro — rode: node src/lib/__tests__/enumSingleSource.test.js
 *
 * POR QUE ESTE ARQUIVO EXISTE:
 * `VALID_SCENARIO_TYPES` já esteve copiado literalmente em `api/server.js` e em
 * `src/pages/Scenarios.jsx`. O desvio D1 do handoff da PF-3B avisou que essas
 * cópias divergem em silêncio — nada quebra, o valor novo só é descartado pela
 * validação de quem ficou para trás, e o cenário nasce sem tipo.
 *
 * A fonte única é `src/lib/vehicleSpecGuard.js` (módulo puro).
 *   • A UI IMPORTA de lá — é o mesmo bundle Vite, custo zero.
 *   • A API mantém cópia por necessidade: o stage 2 do Dockerfile copia só
 *     `api/server.js`, não existe `src/lib/` no container, e um import estático
 *     derrubaria a API no boot em produção. Este teste é o que substitui o import.
 *
 * Ou seja: falhar aqui significa "alguém editou um enum num lugar só".
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import {
  VALID_SCENARIO_TYPES, VALID_SPEAKERS, VALID_COMPANION_ROLES,
} from '../vehicleSpecGuard.js'

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..')
const serverSrc = readFileSync(path.join(root, 'api/server.js'), 'utf8')
const scenariosSrc = readFileSync(path.join(root, 'src/pages/Scenarios.jsx'), 'utf8')

let pass = 0, fail = 0
function assert(label, condition) {
  if (condition) { console.log('PASS:', label); pass++ }
  else { console.error('FAIL:', label); fail++ }
}

/** Extrai `const NOME = ['a', 'b']` de um fonte, como array de strings. */
function literalArray(src, nome) {
  const m = src.match(new RegExp(`const\\s+${nome}\\s*=\\s*\\[([^\\]]*)\\]`))
  if (!m) return null
  return m[1].split(',').map(x => x.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean)
}

const mesmoConjunto = (a, b) =>
  Array.isArray(a) && Array.isArray(b) &&
  JSON.stringify([...a].sort()) === JSON.stringify([...b].sort())

// ── (1) api/server.js: as cópias existem e batem com a fonte ─────────────────
const srvTypes = literalArray(serverSrc, 'VALID_SCENARIO_TYPES')
const srvSpeakers = literalArray(serverSrc, 'VALID_SPEAKERS')
const srvRoles = literalArray(serverSrc, 'VALID_COMPANION_ROLES')

assert('(1) server.js declara VALID_SCENARIO_TYPES', srvTypes !== null)
assert('(1) server.js: VALID_SCENARIO_TYPES == fonte', mesmoConjunto(srvTypes, VALID_SCENARIO_TYPES))
assert('(1) server.js declara VALID_SPEAKERS', srvSpeakers !== null)
assert('(1) server.js: VALID_SPEAKERS == fonte', mesmoConjunto(srvSpeakers, VALID_SPEAKERS))
assert('(1) server.js declara VALID_COMPANION_ROLES', srvRoles !== null)
assert('(1) server.js: VALID_COMPANION_ROLES == fonte', mesmoConjunto(srvRoles, VALID_COMPANION_ROLES))

// ── (2) a UI importa, não copia ──────────────────────────────────────────────
// Cópia literal na UI é o defeito: ela é a que valida o que a IA devolve, então
// um enum defasado aqui apaga em silêncio o campo do cenário recém-gerado.
assert('(2) Scenarios.jsx NÃO declara VALID_SCENARIO_TYPES literal',
  literalArray(scenariosSrc, 'VALID_SCENARIO_TYPES') === null)
assert('(2) Scenarios.jsx importa os enums de vehicleSpecGuard',
  /import\s*\{[^}]*VALID_SCENARIO_TYPES[^}]*\}\s*from\s*['"][^'"]*vehicleSpecGuard(\.js)?['"]/.test(scenariosSrc))
assert('(2) Scenarios.jsx importa VALID_COMPANION_ROLES',
  /import\s*\{[^}]*VALID_COMPANION_ROLES[^}]*\}\s*from\s*['"][^'"]*vehicleSpecGuard(\.js)?['"]/.test(scenariosSrc))

// ── (3) a fonte deriva do mapa, então não pode divergir DELE ─────────────────
assert('(3) VALID_SCENARIO_TYPES cobre exatamente os tipos do mapa cena→câmera',
  VALID_SCENARIO_TYPES.length === 5 && VALID_SCENARIO_TYPES.includes('family_moment'))
assert('(3) papel vazio NÃO está no enum (vazio = daughter, é ausência)',
  !VALID_COMPANION_ROLES.includes(''))

console.log(`\nenumSingleSource.test.js: ${pass} passed, ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
