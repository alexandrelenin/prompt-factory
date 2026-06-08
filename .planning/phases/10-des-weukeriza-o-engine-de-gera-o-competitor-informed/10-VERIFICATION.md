---
phase: 10-des-weukeriza-o-engine-de-gera-o-competitor-informed
verified: 2026-05-31T18:36:48Z
status: passed
human_verified: 2026-06-08T00:00:00Z
human_verified_by: Claude (chrome-devtools, app deployado) + Alex (aprovação)
score: 26/26 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Abrir a app deployada (prompt-factory.institutosintonia.com.br), rodar BulkGenerator para 2-3 personas de arquétipos diferentes (ex.: Mateo/rancheiro, Lorenzo/magnata) e conferir os prompts gerados."
    expected: "Cada prompt usa scenario + outfit do arquétipo da persona (códigos RAN*/MAG* etc.), fala em espanhol, e o bloco de legenda é o placeholder '[Legenda gerada com IA — usar BulkGenerator com IA ativada]'. Nenhum erro de pool vazio."
    why_human: "Verificação de comportamento de runtime no browser (estado dinâmico + render). O orquestrador já rodou um E2E (Mateo → RAN-S1 + RAN004 + fala em espanhol, sem pool-empty); confirmar em mais de um arquétipo fecha a verificação de qualidade percebida."
    result: passed
    evidence: "BULK IA-off, 3 arquétipos (Lorenzo/magnata, Mateo/rancheiro, Joaquín/carpinteiro), 6/6 prompts sem pool-empty. Cada prompt usa scenario+outfit coerentes com o arquétipo (ex.: Lorenzo P02 → cenário 'Lamborghini Night City' + terno de poder; Mateo → fala/roupa RAN; Joaquín → catálogo CAR). Todas as falas em espanhol. DESVIO aprovado pelo Alex: o bloco de legenda NÃO é mais o placeholder — em prod (pós-fases 11–16) sai uma legenda real no estilo do concorrente mesmo com IA desligada (ex.: 'Hay miradas que dicen más que mil palabras… 🔥 … #silverfox'). Evolução intencional de fase posterior, não regressão."
  - test: "Gerar legenda com IA num Reel (caminho generate-captions) e ler o texto produzido."
    expected: "Legenda em espanhol, com hook + CTA + hashtags, no estilo emocional/íntimo do style-guide do concorrente — sem nada verbatim copiado dos 373 refs."
    why_human: "Qualidade textual/percebida do output da IA não é verificável por grep; precisa de leitura humana para confirmar 'ganho de qualidade consistente' do goal."
    result: passed
    evidence: "BULK IA-on (GPT-4o-mini), Lorenzo/magnata, cenário 'Rooftop Bar'. Legenda gerada: 'A veces, el miedo nos detiene... 🌌 / ¿Cuál es tu sueño más audaz? Cuéntame! ✨ / #SueñosGrandes #Inspire #CrecimientoPersonal #Emprender #VidaPlena'. Espanhol ✓, gancho ✓, CTA ✓, 5 hashtags ✓, estilo emocional/curiosidade do concorrente ✓, coerente com arquétipo magnata (soñar en grande/audaz/Emprender) ✓, sem cópia literal ✓, endpoint AI sem erro ✓."
---

# Phase 10: Des-Weukerização + Engine de Geração Competitor-Informed — Verification Report

**Phase Goal:** As a operador do prompt-factory, I want toda a geração (cenários, falas, legendas) rodar sobre assets próprios filtrados por arquétipo e ancorados em padrões estruturados do concorrente de sucesso, so that os Reels parem de misturar conteúdo legado do Weuker com personas novas e ganhem qualidade consistente.
**Verified:** 2026-05-31T18:36:48Z
**Status:** passed (human verification closed 2026-06-08)
**Re-verification:** No — initial verification; human items closed 2026-06-08 via /gsd-verify-work 10

## Goal Achievement

