/**
 * userGuards.test.js — guardas da tela de usuários (Plan 011).
 *
 * Node-puro (sem vitest) — rode: node src/lib/__tests__/userGuards.test.js
 * Testa o módulo REAL src/lib/userGuards.js (puro, sem deps de storage/pb).
 *
 * As guardas existem porque o SERVIDOR não protege estes casos: um admin
 * consegue desativar a si mesmo e ficar com o app inútil (verificado em
 * staging, 2026-08-07).
 */
import { countActiveAdmins, canChangeRole, canDeactivate } from '../userGuards.js'

let pass = 0, fail = 0
function eq(actual, expected, msg) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) { pass++ }
  else { fail++; console.error(`  FAIL: ${msg}\n    esperado ${e}\n    obtido  ${a}`) }
}

const U = (id, role, active) => ({ id, role, active })
const EU = 'me'

// ── countActiveAdmins ─────────────────────────────────────────────────────
eq(countActiveAdmins([]), 0, 'lista vazia → 0')
eq(countActiveAdmins([U('a', 'admin', true), U('b', 'admin', true)]), 2, 'dois admins ativos')
eq(countActiveAdmins([U('a', 'admin', true), U('b', 'admin', false)]), 1, 'admin inativo não conta')
eq(countActiveAdmins([U('a', 'funcionario', true)]), 0, 'funcionário não conta')

// ── canChangeRole ─────────────────────────────────────────────────────────
const doisAdmins = [U(EU, 'admin', true), U('outro', 'admin', true)]
eq(canChangeRole(doisAdmins, 'outro', EU), { ok: true, reason: '' }, 'rebaixa admin havendo outro')
eq(canChangeRole(doisAdmins, EU, EU),
   { ok: false, reason: 'Você não pode alterar o próprio papel' }, 'não altera o próprio papel')

const soEu = [U(EU, 'admin', true), U('func', 'funcionario', true)]
eq(canChangeRole(soEu, 'func', EU), { ok: true, reason: '' }, 'promover funcionário é livre')

const umAdminOutro = [U(EU, 'funcionario', true), U('adm', 'admin', true)]
eq(canChangeRole(umAdminOutro, 'adm', EU),
   { ok: false, reason: 'Este é o último admin ativo' }, 'não rebaixa o último admin ativo')

const adminMaisInativo = [U(EU, 'funcionario', true), U('adm', 'admin', true), U('velho', 'admin', false)]
eq(canChangeRole(adminMaisInativo, 'adm', EU),
   { ok: false, reason: 'Este é o último admin ativo' }, 'admin inativo não salva o último ativo')

eq(canChangeRole(doisAdmins, 'fantasma', EU),
   { ok: false, reason: 'Registro não encontrado' }, 'alvo inexistente')

// Precedência: quando o único admin ativo mexe em si mesmo, a checagem de
// "self" roda ANTES da de "último admin" — deve devolver o motivo de self,
// não o de último admin (as duas condições são verdadeiras ao mesmo tempo).
const souOUnicoAdmin = [U(EU, 'admin', true), U('func', 'funcionario', true)]
eq(canChangeRole(souOUnicoAdmin, EU, EU),
   { ok: false, reason: 'Você não pode alterar o próprio papel' }, 'self vence sobre último admin (canChangeRole)')

// ── canDeactivate ─────────────────────────────────────────────────────────
eq(canDeactivate(doisAdmins, 'outro', EU), { ok: true, reason: '' }, 'desativa admin havendo outro')
eq(canDeactivate(doisAdmins, EU, EU),
   { ok: false, reason: 'Você não pode desativar a própria conta' }, 'não desativa a si mesmo')
eq(canDeactivate(soEu, 'func', EU), { ok: true, reason: '' }, 'desativa funcionário')
eq(canDeactivate(umAdminOutro, 'adm', EU),
   { ok: false, reason: 'Este é o último admin ativo' }, 'não desativa o último admin ativo')
eq(canDeactivate(doisAdmins, 'fantasma', EU),
   { ok: false, reason: 'Registro não encontrado' }, 'alvo inexistente')

// Mesma precedência para canDeactivate: self antes de último admin.
eq(canDeactivate(souOUnicoAdmin, EU, EU),
   { ok: false, reason: 'Você não pode desativar a própria conta' }, 'self vence sobre último admin (canDeactivate)')

console.log(`userGuards.test.js: ${pass} passed, ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
