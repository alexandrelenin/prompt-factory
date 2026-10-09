// API v1 de leitura para os agentes do Alex (plano 011). Contrato: docs/API.md.
// Só GET. Chave = sha256 conferido contra a coleção api_keys (tela /api-keys do app).
import express from 'express'
import { createHash } from 'node:crypto'
import { buildPromptItem, sceneCode, slotMinutes } from '../../src/shared/manifest.js'
import { pbDateOnly } from '../../src/shared/dates.js'
import { eligiblePool, usageOf, KINDS } from './pool.js'

export class ApiError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code }
}
const bad = msg => new ApiError(400, 'bad_request', msg)

// Todo valor do usuário que entra num filtro do PB passa por aqui — nunca concatene cru.
// O parser de filtro do PB só reconhece \" (não \\): barra invertida é recusada em param(),
// então aqui basta escapar a aspa.
export const pbQuote = v => '"' + String(v).replace(/"/g, '\\"') + '"'
export const andFilters = parts => parts.filter(Boolean).map(p => `(${p})`).join(' && ')

const META = new Set(['collectionId', 'collectionName', 'owner', 'expand'])
export const cleanRecord = r => r && Object.fromEntries(Object.entries(r).filter(([k]) => !META.has(k)))

export function param(v, name) {
  if (v === undefined) return undefined
  if (typeof v !== 'string') throw bad(`${name} repetido ou malformado`)
  if (v.length > 100 || /[\u0000-\u001f\\]/.test(v)) throw bad(`${name} inválido (sem barra invertida nem caracteres de controle)`)
  return v
}

function parseDate(v, name) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v || '')) throw bad(`${name} deve ser YYYY-MM-DD`)
  const d = new Date(`${v}T00:00:00Z`)
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) throw bad(`${name} não é uma data válida: ${v}`)
  return v
}

export function parseRange(q, { required }) {
  const from = param(q.from, 'from'), to = param(q.to, 'to')
  if (from === undefined && to === undefined) {
    if (required) throw bad('informe from e to (YYYY-MM-DD)')
    return null
  }
  if (from === undefined || to === undefined) throw bad('informe from e to juntos')
  parseDate(from, 'from'); parseDate(to, 'to')
  if (from > to) throw bad(`from (${from}) é depois de to (${to})`)
  return { from, to }
}

function paging(q) {
  const int = (v, name, max, dflt) => {
    if (v === undefined) return dflt
    const s = param(v, name)
    if (!/^\d+$/.test(s) || +s < 1 || +s > max) throw bad(`${name} deve ser inteiro entre 1 e ${max}`)
    return +s
  }
  return { page: int(q.page, 'page', 1_000_000, 1), perPage: int(q.perPage, 'perPage', 500, 100) }
}

export function resolvePage(pages, ref) {
  if (!ref) throw bad('informe a página (id ou nome exato)')
  const byId = pages.find(p => p.id === ref)
  if (byId) return byId
  const byName = pages.filter(p => p.page_name === ref)
  if (byName.length === 1) return byName[0]
  if (byName.length > 1) throw new ApiError(400, 'ambiguous_page', `"${ref}" casa com ${byName.length} páginas; use o id`)
  throw new ApiError(404, 'page_not_found', `página não encontrada: "${ref}" (veja GET /api/v1)`)
}

const CATALOGS = {
  personas: { collection: 'personas', sort: 'persona_code', filters: ['status', 'archetype'] },
  scenarios: { collection: 'scenarios', sort: 'scenario_code', filters: ['status', 'archetype'] },
  outfits: { collection: 'outfits', sort: 'outfit_code', filters: ['status', 'archetype'] },
  speeches: { collection: 'speeches', sort: 'speech_code', filters: ['status', 'archetype', 'language'] },
  'technical-specs': { collection: 'technical_specs', sort: 'name', filters: ['status'] },
}

const ENDPOINTS = [
  { method: 'GET', path: '/api/v1', description: 'Esta descoberta: rotas + páginas existentes' },
  { method: 'GET', path: '/api/v1/pages', description: 'Páginas com persona resumida (?status=active)' },
  { method: 'GET', path: '/api/v1/pages/{id ou nome}', description: 'Página + persona + pool (o que o motor pode usar) + usage (o que foi usado) (?from=&to=)' },
  { method: 'GET', path: '/api/v1/prompts', description: 'Prompts de vídeo: ?from=YYYY-MM-DD&to=YYYY-MM-DD [&page=id|nome] [&status=a,b]. Itens = JSON-legenda + blocos' },
  ...Object.entries(CATALOGS).map(([r, c]) => ({ method: 'GET', path: `/api/v1/${r}`, description: `Lista de ${c.collection} (filtros: ${c.filters.join(', ')}; page, perPage até 500)` })),
]

const sha256 = s => createHash('sha256').update(s, 'utf8').digest('hex')
const HOUR = 60 * 60 * 1000

