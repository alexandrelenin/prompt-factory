/**
 * userGuards.js — regras de proteção da tela de usuários (Plan 011).
 *
 * Puro: sem React, sem PocketBase. Recebe a lista já carregada e decide.
 *
 * Por que existe: o servidor NÃO impede que um admin altere o próprio papel
 * nem desative a própria conta (verificado em staging, 2026-08-07). Depois
 * disso toda regra falha e o app fica inútil para essa pessoa. Estas guardas
 * rodam no cliente — duas abas simultâneas ainda conseguiriam furar a do
 * "último admin". O backstop real é o superuser do PocketBase.
 */

const SELF_ROLE     = 'Você não pode alterar o próprio papel'
const SELF_DEACTIVE = 'Você não pode desativar a própria conta'
const LAST_ADMIN    = 'Este é o último admin ativo'
const NOT_FOUND     = 'Registro não encontrado'

const OK = { ok: true, reason: '' }
const deny = reason => ({ ok: false, reason })

export function countActiveAdmins(users) {
  return (users ?? []).filter(u => u.role === 'admin' && u.active === true).length
}

function checkTarget(users, targetId, currentUserId, selfReason) {
  if (targetId === currentUserId) return deny(selfReason)
  const target = (users ?? []).find(u => u.id === targetId)
  if (!target) return deny(NOT_FOUND)
  // Só admins ATIVOS sustentam a instância — rebaixar/desativar o último
  // deixaria ninguém capaz de gerenciar usuários pelo app.
  if (target.role === 'admin' && target.active === true && countActiveAdmins(users) <= 1) {
    return deny(LAST_ADMIN)
  }
  return OK
}

export function canChangeRole(users, targetId, currentUserId) {
  return checkTarget(users, targetId, currentUserId, SELF_ROLE)
}

export function canDeactivate(users, targetId, currentUserId) {
  return checkTarget(users, targetId, currentUserId, SELF_DEACTIVE)
}
