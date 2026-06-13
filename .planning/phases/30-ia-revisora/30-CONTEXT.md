# Phase 30: IA Revisora - Context

**Gathered:** 2026-06-13
**Status:** Ready for planning

<domain>
## Phase Boundary

Um segundo agente LLM revisa **falas (speeches) e captions** geradas, produzindo **nota (0–10) + flag aprovar/rejeitar + justificativa**, persistidos em `generated_prompts` (`reviewer_pass`/`reviewer_score`/`reviewer_reason`). A revisão combina:
- **checagem determinística de palavras proibidas** (sem LLM), e
- **uma revisão LLM** que cobre repetição de fala (REVIEW-04) e coerência de contexto (REVIEW-05) numa única chamada estruturada.

Tem **toggle global** (REVIEW-01) e usa um **modelo dedicado configurável** via o slot `review` já existente em `ai_providers` (REVIEW-06). A revisão **nunca bloqueia o salvamento** (REVIEW-07).

**Em escopo:** página "Revisor IA" (toggle, lista de palavras proibidas, threshold, provider dedicado); seed do singleton `ai_reviewer_config`; lógica de revisão (determinística + LLM via `getActiveProvider('review')`); botão "Revisar pendentes"; badges de rejeição/pendente na ProductionQueue e GeneratedPrompts.
**Fora de escopo:** revisão de scenarios/outfits (pool curado manual — REQUIREMENTS); override manual de rejeição (→ v4.1); disparo automático em background ao salvar (decisão: disparo manual via botão).

</domain>

<decisions>
## Implementation Decisions

