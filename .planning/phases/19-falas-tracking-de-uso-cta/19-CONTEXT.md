# Phase 19: Falas: Tracking de Uso + CTA - Context

**Gathered:** 2026-06-12
**Status:** Ready for planning

<domain>
## Phase Boundary

Dedup global e permanente de falas via `last_used_at`/`use_count` (campos criados na Phase 17, 206 falas backfilled), pool check bloqueante pré-geração, prioridade para falas IA da rodada, banner de pool na tela Speeches, auditoria de fala em GeneratedPrompts, SYSTEM_PROMPT com CTA embutido variado, e chunking/allSettled nos saves de lote (FIX-05 parcial: Bulk + Speeches).

**Requirements in scope:** SPK-01 (comportamento engine — campos já existem), SPK-03, SPK-04, SPK-05 (parte SYSTEM_PROMPT — campo `cta_type` já existe), SPK-06, SPK-07, FIX-05 (parcial: Bulk, Speeches)
**Already done (Phase 17):** SPK-01 (campos), SPK-02 (backfill), SPK-05 (campo `cta_type`)

</domain>

<decisions>
## Implementation Decisions

### Semântica de "fala usada" (SPK-01)

- **D-01:** A fala é marcada como usada (`last_used_at` + incremento de `use_count`) **no momento do save do prompt** (saveAll/save individual do Bulk). Gerar e descartar sem salvar NÃO queima a fala.
- **D-02:** Prompt rejeitado (`status: rejected`) ou deletado **não libera** a fala — uma vez salva num prompt, fica fora do sorteio para sempre. Sem lógica de decremento/rollback.
- **D-03:** Em save de lote parcial (chunking/allSettled do FIX-05), marca uso **apenas das falas cujos prompts foram persistidos com sucesso**. Falas dos saves que falharam continuam disponíveis.
- **D-04 (locked por REQUIREMENTS):** Dedup é GLOBAL — qualquer página/persona, cross-session, em TODOS os paths de geração: bulk por páginas, persona-only e manual/random (`generateRandomPrompt` também precisa consumir o tracking, não só `generateSlotPrompt`).

### Pool check + repetição (SPK-03)

- **D-05:** Pool check calculado **por página/persona** antes da rodada: pool elegível = falas ativas do arquétipo+idioma com `use_count === 0`, comparado à quantidade pedida daquela página. O aviso bloqueante lista onde falta (ex.: "Página X: 3 falas únicas para 5 prompts").
- **D-06:** Ao confirmar "repetir": política **menos usada primeiro, empate por `last_used_at` mais antigo**. Nunca usadas são esgotadas antes de qualquer repetição.
- **D-07:** Ao NÃO confirmar: **gera só o que dá** com falas únicas (ex.: 3 de 5) e para. Alex completa depois (ex.: após gerar mais falas com IA). Não cancela a rodada inteira.

### Ordem de seleção + prioridade IA (SPK-04)

- **D-08:** "Falas IA geradas na rodada atual" = IDs salvos via "Gerar falas com IA" **na sessão atual do Bulk, mantidos em memória**. Fechou a tela, acabou a prioridade — viram falas normais (nunca usadas).
- **D-09:** Seleção em **camadas**: (1) IA da rodada → (2) nunca usadas → (3) repetidas (só com confirmação do D-06). Dentro de cada camada o sorteio continua **random** — preserva variedade. Ordenação "menos usada + mais antiga" só estrutura a camada de repetidas.
- **D-10:** Falas IA da rodada **respeitam os filtros de slot** (emoção, intensidade, arquétipo, idioma) — prioridade vale apenas entre as elegíveis do slot. Não furam a coerência de slot da v2.
- **D-11 (locked por REQUIREMENTS):** Fim do dedup furado cross-página — o set de falas usadas da rodada é **compartilhado entre todas as páginas** da rodada, não mais um Set por página.

### Claude's Discretion

- **SPK-05 (SYSTEM_PROMPT):** atualizar o prompt de `/api/generate-speeches` em `api/server.js` para gerar falas com CTA embutido variado usando `cta_type` (pergunta_ab, opiniao_direta, experiencia, desafio), peso menor em "desafio", sem keyword-CTAs. Persistir `cta_type` no save das falas IA.
- **SPK-06 (banner Speeches):** formato do banner de pool disponível + atalho "Gerar mais com IA" + categoria "pega" nos filtros. Reusar thresholds de cor decididos na Phase 18 (D-10): verde >200, amarelo 50–200, vermelho <50.
- **SPK-07 (auditoria GeneratedPrompts):** como exibir/filtrar a fala usada (`speech_id`) — hoje a tela não mostra nada da fala.
- **FIX-05 (chunking):** tamanho de chunk, allSettled, contagem "X de Y salvos" no Bulk (saveAll + save de falas IA) e Speeches.
- **UI do aviso bloqueante (SPK-03):** modal estilizado (sem `window.confirm`), consistente com o padrão da Phase 18/FIX-04.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements
- `.planning/REQUIREMENTS.md` §SPK — SPK-01..07 (critérios completos) + §FIX FIX-05 (chunking/allSettled)

