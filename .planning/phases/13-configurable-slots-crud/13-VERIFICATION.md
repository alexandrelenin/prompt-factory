---
phase: 13-configurable-slots-crud
verified: 2026-06-04T12:00:00Z
status: gaps_found
score: 4/5 must-haves verified
overrides_applied: 0
gaps:
  - truth: "Se posting_slots vier vazia ou o fetch falhar, a geração nunca quebra (D-02 resilience — SLOT-03)"
    status: failed
    reason: >
      getSlotConfig em promptEngine.js tem o try/catch correto e retorna SLOT_DEFAULTS quando a
      collection está vazia ou o fetch falha — essa função isolada está correta. O problema é que
      getSlotConfig é código morto: nenhum consumidor a chama. BulkGenerator.jsx (linha 55) e
      PromptGenerator.jsx (linha 32) usam useCollection('posting_slots') diretamente. Em
      BulkGenerator.jsx linhas 183-185 e 261-263, quando slots.length === 0, a expressão
      `slots[i % slots.length]` computa `i % 0 = NaN`, `slots[NaN]` retorna `undefined`, e a
      linha seguinte `base.slot` lança TypeError: Cannot read properties of undefined. Esse
      crash ocorre antes de qualquer null-check. A rede de segurança existe mas não está
      conectada aos consumidores reais. PromptGenerator não crasha (dropdown vazio é tolerado),
      mas BulkGenerator crasha — e é o consumidor crítico.
    artifacts:
      - path: "/home/alex/projects/prompt-factory/src/pages/BulkGenerator.jsx"
        issue: >
          Linha 183: `const base = slots[i % slots.length]` — slots pode ser [] quando
          posting_slots está vazia ou o fetch ainda não retornou com dados. slots.length === 0
          causa i % 0 = NaN. Linha 184: `base.slot` lança TypeError.
          O mesmo padrão se repete nas linhas 261-263 (segundo path de geração).
      - path: "/home/alex/projects/prompt-factory/src/lib/promptEngine.js"
        issue: >
          getSlotConfig (linhas 166-184) é exportado mas não importado por nenhum consumidor.
          SLOT_DEFAULTS existe mas nunca é usado pelos componentes de geração.
    missing:
      - >
        Em BulkGenerator.jsx, antes de construir slotsToGenerate (linhas 183 e 261), adicionar
        guard: `const effectiveSlots = slots.length > 0 ? slots : SLOT_DEFAULTS` e usar
        `effectiveSlots` no lugar de `slots` dentro do Array.from. Requer exportar SLOT_DEFAULTS
        de promptEngine.js e importar em BulkGenerator.jsx. Alternativamente, exportar
        SLOT_DEFAULTS como constante pública e importar via Estratégia A (inline fallback no
        derivador da linha 66: `(slotsRaw ?? []).filter(...).map(...) || SLOT_DEFAULTS`).
---

# Phase 13: Configurable Slots CRUD — Verification Report

**Phase Goal:** Os slots de postagem deixam de ser hardcoded — viram uma collection no PocketBase (posting_slots) com uma página "Slots" de CRUD, e o motor lê a config dos slots do banco preservando a configuração vigente.
**Verified:** 2026-06-04
**Status:** gaps_found
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Collection posting_slots existe no PocketBase com 8 campos (schema forward-looking D-01) | ✓ VERIFIED | `1700000006_posting_slots.js` define 8 campos planos: horario, label, intensities, emotion_categories, time_bucket, environment, formality, status. Unique index `idx_posting_slots_horario`. Aplicado em prod (smoke confirmou 5 slots ativos). |
| 2 | Seed idempotente de posting_slots com os 5 slots atuais preserva config vigente (SLOT-02) | ✓ VERIFIED | `1700000007_seed_posting_slots.js` usa `findRecordsByFilter` por horário antes de inserir (insert-only, nunca sobrescreve). SLOTS[] é verbatim de promptEngine.js incluindo 20:00=[3,4]. |
| 3 | getSlotConfig lê posting_slots do banco (async) com fallback hardcoded — MAS a geração de BulkGenerator nunca quebra quando posting_slots está vazia/falha (D-02, SLOT-03) | ✗ FAILED | getSlotConfig está async com try/catch e SLOT_DEFAULTS corretos — mas é código morto. BulkGenerator.jsx usa useCollection direto e crasha com TypeError quando slots.length === 0. Ver gaps. |
| 4 | Admin pode criar/editar/desativar/listar slots na página Slots (SLOT-04) | ✓ VERIFIED | `Slots.jsx` usa useCollection('posting_slots'), addItem/updateItem, soft-delete via `{status:'inactive'}`, validações HH:MM/1-5/duplicado. Smoke: admin CRUD funcional incluindo 22:00 criado+desativado. |
| 5 | Funcionário não vê nav Slots e é bloqueado em escrita (API rule) | ✓ VERIFIED | Layout.jsx filtra `adminOnly: true`. Smoke: funcionário LIST=200, CREATE=400, UPDATE=404, DELETE=404. Rules em rules.js e migration são idênticas (D-11 sync). |

