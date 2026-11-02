// Texto da faixa vermelha do Layout quando a chave do provider de IA é recusada (A07).
// Recebe o JSON do /api/health; só avisa em `key.status === 'auth_failed'` (401/403).
// Erro transitório (5xx, rede) não vira faixa: o vigia do servidor só avisa chave inválida.
export function providerKeyAlert(health) {
  const key = health?.key
  if (key?.status !== 'auth_failed') return null
  const who = key.name ? ` (${key.name})` : ''
  return `A chave do provider de IA${who} está sendo recusada — a geração de prompts e legendas vai falhar até ela ser renovada.`
}
