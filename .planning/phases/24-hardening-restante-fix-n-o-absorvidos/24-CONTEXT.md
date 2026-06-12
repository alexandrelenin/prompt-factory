# Phase 24: Hardening Restante (FIX não absorvidos) - Context

**Gathered:** 2026-06-12
**Status:** Ready for planning

<domain>
## Phase Boundary

Fixes de UX/robustez nas telas que NÃO foram cobertas pelas fases de feature (19/20/21): **Outfits, Pages, Personas, Slots** + **Auth reativo**. Não duplica fixes já absorvidos (Bulk/Speeches na 19, Scenarios na 20, Queue/Calendar/Dashboard na 18).

Requisitos pendentes nesta fase: FIX-03, FIX-04, FIX-06, FIX-07, FIX-08, FIX-09 (FIX-01/02/05/10 já Complete via fases anteriores nas telas restantes). Arquivos: `Outfits.jsx`, `Pages.jsx`, `Personas.jsx`, `Slots.jsx`, `auth.js`/`pb.js`, `Sidebar.jsx`. Depende de Phase 18 em prod (status canônico) — satisfeito.
</domain>

<decisions>
## Implementation Decisions

### FIX-04 — Modal de confirmação estilizado
- **D-01:** Construir **um `<ConfirmModal>` reutilizável + hook `useConfirm`**, usado em Outfits/Pages/Personas/Slots. Elimina todo `window.confirm`. Segue o padrão visual do `ImportCompetitorModal.jsx` existente. Consistência > flexibilidade por tela.

### FIX-04 — Feedback de erro inline
- **D-02:** **Reusar `ErrorState.jsx`** para erros inline no form/tela; o erro **some no dismiss / timeout / reabrir modal**. Sem componente de toast novo nesta fase.

### FIX-03 — Payload limpo + guard duplo-clique + loading
- **D-03:** Aplicar em **todas as telas CRUD da fase** (Outfits, Pages, Personas, Slots): cada save/delete envia **payload só com campos do form**, tem **guard de duplo-clique** e **loading state**. Cobertura completa, não só onde há bug conhecido.
- **D-04:** Atenção ao gotcha do PB: nunca injetar `owner` no body de update (updateRule 404a) — memória `pb_filter_and_update_gotchas`.

### FIX-06 — Delete de página com dependências
- **D-05:** Deletar página com prompts vinculados **avisa as dependências ("X prompts, Y na fila") antes de confirmar**; exclusão **não faz cascade** nos prompts (órfãos preservados). Usa o `ConfirmModal` de D-01 com o detalhe de contagem.

### FIX-07 — Outfits filtro/busca por arquétipo
- **D-06:** Tela Outfits ganha **filtro/busca por arquétipo** + **badge de arquétipo no card**.

### FIX-08 — Slots melhorias
- **D-07:** Tela Slots: **botão reativar**, **ordenação por horário**, **validação de intensidade 1–4**, **alerta quando `emotion_categories` está vazio**.

### FIX-09 — Auth reativo
- **D-08:** Trocar o **hard reload do 401** (hoje `pb.js:29` faz `window.location.assign`) por **navegação via React Router** — protege bulk em andamento (sem perder estado).
- **D-09:** Expiração de token → **redirect imediato sem hard reload**; **role aparece reativo na Sidebar**; `authRefresh` reativo.

### Claude's Discretion
- Estrutura interna do `ConfirmModal`/`useConfirm`, props, animação.
- Mecânica do interceptor 401 → React Router (afterSend hook do SDK vs context/event).
- Layout exato do badge/filtro de arquétipo em Outfits.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements & decisões
- `.planning/REQUIREMENTS.md` — FIX-03 (l.63), FIX-04 (l.64), FIX-06 (l.66), FIX-07 (l.67), FIX-08 (l.68), FIX-09 (l.69). Coverage map l.127–136 (o que já está Complete vs Pending nesta fase).
- `.planning/ROADMAP.md` §Phase 24 (l.238–255) — goal, success criteria (5 itens), conflitos (não duplicar 19/20), arquivos.

### Telas-alvo (repo prompt-factory)
- `/home/alex/projects/prompt-factory/src/pages/Outfits.jsx`, `Pages.jsx`, `Personas.jsx`, `Slots.jsx` — telas a endurecer.
- `/home/alex/projects/prompt-factory/src/components/ImportCompetitorModal.jsx` — padrão de modal a seguir no `ConfirmModal`.
- `/home/alex/projects/prompt-factory/src/components/ErrorState.jsx` — componente de erro inline a reusar (D-02).
- `/home/alex/projects/prompt-factory/src/lib/pb.js` — `window.location.assign` no 401 (l.26–29) a substituir por React Router (D-08).

### Gotchas (memória)
- `pb_filter_and_update_gotchas` — update rejeita `owner` no body (404); filtros de data precisam day-range; `generated_prompts` sem campo `created`.
- `coolify_swap_stale_assets` — pós-deploy conferir bundle hash do container + hard reload antes de testar.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `ImportCompetitorModal.jsx` — molde de modal estilizado para o novo `ConfirmModal`.
- `ErrorState.jsx` / `ErrorBoundary.jsx` — feedback de erro existente; ErrorState é o alvo de reuso inline.
- React Router já no app (rotas `/prompt-factory/*`) — base para a navegação reativa do 401.

### Established Patterns
- `pb.js` centraliza o cliente PB único + redirect de login; é o ponto de troca do hard-reload por navegação React.
- Telas CRUD seguem o mesmo shape (form + lista + save/delete) — o trio payload-limpo/guard/loading aplica uniformemente.

### Integration Points
- `ConfirmModal`/`useConfirm` novos em `src/components/` consumidos por Outfits/Pages/Personas/Slots.
- Interceptor 401 em `pb.js` chama o `navigate` do React Router (precisa de bridge router↔SDK fora de componente).
</code_context>

<specifics>
## Specific Ideas

- FIX-06 mostra contagem real ("X prompts, Y na fila") — exige query de dependências antes do confirm.
- FIX-09 enfatiza "protege bulk em andamento" — o redirect não pode ser hard reload justamente por isso.
</specifics>

<deferred>
## Deferred Ideas

- **Toast/notificação transitória global** — não nesta fase (D-02 fica em inline-only). Candidato a v4 se surgir necessidade de feedback de sucesso transitório cross-tela.

</deferred>

---

*Phase: 24-Hardening Restante*
*Context gathered: 2026-06-12*
