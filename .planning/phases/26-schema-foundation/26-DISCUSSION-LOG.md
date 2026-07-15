# Phase 26: Schema Foundation - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-06-13
**Phase:** 26-schema-foundation
**Areas discussed:** Mecanismo de migration, Escopo de seed, Prompts padrão + restore, Shape reviewer/providers

---

## Mecanismo de migration

| Option | Description | Selected |
|--------|-------------|----------|
| pb_migrations/*.js no repo | Arquivos JS commitados, aplicados no boot; PB rastreia migrations → roda 1×, idempotente, versionado, reproduzível | ✓ |
| Admin UI + export snapshot | Criar à mão no admin UI e exportar snapshot JSON; aplicação em prod manual | |
| Script SDK one-off | Script Node rodado uma vez contra o PB de prod; imperativo, fora do deploy | |

**Seed local:**

| Option | Description | Selected |
|--------|-------------|----------|
| Mesma migration (schema+seed) | Um arquivo cria campos E semeia, upsert por chave natural; atômico | ✓ |
| Schema e seed separados | Migration de schema + migration de seed em arquivos distintos | |

**User's choice:** pb_migrations/*.js + schema e seed na mesma migration.
**Notes:** Pasta `pb_migrations` ainda não existe no app nem é montada no container coollabsio — marcado como ponto a resolver na pesquisa (D-03).

---

## Escopo de seed

| Option | Description | Selected |
|--------|-------------|----------|
| Mínimo enabler | Só ai_prompts ×5; outras 3 collections vazias (schema-only); fases 28/29/30 semeiam | ✓ |
| Enabler + revisor OFF | ai_prompts ×5 + ai_reviewer_config singleton enabled=false; providers/templates vazias | |
| Seed completo | Todas as 4 com defaults agora (provider OpenAI, reviewer OFF, template Flow) | |

**User's choice:** Mínimo enabler.
**Notes:** Nada na fase 26 lê as collections; evita semear dado que fase posterior redefine.

---

## Prompts padrão + restore-default

| Option | Description | Selected |
|--------|-------------|----------|
| Verbatim; veo3 = só bloco estático | 4 system prompts literais das constantes atuais; veo3_template recebe só o bloco estático; montagem fica no código (PROMPT-04) | ✓ |
| Verbatim; veo3 = template completo | Extrair toda a montagem do buildPrompt como string; quebra lógica condicional (pitfall) | |
| Placeholder agora | Seed com placeholder; fase 27 preenche; risco de regressão | |

**Restore:**

| Option | Description | Selected |
|--------|-------------|----------|
| Campo default_content imutável | ai_prompts = {key único, label, content, default_content}; restore = content←default_content client-side; dispensa is_active | ✓ |
| Registro is_default separado | 2 registros por key (imutável + ativo); dobra registros | |
| FALLBACK só no Express | PB não guarda o padrão; restore via endpoint; acopla ao backend | |

**User's choice:** Verbatim (veo3 = bloco estático) + campo default_content imutável.
**Notes:** Override do ARCHITECTURE.md (que propunha is_active/is_default bool em vez de default_content).

---

## Shape reviewer/providers

| Option | Description | Selected |
|--------|-------------|----------|
| Relation → ai_providers | ai_reviewer_config.provider_id aponta pra um registro de ai_providers; 'review' no enum generation_type; DRY | ✓ |
| Campos inline no reviewer_config | reviewer_base_url/model/env_key próprios; independente mas duplica shape | |

**Routing (generation_type):**

| Option | Description | Selected |
|--------|-------------|----------|
| Single-select + 'all' + 'review' | Enum speeches\|captions\|scenarios\|outfits\|review\|all; 1 tipo por registro; 'all' fallback | ✓ |
| Multi-select (json de tipos) | 1 registro cobre vários tipos numa lista json; match mais complexo | |

**User's choice:** Relation → ai_providers + single-select com 'review' e 'all'.
**Notes:** forbidden_words e generation_types ficam como json arrays (discrição). ai_reviewer_config e ai_providers só ganham schema nesta fase, sem seed.

---

## Claude's Discretion

- Tipos PB precisos (text vs editor), ordem dos campos, nomes finais dentro do decidido.
- Estratégia exata de upsert na migration JS.
- Posicionamento/mount de `pb_migrations` no container (D-03).
- Estrutura interna do json `parts` de export_templates (fase 30).
- Índices (unique em ai_prompts.key).

## Deferred Ideas

- Seed de ai_providers / ai_reviewer_config / export_templates → fases 28/29/30.
- Template "Flow Agent" padrão (EXPORT-07) → fase 30.
- Refactor buildPrompt template-driven completo → fora de escopo (pitfall).
- "Testar conexão", preview de template, override de rejeição → v4.1.
- Cache TTL 60s no Express (PROMPT-03) → fases 27/28.
