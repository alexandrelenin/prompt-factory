# Phase 10: Des-Weukerização + Engine de Geração Competitor-Informed - Context

**Gathered:** 2026-05-30
**Status:** Ready for planning

<domain>
## Phase Boundary

**User story:** As a operador do prompt-factory, I want toda a geração (cenários, falas, legendas) rodar sobre assets próprios filtrados por arquétipo e ancorados em padrões estruturados do concorrente de sucesso, so that os Reels parem de misturar conteúdo legado do Weuker com personas novas e ganhem qualidade consistente.

**Diagnóstico que motiva a fase (prod, 2026-05-30):** só as personas foram refeitas own-first (11 latinos P01–P11 `active`); scenarios (165: 150 sem `persona_id`), outfits (45: 100% Weuker, 17 ligados às personas americanas mortas) e speeches (597: 590 legado, `persona_id`=0 em todos) ainda são acervo Weuker. Os 373 `competitor_refs` (1 fonte "Corazones que Conectan") só alimentam a geração de speeches — crus, 80 linhas aleatórias — e são ignorados por scenarios/captions. Captions têm caminho duplo: templates hardcoded em `promptEngine.js` + caminho AI em `/api/generate-captions`.

**Dentro do escopo (4 frentes):**
1. **Limpeza barata** (pode sair em paralelo via gsd-quick): apagar as 10 personas americanas `inactive`; tratar os ~15 scenarios + ~17 outfits ligados a elas.
2. **Schema:** dimensão de compatibilidade por arquétipo (enum) em personas + scenarios/outfits/speeches.
3. **Engine:** destilar os 373 refs num style-guide estruturado (uma vez) + injetar em scenarios+speeches+captions; unificar captions no caminho AI (remover templates fixos de `promptEngine.js`); ajustar a geração para o modelo de catálogo compartilhado filtrado por arquétipo (em vez de salvar com `persona_id`).
4. **Regeneração do pool** competitor-informed, tageado por arquétipo, até o mínimo por arquétipo, aposentando o acervo Weuker.

**Fora do escopo (não planejar agora):**
- Coletar novos concorrentes / re-scrape (decisão: usar os 373 refs atuais).
- Fases 5 (roles), 6 (realtime), 8 (CF Access) — independentes.
- Refazer outra vez as personas (já estão own-first).
</domain>

<decisions>
## Implementation Decisions

### Estratégia macro (travadas na sessão — NÃO reabrir)
- **D-01 — Estratégia HÍBRIDA:** apagar o legado morto-óbvio já (10 personas americanas `inactive` + tratar seus assets ligados), depois subir o engine e regenerar. Não é clean-slate total nem incremental puro.
- **D-02 — Modelo CATÁLOGO COMPARTILHADO + FILTRO:** scenarios/outfits/speeches são pool global; a geração filtra por compatibilidade de arquétipo. `persona_id` passa a opcional/legado (deixa de ser o eixo). **Reverte a escolha do quick B-02** (que salvava cenários com `persona_id` por persona) — o engine atual precisa migrar para tag de arquétipo.
- **D-03 — Concorrente: usar os 373 refs atuais + ESTRUTURAR.** Não coletar mais fontes. 1 fonte ("Corazones que Conectan").

### Taxonomia de arquétipo
- **D-04 — Enum fixo de arquétipos.** Campo `select` curado (ex.: ranchero, médico, capitão, carpinteiro, empresário…) tanto nas **personas** quanto nos **assets** (scenarios/outfits/speeches). Geração casa por **match exato** persona.arquétipo → asset.arquétipo. O prompt do B-02 já trabalha esse conceito (arquétipo→cenário coerente); formalizar como campo.
- O conjunto exato de valores do enum é trabalho de planejamento (derivar dos 11 personas P01–P11 + arquétipos reais de uso). Planner deve propor a lista fechada.

### Destino do acervo legado
- **D-05 — Gerar-novo-e-aposentar.** O legado Weuker vira `inactive` (NÃO deletado de imediato); a geração filtra só `active`. Deleta de fato quando o pool novo cobre o arquétipo equivalente. App nunca fica magro; rollback fácil.
- **D-06 — Assets das personas mortas:** os ~15 scenarios + ~17 outfits ligados às 10 personas americanas → **desvincular** (`persona_id`→vazio) **e** marcar `inactive`. Não deletar cegamente.

### Forma do sinal do concorrente
- **D-07 — Artefato destilado pré-computado.** Rodar UMA vez uma extração (LLM) sobre os 373 refs → um **style-guide estruturado** (padrões de hook, tipos de CTA, gatilhos de comentário, arco emocional) salvo **versionado no repo do app** (formato exato = discrição do planner: JSON/MD). Injetado como **system-prompt** em scenarios+speeches+captions. Barato em runtime, revisável, determinístico.
- **D-08 — Regra de originalidade (inegociável, herdada da Phase 9 / risco Meta):** o style-guide destila PADRÕES, nunca textos. Geração produz conteúdo NOVO no mesmo tom; nunca cópia verbatim das refs. Atenção ao idioma: `description` em PT, `transcription` em ES; alvo de geração é sempre **espanhol**.

### Alvo de volume do pool
- **D-09 — Mínimo por arquétipo.** "Pronto" = todo arquétipo `active` atinge um piso (referência inicial: ~8–12 scenarios, ~4–6 outfits, ~20–30 speeches por arquétipo; números a calibrar no plano). Não é alvo só global nem regen ilimitada.