### Disparo da revisão (modelo de 2 camadas)
- **D-01:** Revisão em **duas camadas**. (a) **Palavras proibidas** = determinístico, roda **automático inline no save** (grátis, sem LLM). (b) **Revisão LLM** (nota/repetição/coerência) = roda só via **botão manual "Revisar pendentes"**. Motivação: Express **não tem fila de jobs** (fire-and-forget é frágil — perde em restart, sem retry, rajada no bulk) e controle de custo/timing de LLM (Alex é cost-conscious). Satisfaz REVIEW-07 trivialmente (review é passo separado, não toca o path de save).
- **D-02:** [Desvio consciente] Isso **suaviza o Success Criterion 4 do ROADMAP** (que descrevia disparo automático em background ao salvar). O "assíncrono/não-bloqueante" passa a significar: saves acontecem normalmente; a review LLM é um passo manual que processa os pendentes sem travar a UI. O badge aparece **após o clique** no botão, não após o save.
- **D-03:** O botão "Revisar pendentes" processa os itens com `reviewer_pass = null` (não-revisados) dos `generation_types` habilitados. **[Claude's discretion]** Recomendação: botão **global na página do Revisor IA** como home principal; um botão contextual na Queue/GeneratedPrompts é opcional. Confirmar no ui-phase/planning.

### Critério de aprovar/reprovar
- **D-04:** Flag aprovar/rejeitar = **threshold sobre a nota**: `reviewer_pass = (reviewer_score >= score_threshold)`. Transparente, ajustável sem mexer no prompt, determinístico dada a nota.
- **D-05:** `score_threshold` é **configurável** na página do Revisor → **campo aditivo novo** em `ai_reviewer_config` (migration aditiva nesta fase). Default **7**. (O schema da fase 26 não tinha esse campo — D-11 do 26-CONTEXT.)
- **D-06:** **Palavra proibida = reprovação terminal**: `reviewer_pass=false`, `reviewer_reason="palavra proibida: <termo>"`, e o item **não vai pro LLM** (economiza a chamada paga). A camada determinística tem precedência sobre a LLM.
- **D-07:** UX de badge (override manual fora de escopo — v4.1, é só informativo): **rejeitado** = badge vermelho com nota + justificativa (hover/click); **pendente** (`reviewer_pass=null`) = indicador sutil "não revisado" (sinaliza o que o botão ainda processa); **aprovado** = nada (ou check discreto). Aplicado na ProductionQueue e GeneratedPrompts.

### Palavras proibidas (REVIEW-03)
- **D-08:** Match **determinístico** (sem LLM): **word-boundary** + **case-insensitive** + **accent-insensitive** (espanhol). Ex.: "puta" bate em "Púta!"/"PUTA" mas **não** em "disputa". Evita falso-positivo; Alex adiciona plurais/variantes na lista conforme necessário.
- **D-09:** **Lista única** (`ai_reviewer_config.forbidden_words`) aplicada tanto a falas quanto a captions. Sem listas separadas por tipo.

### Checks semânticos (REVIEW-04 / REVIEW-05)
- **D-10:** **Uma única chamada LLM estruturada** por item → retorna `{score, reason}` cobrindo **repetição** (REVIEW-04) **e coerência** (REVIEW-05) juntas. Não há chamadas separadas por dimensão (custo). `temperature: 0` por padrão (REVIEW-06 / Success Criterion 5).
- **D-11:** **Repetição (REVIEW-04):** o revisor compara o item com as falas da **mesma página/feed**, **últimos `max_repetition_days` (=7, default da fase 26)**. Escopo por página (não global) — repetição importa dentro do mesmo personagem que os seguidores veem; menos ruído e tokens.
- **D-12:** **Coerência (REVIEW-05):** o revisor recebe o arquétipo/persona + slot/intensidade esperada como contexto para julgar se o item condiz. O desenho exato do prompt do revisor é do researcher.

### Claude's Discretion
- Local exato do botão "Revisar pendentes" (global vs contextual) — recomendação em D-03.
- **Onde** a checagem determinística de palavras proibidas roda (client no save lendo `forbidden_words` do PB com regra de match em JS, vs endpoint no Express) — decisão de implementação do researcher/planner. Lembrar: a review LLM **tem** que ser server-side (Express tem as API keys).
- **Alvo da review:** se os campos `reviewer_*` de `generated_prompts` são populados no próprio `generated_prompt` (que embute fala+caption) ou se a review mira itens das collections `speeches`/`captions` — confirmar no research (os campos `reviewer_pass/score/reason` ficam em `generated_prompts` por D-12 da fase 26, mas o escopo é speeches+captions).
- Contrato estruturado exato do retorno do revisor (json_object vs json_schema — depende do provider, ver degradação `json_object` da fase 28).
- Formato/tom da justificativa (`reviewer_reason`).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Definição da fase e requisitos
- `.planning/ROADMAP.md` §Phase 30 — goal + 5 success criteria (nota: SC4 suavizado por D-01/D-02 — disparo manual).
- `.planning/REQUIREMENTS.md` — semântica REVIEW-01..07; **escopo do revisor restrito a speeches + captions** (scenarios/outfits fora).
- `.planning/phases/26-schema-foundation/26-CONTEXT.md` — **schema do revisor já desenhado** (D-09/D-10/D-11/D-12): `ai_reviewer_config` singleton (`enabled`, `generation_types=["speeches","captions"]`, `provider_id`→`ai_providers`, `forbidden_words`, `max_repetition_days=7`), slot `review` no enum `generation_type`, e os 3 campos `reviewer_*` em `generated_prompts`. **Esta fase adiciona** `score_threshold` (D-05) e **semeia** o singleton.

### Pesquisa v4 (pitfalls e stack)
- `.planning/research/PITFALLS.md` — Pitfall 5 (revisora síncrona no path crítico — evitada por D-01) e Pitfall 6 (não-determinismo de palavras proibidas — evitado por D-08).
- `.planning/research/ARCHITECTURE.md` — fluxo de dados v4, secrets (keys só no env do Express), API rules das collections de config.
- `.planning/research/STACK.md` — PocketBase 0.38.2 / imagem coollabsio / volume `/app/pb_data`.

### Código (repo irmão `prompt-factory`)
- `/home/alex/projects/prompt-factory/api/server.js` — `getActiveProvider(type)` (fase 28: cache 60s, fallback OpenAI, degradação `json_object`); `VALID_GENERATION_TYPES` já inclui `'review'`. Onde a lógica de revisão (`reviewBatch`/endpoint) deve entrar.
- `/home/alex/projects/prompt-factory/src/pages/AIProviders.jsx` — CRUD de providers (já com tipo `review`); padrão para a página "Revisor IA".
- `/home/alex/projects/prompt-factory/src/pages/ProductionQueue.jsx` + `src/pages/GeneratedPrompts.jsx` — onde os badges de rejeição/pendente entram.
- `/home/alex/projects/prompt-factory/src/lib/storage.js` — API pública das collections; `ai_reviewer_config` é config global (sem `owner`, não entra em OWNED).

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `getActiveProvider('review')` (server.js, fase 28) — roteamento de provider dedicado ao revisor **já pronto**; só falta a lógica que o consome com `temperature: 0` + contrato estruturado.
- Página `AIProviders.jsx` / `AIReviewer.jsx` (planejada) + `useCollection` / `storage.js` — padrão de CRUD/config para a página "Revisor IA".
- Degradação `json_object` + validação pós-parse da fase 28 — reusar para o retorno estruturado `{score, reason}` do revisor.

### Established Patterns
- Config global admin-write / public-read (fase 26, D-13): `ai_reviewer_config` lido pelo Express sem token de usuário; escrita só admin.
- Cache TTL 60s no Express para ler config do PB (fases 27/28) — aplicar para ler `ai_reviewer_config` (toggle, threshold, palavras, provider).
- Badges/indicadores nas telas de produção (já há badge de status na Queue) — estender para revisão.

### Integration Points
- Express: novo endpoint/rotina de revisão consumindo `getActiveProvider('review')`; lê `ai_reviewer_config`.
- PocketBase: seed do singleton `ai_reviewer_config` + campo aditivo `score_threshold`.
- Client: botão "Revisar pendentes" (chama o Express); checagem determinística de palavras proibidas (local TBD — D-03/discretion); badges na Queue/GeneratedPrompts.

</code_context>

<specifics>
## Specific Ideas

- Modelo de 2 camadas (determinístico grátis no save + LLM caro sob demanda) foi escolha explícita do Alex por controle de custo de LLM.
- `temperature: 0` no revisor (Success Criterion 5).
- Match de palavras proibidas precisa lidar com **acentos do espanhol** (accent-insensitive) — D-08.

</specifics>

<deferred>
## Deferred Ideas

- **Override manual de rejeição** do revisor (Alex marcar um item rejeitado como ok) → v4.1 (já deferido na fase 26).
- **Disparo automático em background ao salvar** (fire-and-forget / sweep periódico) → considerado e rejeitado para v4.0 (D-01); poderia voltar numa fase futura se Express ganhar fila de jobs.
- Revisão de **scenarios/outfits** → fora de escopo permanente do revisor (pool curado manual, REQUIREMENTS).

### Reviewed Todos (not folded)
- `29-export-review-followups` (score 0.6 no match) — **não incorporado**: é follow-up do code review da fase 29 (export templates), domínio diferente; o match foi falso-positivo pela palavra "review".

</deferred>

---

*Phase: 30-ia-revisora*
*Context gathered: 2026-06-13*
