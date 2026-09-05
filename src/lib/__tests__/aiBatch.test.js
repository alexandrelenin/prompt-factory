/**
 * aiBatch.test.js — fatiamento dos pedidos à API de IA (correção de 05/09/2026).
 *
 * Node-puro (sem vitest) — rode: node src/lib/__tests__/aiBatch.test.js
 *
 * ── O bug que estes testes prendem ────────────────────────────────────────
 * O /bulk mandava `quantity: totalNeeded` numa chamada só. Uma semana das 8
 * páginas (8 × 5/dia × 7 dias) = 280, e `/api/generate-speeches` recusa
 * `quantity > 100` com 400. Pior: esse 400 sai ANTES do try/catch que loga, então
 * a tela dizia "AI API error" e o log do servidor ficava VAZIO — não havia onde
 * investigar. Levou uma sessão inteira até alguém fazer a conta.
 *
 * Regra: nenhuma fatia pode passar do teto do servidor, e a soma tem de bater
 * exatamente com o pedido (nem gerar a mais, nem a menos).
 */
import { planejarFatias, TETO_SERVIDOR, FATIA_PADRAO } from '../aiBatch.js'

let pass = 0, fail = 0
function eq(actual, expected, msg) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) { pass++ }
  else { fail++; console.error(`  FAIL: ${msg}\n    esperado ${e}\n    obtido  ${a}`) }
}
const soma = arr => arr.reduce((t, n) => t + n, 0)

// ── contrato com o servidor ──────────────────────────────────────────────
eq(TETO_SERVIDOR, 100, 'teto do servidor é 100 (api/server.js: quantity > 100 → 400)')
eq(FATIA_PADRAO <= TETO_SERVIDOR, true, 'a fatia padrão respeita o teto')
eq(FATIA_PADRAO * 14 < 100_000, true, 'a fatia cabe no corte de ~100s do Cloudflare (3 lotes ≈ 45s)')

// ── o caso real que quebrou ──────────────────────────────────────────────
const semana = planejarFatias(280)
eq(soma(semana), 280, '280 (a semana das 8 páginas): a soma bate')
eq(Math.max(...semana) <= TETO_SERVIDOR, true, '280: nenhuma fatia passa do teto')
eq(semana, [45, 45, 45, 45, 45, 45, 10], '280: 6 fatias cheias + resto')

// ── casos que JÁ funcionavam, não podem regredir ─────────────────────────
eq(planejarFatias(40), [40], '40 (um dia) continua sendo uma chamada só')
eq(planejarFatias(45), [45], 'exatamente uma fatia')
eq(planejarFatias(1), [1], 'mínimo')

// ── bordas ───────────────────────────────────────────────────────────────
eq(planejarFatias(46), [45, 1], 'resto de 1')
eq(planejarFatias(90), [45, 45], 'dois cheios, sem resto')
eq(planejarFatias(0), [], 'zero → nenhuma chamada')
eq(planejarFatias(-5), [], 'negativo → nenhuma chamada')
eq(planejarFatias(null), [], 'null → nenhuma chamada')
eq(planejarFatias(undefined), [], 'undefined → nenhuma chamada')
eq(planejarFatias(NaN), [], 'NaN → nenhuma chamada')

// a soma sempre bate, para qualquer total — é o invariante que importa
let somaOk = true
for (let t = 1; t <= 400; t++) {
  const f = planejarFatias(t)
  if (soma(f) !== t || Math.max(...f) > TETO_SERVIDOR) { somaOk = false; break }
}
eq(somaOk, true, 'de 1 a 400: soma exata e nenhuma fatia acima do teto')

// fatia customizada nunca pode furar o teto do servidor
eq(Math.max(...planejarFatias(500, 999)) <= TETO_SERVIDOR, true,
   'fatia maior que o teto é limitada ao teto (não adianta pedir 999)')
eq(planejarFatias(10, 0).length > 0, true, 'fatia 0 não trava em laço infinito')

console.log(`aiBatch.test.js: ${pass} passed, ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
