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

await test('barra invertida em filtro → 400 (o PB não escapa \\ e a aspa final escaparia)', () => withApi(fakePb(baseData()), async get => {
  const r = await get('/personas?status=x%5C&archetype=' + encodeURIComponent(") || (id != '') //"))
  assert.equal(r.status, 400)
  assert.equal((await r.json()).error.code, 'bad_request')
}))

await test('PB fora → 502 sem detalhe interno', () => withApi(fakePb(baseData(), { failOn: 'personas' }), async get => {
  const r = await get('/personas')
  assert.equal(r.status, 502)
  const b = await r.json()
  assert.equal(b.error.code, 'upstream_error')
  assert.ok(!b.error.message.includes('boom'))
}))

const gp = (id, page_id, date, slot, extra = {}) => ({
  id, page_id, persona_id: 'pe1', production_date: `${date} 00:00:00.000Z`, post_slot: slot, status: 'generated',
  caption: `¿Pregunta ${id}?`, final_prompt: '**cenario:** Café\n\n**fala:**\n"Hola"',
  scenario_id: 'sc1aaaaaaaaaaaa', outfit_id: 'ou1aaaaaaaaaaaa', speech_id: 'sp1aaaaaaaaaaaa', technical_id: 'te1aaaaaaaaaaaa', ...extra,
})
const fullData = () => ({
  ...baseData(),
  scenarios: [
    { id: 'sc1aaaaaaaaaaaa', scenario_code: 'S1', scenario_name: 'Establo', archetype: 'ranch', status: 'active' },
    { id: 'sc2aaaaaaaaaaaa', scenario_code: 'S2', scenario_name: 'Velho', archetype: 'ranch', status: 'inactive' },
    { id: 'sc3aaaaaaaaaaaa', scenario_code: 'S3', scenario_name: 'Genérico', archetype: '', status: 'active' },
  ],
  outfits: [{ id: 'ou1aaaaaaaaaaaa', outfit_code: 'O1', outfit_description: 'Navy', archetype: '', status: 'active' }],
  speeches: [
    { id: 'sp1aaaaaaaaaaaa', speech_code: 'F1', speech_text: 'Hola', archetype: 'ranch', language: 'Spanish', status: 'active' },
    { id: 'sp2aaaaaaaaaaaa', speech_code: 'F2', speech_text: 'Genérica', archetype: '', language: 'Spanish', status: 'active' },
    { id: 'sp3aaaaaaaaaaaa', speech_code: 'F3', speech_text: 'Hija', archetype: 'ranch', language: 'Spanish', status: 'active', speech_role: 'daughter' },
  ],
  technical_specs: [
    { id: 'te1aaaaaaaaaaaa', name: 'Selfie', status: 'active' },
    { id: 'te2aaaaaaaaaaaa', name: 'Off', status: 'inactive' },
  ],
  generated_prompts: [
    gp('p3', PG1, '2026-10-14', '20:00#1'),
    gp('p1', PG1, '2026-10-14', '08:00#1', { scenario_id: 'sc2aaaaaaaaaaaa' }),
    gp('p2', PG2, '2026-10-15', '11:30#1', { speech_id: 'apagadoaaaaaaaa' }),
  ],
})

await test('/prompts: from/to obrigatórios e válidos', () => withApi(fakePb(fullData()), async get => {
  for (const q of ['', '?from=2026-10-01', '?from=2026-02-30&to=2026-03-01', '?from=2026-10-05&to=2026-10-01']) {
    assert.equal((await get('/prompts' + q)).status, 400, q)
  }
}))

