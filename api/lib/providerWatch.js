// Vigia da chave do provider de IA (A07, plano Veo/Flow de 22/10).
//
// Por quê: em 21–30/10 a chave do OpenCode venceu e o /api/health seguiu dizendo
// provider.ok:true por 9 dias, porque só conferia a CONFIGURAÇÃO (registro em ai_providers +
// env var), nunca se a chave autentica. Este módulo autentica de verdade com
// GET <base_url>/models (OpenAI-compatível, não gasta cota; 401 com chave inválida, testado
// em 02/11) e avisa no Telegram.
//
// Regras de aviso (só chave inválida, para não virar ruído):
//   - 401/403 pela primeira vez → 🔴
//   - continua 401/403 → lembrete a cada 24h
//   - volta a 2xx depois de 401/403 → ✅
//   - 5xx, rede, provider não configurado → aparece no estado, sem mensagem.

// PF10: provider Anthropic (api.anthropic.com) não tem GET /models com Bearer; a chave é
// conferida com models.list do SDK oficial (também não gasta cota).

import Anthropic from '@anthropic-ai/sdk'
import { isAnthropicBaseURL } from './anthropicChat.js'

const REMIND_MS = 24 * 60 * 60 * 1000

export function buildTelegramText(kind, info) {
  const who = `${info.name ?? 'provider'} (${info.model ?? '?'})`
  if (kind === 'down') {
    return `🔴 Prompt Factory: a chave do provider de IA ${who} foi recusada (${info.error}). ` +
      'A geração de prompts e legendas vai falhar até a chave ser renovada.'
  }
  if (kind === 'still_down') {
    return `🔴 Prompt Factory: a chave do provider de IA ${who} continua recusada (${info.error}). ` +
      'A geração segue parada.'
  }
  return `✅ Prompt Factory: a chave do provider de IA ${who} voltou a funcionar.`
}

const defaultAnthropicFactory = (apiKey, baseURL) => new Anthropic({ apiKey, baseURL: new URL(baseURL).origin })

// Classifica o resultado de uma conferência pelo status HTTP (null = sem resposta).
function classify(status, error) {
  if (status !== null && status >= 200 && status < 300) return { status: 'ok', ok: true, error: null }
  if (status === 401 || status === 403) return { status: 'auth_failed', ok: false, error: `HTTP ${status}` }
  return { status: 'error', ok: false, error: status !== null ? `HTTP ${status}` : error }
}

export function createProviderWatch({ getProvider, fetchFn = fetch, anthropicFactory = defaultAnthropicFactory, notify, now = () => Date.now(), log = console }) {
  let st = { status: 'unknown', ok: false, error: null, name: null, model: null, base_url: null, checked_at: null }
  let lastAlertAt = null

  async function send(kind, info) {
    try { await notify(buildTelegramText(kind, info)) }
    catch (err) { log.error?.(`[provider-watch] aviso não enviado: ${err.message}`) }
  }

  async function check() {
    const prev = st.status
    const t = now()
    let next
    let provider
    try {
      provider = await getProvider()
    } catch (err) {
      next = { status: 'config_error', ok: false, error: err.message, name: null, model: null, base_url: null }
    }
    if (provider) {
      const base = { name: provider.name ?? null, model: provider.model ?? null, base_url: provider.baseURL ?? null }
      if (isAnthropicBaseURL(provider.baseURL)) {
        try {
          await anthropicFactory(provider.apiKey, provider.baseURL).models.list({ limit: 1 })
          next = { ...base, ...classify(200) }
        } catch (err) {
          next = { ...base, ...classify(typeof err.status === 'number' ? err.status : null, err.message) }
        }
      } else {
        try {
          const r = await fetchFn(`${String(provider.baseURL).replace(/\/+$/, '')}/models`, {
            headers: { Authorization: `Bearer ${provider.apiKey}`, 'User-Agent': 'prompt-factory-api/1.0' },
            signal: AbortSignal.timeout(15000),
          })
          next = { ...base, ...classify(r.status) }
        } catch (err) {
          next = { ...base, ...classify(null, err.message) }
        }
      }
    }
    st = { ...next, checked_at: new Date(t).toISOString() }

    if (st.status === 'auth_failed') {
      if (lastAlertAt === null) { lastAlertAt = t; await send('down', st) }
      else if (t - lastAlertAt >= REMIND_MS) { lastAlertAt = t; await send('still_down', st) }
    } else if (st.status === 'ok' && lastAlertAt !== null) {
      lastAlertAt = null
      await send('up', st)
    }
    if (st.status !== prev) log.info?.(`[provider-watch] ${prev} → ${st.status}${st.error ? ` (${st.error})` : ''}`)
    return st
  }

  return { check, state: () => ({ ...st }) }
}

// Canal Telegram (mesmo bot dos avisos do yesbot). Sem as envs, só registra no log.
export function createTelegramNotify({ token, chatId, fetchFn = fetch, log = console }) {
  if (!token || !chatId) {
    return async text => { log.warn?.(`[provider-watch] TELEGRAM_BOT_TOKEN/TELEGRAM_CHAT_ID ausentes; aviso só no log: ${text}`) }
  }
  return async text => {
    const r = await fetchFn(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(15000),
    })
    if (!r.ok) throw new Error(`Telegram HTTP ${r.status}`)
  }
}
