---
phase: 24-hardening-restante-fix-n-o-absorvidos
plan: 02
subsystem: auth
tags: [pocketbase, react, auth, spa, react-router]

requires:
  - phase: 24-01
    provides: ConfirmModal + useConfirm foundation

provides:
  - "pb.js afterSend 401 sem hard reload — só authStore.clear()"
  - "Layout.jsx Sidebar reativa via authStore.onChange + useEffect"

affects: [RequireAuth, BulkGenerator, qualquer componente que dependa de role na sidebar]

tech-stack:
  added: []
  patterns:
    - "authStore.onChange com setAuthTick: forcar re-render reativo sem estado extra"
    - "afterSend 401 = clear-only: redirect delegado ao RequireAuth via React Router"

key-files:
  created: []
  modified:
    - /home/alex/projects/prompt-factory/src/lib/pb.js
    - /home/alex/projects/prompt-factory/src/components/Layout.jsx

key-decisions:
  - "401 redirect delegado ao RequireAuth existente: sem bridge router<->SDK, sem import de useNavigate em pb.js"
  - "setAuthTick pattern (descarta valor, força re-render) copiado do RequireAuth — consistencia de padrao"

patterns-established:
  - "authStore.onChange + cleanup: todo subscriber deve retornar unsub() no useEffect cleanup"

requirements-completed: [FIX-09]

duration: 8min
completed: 2026-06-12
---

# Phase 24 Plan 02: Auth Reativo Summary

**401 sem hard reload + Sidebar reativa: authStore.clear() dispara RequireAuth via React Router; role/email atualizam sem reload de pagina**

## Performance

- **Duration:** 8 min
- **Started:** 2026-06-12T22:15:00Z
- **Completed:** 2026-06-12T22:23:00Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments

- `pb.js` afterSend: removido `window.location.assign` — 401 agora só chama `authStore.clear()`, o redirect fica com o `<Navigate>` do RequireAuth (estado do bulk preservado em caso de expiração de token)
- `Layout.jsx`: `useEffect` com subscription a `authStore.onChange` + `setAuthTick` forca re-render reativo; `userRole`/`userEmail` recomputados a cada render (nao lidos uma vez fora do fluxo reativo)
- Cleanup correto (`return () => unsub()`) evita handler duplicado em hot reload

## Task Commits

1. **Task 1: Remover hard reload do 401 em pb.js** - `0b33555` (fix)
2. **Task 2: Role reativo na Sidebar (Layout.jsx)** - `965e0b2` (feat)

## Files Created/Modified

- `/home/alex/projects/prompt-factory/src/lib/pb.js` - afterSend 401 simplificado: só authStore.clear(), sem location.assign
- `/home/alex/projects/prompt-factory/src/components/Layout.jsx` - useEffect + authStore.onChange + setAuthTick; useEffect importado; userRole/userEmail recomputados reativamente

## Decisions Made

- Sem bridge router<->SDK: RequireAuth ja cobre o redirect via React Router com state.from; adicionar useNavigate em pb.js seria acoplamento desnecessario (D-08)
- `setAuthTick` (descarta valor, forca re-render) em vez de replicar todo o estado de auth no Layout — suficiente para reatividade cosmética da Sidebar

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Auth flow esta SPA-idiomatico: 401 preserva estado da pagina, Sidebar reage a login/logout
- Plans 24-03 e 24-04 podem prosseguir (useConfirm ja criado no 24-01)

---
*Phase: 24-hardening-restante-fix-n-o-absorvidos*
*Completed: 2026-06-12*
