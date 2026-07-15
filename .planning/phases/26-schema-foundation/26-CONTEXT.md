# Phase 26: Schema Foundation - Context

**Gathered:** 2026-06-13
**Status:** Ready for planning

<domain>
## Phase Boundary

Criar as 4 novas collections de configuração no PocketBase de produção — `ai_prompts`, `ai_providers`, `ai_reviewer_config`, `export_templates` — e adicionar 3 campos opcionais do revisor em `generated_prompts`, de forma **aditiva e idempotente**, com **zero regressão** na geração existente. Enabler transversal da milestone v4.0: desbloqueia as fases de feature 27–30, mas não muda comportamento nenhum sozinho (nada na fase 26 ainda *lê* essas collections — o Express só passa a ler nas fases seguintes).

**Em escopo:** schema das 4 collections + 3 campos em `generated_prompts`; seed dos 5 registros de `ai_prompts`; mecanismo de migration idempotente.
**Fora de escopo:** seed das outras 3 collections; qualquer mudança em `api/server.js`, `promptEngine.js`, `exportUtils.js` ou nas páginas; UI nova; leitura das collections pelo Express/client.

</domain>

<decisions>
## Implementation Decisions

### Migration & idempotência
- **D-01:** Schema materializado via arquivos `pb_migrations/*.js` commitados no repo do app (`prompt-factory`), aplicados automaticamente no boot do container PocketBase. PB rastreia migrations aplicadas (tabela `_migrations`) → cada migration roda 1×, garantindo idempotência (critério 4) e reprodutibilidade num rebuild.
- **D-02:** Schema + seed na **mesma** migration (fluxo atômico por collection). O seed usa **upsert por chave natural** (`key` em `ai_prompts`) para nunca duplicar se a lógica reexecutar.
- **D-03:** [PITFALL — resolver na pesquisa] A pasta `pb_migrations` ainda **não existe** no app nem é montada no container `coollabsio/pocketbase` (entrypoint `pocketbase serve --http=0.0.0.0:8080`, sem `--migrationsDir`, workdir `/app`). Posicionar/montar a pasta para que o PB a leia no boot é ponto aberto que o researcher deve resolver (default do PB: lê `pb_migrations` no diretório do binário; aqui `/app`). Pode exigir um segundo mount no Coolify (validação antes de envio externo é obrigatória — ver constraint do projeto).

### Escopo de seed
- **D-04:** A fase 26 semeia **apenas `ai_prompts`** (5 registros). `ai_providers`, `ai_reviewer_config` e `export_templates` nascem **schema-only** (sem registros). Cada fase de feature (28/29/30) semeia seus próprios defaults. Justificativa: nada na fase 26 lê essas collections, e isso evita semear dado que uma fase posterior redefine (template Flow, defaults do revisor).

### ai_prompts (schema + conteúdo)
- **D-05:** Campos de `ai_prompts`: `key` (text, **ÚNICO** — `speeches|captions|scenarios|outfits|veo3_template`), `label` (text), `content` (text editável), `default_content` (text **imutável**, cópia de fábrica). **Sem `is_active`/`is_default`** — 1 registro por key torna ambos desnecessários. **[Override do ARCHITECTURE.md, que propunha `is_active`/`is_default` bool.]**
- **D-06:** Conteúdo semeado = **verbatim** do código de prod atual (zero mudança de comportamento, critério 5). Fonte: as 4 constantes `SYSTEM_PROMPT*` em `prompt-factory/api/server.js` (speeches/captions/scenarios/outfits) e o bloco de instrução **estática** do veo3 em `prompt-factory/src/lib/promptEngine.js`.
- **D-07:** [PITFALL] `veo3_template` recebe **apenas o bloco de instrução estática** hoje hardcoded (instruções do agente / regras negativas / labels), **não** a montagem completa do `buildPrompt`. A estrutura de montagem condicional (leanMode, companion, handle do Flow Character) permanece no código (PROMPT-04). Extrair a montagem inteira como template quebra a lógica condicional.
- **D-08:** Restore-default (PROMPT-02) = **client-side puro**: `content ← default_content`. Não depende de constante hardcoded no client nem de endpoint do Express.

### ai_providers / ai_reviewer_config (schema; sem seed nesta fase)
- **D-09:** `ai_providers`: `name` (text), `base_url` (text), `model` (text), `env_key_name` (text — nome da env var no Express, **nunca a key** — MODEL-03), `generation_type` (select **único**: `speeches|captions|scenarios|outfits|review|all`), `is_active` (bool). API keys nunca entram no PB.
- **D-10:** Slot do modelo revisor (REVIEW-06) = relation `ai_reviewer_config.provider_id → ai_providers`. O valor `review` no enum `generation_type` permite criar um provedor dedicado à revisão. Reusa o shape de provider (DRY) — um único modelo de provedor.
- **D-11:** `ai_reviewer_config` (singleton — 1 registro quando semeado na fase 29): `enabled` (bool), `generation_types` (json array — escopo de revisão; default na fase 29 = `["speeches","captions"]` por causa do escopo restrito em REQUIREMENTS, **não** scenarios/outfits), `provider_id` (relation → `ai_providers`), `forbidden_words` (json array — match determinístico, REVIEW-03), `max_repetition_days` (int, default 7).

