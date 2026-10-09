// API v1 de leitura para os agentes do Alex (plano 011). Contrato: docs/API.md.
// Só GET. Chave = sha256 conferido contra a coleção api_keys (tela /api-keys do app).
import express from 'express'
import { createHash } from 'node:crypto'

export class ApiError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code }
}
const bad = msg => new ApiError(400, 'bad_request', msg)

// Todo valor do usuário que entra num filtro do PB passa por aqui — nunca concatene cru.
export const pbQuote = v => '"' + String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'
export const andFilters = parts => parts.filter(Boolean).map(p => `(${p})`).join(' && ')

const META = new Set(['collectionId', 'collectionName', 'owner', 'expand'])
export const cleanRecord = r => r && Object.fromEntries(Object.entries(r).filter(([k]) => !META.has(k)))

export function param(v, name) {
  if (v === undefined) return undefined
  if (typeof v !== 'string') throw bad(`${name} repetido ou malformado`)
  if (v.length > 100 || /[\u0000-\u001f]/.test(v)) throw bad(`${name} inválido`)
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

  // (Task 4: /prompts e /pages/:ref entram AQUI, antes do 404 — usam wrap/pb do escopo)

  r.use((req, res) => res.status(404).json({ error: { code: 'not_found', message: `rota inexistente: ${req.method} /api/v1${req.path} (veja GET /api/v1)` } }))
  return r
}