export function createV1Router({ pb, now = Date.now, log = console.log }) {
  const r = express.Router()

  // Cache das chaves: 60 s. Hash desconhecido recarrega (no máx. a cada 5 s), então chave
  // recém-gerada na tela funciona na hora e chave revogada morre em até 60 s.
  let keys = null, loadedAt = 0, loading = null
  const reload = () => (loading ??= pb.listAll('api_keys', { fields: 'id,name,key_hash,last_used_at' })
    .then(rows => { keys = new Map(rows.map(k => [k.key_hash, k])); loadedAt = now() })
    .finally(() => { loading = null }))

  r.use(async (req, res, next) => {
    try {
      const m = (req.get('authorization') || '').match(/^Bearer\s+(\S+)$/)
      if (!m) return res.status(401).json({ error: { code: 'unauthorized', message: 'Authorization: Bearer <chave> (gere na tela Chaves de API do prompt-factory)' } })
      const hash = sha256(m[1])
      if (!keys || now() - loadedAt > 60_000) await reload()
      let k = keys.get(hash)
      if (!k && now() - loadedAt > 5_000) { await reload(); k = keys.get(hash) }
      if (!k) return res.status(401).json({ error: { code: 'unauthorized', message: 'chave inválida ou revogada' } })
      req.apiConsumer = k.name
      const last = k.last_used_at ? Date.parse(k.last_used_at) : 0
      if (now() - last > HOUR) {
        k.last_used_at = new Date(now()).toISOString()
        pb.patch('api_keys', k.id, { last_used_at: k.last_used_at }).catch(err => console.error('[api/v1] last_used_at:', err.message))
      }
      next()
    } catch (err) {
      console.error('[api/v1] chaves:', err.message)
      res.status(502).json({ error: { code: 'upstream_error', message: 'falha ao consultar o banco; tente de novo' } })
    }
  })

  const wrap = fn => async (req, res) => {
    const t0 = now()
    try {
      res.json(await fn(req))
    } catch (err) {
      if (err instanceof ApiError) res.status(err.status).json({ error: { code: err.code, message: err.message } })
      else if (err?.name === 'UpstreamError') { console.error('[api/v1] PB:', err.message); res.status(502).json({ error: { code: 'upstream_error', message: 'falha ao consultar o banco; tente de novo' } }) }
      else { console.error('[api/v1] erro:', err); res.status(500).json({ error: { code: 'internal_error', message: 'erro interno da API' } }) }
    } finally {
      log(`[api/v1] ${req.apiConsumer} ${req.method} ${req.path} ${res.statusCode} ${now() - t0}ms`)
    }
  }

  const personaSummaries = async () => new Map((await pb.listAll('personas', { fields: 'id,persona_code,persona_name,archetype' }))
    .map(p => [p.id, { id: p.id, persona_code: p.persona_code, persona_name: p.persona_name, archetype: p.archetype }]))
  const pageView = (p, personas) => ({ ...cleanRecord(p), persona: personas.get(p.persona_id) ?? null })
  const eqFilter = (q, names) => andFilters(names.map(f => {
    const v = param(q[f], f)
    return v === undefined ? null : `${f} = ${pbQuote(v)}`
  })) || undefined

  r.get('/', wrap(async () => {
    const [pages, personas] = await Promise.all([pb.listAll('pages', { sort: 'page_name' }), personaSummaries()])
    return {
      name: 'prompt-factory API v1 (somente leitura)',
      endpoints: ENDPOINTS,
      pages: pages.map(p => {
        const v = pageView(p, personas)
        return { id: v.id, page_name: v.page_name, status: v.status, language: v.language, persona: v.persona }
      }),
    }
  }))

  r.get('/pages', wrap(async req => {
    const { page, perPage } = paging(req.query)
    const d = await pb.list('pages', { filter: eqFilter(req.query, ['status']), sort: 'page_name', page, perPage })
    const personas = await personaSummaries()
    return { page: d.page, perPage: d.perPage, totalItems: d.totalItems, totalPages: d.totalPages, items: d.items.map(p => pageView(p, personas)) }
  }))

  for (const [route, cfg] of Object.entries(CATALOGS)) {
    r.get(`/${route}`, wrap(async req => {
      const { page, perPage } = paging(req.query)
      const d = await pb.list(cfg.collection, { filter: eqFilter(req.query, cfg.filters), sort: cfg.sort, page, perPage })
      return { page: d.page, perPage: d.perPage, totalItems: d.totalItems, totalPages: d.totalPages, items: d.items.map(cleanRecord) }
    }))
  }

  const STATUSES = ['generated', 'video_ready', 'posted', 'rejected']
  const POOL_SORT = { scenarios: 'scenario_code', outfits: 'outfit_code', speeches: 'speech_code' }
  const dateBounds = ({ from, to }) => [`production_date >= ${pbQuote(`${from} 00:00:00`)}`, `production_date <= ${pbQuote(`${to} 23:59:59`)}`]

  // Prompts de vídeo: JSON-legenda do app (mesmo código) + blocos + status + refs.
  r.get('/prompts', wrap(async req => {
    const range = parseRange(req.query, { required: true })
    const st = param(req.query.status, 'status')
    const statuses = st === undefined ? null : st.split(',').map(s => s.trim()).filter(Boolean)
    if (statuses && (!statuses.length || statuses.some(s => !STATUSES.includes(s)))) {
      throw new ApiError(400, 'bad_request', `status válidos: ${STATUSES.join(', ')}`)
    }
    const pages = await pb.listAll('pages', { fields: 'id,page_name' })
    const ref = param(req.query.page, 'page')
    const page = ref === undefined ? null : resolvePage(pages, ref)
    const rows = await pb.listAll('generated_prompts', {
      filter: andFilters([
        ...dateBounds(range),
        page && `page_id = ${pbQuote(page.id)}`,
        statuses ? statuses.map(s => `status = ${pbQuote(s)}`).join(' || ') : 'status != "rejected"',
      ]),
      sort: 'production_date,post_slot',
    })
    const personas = new Map((await pb.listAll('personas')).map(p => [p.id, p]))
    const names = new Map(pages.map(p => [p.id, p.page_name]))
    const nameOf = p => names.get(p.page_id) ?? p.page_id ?? '(Sem página)' // mesmo fallback do app
    rows.sort((a, b) => String(nameOf(a)).localeCompare(String(nameOf(b))) ||
      pbDateOnly(a.production_date).localeCompare(pbDateOnly(b.production_date)) ||
      (slotMinutes(a) - slotMinutes(b)) || sceneCode(a).localeCompare(sceneCode(b)))
    return {
      ...range,
      page: page ? { id: page.id, page_name: page.page_name } : null,
      count: rows.length,
      items: rows.map(p => buildPromptItem(p, { pageName: nameOf(p), persona: personas.get(p.persona_id) ?? null })),
    }
  }))

  // Bundle: página + persona + pool (o que o motor PODE usar) + usage (o que foi usado).
  r.get('/pages/:ref', wrap(async req => {
    const range = parseRange(req.query, { required: false })
    const page = resolvePage(await pb.listAll('pages'), req.params.ref)
    const persona = page.persona_id ? await pb.getOne('personas', page.persona_id) : null
    const technicalSpecs = await pb.listAll('technical_specs', { sort: 'name' })
    let pool = { scenarios: [], outfits: [], speeches: [], companion_speeches: [], technical_specs: [] }
    if (persona) {
      const [scenarios, outfits, speeches] = await Promise.all(
        Object.entries(POOL_SORT).map(([c, sort]) => pb.listAll(c, { filter: 'status = "active"', sort })))
      pool = eligiblePool({ page, persona, scenarios, outfits, speeches, technicalSpecs })
    }
    const rows = await pb.listAll('generated_prompts', {
      filter: andFilters([`page_id = ${pbQuote(page.id)}`, ...(range ? dateBounds(range) : [])]),
      fields: 'scenario_id,outfit_id,speech_id,technical_id',
    })
    // registros conhecidos: o pool (+ todas as specs); os usados fora do pool vêm por id
    const known = {
      scenarios: new Map(pool.scenarios.map(x => [x.id, x])),
      outfits: new Map(pool.outfits.map(x => [x.id, x])),
      speeches: new Map([...pool.speeches, ...pool.companion_speeches].map(x => [x.id, x])),
      technical_specs: new Map(technicalSpecs.map(x => [x.id, x])),
    }
    for (const [kind, cfg] of Object.entries(KINDS)) {
      const missing = [...new Set(rows.map(row => row[cfg.rel]))].filter(id => id && !known[kind].has(id) && /^[a-z0-9]{15}$/.test(id))
      for (let i = 0; i < missing.length; i += 50) {
        const chunk = missing.slice(i, i + 50)
        for (const rec of await pb.listAll(cfg.collection, { filter: chunk.map(id => `id = ${pbQuote(id)}`).join(' || ') })) {
          if (chunk.includes(rec.id)) known[kind].set(rec.id, rec)
        }
      }
    }
    const inPool = {
      scenarios: new Set(pool.scenarios.map(x => x.id)),
      outfits: new Set(pool.outfits.map(x => x.id)),
      speeches: new Set([...pool.speeches, ...pool.companion_speeches].map(x => x.id)),
      technical_specs: new Set(pool.technical_specs.map(x => x.id)),
    }
    const clean = Object.fromEntries(Object.entries(pool).map(([k, v]) => [k, v.map(cleanRecord)]))
    return {
      page: cleanRecord(page),
      persona: persona ? cleanRecord(persona) : null,
      pool: clean,
      pool_counts: Object.fromEntries(Object.entries(clean).map(([k, v]) => [k, v.length])),
      usage: { from: range?.from ?? null, to: range?.to ?? null, prompts: rows.length, ...usageOf(rows, known, inPool) },
    }
  }))

  r.use((req, res) => res.status(404).json({ error: { code: 'not_found', message: `rota inexistente: ${req.method} /api/v1${req.path} (veja GET /api/v1)` } }))
  return r
}
