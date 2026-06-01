# Phase 5: Roles + API Rule Hardening - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-06-01
**Phase:** 5-roles-api-rule-hardening
**Areas discussed:** Poderes do funcionário, Acesso ao catálogo compartilhado, Criação de funcionário (onboarding), Rules como código vs admin UI

---

## Poderes do funcionário

### generated_prompts (SPEC §6.4 — blocking)
| Option | Description | Selected |
|--------|-------------|----------|
| Cria e opera os próprios | owner=self; edita/deleta só os seus; admin vê tudo | ✓ |
| Só opera os do admin | Não cria; só atualiza status dos prompts do Alex | |
| Cria os próprios + opera os do admin | Cria os seus E mexe no status dos do admin (fila compartilhada) | |

### Visibilidade de owned records (pages/personas/technical_specs)
| Option | Description | Selected |
|--------|-------------|----------|
| Funcionário só vê os próprios | Isolamento por owner; admin vê tudo | ✓ |
| Tudo compartilhado (operação única) | Workspace único entre admin e funcionário | |

### Admin CRUD total (ROLES-01)
| Option | Description | Selected |
|--------|-------------|----------|
| Sim, admin vê e gerencia tudo | Full CRUD em todas collections/usuários | ✓ |
| Admin também só vê os próprios | Ninguém vê de ninguém | |

**User's choice:** funcionário autônomo no próprio pipeline; isolamento por owner; admin soberano.
**Notes:** Resolve a decisão bloqueante SPEC §6.4 na recomendação do roadmap.

---

## Acesso ao catálogo compartilhado

### O que o funcionário pode fazer no catálogo (scenarios/outfits/speeches)
| Option | Description | Selected |
|--------|-------------|----------|
| Read-only — admin cura | Lê o catálogo inteiro; não cria/edita/deleta | ✓ |
| Read-write — funcionário também cura | Funcionário cria/edita itens do catálogo | |

### Operação única vs isolar catálogos (T-10-18/22)
| Option | Description | Selected |
|--------|-------------|----------|
| Sim, operação única | Todos compartilham o mesmo catálogo; correção = só escopar por role | ✓ |
| Não — preciso isolar catálogos | Campo de operação/visibilidade (quase multi-tenant) | |

**User's choice:** read-only para funcionário; operação única.
**Notes:** T-10-18/22 fecham via rules role-based, sem novo campo. Cuidado com T-10-16 (filtro por owner em collection ownerless retorna lista vazia).

---

## Criação de funcionário (onboarding)

### Como Alex cria funcionário
| Option | Description | Selected |
|--------|-------------|----------|
| Só pela admin UI do PB (/_/) | Registro em users via /_/, runbook documentado | (resolvido p/ Phase 5) |
| Tela de gestão de usuários in-app | Página /admin/users no app | ✓ (mas movido p/ fase nova) |

### Handoff de senha
| Option | Description | Selected |
|--------|-------------|----------|
| Senha temporária fora de banda | Alex define no /_/ e passa por canal seguro | (resolvido p/ Phase 5) |
| Forçar troca no primeiro login | must_change_password + redirect | ✓ (mas movido p/ fase nova) |

### Escopo (follow-up)
| Option | Description | Selected |
|--------|-------------|----------|
| Tudo na Phase 5 | rules + tela + force-change | |
| Phase 5 = rules; UI vira fase nova | Phase 5 enxuta no gate de segurança | ✓ |

### O que a tela /admin/users precisa (para a fase nova)
| Option | Selected |
|--------|----------|
| Criar funcionário | ✓ |
| Ativar/desativar (toggle active) | ✓ |
| Resetar senha | ✓ |
| Listar usuários | ✓ |

### Mecânica do force-change
| Option | Description | Selected |
|--------|-------------|----------|
| Campo must_change_password + redirect | Flag bool, RequireAuth redireciona p/ /change-password | ✓ |
| Outra abordagem | — | |

**User's choice:** Alex queria a tela in-app + force-change, mas concordou em separar numa fase nova para manter a Phase 5 focada no gate de segurança. Phase 5 usa onboarding via /_/ + handoff fora de banda no runbook.
**Notes:** Specs da tela e do force-change capturados em CONTEXT.md §Deferred para a fase futura.

---

## Rules como código vs admin UI

### Fonte de verdade
| Option | Description | Selected |
|--------|-------------|----------|
| pb_migrations/ no repo | Versionado, recuperável, revisável (SCHEMA-08) | ✓ |
| Admin UI + snapshot exportado | Edição visual, risco de dessincronizar | |

### Como aplicar em prod
| Option | Description | Selected |
|--------|-------------|----------|
| Script via API (como migrate.js) | Node idempotente, dry-run-first, sem rebuild | ✓ |
| Migration no boot do container | docker cp + restart (D-14) | |
| Você decide | Discrição do Claude | |

### Smoke tests por role (ROLES-09)
| Option | Description | Selected |
|--------|-------------|----------|
| Script Node em deploy/ contra prod | admin+funcionário tokens; asserta critérios #2-5 | ✓ |
| Você decide o harness | Discrição do Claude | |

**User's choice:** rules em pb_migrations/ (fonte de verdade) + script API idempotente dry-run-first para aplicar + smoke tests Node em deploy/.
**Notes:** Planner deve reconciliar migration e script para não dessincronizarem (definição canônica única).

---

## Claude's Discretion

- Sintaxe exata das 5 filter-strings por collection (derivada das decisões).
- Nomes/estrutura dos arquivos (rules migration, apply script, smoke test, runbook).
- Estratégia de seed/cleanup do funcionário de teste no smoke test.
- Quais itens da sidebar/rotas o role funcionário esconde (ROLES-08, UX only).

## Deferred Ideas

- Tela in-app /admin/users + must_change_password/force-change → **fase nova** (specs em CONTEXT.md).
- Self-service password reset por email → v2 (AUTH-V2-03).
- Isolamento multi-catálogo por operação → v2 (MT-V2-01).
- Captcha / rate-limit no /login → config de ops (PB v0.38 nativo), não deliverable de código salvo pedido do Alex.