**Score:** 4/5 truths verified

---

## Deferred Items

Nenhum item identificado como defer para fases posteriores — o gap em questão é um bug no código atual, não trabalho futuro agendado.

---

## Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `deploy/pocketbase/pb_migrations/1700000006_posting_slots.js` | Schema collection + API rules inline | ✓ VERIFIED | 8 campos planos, unique index, 5 rules corretas, sem `new XField()` aninhado. |
| `deploy/pocketbase/pb_migrations/1700000007_seed_posting_slots.js` | Seed idempotente 5 slots | ✓ VERIFIED | Insert-only por horário. SLOTS[] verbatim do motor. |
| `deploy/roles/rules.js` | Espelho posting_slots (D-11) | ✓ VERIFIED | `posting_slots` em CATALOG_COLLECTIONS. Bloco de rules byte-equivalente ao competitor_refs (mesma matriz catálogo). |
| `/home/alex/projects/prompt-factory/src/lib/promptEngine.js` | getSlotConfig async + SLOT_DEFAULTS + fallback | ✓ VERIFIED (isolado) / ⚠️ DEAD CODE | Função implementada corretamente mas nunca chamada pelos consumidores. SLOT_DEFAULTS existe mas não é exportado. |
| `/home/alex/projects/prompt-factory/src/pages/Slots.jsx` | CRUD admin posting_slots | ✓ VERIFIED | useCollection, addItem/updateItem, soft-delete, validações HH:MM+1-5+duplicado, EmptyState, LoadingState, ErrorState. |
| `/home/alex/projects/prompt-factory/src/components/Layout.jsx` | Clock importado + navItem adminOnly /slots | ✓ VERIFIED | `Clock` importado de lucide-react (linha 7). navItem `{ path: '/slots', icon: Clock, adminOnly: true }` na linha 21. |
| `/home/alex/projects/prompt-factory/src/App.jsx` | Rota /slots + import Slots | ✓ VERIFIED | `import Slots from './pages/Slots'` linha 17. `<Route path="/slots" element={<Slots />} />` linha 37. |

---

## Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| Slots.jsx | posting_slots (PB) | addItem/updateItem('posting_slots', ...) | ✓ WIRED | Linhas 55-56 de Slots.jsx chamam updateItem/addItem com 'posting_slots'. |
| PromptGenerator.jsx | posting_slots (PB) | useCollection('posting_slots') | ✓ WIRED | Linha 32. Derivada em `slots` na linha 43. Usada no dropdown (linhas 309-313). Empty array tolerado. |
| BulkGenerator.jsx | posting_slots (PB) | useCollection('posting_slots') | ⚠️ PARTIAL | Linha 55. Derivada em `slots` na linha 66. Lida corretamente quando não-vazia. Crasha quando vazia (linhas 183-185, 261-263). |
| Layout.jsx | /slots | navItem adminOnly | ✓ WIRED | visibleNavItems filtra `adminOnly` (linha 32). Clock importado. |
| promptEngine.js SLOT_DEFAULTS | BulkGenerator.jsx | getSlotConfig import (fallback) | ✗ NOT_WIRED | getSlotConfig não é importado em nenhum consumidor. SLOT_DEFAULTS não é exportado separadamente. A rede de segurança D-02 está implementada mas desconectada dos geradores. |

---

## Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| BulkGenerator.jsx | slots | useCollection('posting_slots') → slotsRaw | ✓ Dados reais do PB (5 slots em prod) | ✓ FLOWING quando não-vazio |
| BulkGenerator.jsx | slots (empty path) | slotsRaw = [] (fresh deploy / todos inactive) | ✗ slots.length === 0 → crash no Array.from | ✗ HOLLOW — fallback SLOT_DEFAULTS desconectado |
| PromptGenerator.jsx | slots | useCollection('posting_slots') → slotsRaw | ✓ Dados reais do PB | ✓ FLOWING (dropdown apenas, não crasha vazio) |
| Slots.jsx | slots | useCollection('posting_slots') | ✓ Dados reais do PB | ✓ FLOWING |

---

## Behavioral Spot-Checks

Código no repositório irmão (prompt-factory). Sem servidor local ativo para testar endpoints.

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| `slots.length === 0` → BulkGenerator crash | Análise estática: `slots[i % 0]` = `slots[NaN]` = `undefined`; `undefined.slot` → TypeError | TypeError não capturado | ✗ FAIL |
| Slot dropdown em PromptGenerator.jsx vazio | Análise estática: `slots.map(s => ...)` com `[]` retorna `[]`; option list vazia, sem crash | Dropdown vazio, comportamento correto | ✓ PASS |
| getSlotConfig chamada por algum consumidor | `grep -r "getSlotConfig" /home/alex/projects/prompt-factory/src/` | Exportada em promptEngine.js, zero imports em outros arquivos | ✗ Dead code confirmado |

