// Acesso ao PocketBase da API v1 (plano 011): usuário de serviço (role=admin, ativo) com
// PB_API_EMAIL/PB_API_PASSWORD. REST cru, User-Agent obrigatório (Cloudflare bloqueia UA de lib).
const UA = 'prompt-factory-api/1.0 (v1)'
const TTL = 30 * 60 * 1000

function upstream(message) {
  return Object.assign(new Error(message), { name: 'UpstreamError' })
}

export function createPb({ pbUrl, email, password, fetchImpl = fetch }) {
  let token = null, ts = 0, pending = null

  async function login() {
    if (!email || !password) throw upstream('PB_API_EMAIL/PB_API_PASSWORD não configurados')
    const r = await fetchImpl(`${pbUrl}/api/collections/users/auth-with-password`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': UA },
      body: JSON.stringify({ identity: email, password }),
    })
    if (!r.ok) throw upstream(`login do usuário de serviço falhou (HTTP ${r.status})`)
    token = (await r.json()).token
    ts = Date.now()
    return token
  }
  // Um login por vez: chamadas paralelas com token frio esperam o mesmo login.
  function getToken() {
    if (token && Date.now() - ts < TTL) return Promise.resolve(token)
    if (!pending) pending = login().finally(() => { pending = null })
    return pending
  }
  async function call(method, path, body) {
    const go = async () => fetchImpl(`${pbUrl}${path}`, {
      method,
      headers: { Authorization: await getToken(), 'User-Agent': UA, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
    let r = await go()
    if (r.status === 401) { token = null; r = await go() }
    if (r.status === 404) return null
    if (!r.ok) throw upstream(`PB respondeu HTTP ${r.status} em ${method} ${path.split('?')[0]}`)
    return r.json()
  }
  const qs = o => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')).toString()

  async function list(c, { filter, sort, page = 1, perPage = 100, fields } = {}) {
    const d = await call('GET', `/api/collections/${c}/records?${qs({ filter, sort, page, perPage, fields })}`)
    if (!d) throw upstream(`coleção ${c} não existe`)
    return d
  }
  async function listAll(c, opts = {}) {
    const out = []
    for (let page = 1; ; page++) {
      const d = await list(c, { ...opts, page, perPage: 500 })
      out.push(...d.items)
      if (!d.items.length || page >= d.totalPages) return out
    }
  }
  const getOne = (c, id) => call('GET', `/api/collections/${c}/records/${encodeURIComponent(id)}`)
  const patch = (c, id, body) => call('PATCH', `/api/collections/${c}/records/${encodeURIComponent(id)}`, body)
  return { list, listAll, getOne, patch }
}
