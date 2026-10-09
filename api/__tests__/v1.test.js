// Testes da API v1 (plano 011). Rode: node api/__tests__/v1.test.js
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import express from 'express'
import { createV1Router } from '../v1/router.js'

let pass = 0, fail = 0
async function test(label, fn) {
  try { await fn(); console.log('PASS:', label); pass++ }
  catch (e) { console.error('FAIL:', label, '\n  ', e.stack?.split('\n').slice(0, 3).join('\n   ')); fail++ }
}
const sha = k => createHash('sha256').update(k).digest('hex')
const KEY = 'pfk_chave_de_teste'

// PB falso: devolve os registros da coleção ignorando `filter` (grava a chamada para conferir).
function fakePb(data, { failOn } = {}) {
  const calls = []
  const rows = c => (data[c] || []).map(r => ({ collectionId: 'x', collectionName: c, ...r }))
  const boom = c => { if (failOn === c) throw Object.assign(new Error('boom interno'), { name: 'UpstreamError' }) }
  return {
    calls, data,
    async list(c, o = {}) { calls.push({ op: 'list', c, o }); boom(c); const items = rows(c); return { items, page: o.page || 1, perPage: o.perPage || 100, totalItems: items.length, totalPages: 1 } },
    async listAll(c, o = {}) { calls.push({ op: 'listAll', c, o }); boom(c); return rows(c) },
    async getOne(c, id) { calls.push({ op: 'getOne', c, id }); return rows(c).find(r => r.id === id) ?? null },
    async patch(c, id, body) { calls.push({ op: 'patch', c, id, body }); return {} },
  }
}

async function withApi(pb, fn, { now } = {}) {
  const app = express()
  app.use('/api/v1', createV1Router({ pb, now, log: () => {} }))
  const srv = app.listen(0)
  await new Promise(r => srv.once('listening', r))
  const base = `http://127.0.0.1:${srv.address().port}/api/v1`
  const get = (p, key = KEY) => fetch(base + p, { headers: key ? { Authorization: `Bearer ${key}` } : {} })
  try { await fn(get) } finally { await new Promise(r => srv.close(r)) }
}

const PG1 = 'aaaaaaaaaaaaaa1', PG2 = 'aaaaaaaaaaaaaa2'
const baseData = () => ({
  api_keys: [{ id: 'k1', name: 'claude', key_hash: sha(KEY), last_used_at: '' }],
  personas: [{ id: 'pe1', persona_code: 'RAN-01', persona_name: 'Rancho', archetype: 'ranch', owner: 'u1', appearance: 'Tall man', flow_character_handle: 'carlos' }],
  pages: [
    { id: PG1, page_name: 'El Caballero', persona_id: 'pe1', status: 'active', language: 'Spanish', owner: 'u1' },
    { id: PG2, page_name: 'Órfã', persona_id: '', status: 'inactive', language: 'Spanish', owner: 'u1' },
  ],
  speeches: [{ id: 'sp1aaaaaaaaaaaa', speech_code: 'F1', speech_text: 'Hola', language: 'Spanish', archetype: '', status: 'active' }],
})

await test('sem chave / chave errada → 401; rota inexistente → 404 JSON', () => withApi(fakePb(baseData()), async get => {
  assert.equal((await get('/pages', null)).status, 401)
  assert.equal((await get('/pages', 'pfk_errada')).status, 401)
  const r = await get('/nada')
  assert.equal(r.status, 404)
  assert.equal((await r.json()).error.code, 'not_found')
}))

await test('chave certa → 200 e last_used_at gravado (no máximo 1x por hora)', async () => {
  const pb = fakePb(baseData())
  await withApi(pb, async get => {
    assert.equal((await get('/pages')).status, 200)
    assert.equal((await get('/pages')).status, 200)
  })
  assert.equal(pb.calls.filter(c => c.op === 'patch' && c.c === 'api_keys').length, 1)
})

await test('chave recém-gerada funciona na hora (recarrega o cache num hash desconhecido)', async () => {
  const pb = fakePb(baseData())
  let t = 0
  await withApi(pb, async get => {
    assert.equal((await get('/pages')).status, 200)
    pb.data.api_keys.push({ id: 'k2', name: 'novo', key_hash: sha('pfk_nova'), last_used_at: '' })
    t = 10_000
    assert.equal((await get('/pages', 'pfk_nova')).status, 200)
  }, { now: () => t })
})

await test('chave revogada para em até 60 s', async () => {
  const pb = fakePb(baseData())
  let t = 0
  await withApi(pb, async get => {
    assert.equal((await get('/pages')).status, 200)
    pb.data.api_keys = []
    t = 61_000
    assert.equal((await get('/pages')).status, 401)
  }, { now: () => t })
})

await test('GET /api/v1 (descoberta): rotas + páginas com persona resumida', () => withApi(fakePb(baseData()), async get => {
  const b = await (await get('')).json()
  assert.ok(b.endpoints.some(e => e.path === '/api/v1/prompts'))
  assert.deepEqual(b.pages.map(p => p.page_name), ['El Caballero', 'Órfã'])
  assert.deepEqual(b.pages[0].persona, { id: 'pe1', persona_code: 'RAN-01', persona_name: 'Rancho', archetype: 'ranch' })
  assert.equal(b.pages[1].persona, null)
  assert.equal(b.pages[0].owner, undefined)
}))

await test('GET /pages: paginação e sem owner/collectionId', () => withApi(fakePb(baseData()), async get => {
  const b = await (await get('/pages?status=active')).json()
  assert.deepEqual(Object.keys(b).sort(), ['items', 'page', 'perPage', 'totalItems', 'totalPages'])
  assert.equal(b.items[0].owner, undefined)
  assert.equal(b.items[0].collectionId, undefined)
  assert.equal(b.items[0].persona.persona_code, 'RAN-01')
}))

await test('catálogo: filtros escapados; archetype vazio = genéricos; perPage > 500 → 400', async () => {
  const pb = fakePb(baseData())
  await withApi(pb, async get => {
    await get('/speeches?language=Spanish&archetype=')
    assert.equal(pb.calls.find(c => c.c === 'speeches').o.filter, '(archetype = "") && (language = "Spanish")')
    await get('/scenarios?archetype=' + encodeURIComponent('x" || owner != "'))
    assert.equal(pb.calls.find(c => c.c === 'scenarios').o.filter, '(archetype = "x\\" || owner != \\"")')
    assert.equal((await get('/outfits?perPage=501')).status, 400)
    assert.equal((await get('/personas?status=a&status=b')).status, 400)
  })
})

await test('PB fora → 502 sem detalhe interno', () => withApi(fakePb(baseData(), { failOn: 'personas' }), async get => {
  const r = await get('/personas')
  assert.equal(r.status, 502)
  const b = await r.json()
  assert.equal(b.error.code, 'upstream_error')
  assert.ok(!b.error.message.includes('boom'))
}))

// (Task 4: casos de /prompts e /pages/:ref entram AQUI)

console.log(`\nResult: ${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
