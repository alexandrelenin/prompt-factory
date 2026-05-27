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
