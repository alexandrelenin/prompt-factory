# Phase 23: Import Weuker (REF-02) - Context

**Gathered:** 2026-06-12
**Status:** Ready for planning

<domain>
## Phase Boundary

Avaliar o que mudou no gerador de prompts do **Weuker** (repo irmão) desde o último import (quick `260610-jg5`) e importar o que fizer sentido para a operação do Alex/Solange. Análise + import seletivo — opera em repo irmão (leitura) + deploy no PB de prod do Alex. Sem overlap de arquivo com nenhuma outra fase.

Entrega: `CONTENT-DIFF.md` documentado + itens aprovados deployados e verificados.
</domain>

<decisions>
## Implementation Decisions

### Escopo do diff a avaliar
- **D-01:** Avaliar **todas** as categorias de mudança desde quick `260610-jg5`:
  - **Lógica do gerador de prompt** (promptEngine/buildPrompt — técnicas, estrutura, campos de variação novos).
  - **Conteúdo** (personas, scenarios, speeches, outfits) — adaptado, não copiado cru.
  - **Features de UI/fluxo** (telas, modais, comportamentos de UX novos).
  - **Estudo de concorrentes do Weuker** (ver D-02).

### Estudo de concorrentes do Weuker
- **D-02:** Importar **técnica/aprendizado E dado cru de concorrente — mas só os refs que forem do nicho do Alex/Solange**. Descartar o resto da operação do Weuker. Respeita o constraint de não misturar operações, importando seletivamente apenas o relevante ao nicho.
- **D-03:** Alex já tem 373 `competitor_refs` próprios — qualquer ref importado é additivo e deduplicado contra o que já existe.

### Decisão por item e deploy
- **D-04:** Cada item do diff recebe decisão explícita: **importar / adaptar / descartar**, com justificativa registrada em `CONTENT-DIFF.md`.
- **D-05:** Fluxo de deploy: **documentar tudo em `CONTENT-DIFF.md` → Alex aprova item a item → só então deploy** no PB de prod. Controle antes de velocidade (evita importar lixo da operação do Weuker).
- **D-06:** Itens aprovados são deployados no **PocketBase de prod do Alex** (via admin/SDK) e **verificados no browser** após aplicação.

### Claude's Discretion
- Método de gerar o diff (git log/diff entre repos, comparação de coleções PB, leitura do quick anterior).
- Formato/estrutura interna do `CONTENT-DIFF.md` (desde que tenha decisão+justificativa por item).
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements & decisões
- `.planning/REQUIREMENTS.md` — REF-02 (l.50): diff do repo Weuker desde quick 260610, import seletivo incluindo estudo de concorrentes.
- `.planning/ROADMAP.md` §Phase 23 (l.219–234) — goal, success criteria (3 itens), parallel-safe com tudo.
- `.planning/PROJECT.md` — constraint **"Operação Alex apenas — nada que mistura dados ou usuários com a operação do Weuker"** (tensão central desta fase; resolvida por D-02).

### Repos
- `/home/alex/projects/prompt-factory/` — repo do Alex (destino do import; leitura para comparar).
- Repo do Weuker (irmão, separado) — fonte da análise. ⚠ Localizar o path/remote exato na pesquisa. Ver memória `weuker_repo_separation_and_server` (repos independentes; Weuker dev agora local; server em root@207.180.234.253 API porta 3050).
- Quick `260610-jg5` — baseline do último import; localizar o artefato/commit correspondente.

### Domínio (competitor refs)
- Memória `phase09_competitor_engine_done` — competitor_refs (373) + "Gerar com IA" já em prod; pipeline de refs existente.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- Coleções PB do Alex (`personas`, `scenarios`, `speeches`, `outfits`, `competitor_refs`) — destino dos imports.
- `promptEngine.js` (estabilizado nas Phases 19–21) — alvo se houver lógica nova do Weuker a adaptar; cuidar para não regredir a coerência v2/v3 já implementada.

### Established Patterns
- Deploy de dados no PB de prod via admin UI / SDK (memória `prod_pb_admin_credentials`); dedup contra registros existentes.
- Weuker e Alex têm repos/servidores independentes (memória `weuker_repo_separation_and_server`) — leitura do repo Weuker é segura, sem cross-deploy.

### Integration Points
- Itens de lógica importados entram em `promptEngine.js`/`buildPrompt` do Alex; conteúdo entra nas coleções PB; refs entram em `competitor_refs`.
</code_context>

<specifics>
## Specific Ideas

- Baseline do diff é o quick `260610-jg5` (não "tudo desde sempre") — só novidades desde aquele import.
- Filtro de nicho (Solange) é o critério de seleção tanto para conteúdo quanto para competitor refs crus.
</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 23-Import Weuker*
*Context gathered: 2026-06-12*
