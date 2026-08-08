/**
 * Maps a PocketBase SDK error (ClientResponseError) to one of the six locked
 * Portuguese strings from the Phase 3 UI-SPEC §Copywriting Contract.
 *
 * Returns `{ message, status }`. The `isAbort` branch returns an empty message
 * so callers can short-circuit without rendering an error (cancelled requests
 * are not failures — see RESEARCH §"Auto-cancel vs AbortController").
 *
 * The locked strings live here, in the only error-mapping seam of the app.
 * Do NOT invent new strings; do NOT paraphrase; do NOT translate elsewhere.
 */
export function mapPbError(err) {
  const status = err?.status

  // SDK cancellation via pb.cancelRequest(key) — surfaces as ClientResponseError
  // with isAbort=true. Never user-visible.
  if (err?.isAbort) return { message: '', status: 0 }

  if (status === 401) return { message: 'Sua sessão expirou', status }
  if (status === 403) return { message: 'Você não tem permissão para ver esses dados', status }
  if (status === 404) return { message: 'Registro não encontrado', status }
  if (status >= 500) return { message: 'O servidor demorou muito para responder', status }
  if (status === 0) return { message: 'Sem conexão com o servidor', status: 0 }

  return { message: 'Não foi possível carregar', status: status || 0 }
}

/**
 * Traduz os 400 de validação do PocketBase para mensagem por campo.
 *
 * O mapPbError acima cobre 401/403/404/5xx/sem-conexão, mas não o 400 de
 * validação — que é o caso comum ao criar usuário e trocar senha. Esta função
 * é um caminho SEPARADO de propósito: as seis strings travadas do mapa acima
 * não mudam.
 *
 * Devolve {} quando o erro não é um 400 de validação, para o chamador cair no
 * mapPbError de sempre.
 *
 * Códigos observados contra o PocketBase de staging em 2026-08-07.
 */
// Exportadas: as telas pré-validam senha antes de ir ao servidor e precisam
// mostrar exatamente a frase que o servidor mostraria. Uma fonte da verdade —
// nenhuma tela repete o literal.
export const MSG_SENHA_CURTA         = 'A senha precisa de pelo menos 8 caracteres'
export const MSG_SENHAS_NAO_CONFEREM = 'As senhas não conferem'
export const MSG_CAMPO_OBRIGATORIO   = 'Campo obrigatório'

const FIELD_CODE_MESSAGES = {
  'email:validation_not_unique':                 'Já existe um usuário com este email',
  'password:validation_min_text_constraint':     MSG_SENHA_CURTA,
  'passwordConfirm:validation_values_mismatch':  MSG_SENHAS_NAO_CONFEREM,
  'oldPassword:validation_invalid_old_password': 'Senha atual incorreta',
}

const CODE_MESSAGES = {
  validation_required:             MSG_CAMPO_OBRIGATORIO,
  validation_not_unique:           'Valor já em uso',
  validation_min_text_constraint:  'Valor curto demais',
  validation_values_mismatch:      'Os valores não conferem',
  validation_invalid_old_password: 'Senha atual incorreta',
}

export function mapPbFieldErrors(err) {
  if (err?.status !== 400) return {}
  const data = err?.response?.data
  if (!data || typeof data !== 'object') return {}

  const out = {}
  for (const [field, info] of Object.entries(data)) {
    const code = info?.code
    out[field] =
      FIELD_CODE_MESSAGES[`${field}:${code}`] ??
      CODE_MESSAGES[code] ??
      'Valor inválido'
  }
  return out
}
