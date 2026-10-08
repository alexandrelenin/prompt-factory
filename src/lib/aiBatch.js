/**
 * aiBatch.js — fatiamento de pedidos à API de IA.
 *
 * ── Por que existe ────────────────────────────────────────────────────────
 * `/api/generate-speeches` recusa `quantity > 100` com **400**, e esse 400 sai
 * ANTES do try/catch que loga o erro. Resultado, em 05/09/2026: o /bulk pedia
 * 280 falas (8 páginas × 5/dia × 7 dias) numa chamada só, tomava 400, e a tela
 * dizia "AI API error" — sem NENHUMA linha no log do servidor para investigar.
 *
 * O teto útil não é 100. O domínio passa por Cloudflare, que corta a conexão
 * com a origem em ~100s. O servidor gera em lotes internos de 15 (~14s cada),
 * então pedir 100 de uma vez (7 lotes ≈ 98s) encosta no corte. 45 (3 lotes,
 * ~45s) deixa folga — inclusive para os até 3 lotes extras que o servidor roda
 * quando descarta fala que pede ação (08/10/2026): pior caso 6 lotes ≈ 84s.
 *
 * Estas duas constantes são o CONTRATO com o servidor. Se `MAX_POR_CHAMADA` do
 * servidor mudar (api/server.js, rota generate-speeches), mude aqui junto.
 */

/** Teto duro do servidor: acima disso ele devolve 400. */
export const TETO_SERVIDOR = 100

/** Fatia que usamos: abaixo do teto E abaixo do corte de ~100s do Cloudflare. */
export const FATIA_PADRAO = 45

/**
 * Divide um total em fatias que o servidor aceita.
 * @returns {number[]} tamanhos das fatias, somando exatamente `total`.
 */
export function planejarFatias(total, fatia = FATIA_PADRAO) {
  const n = Number(total)
  if (!Number.isFinite(n) || n <= 0) return []
  const tamanho = Math.min(
    Math.max(1, Math.floor(Number(fatia) || FATIA_PADRAO)),
    TETO_SERVIDOR,
  )
  const inteiro = Math.floor(n)
  const fatias = []
  for (let i = 0; i < inteiro; i += tamanho) {
    fatias.push(Math.min(tamanho, inteiro - i))
  }
  return fatias
}
