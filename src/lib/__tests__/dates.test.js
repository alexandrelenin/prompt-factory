/**
 * dates.test.js — helpers de data de UI (correção de 05/09/2026).
 *
 * Node-puro (sem vitest) — rode: node src/lib/__tests__/dates.test.js
 *
 * ── O bug que estes testes prendem ────────────────────────────────────────
 * O /bulk tinha helpers locais que chamavam `toISOString()` direto:
 *
 *     function formatDate(d) { return d.toISOString().split('T')[0] }
 *     ...
 *     <span>→ {formatDate(addDays(new Date(singleDate), 6))}</span>   // RENDER
 *
 * `<input type="date">` devolve string VAZIA enquanto é editado e quando o
 * usuário limpa o campo. `new Date('')` é Invalid Date, e `toISOString()` nele
 * lança `RangeError: Invalid time value` — em tempo de RENDER, o que derruba a
 * tela inteira no ErrorBoundary ("Algo deu errado nesta tela"), não só o campo.
 *
 * A regra destes helpers é: entrada inválida devolve ''/null/[], NUNCA lança.
 */
import { pbDateOnly, isValidDate, toDate, formatDateOnly, addDays, datesInRange, dateRangeBounds } from '../dates.js'

let pass = 0, fail = 0
function eq(actual, expected, msg) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) { pass++ }
  else { fail++; console.error(`  FAIL: ${msg}\n    esperado ${e}\n    obtido  ${a}`) }
}
function naoLanca(fn, msg) {
  try { fn(); pass++ }
  catch (err) { fail++; console.error(`  FAIL: ${msg}\n    lançou ${err.name}: ${err.message}`) }
}

// ── pbDateOnly (comportamento existente, não pode regredir) ───────────────
eq(pbDateOnly('2026-05-27 00:00:00.000Z'), '2026-05-27', 'pbDateOnly: datetime do PB')
eq(pbDateOnly('2026-05-27'), '2026-05-27', 'pbDateOnly: já date-only')
eq(pbDateOnly(null), '', 'pbDateOnly: null → vazio')

// ── isValidDate / toDate ─────────────────────────────────────────────────
eq(isValidDate(new Date('2026-09-07')), true, 'isValidDate: data boa')
eq(isValidDate(new Date('')), false, 'isValidDate: Invalid Date')
eq(isValidDate('2026-09-07'), false, 'isValidDate: string não é Date')
eq(toDate(''), null, 'toDate: string vazia → null')
eq(toDate(null), null, 'toDate: null → null')
eq(toDate('banana'), null, 'toDate: lixo → null')
eq(formatDateOnly(toDate('2026-09-07')), '2026-09-07', 'toDate: string ISO vira Date')

// ── formatDateOnly — o ponto exato do crash ──────────────────────────────
eq(formatDateOnly('2026-09-07'), '2026-09-07', 'formatDateOnly: caso normal')
eq(formatDateOnly(new Date('2026-09-07T00:00:00Z')), '2026-09-07', 'formatDateOnly: Date')
naoLanca(() => formatDateOnly(''), 'formatDateOnly("") NÃO pode lançar — era o RangeError')
eq(formatDateOnly(''), '', 'formatDateOnly: vazio → ""')
eq(formatDateOnly(undefined), '', 'formatDateOnly: undefined → ""')
eq(formatDateOnly('banana'), '', 'formatDateOnly: lixo → ""')
eq(formatDateOnly('2026-13-45'), '', 'formatDateOnly: mês/dia impossíveis → ""')
// ⚠️ `new Date('2026-')` NÃO é inválido em JS — vira 2026-01-01. Ou seja, prefixo
// parcial que o parser aceita passa como data boa, e isto está documentado aqui de
// propósito: não é o caso do /bulk (um <input type="date"> só emite 'YYYY-MM-DD'
// completo ou ''), mas quem reusar estes helpers com texto livre precisa saber.
eq(formatDateOnly('2026-'), '2026-01-01', 'formatDateOnly: "2026-" o JS aceita como 01/01')

// ── addDays ──────────────────────────────────────────────────────────────
eq(formatDateOnly(addDays('2026-09-07', 6)), '2026-09-13', 'addDays: +6 dias')
eq(formatDateOnly(addDays('2026-09-28', 6)), '2026-10-04', 'addDays: vira o mês')
eq(formatDateOnly(addDays('2026-12-29', 6)), '2027-01-04', 'addDays: vira o ano')
naoLanca(() => addDays('', 6), 'addDays("") NÃO pode lançar')
eq(addDays('', 6), null, 'addDays: vazio → null')

// a composição exata que quebrava a tela do /bulk
naoLanca(() => formatDateOnly(addDays('', 6)), 'formatDateOnly(addDays("",6)) — a linha 807 do /bulk')
eq(formatDateOnly(addDays('', 6)), '', 'a composição do /bulk devolve "" em vez de estourar')

// ── datesInRange ─────────────────────────────────────────────────────────
eq(datesInRange('2026-09-07', '2026-09-09'),
   ['2026-09-07', '2026-09-08', '2026-09-09'], 'datesInRange: 3 dias')
eq(datesInRange('2026-09-07', '2026-09-07'), ['2026-09-07'], 'datesInRange: 1 dia')
eq(datesInRange('2026-09-09', '2026-09-07'), [], 'datesInRange: fim antes do início → []')
eq(datesInRange('2026-09-07', addDays('2026-09-07', 6)).length, 7, 'datesInRange: a semana do /bulk = 7')
naoLanca(() => datesInRange('', '2026-09-09'), 'datesInRange com início vazio NÃO pode lançar')
eq(datesInRange('', '2026-09-09'), [], 'datesInRange: início vazio → []')
eq(datesInRange('2026-09-07', null), [], 'datesInRange: fim nulo → []')

// ── dateRangeBounds (filtro de intervalo da fila) ─────────────────────────
// Uma ponta só tem de continuar valendo UM dia: é o contrato do link
// Calendário → Fila (`?date=`), que existia antes do intervalo.
eq(dateRangeBounds('2026-09-05', ''), { lo: '2026-09-05', hi: '2026-09-05' }, 'bounds: só início → um dia')
eq(dateRangeBounds('', '2026-09-05'), { lo: '2026-09-05', hi: '2026-09-05' }, 'bounds: só fim → um dia')
eq(dateRangeBounds('2026-09-01', '2026-09-05'), { lo: '2026-09-01', hi: '2026-09-05' }, 'bounds: intervalo normal')
eq(dateRangeBounds('2026-09-05', '2026-09-01'), { lo: '2026-09-01', hi: '2026-09-05' }, 'bounds: invertido é trocado, não vazio')
eq(dateRangeBounds('', ''), null, 'bounds: nada preenchido → null (sem cláusula)')
eq(dateRangeBounds(null, undefined), null, 'bounds: null/undefined → null')
eq(dateRangeBounds('2026-09-05 00:00:00.000Z', ''), { lo: '2026-09-05', hi: '2026-09-05' }, 'bounds: datetime do PB é normalizado')
naoLanca(() => dateRangeBounds('', ''), 'dateRangeBounds("","") NÃO pode lançar')

console.log(`dates.test.js: ${pass} passed, ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