### Schema (Phase 17)
- `.planning/phases/17-schema-v3-status-can-nico/` — planos 17-01..17-03 definem `last_used_at`, `use_count`, `cta_type` em `speeches` e o backfill (206 falas marcadas a partir de `generated_prompts.speech_id`)

### Código existente a preservar/estender (repo /home/alex/projects/prompt-factory/)
- `src/lib/promptEngine.js` (582 linhas) — `generateSlotPrompt` (cascata de seleção com `usedSpeechIds`, linhas ~316–506) e `generateRandomPrompt` (~516+, seleção própria com dedup por recentes da página); AMBOS precisam do dedup global
- `src/pages/BulkGenerator.jsx` (825 linhas) — dois loops de geração (persona-only ~linha 180, por páginas ~linha 264) cada um com seu próprio `usedSpeechIds`; `saveAll()` linha ~397 com `Promise.all` sem chunking; save de falas IA linha ~159 idem
- `src/pages/Speeches.jsx` (439 linhas) — modal "Gerar com IA" (`/api/generate-speeches`), filtros por categoria/intensidade, `pegaMode` já existe no payload de geração
- `src/pages/GeneratedPrompts.jsx` (195 linhas) — não exibe nada da fala hoje (SPK-07 é greenfield nesta tela)
- `api/server.js` — `SYSTEM_PROMPT` (linha ~79) e endpoint `/api/generate-speeches` (linha ~192); styleGuide já injeta `cta_types` (linha ~74)

### Carry-forward (Phase 18)
- `.planning/phases/18-fluxo-de-produ-o-queue-calendar-dashboard/18-CONTEXT.md` — D-10 (thresholds de cor do pool: verde >200, amarelo 50–200, vermelho <50); padrão de modal estilizado sem `window.confirm`; definição de "fala disponível" foi explicitamente deixada para esta fase

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `usedSpeechIds` (Set) já flui por parâmetro até `generateSlotPrompt` — o dedup global pode entrar semeando esse Set a partir do tracking PB (`use_count > 0`) em vez de mudar a assinatura do engine
- Cascata de seleção existente (emoção ∩ intensidade ∩ !used, com afrouxamento progressivo) — preservar; o dedup global entra como camada, não como reescrita
- `pegaMode` em Speeches — categoria "pega" já existe no fluxo de geração IA; SPK-06 só precisa expô-la nos filtros
- styleGuide com `cta_types` já injetado no SYSTEM_PROMPT — base para o SPK-05

### Established Patterns
- Dedup atual: persona-only começa com Set vazio (só intra-rodada); por páginas semeia com prompts da MESMA página dos últimos 7 dias — ambos serão substituídos pelo tracking global
- Cross-página furado confirmado: o Set é criado dentro do loop `for (const page of pagesToGenerate)` — uma fala pode sair em duas páginas na mesma rodada (D-11 corrige)
- `Promise.all` sem chunking nos saves (TODOs "Assumption A2" no código já anteveem chunking em lotes de 10)
- Optimistic mutation + inlineError (padrão Phase 18) para feedback de save

### Integration Points
- `saveAll()` do Bulk: após cada prompt salvo com sucesso, atualizar a speech correspondente (`last_used_at` + `use_count`) — atenção ao gotcha de updates PB (nunca injetar `owner` no body; ver memória PB filter/update gotchas)
- Pool check pré-geração no Bulk: precisa dos counts de falas elegíveis por página antes do loop de geração
- Sessão Bulk: estado em memória com IDs de falas IA recém-geradas (D-08) — conectar o fluxo "Gerar falas com IA" do Bulk (linha ~159) ao sorteio
- `generateRandomPrompt` (engine): substituir o dedup por recentes-da-página pelo dedup global

</code_context>

<specifics>
## Specific Ideas

- Aviso de pool por página no formato "Página X: N falas únicas para M prompts — repetir?"
- Prioridade IA é em camadas, não absoluta: a fala IA só vence se passar nos filtros do slot
- "Nunca mais é sorteada" é literal — sem janela de tempo, sem liberação por rejeição/delete

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 19-Falas: Tracking de Uso + CTA*
*Context gathered: 2026-06-12*
