// Smoke PF10: manda os 6 schemas json_schema REAIS do server.js para a API da Anthropic
// pelo adaptador, 1 chamada cada (gasta centavos).
//
//   set -a; . ~/.secrets/anthropic-pf.env; set +a; node api/scripts/smoke-anthropic.mjs
//   node api/scripts/smoke-anthropic.mjs --dry   # só extrai e mostra os schemas, sem API
//
// Os schemas são lidos do texto do server.js (não há módulo exportando-os) e avaliados com
// as constantes de que dependem.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { createAnthropicChatClient, sanitizeSchema } from '../lib/anthropicChat.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const src = readFileSync(path.join(here, '..', 'server.js'), 'utf8')
const DRY = process.argv.includes('--dry')
const MODEL = process.env.SMOKE_MODEL || 'claude-opus-5-5'

// Devolve o trecho balanceado que começa no primeiro `open` a partir de `from`.
function balanced(text, from, open, close) {
  const start = text.indexOf(open, from)
  let depth = 0
  for (let i = start; i < text.length; i++) {
    if (text[i] === open) depth++
    else if (text[i] === close && --depth === 0) return text.slice(start, i + 1)
  }
  throw new Error(`sem fechamento a partir de ${from}`)
}

const CONSTS = ['CANONICAL_EMOTIONS', 'VALID_CTA_TYPES', 'VALID_SPEAKERS', 'VALID_COMPANION_ROLES', 'VALID_SCENARIO_TYPES']
const constVals = CONSTS.map(name => {
  const at = src.indexOf(`const ${name} = [`)
  if (at < 0) throw new Error(`constante ${name} não achada no server.js`)
  return new Function(`return ${balanced(src, at, '[', ']')}`)()
})

const schemas = []
for (let at = src.indexOf('json_schema: {'); at >= 0; at = src.indexOf('json_schema: {', at + 1)) {
  const block = balanced(src, at, '{', '}')
  const name = /name:\s*'([^']+)'/.exec(block)[1]
  const schemaSrc = balanced(block, block.indexOf('schema:'), '{', '}')
  schemas.push({ name, schema: new Function(...CONSTS, `return ${schemaSrc}`)(...constVals) })
}
console.log(`${schemas.length} schemas: ${schemas.map(s => s.name).join(', ')}`)
if (schemas.length !== 6) { console.error('esperava 6 schemas'); process.exit(1) }

if (DRY) {
  for (const s of schemas) console.log(s.name, JSON.stringify(sanitizeSchema(s.schema)).slice(0, 160))
  process.exit(0)
}

if (!process.env.ANTHROPIC_API_KEY) { console.error('ANTHROPIC_API_KEY ausente'); process.exit(1) }
const client = createAnthropicChatClient({ apiKey: process.env.ANTHROPIC_API_KEY, baseURL: 'https://api.anthropic.com' })

let fails = 0
for (const s of schemas) {
  const t0 = Date.now()
  try {
    const r = await client.chat.completions.create({
      model: MODEL,
      messages: [
        { role: 'system', content: 'Eres un generador de contenido para Reels en español. Responde solo con el JSON pedido.' },
        { role: 'user', content: `Genera un ejemplo pequeño (2 items si hay lista) que cumpla el esquema "${s.name}".` },
      ],
      temperature: 0.9,
      max_tokens: 2000,
      response_format: { type: 'json_schema', json_schema: { name: s.name, strict: true, schema: s.schema } },
    })
    const c = r.choices[0]
    JSON.parse(c.message.content)
    const ok = c.finish_reason === 'stop'
    if (!ok) fails++
    console.log(`${ok ? 'OK  ' : 'ERRO'} ${s.name} finish=${c.finish_reason} in=${r.usage.prompt_tokens} out=${r.usage.completion_tokens} ${Date.now() - t0}ms`)
  } catch (err) {
    fails++
    console.log(`ERRO ${s.name} ${err.status ?? ''} ${err.message}`)
  }
}
process.exit(fails ? 1 : 0)