Goal-backward verdict: **The phase goal is achieved in the codebase and in prod.** Every must-have across all 6 plans is verified against the actual files (two repos) and against the live PocketBase + deployed app — not just SUMMARY claims. The two residual human-confirmation items (runtime browser flow + AI output quality) were verified live on 2026-06-08 and **passed** — status is now `passed`. No blockers.

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Campo archetype (select, required=false, 11 valores) em personas/scenarios/outfits/speeches | ✓ VERIFIED | Migration `1700000002_add_archetype.js` (SelectField, 11 values). Confirmed LIVE via prod API `GET /api/collections/{c}`: all 4 collections report `type=select required=False values=11`. |
| 2 | Migration aplicada em prod sem erros nos registros legado | ✓ VERIFIED | `1700000002` + `1700000003` present in prod container `s85n1n1l...`; auto-snapshot migrations `1779935004_updated_*` confirm PB applied them; ~1000 legacy records intact (scenarios total=275, speeches total=873). |
| 3 | Migration reversível (down implementada) | ✓ VERIFIED | Both migrations have a 2nd `migrate(...)` down fn (removeByName / required=true revert). |
| 4 | distill-style-guide.js roda em dry-run sem chamar OpenAI | ✓ VERIFIED | `const DRY_RUN = process.argv.includes('--dry-run')`; usage doc line 12. |
| 5 | Style-guide JSON contém os 6 blocos estruturais | ✓ VERIFIED | `competitor-style-guide.json` has hook_patterns, cta_types, comment_triggers, emotional_arc, tone_rules, language_note. |
| 6 | Nenhum texto verbatim dos refs no style-guide (D-08) | ✓ VERIFIED | Conteúdo é descrição de padrões ("Pergunta que provoca curiosidade…"), example_structure com placeholders — sem transcrição literal. |
| 7 | competitor-style-guide.json commitado no repo prompt-factory | ✓ VERIFIED | `prompt-factory/src/lib/competitor-style-guide.json` (2795 bytes). |
| 8 | Scenarios/outfits das 10 personas americanas desvinculados+inactive (D-06) | ✓ VERIFIED | `cleanup-legacy.js` + log: weuker_personas_found=10, idempotent re-run found 0 remaining; prod outfits have 0 active no-archetype. |
| 9 | cleanup-legacy.js idempotente | ✓ VERIFIED | Filter `persona_id IN weukerIds` + cleaned records have `persona_id=''`; log shows 2nd run = 0 updates. |
| 10 | cleanup-legacy.js tem dry-run | ✓ VERIFIED | `DRY_RUN` flag + usage doc. |
| 11 | 10 personas americanas NÃO deletadas | ✓ VERIFIED | Script only updates persona_id+status; personas remain (prod has 11 active own + inactive legacy). |
| 12 | server.js lê style-guide no startup e injeta nos SYSTEM_PROMPTs | ✓ VERIFIED | `readFileSync` line 46; `guideSection` appended to ALL 4 prompts (speeches L80, captions L165, scenarios L215, outfits L255). |
| 13 | Novo POST /api/generate-outfits funcional (archetype + existingOutfits) | ✓ VERIFIED | server.js L257-292; LIVE in prod (`POST /api/generate-outfits` returns HTTP 200, not 404). |
| 14 | promptEngine.js sem captionTemplates nem generateCaption | ✓ VERIFIED | grep across src/+api/ = NONE FOUND. |
| 15 | promptEngine.js filtra por archetype (não persona_id) | ✓ VERIFIED | L113-119: match `s.archetype === persona.archetype` + no-archetype fallback. |
| 16 | storage.js OWNED sem outfits/speeches | ✓ VERIFIED | OWNED = {pages, personas, technical_specs, generated_prompts} (L47-52). |
| 17 | buildPrompt retorna placeholder de legenda | ✓ VERIFIED | L38-39: "[Legenda gerada com IA — usar BulkGenerator com IA ativada]". |
| 18 | Scenarios.jsx gera por arquétipo e salva sem persona_id | ✓ VERIFIED | aiArchetype state, fetch body {archetype, existingScenarios}, save sem persona_id (L130). |
| 19 | Speeches.jsx não busca competitor_refs | ✓ VERIFIED | grep competitor_refs in Speeches.jsx = NONE. |
| 20 | Outfits.jsx tem modal "Gerar com IA" → /api/generate-outfits por arquétipo | ✓ VERIFIED | "Gerar com IA" (L131), modal (L172), fetch generate-outfits (L87). |
| 21 | Nenhuma das 3 páginas envia persona_id à API de geração | ✓ VERIFIED | AI bodies carregam só archetype/existing*; persona_id remanescente é só campo do form manual legado + display lookup, não vai pra API de geração. |
| 22 | 11 personas ativas têm archetype com slug correto | ✓ VERIFIED | Prod API: P01 rancheiro … P11 arquiteto, 11/11 preenchidos, slugs batem com a migration. |
| 23 | Todo arquétipo ativo tem ≥8 scenarios, ≥4 outfits, ≥20 speeches (active+archetype) | ✓ VERIFIED | Prod sqlite/API recount: cada arquétipo = 10 scenarios / 5 outfits / 25 speeches active. ALL MEET FLOOR. |
| 24 | Acervo legado Weuker (sem archetype) inactive após piso D-09 | ✓ VERIFIED | regen-pool log: 150 scenarios + 28 outfits + 150 speeches retired, floor_failures=[]. Active no-archetype outfits = 0. |
| 25 | App não fica com pool vazio (regen antes da inativação) | ✓ VERIFIED | regen-pool.js gera→verifica floor→aposenta (RESEARCH Pitfall 4); log floor_failures=[]; orchestrator E2E sem pool-empty. |
| 26 | Novos assets têm archetype, sem persona_id, status=active | ✓ VERIFIED | Per-archetype counts são todos os ativos com archetype; novos scenarios geram code `${ARCH}-S#` (Scenarios.jsx L122). |

