/**
 * formality.test.js — banda de formalidade de slot (Plan 003).
 *
 * Node-puro (sem vitest) — rode: node src/lib/__tests__/formality.test.js
 * Testa o módulo REAL src/lib/formality.js (puro, sem deps de storage/pb).
 *
 * Cobre a mudança do Plan 003: a formalidade do slot pode ser uma BANDA
 * ("formal,black-tie" ou ["formal","black-tie"]) → o pool aceita QUALQUER
 * nível da banda (rodízio no sorteio). String única = comportamento clássico.
 */
import { parseFormalityBand, filterByFormality, getAdjacentFormality, FORMALITY_ORDER } from '../formality.js'

let pass = 0, fail = 0
function eq(actual, expected, msg) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) { pass++; }
  else { fail++; console.error(`  FAIL: ${msg}\n    esperado ${e}\n    obtido  ${a}`) }
}
const O = (id, dc) => ({ id, dress_code: dc, status: 'active' })
const codes = arr => arr.map(o => o.dress_code).sort()

// ── parseFormalityBand ────────────────────────────────────────────────────
eq(parseFormalityBand('formal'), ['formal'], 'string única')
eq(parseFormalityBand('formal,black-tie'), ['formal', 'black-tie'], 'csv 2 níveis')
eq(parseFormalityBand('formal, black-tie'), ['formal', 'black-tie'], 'csv com espaço')
eq(parseFormalityBand(['Formal', 'BLACK-TIE']), ['formal', 'black-tie'], 'array normaliza case')
eq(parseFormalityBand(null), [], 'null → vazio')
eq(parseFormalityBand(''), [], 'string vazia → vazio')

// ── filterByFormality ─────────────────────────────────────────────────────
const pool = [O('a', 'casual'), O('b', 'smart-casual'), O('c', 'formal'), O('d', 'black-tie'), O('e', 'formal')]

// backward-compat: string única = exato
eq(codes(filterByFormality(pool, 'formal')), ['formal', 'formal'], 'single formal → só formal')
eq(codes(filterByFormality(pool, 'casual')), ['casual'], 'single casual → só casual')

// banda: aceita os dois níveis (o coração do Plan 003)
eq(codes(filterByFormality(pool, 'formal,black-tie')), ['black-tie', 'formal', 'formal'], 'banda csv → formal+black-tie')
eq(codes(filterByFormality(pool, ['formal', 'black-tie'])), ['black-tie', 'formal', 'formal'], 'banda array → formal+black-tie')

// sem alvo → pool inalterado
eq(filterByFormality(pool, null).length, 5, 'formality null → pool inteiro')
eq(filterByFormality(pool, '').length, 5, 'formality vazia → pool inteiro')

// sem exato → vizinhos ordinais (união dos alvos, menos os próprios alvos)
const pool2 = [O('a', 'casual'), O('b', 'smart-casual')]
eq(codes(filterByFormality(pool2, 'formal,black-tie')), ['smart-casual'], 'banda sem exato → vizinho (smart-casual)')
eq(filterByFormality(pool2, 'black-tie').length, 2, 'black-tie sem exato nem vizinho → inalterado')

// graceful: nenhum outfit tem dress_code → pula restrição (D-16-08)
const pool3 = [{ id: 'x', dress_code: '' }, { id: 'y' }]
eq(filterByFormality(pool3, 'formal').length, 2, 'sem dress_code → inalterado')

// ── getAdjacentFormality (movido — smoke) ─────────────────────────────────
eq(getAdjacentFormality('formal'), ['smart-casual', 'black-tie'], 'adj formal')
eq(getAdjacentFormality('black-tie'), ['formal'], 'adj black-tie')
eq(FORMALITY_ORDER, ['casual', 'smart-casual', 'formal', 'black-tie'], 'FORMALITY_ORDER')

console.log(`formality.test.js: ${pass} passed, ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
