/**
 * pbFieldErrors.test.js — tradução dos 400 de validação (Plan 011).
 *
 * Node-puro (sem vitest) — rode: node src/lib/__tests__/pbFieldErrors.test.js
 *
 * Os códigos aqui NÃO são chute: foram observados contra o PocketBase de
 * staging em 2026-08-07 (ver docs/plans/archive/011-gestao-usuarios.md).
 */
import { mapPbFieldErrors } from '../pbError.js'

let pass = 0, fail = 0
function eq(actual, expected, msg) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) { pass++ }
  else { fail++; console.error(`  FAIL: ${msg}\n    esperado ${e}\n    obtido  ${a}`) }
}
const err = data => ({ status: 400, response: { data } })

eq(mapPbFieldErrors(err({ email: { code: 'validation_not_unique' } })),
   { email: 'Já existe um usuário com este email' }, 'email duplicado')

eq(mapPbFieldErrors(err({ password: { code: 'validation_min_text_constraint' } })),
   { password: 'A senha precisa de pelo menos 8 caracteres' }, 'senha curta')

eq(mapPbFieldErrors(err({ passwordConfirm: { code: 'validation_values_mismatch' } })),
   { passwordConfirm: 'As senhas não conferem' }, 'confirmação não bate')

eq(mapPbFieldErrors(err({ oldPassword: { code: 'validation_invalid_old_password' } })),
   { oldPassword: 'Senha atual incorreta' }, 'senha atual errada')

eq(mapPbFieldErrors(err({ email: { code: 'validation_required' } })),
   { email: 'Campo obrigatório' }, 'campo em branco')

eq(mapPbFieldErrors(err({ nome: { code: 'codigo_desconhecido' } })),
   { nome: 'Valor inválido' }, 'código desconhecido cai no genérico')

eq(mapPbFieldErrors(err({
     password: { code: 'validation_required' },
     passwordConfirm: { code: 'validation_required' },
   })),
   { password: 'Campo obrigatório', passwordConfirm: 'Campo obrigatório' }, 'dois campos de uma vez')

// Não-validação → {} para o chamador usar mapPbError
eq(mapPbFieldErrors({ status: 403, response: { data: {} } }), {}, '403 → vazio')
eq(mapPbFieldErrors({ status: 404 }), {}, '404 sem data → vazio')
eq(mapPbFieldErrors(null), {}, 'null → vazio')
eq(mapPbFieldErrors({ status: 400 }), {}, '400 sem data → vazio')
eq(mapPbFieldErrors({ status: 400, response: { data: {} } }), {}, '400 com data vazio → vazio')

console.log(`pbFieldErrors.test.js: ${pass} passed, ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