**Score:** 26/26 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `deploy/pocketbase/pb_migrations/1700000002_add_archetype.js` | SelectField nas 4 collections | ✓ VERIFIED | Present locally + in prod container; applied (schema confirmed live). |
| `deploy/pocketbase/pb_migrations/1700000003_owner_optional.js` | owner opcional em outfits/speeches | ✓ VERIFIED | Present + applied (owner.required=False live em outfits/speeches; True em personas). |
| `deploy/migration/distill-style-guide.js` | Destilação 373 refs → JSON | ✓ VERIFIED | getFullList competitor_refs + writeFileSync + dry-run. |
| `prompt-factory/src/lib/competitor-style-guide.json` | Style-guide estruturado | ✓ VERIFIED | 6 blocos, structural-only, committed. |
| `deploy/migration/cleanup-legacy.js` | Limpeza legado personas americanas | ✓ VERIFIED | requestKey:null, idempotente, dry-run; log de execução real. |
| `prompt-factory/api/server.js` | 4 endpoints com style-guide | ✓ VERIFIED + WIRED + LIVE | readFileSync startup, guideSection nos 4 prompts, /api/generate-outfits 200 em prod. |
| `prompt-factory/src/lib/storage.js` | OWNED sem outfits/speeches | ✓ VERIFIED | OWNED enxuto. |
| `prompt-factory/src/lib/promptEngine.js` | Filtro archetype, sem captionTemplates | ✓ VERIFIED | filtro + placeholder; captionTemplates removido. |
| `prompt-factory/src/pages/Scenarios.jsx` | Geração por arquétipo | ✓ VERIFIED | aiArchetype + generate-scenarios. |
| `prompt-factory/src/pages/Speeches.jsx` | Falas sem fetch de refs | ✓ VERIFIED | generate-speeches; sem competitor_refs. |
| `prompt-factory/src/pages/Outfits.jsx` | Modal AI por arquétipo | ✓ VERIFIED | generate-outfits + modal. |
| `deploy/migration/regen-pool.js` | Backfill + regen + inativação | ✓ VERIFIED | PERSONA_ARCHETYPES, FLOORS 10/5/25, dry-run; log real de execução. |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|----|--------|---------|
| 1700000002 | PB prod container | docker cp + restart | ✓ WIRED | Migration presente no container + aplicada (schema live). |
| distill-style-guide.js | competitor-style-guide.json | writeFileSync | ✓ WIRED | OUTPUT_PATH = APP_LIB_DIR/competitor-style-guide.json; arquivo existe. |
| cleanup-legacy.js | PB prod scenarios/outfits | update requestKey:null | ✓ WIRED | requestKey:null presente; log de execução real. |
| server.js | competitor-style-guide.json | readFileSync startup | ✓ WIRED | L39-46, com fallback dev/container path. |
| promptEngine.js | persona.archetype | filter s.archetype===persona.archetype | ✓ WIRED | L113; idem BulkGenerator + PromptGenerator. |
| Scenarios.jsx | /api/generate-scenarios | body {archetype, existingScenarios} | ✓ WIRED | L109-115. |
| Outfits.jsx | /api/generate-outfits | body {archetype, quantity, existingOutfits} | ✓ WIRED | L87-93; endpoint 200 em prod. |
| regen-pool.js | PB prod (scenarios) | generate + addItem com archetype | ✓ WIRED | log: scenarios_generated=12, retired=150. |
| regen-pool.js | personas | update com archetype (PERSONA_ARCHETYPES) | ✓ WIRED | log: personas_skipped=11 (idempotente; backfill já aplicado). |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| promptEngine.js / BulkGenerator | scenarios/outfits/speeches filtrados | PB getCollection → filtro archetype | ✓ Sim — prod tem 10/5/25 por arquétipo | ✓ FLOWING |
| server.js SYSTEM_PROMPTs | guideSection | competitor-style-guide.json (6 blocos reais) | ✓ Sim | ✓ FLOWING |
| /api/generate-outfits | items | OpenAI gpt-4o-mini com archetype | ✓ Sim (200 em prod) | ✓ FLOWING |