---

## Probe Execution

Não aplicável — fase não declara probes, e os scripts de migration são aplicados via PocketBase boot (não executáveis diretamente em shell local).

---

## Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| SLOT-01 | 13-01-PLAN.md | Collection posting_slots no PocketBase com campos: horário, intensidades, bucket, emoções, ambiente, formalidade | ✓ SATISFIED | migration 1700000006 criou 8 campos. Prod confirmado. |
| SLOT-02 | 13-02-PLAN.md | Seed idempotente de posting_slots com os slots atuais (preserva config vigente) | ✓ SATISFIED | migration 1700000007 insert-only por horário. 5 slots em prod. |
| SLOT-03 | 13-03-PLAN.md | getSlotConfig lê a config dos slots do banco (async) em vez de hardcoded | ✗ PARTIAL | getSlotConfig async correta (critério 1 e 2), mas critério 3 ("geração nunca quebra") falha em BulkGenerator quando slots está vazia. |
| SLOT-04 | 13-03-PLAN.md | Página "Slots" com CRUD (criar/editar/remover/listar) — admin gerencia | ✓ SATISFIED | Slots.jsx funcional, smoke 11/11 cenários PASS. |

---

## Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| BulkGenerator.jsx | 183-185 | `slots[i % slots.length]` sem guard quando slots.length === 0 | 🛑 Blocker | TypeError não capturado em toda geração bulk quando posting_slots retorna vazio |
| BulkGenerator.jsx | 261-263 | Mesmo padrão no segundo path de geração (per-page) | 🛑 Blocker | Mesmo crash no segundo caminho de execução |
| promptEngine.js | 166-184 | getSlotConfig exportada mas nunca importada | ⚠️ Warning | Dead code; SLOT_DEFAULTS não exportado separadamente, impedindo reuso pelos consumidores |
| BulkGenerator.jsx | 326 | `r.emotionCategory` sempre undefined (CR-02 da review) | ⚠️ Warning | Todas as captions AI geradas usam `'conexão emocional'` como fallback — categoria real do speech ignorada |
| BulkGenerator.jsx / PromptGenerator.jsx | 57 / 34 | `allLoading = lPages && lPersonas && ...` usa AND em vez de OR | ⚠️ Warning | Loading guard dispara só quando TODAS as collections carregam simultaneamente; componente renderiza com dados parciais |
| Slots.jsx | 38-40 | Validação de intensidades não rejeita floats (1.5 passa) | ⚠️ Warning | Float armazenado em JSON nunca casa com `intensities.includes(s.intensity_level)` em generateSlotPrompt |

Sem marcadores `TBD`, `FIXME`, ou `XXX` não referenciados nos arquivos modificados por esta fase.

---

## Human Verification Required

Nenhum item técnico adicional requer verificação humana (a questão comportamental central — crash em slots vazio — é verificável por análise estática). O smoke 2-users executado durante a fase (11/11 PASS) cobriu os cenários de comportamento visível com dados reais presentes.

---

## Gaps Summary

**1 gap bloqueador identificado:**

O must-have de resiliência D-02 ("geração nunca quebra quando posting_slots está vazia ou falha") não está satisfeito pelo código embarcado. A implementação usou a Estratégia A (consumidores leem via `useCollection` diretamente, em vez de chamar `getSlotConfig`), o que é correto para o caso normal. Porém a estratégia não providenciou o fallback para o caminho de slots vazio.

Em produção hoje o banco tem 5 slots ativos, então o crash não ocorre. Mas na janela entre deploy do container e apply das migrations (ou se todos os slots forem desativados), `BulkGenerator.generateBulk()` crasha com TypeError antes de produzir qualquer output.

**Fix mínimo:** exportar `SLOT_DEFAULTS` de `promptEngine.js` e, em BulkGenerator.jsx, substituir `slots[i % slots.length]` por `effectiveSlots[i % effectiveSlots.length]` onde `effectiveSlots = slots.length > 0 ? slots : SLOT_DEFAULTS` — repetido nos dois blocos (linhas ~183 e ~261).

**Itens não bloqueadores (warnings do code review):** CR-02 (emotionCategory sempre undefined em captions AI), WR-02 (allLoading AND vs OR), WR-03 (floats em intensidades) são bugs reais mas não impedem o objetivo principal desta fase (slots configuráveis) de funcionar com dados presentes.

---

_Verified: 2026-06-04_
_Verifier: Claude (gsd-verifier)_
