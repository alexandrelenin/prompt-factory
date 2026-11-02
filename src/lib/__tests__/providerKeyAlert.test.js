/**
 * providerKeyAlert.test.js — texto da faixa de "chave do provider recusada" (A07).
 *
 * Node-puro — rode: node src/lib/__tests__/providerKeyAlert.test.js
 */
import assert from 'node:assert/strict'
import { providerKeyAlert } from '../providerKeyAlert.js'

let pass = 0, fail = 0
function test(label, fn) {
  try { fn(); console.log('PASS:', label); pass++ }
  catch (e) { console.error('FAIL:', label, '\n  ', e.message); fail++ }
}

test('chave recusada: devolve aviso com o nome do provider', () => {
  const msg = providerKeyAlert({ key: { status: 'auth_failed', name: 'OpenCode Zen (Alex)', error: 'HTTP 401' } })
  assert.ok(msg)
  assert.match(msg, /OpenCode Zen \(Alex\)/)
  assert.match(msg, /geração/)
})

test('chave boa: sem aviso', () => {
  assert.equal(providerKeyAlert({ key: { status: 'ok' } }), null)
})

test('erro transitório (5xx/rede): sem aviso', () => {
  assert.equal(providerKeyAlert({ key: { status: 'error', error: 'HTTP 503' } }), null)
})

test('health antigo sem `key` ou resposta vazia: sem aviso', () => {
  assert.equal(providerKeyAlert({ status: 'ok' }), null)
  assert.equal(providerKeyAlert(null), null)
})

console.log(`\n${pass} passaram, ${fail} falharam`)
if (fail) process.exit(1)
