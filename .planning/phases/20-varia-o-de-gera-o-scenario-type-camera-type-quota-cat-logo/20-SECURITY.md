---
phase: 20
slug: varia-o-de-gera-o-scenario-type-camera-type-quota-cat-logo
status: verified
threats_open: 0
asvs_level: 1
created: 2026-06-12
---

# Phase 20 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Migration JSVM → PocketBase | Código executa dentro do processo PB com acesso total ao DB — não exposto a input externo | Schema DDL only |
| server.js SYSTEM_PROMPT → OpenAI API | Prompt estático, sem interpolação de input de usuário no SYSTEM_PROMPT novo | Static instruction text |
| Form state → PocketBase API | Valores de select (archetype, scenario_type, camera_type) são opções fixas do frontend — sem texto livre que o usuário possa injetar nos selects | Enum strings |
| BulkGenerator → promptEngine (buildPrompt) | Parâmetros passados em memória (scenario, technicalSpec, speech) — sem input direto de usuário | In-memory objects |
| PocketBase → promptEngine | scenario.speaker lido do banco — valor é enum validado pelo SelectField do PB | Enum string (main/companion) |
| Script (dev) → PocketBase prod | Auth via credenciais de superuser em variáveis de env — nunca hardcoded no source | Admin credentials via env |
| Script (dev) → Claude API | Classificação de textos de cenários — sem PII, sem segredos no payload | Scenario text (non-PII) |
| BulkGenerator → promptEngine | Parâmetros passados em memória; scenariosForSlot é subset do array já carregado do PB — sem input externo | In-memory filtered array |

---

## Threat Register

| Threat ID | Category | Component | Disposition | Mitigation | Status |
|-----------|----------|-----------|-------------|------------|--------|
| T-20-01-01 | Tampering | Migration 1700000014 — SelectField speaker | mitigate | `1700000014_speaker_field.js:40` — `getByName("speaker")` guard; `:45` — `required: false` (explicit comment) | closed |
| T-20-01-02 | Tampering | camera_type values update — remoção dos underscores | accept | Operação schema-only em 4 registros de configuração; rollback disponível via down function | closed |
| T-20-01-03 | Information Disclosure | server.js SCENARIO_SYSTEM_PROMPT — instrução de classificação | accept | Instrução é texto estático sem segredos; não interpola dados de usuário | closed |
| T-20-01-SC | Tampering | npm/pip/cargo installs (plan 01) | accept | Nenhum pacote novo neste plano | closed |
| T-20-02-01 | Tampering | Scenarios.jsx — campo scenario_type no payload | mitigate | `Scenarios.jsx:292-297` — `<select>` com 4 opções fixas; `:113` — AI output validado contra `VALID_SCENARIO_TYPES` antes do PATCH | closed |
| T-20-02-02 | Tampering | TechnicalSpecs.jsx — campo camera_type no payload | mitigate | `TechnicalSpecs.jsx:128-134` — `<select>` com 5 opções fixas (standard/companion/dialogue/walk/vehicle) | closed |
| T-20-02-03 | Tampering | Scenarios.jsx — generateAiScenarios allSettled | accept | Save de lote usa `addItem` via SDK autenticado; falhas individuais capturadas e contadas, sem silenciar erros críticos | closed |
| T-20-02-SC | Tampering | npm/pip/cargo installs (plan 02) | accept | Nenhum pacote novo neste plano | closed |
| T-20-03-01 | Tampering | buildPrompt — scenario.speaker | mitigate | `promptEngine.js:154` — `speakerIsCompanion = isCompanion && scenario?.speaker === 'companion'` — strict equality; undefined/null/'main' sempre caem no default | closed |
| T-20-03-02 | Tampering | pickCompatibleTechSpec — fallback substring | accept | Fallback é para transição (specs com camera_type=''); após preenchimento manual das 4 specs, código-morto nunca atingido. Sem surface de injeção. | closed |
| T-20-03-03 | Information Disclosure | companionBlock — texto "sem identidade fixa" | accept | Instrução anti identity-drift é texto estático, sem dados de usuário interpolados | closed |
| T-20-03-SC | Tampering | npm/pip/cargo installs (plan 03) | accept | Nenhum pacote novo neste plano | closed |
| T-20-04-01 | Information Disclosure | retag-scenarios.mjs — credenciais PB em env vars | mitigate | `retag-scenarios.mjs:57-61` — credenciais lidas de `process.env`; hard exit (`process.exit(1)`) se ausentes; sem valores hardcoded | closed |
| T-20-04-02 | Tampering | PATCH em lote de 456 registros — scenario_type | mitigate | `retag-scenarios.mjs:66` — `VALID_TYPES = new Set([...])` com 4 valores; `:82-84` — inválido → fallback `'solo'`; `:132-134` — skip se `scenario_type` já definido e sem `--force` | closed |
| T-20-04-03 | Denial of Service | Batches de 20 → 23 chamadas Claude API | accept | Volume baixo (< $0.10 estimado). Batches sequenciais com await (não Promise.all) respeitam rate limits | closed |
| T-20-04-SC | Tampering | npm/pip/cargo installs (plan 04) | accept | @anthropic-ai/sdk é dev dep do script standalone; não entra no bundle do app | closed |
| T-20-05-01 | Tampering | BulkGenerator quota — pool pre-filtering | accept | Pool derivado de cenários já autenticados via PB SDK; nenhum input do usuário determina o pool. Fallback gracioso com pool vazio → pool completo | closed |
| T-20-05-02 | Denial of Service | nonSoloPool/soloPool recalculados por slot | accept | Catálogo < 500 itens; filter() O(n) imperceptível na prática | closed |
| T-20-05-SC | Tampering | npm/pip/cargo installs (plan 05) | accept | Nenhum pacote novo neste plano | closed |

