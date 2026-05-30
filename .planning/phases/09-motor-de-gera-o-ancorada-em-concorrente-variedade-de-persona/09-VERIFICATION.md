---
phase: 9
status: passed
verified_at: "2026-05-29"
verified_by: orchestrator (chrome-devtools-mcp browser run + prod PB query)
---

# Phase 9 Verification — Motor de geração de falas ancorada em concorrente

**Goal (user story):** As a operador do prompt-factory, I want to gerar falas novas ancoradas em hooks de concorrente que comprovadamente viralizam, so that meus Reels engajem mais sem copiar conteúdo de ninguém.

**Verdict: PASSED** — verificado end-to-end em produção.

## Goal-backward checks

| Critério (derivado do goal) | Evidência | Status |
|---|---|---|
| Existe um catálogo de referência de concorrente no banco | Collection `competitor_refs` aplicada em prod PB (migration 1700000001); **373 registros** importados (327 desc PT + 46 transc ES), idempotência sqlite3-verificada (COUNT=373) | ✅ |
| O operador consegue gerar falas ancoradas nesse contexto pela UI | Tela Speeches → "Gerar com IA" → checkbox "Usar referências de concorrente" (default-on) → gerou 5 falas com sucesso ("✅ 5 falas geradas e salvas") | ✅ |
| As falas geradas são NOVAS, não cópia (originalidade — regra inegociável) | Query ao PB: 7 falas geradas (legacy_id="") cruzadas vs 373 refs → **0 cópias exatas** | ✅ |
| As falas estão no idioma-alvo (espanhol) | 7/7 em espanhol (caracteres + léxico ES) | ✅ |
| As falas têm gancho de engajamento | 7/7 terminam em pergunta de engajamento (¿…?) | ✅ |
| Segurança: cap server-side no array de refs | `slice(0,80)` em generateBatch (anti-DoS/custo OpenAI); instrução anti-cópia no prompt | ✅ |
| Escopo respeitado (sem deferred) | Sem personas próprias, sem modal de import, sem geração de Scenarios — todos deferidos a fases novas | ✅ |

## Plans
- 09-01 ✅ (migration + dataset→JSON) — commits d5cc663, 07bbeef, 6873e79
- 09-02 ✅ (import idempotente, 373 refs em prod) — commits e645fee, a997527, fc87941, 5ecc791
- 09-03 ✅ (endpoint + UI, checkpoint aprovado por Alex) — commits 7533cfc, ad06ae9

## Desvios registrados
- Dataset real = 373 refs (não 379 estimado na pesquisa) — contagem do arquivo-fonte.
- Bug auto-corrigido em 09-02: API rule `@request.auth.role` (não `.record.role`) — corrigido em prod + arquivo de migration.

## Dívida conhecida (não bloqueia)
- 7 falas de teste permanecem no PB de prod (decisão do Alex).
- Hard-refresh pode ser necessário pós-deploy Coolify (cache do index.html).