### generated_prompts (campos aditivos)
- **D-12:** +3 campos **opcionais** (nullable, default null): `reviewer_pass` (bool), `reviewer_score` (int 0–10), `reviewer_reason` (text). Registros existentes não afetados (critério 3). Migration aditiva, zero regressão.

### API rules
- **D-13:** As 4 collections de config seguem o padrão **admin-write / public-read** (igual a `scenarios`/`outfits`): List/View público para o Express ler config **sem** token de usuário; Create/Update/Delete só admin (`@request.auth.role = 'admin'`). ARCHITECTURE.md §pitfalls recomenda List/View = `''` (público) pois são textos de instrução/metadados não sensíveis (sem keys). [Confirmar a regra exata na pesquisa — o Express lê sem Bearer de usuário.]

### Claude's Discretion
- Tipos PB precisos (text vs editor), ordem dos campos, e nomes finais de campo dentro do que foi decidido acima.
- A estratégia exata de upsert na migration JS (filter por `key` → create-or-update).
- Onde/como posicionar e montar `pb_migrations` no container (researcher resolve — D-03).
- Estrutura interna do json `parts` de `export_templates` — definida na fase 30, não agora.
- Índices (ex.: unique em `ai_prompts.key`).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Design do schema v4 (fonte primária)
- `.planning/research/ARCHITECTURE.md` — schema completo das 4 collections + campos do revisor em `generated_prompts`, API rules, fluxo de dados, decisão de secrets. **Nota:** a discussão sobrescreveu o shape de `ai_prompts` (ver D-05: `default_content` em vez de `is_active`/`is_default`).
- `.planning/ROADMAP.md` §Phase 26 — os 5 success criteria que definem "pronto".
- `.planning/REQUIREMENTS.md` — semântica dos campos (PROMPT/MODEL/REVIEW/EXPORT); **escopo do revisor restrito a speeches+captions** (scenarios/outfits fora — pool curado manual).

### Pitfalls & stack
- `.planning/research/PITFALLS.md` — armadilhas de integração v4.
- `.planning/research/STACK.md` — PocketBase 0.38.2, imagem `coollabsio/pocketbase`, volume `/app/pb_data`, nota sobre `pocketbase migrate collections`.

### Fonte do conteúdo de seed (repo irmão `prompt-factory`)
- `/home/alex/projects/prompt-factory/api/server.js` — as 4 constantes `SYSTEM_PROMPT*` (texto de fábrica verbatim de speeches/captions/scenarios/outfits).
- `/home/alex/projects/prompt-factory/src/lib/promptEngine.js` — `buildPrompt` + bloco de instrução estática do veo3 (fonte do `veo3_template`, só o bloco estático — D-07).
- `/home/alex/projects/prompt-factory/src/lib/storage.js` — API pública das 5 funções + `OWNED` set (as novas collections **não** entram em OWNED: não têm campo `owner`).

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `storage.js` (5 funções: getCollection/getById/addItem/updateItem/deleteItem) — consome as novas collections sem mudança. As páginas de feature usarão essas mesmas funções.
- Padrão de API rule admin-write / auth-read já em uso em `scenarios`/`outfits` — replicar para as 4 novas collections (D-13).

### Established Patterns
- `OWNED` set em `storage.js`: collections com `owner` recebem injeção automática. As 4 novas são config global (sem `owner`) → **não** adicionar ao OWNED.
- PocketBase é singleton (`pb.js`) — sem mudança nesta fase.

### Integration Points
- Nesta fase: nenhuma. Só schema + dados no PB. O Express e o client continuam intocados (zero regressão, critério 5). As integrações reais (Express lê `ai_prompts`/`ai_providers`/`ai_reviewer_config`; client lê `export_templates`) acontecem nas fases 27–30.

</code_context>

<specifics>
## Specific Ideas

Memórias de projeto relevantes para a migration JSVM (o researcher/planner deve aplicar):
- **PocketBase JSVM field objects:** `new Collection({fields:[]})` exige objetos plain `{name,type,...}`; passar `new XField(...)` aninhado é silenciosamente descartado. `.fields.add(new XField(...))` numa collection existente funciona.
- **coollabsio data dir:** volume em `/app/pb_data` (não `/pb/pb_data`); o entrypoint não tem `--dir`.
- **PB filter/update gotchas:** updateRule rejeita `owner` no body do update (404); filtros de data precisam de range de dia.

</specifics>

<deferred>
## Deferred Ideas

- Seed dos defaults de `ai_providers` / `ai_reviewer_config` / `export_templates` → fases 28 / 29 / 30.
- Template "Flow Agent" padrão que preserva o formato atual (EXPORT-07) → fase 30.
- Refactor de `buildPrompt` para template-driven completo → fora de escopo permanente (PITFALL, D-07).
- "Testar conexão" do provedor, preview de template renderizado, override manual de rejeição do revisor → v4.1 (Future Requirements em REQUIREMENTS.md).
- Cache TTL de 60s no Express para ler prompts/providers (PROMPT-03) → fases 27/28.

None pendente que pertença a esta fase.

</deferred>

---

*Phase: 26-schema-foundation*
*Context gathered: 2026-06-13*
