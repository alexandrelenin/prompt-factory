// Testes do adaptador Anthropic (PF10). Rode: node api/__tests__/anthropicChat.test.js
import assert from 'node:assert/strict'
import { createAnthropicChatClient, isAnthropicBaseURL } from '../lib/anthropicChat.js'

let pass = 0, fail = 0
async function test(label, fn) {
  try { await fn(); console.log('PASS:', label); pass++ }
  catch (e) { console.error('FAIL:', label, '\n  ', e.stack?.split('\n').slice(0, 3).join('\n   ')); fail++ }
}

const OK_RESPONSE = {
  content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '{"a":1}' }],
  stop_reason: 'end_turn',
  stop_details: null,
  usage: { input_tokens: 10, output_tokens: 5 },
}

// Cliente falso: grava a chamada e devolve a resposta (ou lança o erro) pedida.
function fake({ response = OK_RESPONSE, error = null } = {}) {
  const calls = []
  const client = {
    beta: { messages: { create: async (body) => { calls.push(body); if (error) throw error; return response } } },
  }
  return { calls, chat: createAnthropicChatClient({ apiKey: 'k', baseURL: 'https://api.anthropic.com', client }) }
}

const BASE = { model: 'claude-opus-5-5', messages: [{ role: 'user', content: 'B' }] }

await test('mensagens system viram o campo system', async () => {
  const { calls, chat } = fake()
  await chat.chat.completions.create({ ...BASE, messages: [{ role: 'system', content: 'A' }, { role: 'user', content: 'B' }] })
  assert.equal(calls[0].system, 'A')
  assert.deepEqual(calls[0].messages, [{ role: 'user', content: 'B' }])
  assert.equal(calls[0].model, 'claude-opus-5-5')
})

await test('json_schema vira output_config.format', async () => {
  const { calls, chat } = fake()
  const S = { type: 'object', properties: { a: { type: 'integer' } }, required: ['a'], additionalProperties: false }
  await chat.chat.completions.create({ ...BASE, response_format: { type: 'json_schema', json_schema: { name: 'x', strict: true, schema: S } } })
  assert.deepEqual(calls[0].output_config, { effort: 'medium', format: { type: 'json_schema', schema: S } })
})

await test('tira restrições que a Anthropic recusa e anota na description, sem mexer no schema original', async () => {
  const { calls, chat } = fake()
  const S = {
    type: 'object',
    properties: {
      score: { type: 'integer', minimum: 0, maximum: 10 },
      items: { type: 'array', minItems: 2, maxItems: 5, items: { type: 'string', minLength: 1, description: 'txt' } },
      one: { type: 'array', minItems: 1, items: { type: 'string', enum: ['a', 'b'] } },
    },
    required: ['score', 'items', 'one'],
    additionalProperties: false,
  }
  const before = JSON.stringify(S)
  await chat.chat.completions.create({ ...BASE, response_format: { type: 'json_schema', json_schema: { name: 'x', strict: true, schema: S } } })
  const sent = calls[0].output_config.format.schema
  assert.deepEqual(sent.properties.score, { type: 'integer', description: '{"minimum":0,"maximum":10}' })
  assert.equal('minItems' in sent.properties.items, false)
  assert.equal('maxItems' in sent.properties.items, false)
  assert.deepEqual(sent.properties.items.items, { type: 'string', description: 'txt {"minLength":1}' })
  assert.equal(sent.properties.one.minItems, 1)
  assert.deepEqual(sent.properties.one.items.enum, ['a', 'b'])
  assert.equal(JSON.stringify(S), before)
})

await test('não manda temperature e sobe max_tokens', async () => {
  const { calls, chat } = fake()
  await chat.chat.completions.create({ ...BASE, temperature: 0.9, max_tokens: 350 })
  assert.equal('temperature' in calls[0], false)
  assert.equal(calls[0].max_tokens, 16000)
  await chat.chat.completions.create({ ...BASE, max_tokens: 20000 })
  assert.equal(calls[1].max_tokens, 20000)
})

await test('liga o fallback de recusa', async () => {
  const { calls, chat } = fake()
  await chat.chat.completions.create(BASE)
  assert.deepEqual(calls[0].betas, ['server-side-fallback-2026-07-01'])
  assert.equal(calls[0].fallbacks, 'default')
})

await test('json_object é recusado no adaptador', async () => {
  const { calls, chat } = fake()
  await assert.rejects(chat.chat.completions.create({ ...BASE, response_format: { type: 'json_object' } }), /json_object/)
  assert.equal(calls.length, 0)
})

await test('end_turn → stop', async () => {
  const { chat } = fake()
  const r = await chat.chat.completions.create(BASE)
  assert.equal(r.choices[0].message.content, '{"a":1}')
  assert.equal(r.choices[0].finish_reason, 'stop')
  assert.equal(r.choices[0].message.refusal, null)
  assert.equal(r.usage.prompt_tokens, 10)
  assert.equal(r.usage.completion_tokens, 5)
})

await test('max_tokens → length', async () => {
  const { chat } = fake({ response: { ...OK_RESPONSE, stop_reason: 'max_tokens' } })
  const r = await chat.chat.completions.create(BASE)
  assert.equal(r.choices[0].finish_reason, 'length')
})

await test('refusal → content_filter', async () => {
  const { chat } = fake({ response: { ...OK_RESPONSE, content: [], stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'cyber', explanation: 'X' } } })
  const r = await chat.chat.completions.create(BASE)
  assert.equal(r.choices[0].finish_reason, 'content_filter')
  assert.equal(r.choices[0].message.refusal, 'X')
  const { chat: chat2 } = fake({ response: { ...OK_RESPONSE, content: [], stop_reason: 'refusal', stop_details: null } })
  const r2 = await chat2.chat.completions.create(BASE)
  assert.equal(r2.choices[0].message.refusal, 'refusal')
})

await test('com fallback, só o texto depois do último bloco fallback conta', async () => {
  const { chat } = fake({ response: { ...OK_RESPONSE, content: [
    { type: 'text', text: '{"spe' },
    { type: 'fallback', from: { model: 'claude-opus-5-5' }, to: { model: 'claude-opus-5' } },
    { type: 'text', text: '{"ok":' },
    { type: 'text', text: 'true}' },
  ] } })
  const r = await chat.chat.completions.create(BASE)
  assert.equal(r.choices[0].message.content, '{"ok":true}')
})

await test('SDK criado com timeout de 90s e 1 retry', async () => {
  const chat = createAnthropicChatClient({ apiKey: 'k', baseURL: 'https://api.anthropic.com/v1/' })
  assert.equal(chat.sdk.timeout, 90_000)
  assert.equal(chat.sdk.maxRetries, 1)
  assert.equal(chat.sdk.baseURL, 'https://api.anthropic.com')
})

await test('erro da API sobe intacto', async () => {
  const { chat } = fake({ error: new Error('400 schema') })
  await assert.rejects(chat.chat.completions.create(BASE), /^Error: 400 schema$/)
})

await test('isAnthropicBaseURL', async () => {
  assert.equal(isAnthropicBaseURL('https://api.anthropic.com'), true)
  assert.equal(isAnthropicBaseURL('https://api.anthropic.com/v1/'), true)
  assert.equal(isAnthropicBaseURL('https://opencode.ai/zen/go/v1'), false)
  assert.equal(isAnthropicBaseURL(''), false)
  assert.equal(isAnthropicBaseURL(undefined), false)
})

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