await test('/prompts: filtro do PB, ordem página→data→slot, JSON-legenda idêntico', async () => {
  const pb = fakePb(fullData())
  await withApi(pb, async get => {
    const { buildManifestItem } = await import('../../src/shared/manifest.js')
    const b = await (await get(`/prompts?from=2026-10-13&to=2026-10-15&page=${encodeURIComponent('El Caballero')}`)).json()
    assert.equal(pb.calls.find(c => c.c === 'generated_prompts').o.filter,
      `(production_date >= "2026-10-13 00:00:00") && (production_date <= "2026-10-15 23:59:59") && (page_id = "${PG1}") && (status != "rejected")`)
    assert.deepEqual(b.page, { id: PG1, page_name: 'El Caballero' })
    // o PB falso ignora o filtro → vêm as 3; ordem: El Caballero (14/10 08:00, 20:00), depois Órfã
    assert.deepEqual(b.items.map(i => i.code), ['c_p1', 'c_p3', 'c_p2'])
    const p1 = pb.data.generated_prompts.find(p => p.id === 'p1')
    for (const [k, v] of Object.entries(buildManifestItem(p1, 'El Caballero'))) assert.deepEqual(b.items[0][k], v, k)
    assert.equal(b.items[0].persona, '@carlos\nTall man')
    assert.equal(b.items[0].cenario, 'Café')
    assert.equal((await get('/prompts?from=2026-10-13&to=2026-10-15&status=bogus')).status, 400)
    assert.equal((await get('/prompts?from=2026-10-13&to=2026-10-15&page=Nope')).status, 404)
  })
})

await test('/pages/:ref: pool pela regra do motor, acompanhante à parte, specs ativas', async () => {
  const pb = fakePb(fullData())
  await withApi(pb, async get => {
    const b = await (await get('/pages/' + encodeURIComponent('El Caballero'))).json()
    assert.equal(b.page.owner, undefined)
    assert.equal(b.persona.persona_code, 'RAN-01')
    assert.deepEqual(b.pool.scenarios.map(s => [s.scenario_code, s.match]), [['S1', 'archetype']])
    assert.deepEqual(b.pool.outfits.map(o => [o.outfit_code, o.match]), [['O1', 'generic']])
    assert.deepEqual(b.pool.speeches.map(s => [s.speech_code, s.match]), [['F1', 'archetype'], ['F2', 'generic']])
    assert.deepEqual(b.pool.companion_speeches.map(s => s.speech_code), ['F3'])
    assert.deepEqual(b.pool.technical_specs.map(t => t.name), ['Selfie'])
    assert.equal(pb.calls.find(c => c.c === 'speeches').o.sort, 'speech_code')
  })
})

await test('/pages/:ref usage: contagem, in_pool, apagado = null, faixa no filtro', async () => {
  const pb = fakePb(fullData())
  await withApi(pb, async get => {
    const u = (await (await get(`/pages/${PG1}?from=2026-10-01&to=2026-10-31`)).json()).usage
    assert.deepEqual([u.from, u.to, u.prompts], ['2026-10-01', '2026-10-31', 3])
    assert.deepEqual(u.scenarios.map(s => [s.code, s.count, s.in_pool]), [['S1', 2, true], ['S2', 1, false]])
    assert.deepEqual(u.speeches.find(s => s.id === 'apagadoaaaaaaaa'), { id: 'apagadoaaaaaaaa', code: null, name: null, count: 1, in_pool: false })
    assert.match(pb.calls.find(c => c.c === 'generated_prompts').o.filter, /page_id = "aaaaaaaaaaaaaa1".*2026-10-01 00:00:00.*2026-10-31 23:59:59/)
    assert.equal((await get(`/pages/${PG1}?from=2026-10-01`)).status, 400)
  })
})

await test('/pages/:ref sem persona → 200, persona null, pool vazio', () => withApi(fakePb(fullData()), async get => {
  const r = await get(`/pages/${PG2}`)
  assert.equal(r.status, 200)
  const b = await r.json()
  assert.equal(b.persona, null)
  assert.deepEqual(b.pool.scenarios, [])
  assert.equal(typeof b.usage.prompts, 'number')
  assert.equal((await get('/pages/Nope')).status, 404)
}))

console.log(`\nResult: ${pass} passed, ${fail} failed`)
if (fail > 0) process.exit(1)