*Status: open · closed*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-20-01 | T-20-01-02 | Operação schema-only em 4 registros de configuração; rollback disponível via down function | alex@institutosintonia.com.br | 2026-06-12 |
| AR-20-02 | T-20-01-03 | Instrução estática sem segredos; não interpola dados de usuário | alex@institutosintonia.com.br | 2026-06-12 |
| AR-20-03 | T-20-01-SC | Nenhum pacote novo introduzido no plano | alex@institutosintonia.com.br | 2026-06-12 |
| AR-20-04 | T-20-02-03 | Falhas individuais de save capturadas e contadas; SDK autenticado | alex@institutosintonia.com.br | 2026-06-12 |
| AR-20-05 | T-20-02-SC | Nenhum pacote novo introduzido no plano | alex@institutosintonia.com.br | 2026-06-12 |
| AR-20-06 | T-20-03-02 | Código-morto de transição; sem surface de injeção | alex@institutosintonia.com.br | 2026-06-12 |
| AR-20-07 | T-20-03-03 | Texto estático sem dados de usuário interpolados | alex@institutosintonia.com.br | 2026-06-12 |
| AR-20-08 | T-20-03-SC | Nenhum pacote novo introduzido no plano | alex@institutosintonia.com.br | 2026-06-12 |
| AR-20-09 | T-20-04-03 | Volume < $0.10; batches sequenciais respeitam rate limits | alex@institutosintonia.com.br | 2026-06-12 |
| AR-20-10 | T-20-04-SC | @anthropic-ai/sdk é dev dep; não entra no bundle de produção | alex@institutosintonia.com.br | 2026-06-12 |
| AR-20-11 | T-20-05-01 | Pool derivado de dados autenticados; fallback gracioso | alex@institutosintonia.com.br | 2026-06-12 |
| AR-20-12 | T-20-05-02 | Catálogo < 500 itens; impacto de performance imperceptível | alex@institutosintonia.com.br | 2026-06-12 |
| AR-20-13 | T-20-05-SC | Nenhum pacote novo introduzido no plano | alex@institutosintonia.com.br | 2026-06-12 |

*Accepted risks do not resurface in future audit runs.*

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-06-12 | 19 | 19 | 0 | gsd-security-auditor (claude-fable-5) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-06-12
