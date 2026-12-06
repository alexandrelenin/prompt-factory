// Testes do vigia da chave do provider (A07). Rode: node api/__tests__/providerWatch.test.js
import assert from 'node:assert/strict'
import { createProviderWatch, buildTelegramText } from '../lib/providerWatch.js'

let pass = 0, fail = 0
async function test(label, fn) {
  try { await fn(); console.log('PASS:', label); pass++ }
  catch (e) { console.error('FAIL:', label, '\n  ', e.stack?.split('\n').slice(0, 3).join('\n   ')); fail++ }
}

const H = 60 * 60 * 1000
const PROVIDER = { baseURL: 'https://llm.example/v1', apiKey: 'sk-x', model: 'm1', name: 'Prov A' }

// Monta um vigia com fetch, relógio e canal de aviso falsos.
function setup({ statuses, provider = PROVIDER, providerError = null } = {}) {
  const seq = [...statuses]
  const fetchCalls = []
  const sent = []
  let t = Date.UTC(2026, 10, 2, 12)
  const watch = createProviderWatch({
    getProvider: async () => { if (providerError) throw new Error(providerError); return provider },
    fetchFn: async (url, opts) => {
      fetchCalls.push({ url, opts })
      const s = seq.length > 1 ? seq.shift() : seq[0]
      if (s === 'network') throw new Error('ECONNRESET')
      return { ok: s >= 200 && s < 300, status: s }
    },
    notify: async text => { sent.push(text) },
    now: () => t,
    log: {},
  })
  return { watch, fetchCalls, sent, advance: ms => { t += ms } }
}

await test('chave boa: ok=true e nenhum aviso', async () => {
  const { watch, sent } = setup({ statuses: [200] })
  const st = await watch.check()
  assert.equal(st.ok, true)
  assert.equal(st.status, 'ok')
  assert.equal(sent.length, 0)
})

await test('confere a chave com GET <baseURL>/models e Bearer da chave', async () => {
  const { watch, fetchCalls } = setup({ statuses: [200] })
  await watch.check()
  assert.equal(fetchCalls[0].url, 'https://llm.example/v1/models')
  assert.equal(fetchCalls[0].opts.headers.Authorization, 'Bearer sk-x')
})

await test('401 vira auth_failed, ok=false e manda 1 aviso', async () => {
  const { watch, sent } = setup({ statuses: [401] })
  const st = await watch.check()
  assert.equal(st.ok, false)
  assert.equal(st.status, 'auth_failed')
  assert.equal(sent.length, 1)
  assert.match(sent[0], /🔴/)
  assert.match(sent[0], /Prov A/)
})

await test('403 também é auth_failed', async () => {
  const { watch } = setup({ statuses: [403] })
  assert.equal((await watch.check()).status, 'auth_failed')
})

await test('chave continua quebrada: não repete o aviso antes de 24h', async () => {
  const { watch, sent, advance } = setup({ statuses: [401] })
  await watch.check()
  advance(6 * H); await watch.check()
  advance(6 * H); await watch.check()
  assert.equal(sent.length, 1)
})

await test('chave continua quebrada: lembrete depois de 24h', async () => {
  const { watch, sent, advance } = setup({ statuses: [401] })
  await watch.check()
  advance(24 * H); await watch.check()
  assert.equal(sent.length, 2)
  assert.match(sent[1], /continua/i)
})

await test('volta a funcionar: manda ✅ uma vez', async () => {
  const { watch, sent } = setup({ statuses: [401, 200, 200] })
  await watch.check(); await watch.check(); await watch.check()
  assert.equal(sent.length, 2)
  assert.match(sent[1], /✅/)
})

await test('5xx é error: ok=false no estado, mas sem aviso', async () => {
  const { watch, sent } = setup({ statuses: [503] })
  const st = await watch.check()
  assert.equal(st.status, 'error')
  assert.equal(st.ok, false)
  assert.equal(sent.length, 0)
})

