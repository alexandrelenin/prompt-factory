---
phase: 21
slug: motor-unificado-eng-04-06-legenda-separada
status: verified
threats_open: 0
asvs_level: 1
created: 2026-06-12
---

# Phase 21 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| Engine → UI | buildPrompt retorna objeto `{prompt, caption}` — callers que esperavam string foram atualizados no mesmo plano (BulkGenerator + PromptGenerator) | Texto do prompt Veo3 (não-sensível) |
| BulkGenerator → PocketBase | promptData.caption populado em campo existente (criado Phase 17); sem risco de schema mismatch | caption gerado por template local ou IA |
| toggle IA → POST /api/generate-captions | Chamada sem Bearer token (residual aceito, OPS-05); endpoint só chama OpenAI, não expõe dados do PB | speech_text + emotion_category (não-PII) |
| caption content → textarea value | Conteúdo externo (IA) renderizado via value binding React — sem HTML injection possível | caption string (não-sensível) |
| handleSave/handleMarkUsed → PocketBase | caption salvo via SDK PB em campo existente; nenhuma SQL ou filter injection possível via SDK | final_prompt + caption (não-PII) |

---

## Threat Register

| Threat ID | Category | Component | Disposition | Mitigation | Status |
|-----------|----------|-----------|-------------|------------|--------|
| T-21-01 | Tampering | buildPrompt return shape | mitigate | Task 1 (21-01) atualizou buildPrompt; Task 3 atualizou BulkGenerator no mesmo plano — nenhum caller ficou em estado inconsistente. Verificado: `grep "return { prompt" promptEngine.js` → linha 183 | closed |
| T-21-02 | Denial of Service | generateRandomPrompt sem effectiveSlots | accept | Fallback para SLOT_DEFAULTS quando effectiveSlots undefined/vazio — degradação graciosa documentada e implementada em 21-01 | closed |
| T-21-03 | Information Disclosure | caption não sanitizado | accept | caption gerado por `generateCaption()` (template local) ou IA; renderizado em textarea via value binding, nunca via dangerouslySetInnerHTML — React escapa por padrão | closed |
| T-21-04 | Elevation of Privilege | POST /api/generate-captions sem Bearer | accept | Residual aceito por decisão D-06; Bearer token implementado na Phase 22 (OPS-05). Endpoint não expõe dados do PB, só chama OpenAI | closed |
| T-21-05 | Information Disclosure | caption IA renderizado em textarea | mitigate | React value binding; `grep -c "dangerouslySetInnerHTML" PromptGenerator.jsx` → 0. Verificado no build de 21-02. | closed |
| T-21-06 | Denial of Service | handleGenerate trava se endpoint timed out | mitigate | Bloco try/catch em torno de todo o fetch IA; `setCaptionLoading(false)` no `finally` (verificado: `grep -c "finally" PromptGenerator.jsx` → 3); fallback para caption template em caso de erro — sem UI congelada | closed |
| T-21-07 | Spoofing | effectiveSlots undefined passado para generateRandomPrompt | accept | Fallback para SLOT_DEFAULTS implementado em 21-01; SUMMARY 21-01 confirma comportamento | closed |
| T-21-SC-01 | Tampering | npm/pip/cargo installs (plano 21-01) | accept | Nenhum pacote novo instalado — apenas edições em arquivos existentes. `tech_stack.added: []` em 21-01-SUMMARY | closed |
| T-21-SC-02 | Tampering | npm/pip/cargo installs (plano 21-02) | accept | Nenhum pacote novo instalado — apenas edição de arquivo React existente. `tech_stack.added: []` em 21-02-SUMMARY | closed |

*Status: open · closed*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-21-01 | T-21-02 | generateRandomPrompt sem effectiveSlots: fallback para SLOT_DEFAULTS é degradação graciosa suficiente para v1; caller (PromptGenerator) já carrega effectiveSlots do PB antes de chamar | Alex (design decision ENG-04/ENG-05) | 2026-06-12 |
| AR-21-02 | T-21-03 | caption gerado localmente por template determinístico; renderizado em textarea readOnly — risco de injection inexistente | Alex (D-05, D-07) | 2026-06-12 |
| AR-21-03 | T-21-04 | /api/generate-captions sem Bearer: endpoint de baixo risco (só chama OpenAI), sem dados do PB; Bearer adicionado na Phase 22 (OPS-05) | Alex (D-06) | 2026-06-12 |
| AR-21-04 | T-21-07 | effectiveSlots undefined: coberto pelo mesmo fallback de T-21-02 (SLOT_DEFAULTS) | Alex (design decision) | 2026-06-12 |
| AR-21-05 | T-21-SC-01, T-21-SC-02 | Nenhum pacote novo instalado em nenhum dos dois planos — superfície de supply chain não aumentada | Alex | 2026-06-12 |

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-06-12 | 9 | 9 | 0 | gsd-secure-phase (short-circuit: register_authored_at_plan_time: true, threats_open: 0) |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-06-12