Nota de design: o filtro é match-por-archetype com fallback para assets sem-archetype. Como prod tem cobertura completa do piso D-09 em todos os 11 arquétipos, o caminho de match sempre vence e o fallback nunca dispara para as personas ativas — a geração roda genuinamente sobre assets próprios filtrados por arquétipo (goal atendido).

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| PB health | `curl /api/health` | API is healthy (200) | ✓ PASS |
| App engine deployed | `curl app/api/health` | {status:ok, model:gpt-4o-mini} | ✓ PASS |
| /api/generate-outfits live | `POST /api/generate-outfits {}` | HTTP 200 (não 404) | ✓ PASS |
| Pool floor D-09 | prod API recount 3 collections | 10/5/25 por arquétipo, 0 below floor | ✓ PASS |
| captionTemplates removido | grep src/+api/ | NONE FOUND | ✓ PASS |

### Probe Execution

| Probe | Command | Result | Status |
|-------|---------|--------|--------|
| (nenhuma probe declarada) | — | — | N/A — fase usa scripts one-shot com dry-run + logs de execução real, não probes scripts/*/tests/probe-*.sh |

### Requirements Coverage

`requirements: []` em todos os 6 plans — não há IDs de REQUIREMENTS.md a reconciliar. Sem requisitos órfãos para esta fase.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (todos os arquivos modificados) | — | TBD/FIXME/XXX | nenhum | grep limpo — sem debt markers bloqueantes |

### Human Verification — CLOSED 2026-06-08 ✓

1. **BulkGenerator multi-arquétipo** — ✅ PASSED. BULK IA-off em 3 arquétipos (Lorenzo/magnata, Mateo/rancheiro, Joaquín/carpinteiro), 6/6 prompts, sem pool-empty; scenario+outfit coerentes por arquétipo; falas em espanhol. Desvio aprovado pelo Alex: a legenda já não é o placeholder — prod emite legenda real do estilo do concorrente mesmo com IA off (evolução de fase posterior).
2. **Qualidade da legenda IA** — ✅ PASSED. BULK IA-on (GPT-4o-mini), Lorenzo/magnata → legenda em espanhol com gancho + CTA + 5 hashtags, estilo emocional/curiosidade do concorrente, coerente com o arquétipo magnata, sem cópia verbatim. Endpoint generate-captions sem erro.

### Gaps Summary

Nenhum gap bloqueante. Os 3 itens "residuais" levantados pelo orchestrator são esperados e fora de escopo da Fase 10, não falhas:

- **5 scenarios legado ativos sem archetype, todos persona-linked** — fora do escopo D-06/Phase-3 (que mira o legado genérico sem persona_id). Não contaminam a geração: o caminho de match por arquétipo sempre vence (cada arquétipo tem 10 scenarios próprios). Documentado como dívida menor, não gap da Fase 10.
- **448 speeches AI* ativas sem archetype** — preservadas de propósito como fallback (orchestrator citou ~447; recontagem deu 448 — drift imaterial). Não disparam porque cada arquétipo tem 25 falas próprias. Intencional.
- **Assets sem owner visíveis a todos os usuários autenticados** — consequência do catálogo compartilhado; o isolamento por papel é escopo da Fase 11 (roles), não da Fase 10. Diferido por design.

Status `human_needed` (não `passed`) apenas porque a qualidade percebida do output (Reels "ganharem qualidade consistente") e o fluxo de runtime no browser exigem confirmação humana — todo o resto está verificado no código e em prod.

---

_Verified: 2026-05-31T18:36:48Z_
_Verifier: Claude (gsd-verifier)_