await test('falha de rede é error, sem aviso', async () => {
  const { watch, sent } = setup({ statuses: ['network'] })
  const st = await watch.check()
  assert.equal(st.status, 'error')
  assert.match(st.error, /ECONNRESET/)
  assert.equal(sent.length, 0)
})

await test('erro transitório no meio de chave quebrada não gera ✅ falso', async () => {
  const { watch, sent } = setup({ statuses: [401, 503, 401] })
  await watch.check(); await watch.check(); await watch.check()
  assert.equal(sent.length, 1)
})

await test('provider não configurado: status config_error, sem chamar /models', async () => {
  const { watch, fetchCalls } = setup({ statuses: [200], providerError: 'nenhum provider ativo' })
  const st = await watch.check()
  assert.equal(st.status, 'config_error')
  assert.equal(st.ok, false)
  assert.equal(fetchCalls.length, 0)
})

await test('estado guarda a hora da checagem e o provider', async () => {
  const { watch } = setup({ statuses: [200] })
  await watch.check()
  const st = watch.state()
  assert.equal(st.checked_at, '2026-11-02T12:00:00.000Z')
  assert.equal(st.name, 'Prov A')
  assert.equal(st.model, 'm1')
})

await test('antes da primeira checagem o estado é unknown', async () => {
  const { watch } = setup({ statuses: [200] })
  assert.equal(watch.state().status, 'unknown')
})

await test('falha no envio do aviso não derruba a checagem', async () => {
  let t = 0
  const watch = createProviderWatch({
    getProvider: async () => PROVIDER,
    fetchFn: async () => ({ ok: false, status: 401 }),
    notify: async () => { throw new Error('telegram fora') },
    now: () => t,
    log: {},
  })
  const st = await watch.check()
  assert.equal(st.status, 'auth_failed')
})

await test('texto do Telegram não vaza a chave', async () => {
  const txt = buildTelegramText('down', { ...PROVIDER, error: 'HTTP 401' })
  assert.ok(!txt.includes('sk-x'))
})

// PF10: provider Anthropic confere a chave com models.list do SDK, não com fetch.
const ANTHROPIC = { baseURL: 'https://api.anthropic.com', apiKey: 'sk-ant-x', model: 'claude-opus-5-5', name: 'claudeAPI' }
function setupAnthropic(listImpl) {
  const fetchCalls = [], sent = [], factoryCalls = []
  const watch = createProviderWatch({
    getProvider: async () => ANTHROPIC,
    fetchFn: async (...a) => { fetchCalls.push(a); return { ok: true, status: 200 } },
    anthropicFactory: (apiKey, baseURL) => { factoryCalls.push({ apiKey, baseURL }); return { models: { list: listImpl } } },
    notify: async text => { sent.push(text) },
    now: () => 0,
    log: {},
  })
  return { watch, fetchCalls, sent, factoryCalls }
}

await test('anthropic: models.list ok → status ok e fetchFn não é chamado', async () => {
  const { watch, fetchCalls, factoryCalls } = setupAnthropic(async () => ({ data: [] }))
  const st = await watch.check()
  assert.equal(st.status, 'ok')
  assert.equal(fetchCalls.length, 0)
  assert.deepEqual(factoryCalls[0], { apiKey: 'sk-ant-x', baseURL: 'https://api.anthropic.com' })
})

await test('anthropic: 401 → auth_failed e manda o aviso 🔴', async () => {
  const { watch, sent } = setupAnthropic(async () => { throw Object.assign(new Error('invalid x-api-key'), { status: 401 }) })
  const st = await watch.check()
  assert.equal(st.status, 'auth_failed')
  assert.equal(st.error, 'HTTP 401')
  assert.equal(sent.length, 1)
  assert.match(sent[0], /🔴/)
})

await test('anthropic: erro de rede → error, sem aviso', async () => {
  const { watch, sent } = setupAnthropic(async () => { throw new Error('ECONNRESET') })
  const st = await watch.check()
  assert.equal(st.status, 'error')
  assert.equal(sent.length, 0)
})

console.log(`\n${pass} passaram, ${fail} falharam`)
if (fail) process.exit(1)
