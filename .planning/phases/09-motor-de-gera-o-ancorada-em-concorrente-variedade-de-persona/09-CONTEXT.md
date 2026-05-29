# Phase 9: Motor de geração de falas ancorada em concorrente - Context

**Gathered:** 2026-05-29
**Status:** Ready for planning
**Source:** Discussão multi-ângulo nesta sessão (decisões travadas com o Alex)

<domain>
## Phase Boundary

**User story:** As a operador do prompt-factory, I want to gerar falas novas ancoradas em hooks de concorrente que comprovadamente viralizam, so that meus Reels engajem mais sem copiar conteúdo de ninguém.

**Dentro do slice MVP (Phase 9):**
1. Collection PocketBase `competitor_refs` (inteligência de mercado/referência, NÃO publicação).
2. Importar o dataset PRONTO do Weuker (331 descrições + 48 transcrições) para essa collection — uma vez, como bootstrap.
3. Feature "Gerar com IA com contexto de concorrente" na página **Speeches**: envia ~80 refs como contexto de estilo ao `/api/generate-speeches` e GERA falas NOVAS no mesmo tom, salvando via storage.js async.

**Fora do slice (fases futuras, NÃO planejar agora):**
- Criar personas próprias distintas (conserta "repete personagem") — fase nova.
- Modal "Importar Concorrente" (upload de `reels_data.json`) + geração de Scenarios + endpoint `/api/generate-scenarios` — fase nova.
- Re-scrape próprio (usar o dataset do Weuker como bootstrap por enquanto).
</domain>

<decisions>
## Implementation Decisions (LOCKED)

### Originalidade (regra inegociável — risco Meta 2025/2026)
- Falas geradas devem ser **NOVAS**, nunca cópia verbatim das refs. O prompt da IA usa as refs como CONTEXTO DE ESTILO, e instrui explicitamente "gere falas inéditas no mesmo tom, não copie".
- NÃO importar as 150 falas do Weuker como conteúdo publicável. NÃO usar nomes/personas dele.
- `competitor_refs` é dado interno de referência (inteligência de mercado), nunca vai direto para publicação.

### Collection `competitor_refs`
- Campos: `text` (text), `type` (select: `description` | `transcription`), `source` (text), `imported_at` (date).
- Seguir o modelo de owner/API-rules do projeto (consistente com as demais collections da migração). Decisão de owner-scoped vs compartilhado: seguir o precedente de `scenarios` (SPEC §6.3 — scenarios são compartilhados); tratar refs como dado de referência compartilhado dentro da operação Alex. Planner deve confirmar contra a convenção real do schema atual.
- Schema-as-code: adicionar em `pb_migrations/` (mesmo padrão das 8 collections existentes).

### Import do dataset
- Fonte: `/home/alex/projects/_weuker-snapshot-20260529/src/lib/competitorRefs.js` (331 `description` + 48 `transcription`; descrições aparecem em PT, transcrições em ES).
- Script one-shot idempotente espelhando o padrão do Phase 4 (`deploy/migration/migrate.js`): dry-run, idempotência por chave estável (ex.: hash do `text`), log por execução.

### Feature "Gerar com IA"
- Backend: estender `/api/generate-speeches` (Express, `prompt-factory/api/server.js`) para aceitar `competitorRefs` no body como contexto; manter OpenAI gpt-4o-mini.
- Frontend: botão "Gerar com IA" em `prompt-factory/src/pages/Speeches.jsx` que busca ~80 refs de `competitor_refs` via storage.js async, chama o endpoint, e salva as falas geradas com `Promise.all` (padrão Phase 3 — `requestKey:null` nas mutações, cuidado com auto-cancel do SDK).

### Claude's Discretion
- Formato exato do prompt da IA (desde que force originalidade).
- Quantidade exata de refs enviadas como contexto (~80 é referência, ajustável por limite de token).
- Estrutura do botão/loading/erro na UI (seguir os state components existentes: LoadingState/ErrorState).
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Convenções do projeto (este repo de planejamento)
- `.planning/ROADMAP.md` (seção Phase 9) — escopo e fronteira
- `SPEC.md` — convenções de collections/schema e decisões (ex.: §6.3 scenarios compartilhados)
- `deploy/migration/migrate.js` + `deploy/migration/README.md` — padrão de script de import idempotente (Phase 4)
- `pb_migrations/` (schema-as-code das 8 collections existentes)

### Código do app (repo IRMÃO — onde o trabalho é implementado)
- `/home/alex/projects/prompt-factory/src/lib/storage.js` — wrapper async PocketBase (API pública a preservar)
- `/home/alex/projects/prompt-factory/api/server.js` — endpoint `/api/generate-speeches` atual (OpenAI gpt-4o-mini)
- `/home/alex/projects/prompt-factory/src/pages/Speeches.jsx` — página alvo da feature
- `/home/alex/projects/prompt-factory/src/lib/pb.js` — singleton PocketBase

### Referência do Weuker (LER para adaptar, NÃO copiar)
- `/home/alex/projects/_weuker-snapshot-20260529/src/lib/competitorRefs.js` — o dataset a importar
- `/home/alex/projects/_weuker-snapshot-20260529/src/pages/Speeches.jsx` — implementação de referência da feature (é localStorage sync; adaptar para async)
- `/home/alex/projects/_weuker-snapshot-20260529/LEVANTAMENTO-WEUKER-20260529.md` — levantamento completo
</canonical_refs>

<specifics>
## Specific Ideas

- Estrutura de cada ref no dataset do Weuker: `{ text, type: 'description'|'transcription', source: 'Corazones que Conectan', imported_at: ISO }`.
- O app do Weuker tinha um bug: `/api/generate-scenarios` é chamado mas não existe no server (404) — fora do slice, mas anotado para a fase de Scenarios.
- Atenção ao idioma: as `description` no dataset estão em PT (legendas traduzidas), `transcription` em ES (falas). O alvo de geração são falas em **espanhol**.
</specifics>

<deferred>
## Deferred Ideas

- Personas próprias visualmente distintas (3–10) — barreira #1 contra "repete personagem". Fase nova.
- Modal "Importar Concorrente" (upload reels_data.json, limpa hashtags, preview) — fase nova.
- Geração de Scenarios com IA + criar endpoint `/api/generate-scenarios`. Fase nova.
- Re-scrape próprio (reels mais recentes/outros concorrentes) para divergir do pool do Weuker.
</deferred>

---

*Phase: 09-motor-de-gera-o-ancorada-em-concorrente-variedade-de-persona*
*Context gathered: 2026-05-29 via discussão multi-ângulo (sessão)*