### Claude's Discretion
- Formato/arquivo exato do style-guide destilado (JSON vs MD; onde no repo).
- Formato exato dos prompts da IA (desde que forcem originalidade — D-08).
- Mecânica de "aposentar e deletar" (script vs UI; quando o gate de cobertura dispara).
- Captions: ao remover os templates fixos de `promptEngine.js`, a geração passa a depender do caminho AI (`/api/generate-captions`). Decidir fallback (online-only vs degradação) — preferência por consistência com o resto do engine.
- Números finais do enum de arquétipos e dos pisos de volume (D-04, D-09).
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Convenções do projeto (este repo de planejamento)
- `.planning/ROADMAP.md` (seção Phase 10) — escopo, decisões travadas, 4 frentes
- `.planning/phases/09-motor-de-gera-o-ancorada-em-concorrente-variedade-de-persona/09-CONTEXT.md` — precedente do engine competitor (schema `competitor_refs`, regra de originalidade, nuance de idioma PT/ES)
- `SPEC.md` — convenções de collections/schema (ex.: §6.3 scenarios compartilhados — consistente com D-02)
- `pb_migrations/` — schema-as-code das collections existentes (padrão para adicionar o campo arquétipo)
- `deploy/migration/migrate.js` — padrão de script one-shot idempotente (para a regen/limpeza, se via script)

### Código do app (repo IRMÃO — onde o trabalho é implementado): `/home/alex/projects/prompt-factory/`
- `src/lib/storage.js` — wrapper async PocketBase; conjunto `OWNED` (scenarios é compartilhado, sem owner)
- `src/lib/pb.js` — singleton PocketBase (autoCancellation off, 401 interceptor)
- `src/lib/promptEngine.js` — **caminho de captions hardcoded a remover** (`captionTemplates`)
- `api/server.js` — endpoints `/api/generate-speeches` (usa competitorRefs cru), `/api/generate-scenarios` (usa persona, salva persona_id — migrar p/ arquétipo), `/api/generate-captions` (gpt-4o-mini)
- `src/pages/Scenarios.jsx` — geração por persona (B-02) a adaptar p/ catálogo+filtro
- `src/pages/Speeches.jsx` — usa `competitor_refs` (busca 80 random) a migrar p/ style-guide destilado
- `src/pages/Personas.jsx`, `src/pages/Outfits.jsx` — alvos do campo arquétipo
- `src/pages/BulkGenerator.jsx` / `src/pages/PromptGenerator.jsx` — montagem persona+scenario+outfit+speech; onde o filtro por arquétipo entra

### Referência do Weuker (LER para contexto, NÃO copiar)
- `/home/alex/projects/_weuker-snapshot-20260529/src/lib/competitorRefs.js` — dataset-fonte dos 373 refs (já importado em prod)

### Acesso a dados de prod (para inventário/limpeza/regen)
- PB: `https://pb.institutosintonia.com.br` — credenciais em memória `prod-pb-admin-credentials` + `deploy/migration/.env` (gitignored)
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- **Engine de geração AI já existe** (`api/server.js`): `/api/generate-speeches` e `/api/generate-scenarios` (gpt-4o-mini, padrão batch+anti-repetição). Estender, não recriar.
- **Padrão "Gerar com IA"** já implementado em Speeches.jsx e Scenarios.jsx (modal inline, busca refs, salva async com `requestKey:null`). Replicar para captions/outfits se preciso.
- **`competitor_refs` (373)** já em prod — fonte para o passo de destilação (D-07).
- **Schema-as-code** (`pb_migrations/`) é o padrão para adicionar o campo `select` de arquétipo.

### Established Patterns
- **storage.js `OWNED` set:** scenarios já é compartilhado sem owner — alinhado com D-02. Outfits/speeches HOJE estão em `OWNED` (com owner); o modelo de pool compartilhado pode exigir revisão dessa decisão (planner confirma contra API rules / SPEC §6.3).
- **Mutações em massa:** sempre `requestKey:null` (bug "Salvar Todos saves only 3" — auto-cancel do SDK).
- **Originalidade (Phase 9):** prompt força conteúdo inédito; nunca importar/publicar texto de concorrente.

### Integration Points
- Campo `archetype` (enum) novo em personas + scenarios + outfits + speeches → migração de schema.
- Backfill: tagar o acervo existente com arquétipo (ou marcar `inactive` no caso Weuker, D-05).
- Style-guide destilado → novo input de system-prompt nos 3 endpoints de geração.
- Filtro por arquétipo na montagem do prompt final (BulkGenerator/PromptGenerator).
</code_context>

<specifics>
## Specific Ideas

- Arquétipo ≈ profissão/cenário coerente: o prompt do B-02 já exemplifica "ranchero→campo, médico→clínica, capitão→porto, carpinteiro→oficina".
- O style-guide deve capturar o que faz "Corazones que Conectan" engajar: estrutura de hook, tipo de CTA (pergunta/etiquetar/comentar palavra), gatilho de comentário, arco emocional — não as frases em si.
- Bug herdado anotado na Phase 9: o app do Weuker chamava `/api/generate-scenarios` inexistente (404) — no nosso já existe (B-02), ok.
</specifics>

<deferred>
## Deferred Ideas

- Coletar concorrentes adicionais / re-scrape próprio para diversificar o sinal além de "Corazones que Conectan" — fase futura (explicitamente fora por D-03).
- Modal "Importar Concorrente" (upload de novos datasets) — já existe parcial (`ImportCompetitorModal.jsx`); expansão fica fora.
- Métricas de engajamento real por arquétipo (loop de feedback do que performou) — fase futura.

None — discussion stayed within phase scope (itens acima são extensões reconhecidas, não desvios).
</deferred>

---

*Phase: 10-des-weukeriza-o-engine-de-gera-o-competitor-informed*
*Context gathered: 2026-05-30*
