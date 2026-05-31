# Phase 10: Des-Weukerização + Engine de Geração Competitor-Informed — Research

**Pesquisado:** 2026-05-30
**Domínio:** Schema de arquétipo (PB JSVM), engine de destilação de competitor_refs, integração gpt-4o-mini, limpeza de acervo legado
**Confiança geral:** HIGH (todo o código verificado diretamente nos repos)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01 — Estratégia HÍBRIDA:** apagar o legado morto-óbvio já (10 personas americanas `inactive` + tratar seus assets ligados), depois subir o engine e regenerar.
- **D-02 — Modelo CATÁLOGO COMPARTILHADO + FILTRO:** scenarios/outfits/speeches são pool global tageado por compatibilidade de arquétipo. `persona_id` passa a opcional/legado. Reverte a escolha do quick B-02 (que salvava cenários com `persona_id`).
- **D-03 — Usar os 373 refs atuais + ESTRUTURAR.** Não coletar mais fontes. 1 fonte ("Corazones que Conectan").
- **D-04 — Enum fixo de arquétipos.** Campo `select` curado tanto nas personas quanto nos assets. Geração casa por match exato.
- **D-05 — Gerar-novo-e-aposentar.** O legado Weuker vira `inactive`; a geração filtra só `active`. Deleta de fato quando o pool novo cobre o arquétipo equivalente.
- **D-06 — Assets das personas mortas:** os ~15 scenarios + ~17 outfits ligados às 10 personas americanas → desvincular (`persona_id`→vazio) e marcar `inactive`.
- **D-07 — Artefato destilado pré-computado.** Um único passo LLM sobre os 373 refs → style-guide estruturado, salvo versionado no repo do app, injetado como system-prompt.
- **D-08 — Regra de originalidade (inegociável):** style-guide destila PADRÕES, nunca textos verbatim. Geração produz conteúdo NOVO. `description` em PT, `transcription` em ES; alvo de geração é **espanhol**.
- **D-09 — Mínimo por arquétipo.** "Pronto" = todo arquétipo `active` atinge um piso (~8–12 scenarios, ~4–6 outfits, ~20–30 speeches por arquétipo; números a calibrar no plano).

### Claude's Discretion
- Formato/arquivo exato do style-guide destilado (JSON vs MD; onde no repo).
- Formato exato dos prompts da IA (desde que forcem originalidade — D-08).
- Mecânica de "aposentar e deletar" (script vs UI; quando o gate de cobertura dispara).
- Captions: fallback ao remover templates fixos (online-only vs degradação).
- Números finais do enum de arquétipos e dos pisos de volume (D-04, D-09).

### Deferred Ideas (OUT OF SCOPE)
- Coletar novos concorrentes / re-scrape.
- Modal "Importar Concorrente" (expansão).
- Métricas de engajamento real por arquétipo.
</user_constraints>

---

## Summary

A Phase 10 tem quatro frentes independentes mas ordenadas: (1) limpeza barata do legado, (2) schema de arquétipo, (3) engine de destilação + injeção, (4) regeneração do pool. O código do app (`/home/alex/projects/prompt-factory/`) está completo e saudável — toda a infraestrutura de geração AI já existe (`/api/generate-speeches`, `/api/generate-scenarios`, `/api/generate-captions` com gpt-4o-mini) e só precisa ser estendida. O schema JSVM tem um padrão consolidado e verificado: colections novas usam objetos planos em `fields:[]`; extensões de collections existentes usam `.fields.add(new XField(...))`. Os 11 arquétipos das personas P01–P11 já estão definidos no seed e são a fonte direta do enum fixo.

O ponto mais crítico de planejamento é o modelo de catálogo compartilhado (D-02): hoje `outfits` e `speeches` estão no conjunto `OWNED` do `storage.js` (com `owner` injetado automaticamente). Para que eles virem pool compartilhado filtrado por arquétipo — como `scenarios` — o planner precisará decidir se remove o `owner` deles no schema ou mantém `owner` mas muda o filtro de listagem. A decisão tem impacto em API rules (Phase 5) e em `storage.js`.

**Recomendação primária:** manter `owner` no schema (não é breaking change), mas trocar o modelo de listagem de `OWNED` (filtrado por owner) para catálogo compartilhado igual aos `scenarios`. Isso evita migração de schema complexa e é consistente com SPEC §6.3.

---

## Architectural Responsibility Map

| Capability | Tier Principal | Tier Secundário | Rationale |
|------------|----------------|-----------------|-----------|
| Campo `archetype` no schema | PocketBase (JSVM migration) | — | Persistent storage; schema-as-code no repo de planejamento |
| Destilação dos 373 refs → style-guide | Script one-shot (Node/curl) | — | Roda 1 vez, output versionado no repo do app |
| Injeção do style-guide no prompt | Express API (`api/server.js`) | — | System-prompt controlado no backend; frontend não vê o artefato cru |
| Filtro por arquétipo (runtime) | Frontend React (BulkGenerator/PromptGenerator) | Express (já filtra existingScenarios) | Filtragem client-side em arrays já carregados é suficiente para o volume atual |
| Geração de pool (scenarios/outfits/speeches) | Express endpoints existentes | React (dispara geração) | Padrão já estabelecido pelas Pages Speeches e Scenarios |
| Limpeza do legado (inactive + desvincular) | Script one-shot (Node) | PB admin UI (fallback manual) | Idempotência e rastreabilidade; padrão migrate.js |
| Remoção dos captionTemplates hardcoded | Frontend (`src/lib/promptEngine.js`) | — | Dead code removal; único consumidor é `buildPrompt` |

---

## 1. Schema de Arquétipo — Padrão Exato de Migration JSVM

### Padrão verificado [VERIFIED: código do repo]

O arquivo `deploy/pocketbase/pb_migrations/1700000000_initial_schema.js` estabelece duas técnicas:

**Técnica A — Nova collection (objetos planos):** campos listados em `fields: [...]` como objetos `{name, type, ...}` literais. NUNCA usar `new SelectField()` nested dentro da lista de fields de uma nova collection — o interop Goja→Go silencia esses campos.

**Técnica B — Extensão de collection existente (construtores JSVM):** usar `collection.fields.add(new SelectField({...}))`. Funciona corretamente para `users` em `1700000000_initial_schema.js` (linha 55–69).

Para adicionar o campo `archetype` em `personas`, `scenarios`, `outfits` e `speeches` (collections já existentes em prod), usa-se **Técnica B**:

```javascript
/// <reference path="../pb_data/types.d.ts" />
// deploy/pocketbase/pb_migrations/1700000002_add_archetype.js

const ARCHETYPES = [
  "rancheiro", "magnata", "capitao", "medico",
  "vinhateiro", "escritor", "bombeiro", "chef",
  "musico", "carpinteiro", "arquiteto"
]

migrate((app) => {
  for (const name of ["personas", "scenarios", "outfits", "speeches"]) {
    const col = app.findCollectionByNameOrId(name)
    col.fields.add(new SelectField({
      name: "archetype",
      required: false,          // false: não quebra registros legado sem backfill
      values: ARCHETYPES,
      maxSelect: 1,
    }))
    app.save(col)
    console.log(`[migration] archetype added to ${name}`)
  }
}, (app) => {
  for (const name of ["personas", "scenarios", "outfits", "speeches"]) {
    const col = app.findCollectionByNameOrId(name)
    col.fields.removeByName("archetype")
    app.save(col)
  }
})
```

**Pitfall crítico:** `required: false` é obrigatório durante a migration. Sem isso, o PB tentará validar todos os registros existentes (sem `archetype`) e a migration falha com erro de validação em massa. [VERIFIED: pattern do initial_schema.js — `status` em personas também é `type: "text"` sem required, exatamente pela mesma razão]

### Onde colocar o arquivo

```
deploy/pocketbase/pb_migrations/1700000002_add_archetype.js
```

O padrão de timestamp-prefix é `1700000000`, `1700000001`, `1700000002`... O PB JSVM aplica migrações em ordem lexicográfica crescente. [VERIFIED: arquivos existentes no repo]

### Deploy da migration

O mesmo padrão do Phase 1: `docker cp` do arquivo para dentro do container + reinício do PB (ou `pocketbase migrate up` via exec). O planner deve incluir a instrução de deploy — não é automático.

---

## 2. Enum de Arquétipos — Lista Candidata Fechada

**Fonte:** seed `deploy/personas-seed/seed-personas.mjs`, verificado diretamente. [VERIFIED: código do repo]

| persona_code | Nome | Arquétipo (slug proposto) | Nationality |
|---|---|---|---|
| P01 | Mateo | `rancheiro` | Mexican |
| P02 | Lorenzo | `magnata` | Italian |
| P03 | Bruno | `capitao` | Portuguese |
| P04 | Daniel | `medico` | Argentine |
| P05 | Thiago | `vinhateiro` | Brazilian |
| P06 | Otávio | `escritor` | Spanish |
| P07 | Rafael | `bombeiro` | Mexican |
| P08 | Emilio | `chef` | Spanish |
| P09 | Andrés | `musico` | Colombian |
| P10 | Joaquín | `carpinteiro` | Mexican |
| P11 | Víctor | `arquiteto` | Chilean |

**Observações para o planner:**
- `capitao` sem cedilha (slugs de select field não devem ter caracteres especiais — padrão PB).
- A lista está 1:1 com as 11 personas ativas. Adicionar novos arquétipos no futuro requer nova migration para adicionar o valor ao select.
- O planner deve confirmar com o Alex antes de fechar — é possível que queira mesclar arquétipos parecidos (ex.: `escritor`+`musico` → `artista`) ou manter 11 granulares.
- Número final é **Claude's Discretion** (10-CONTEXT.md).

---

## 3. Destilação dos 373 Refs (D-07) — Formato e Processo

### Shape atual de `competitor_refs` [VERIFIED: migration 1700000001_competitor_refs.js]

```
text         — texto original (max 4000 chars)
type         — select: "description" | "transcription"
source       — "Corazones que Conectan"
imported_at  — date
text_hash    — SHA-256 prefix (chave de idempotência do import)
```

**Distribuição conhecida (B-01 SUMMARY):** 327 `description` (PT) + 46 `transcription` (ES).
- `description`: legendas/descrições do que acontece no vídeo, em português.
- `transcription`: falas reais do presenter, em espanhol.

### Como Speeches.jsx busca as refs hoje [VERIFIED: src/pages/Speeches.jsx linha 65-72]

```javascript
const allRefs = await pb.collection('competitor_refs').getFullList({
  requestKey: 'competitor-refs-fetch',
})
const shuffled = allRefs.sort(() => Math.random() - 0.5)
competitorRefTexts = shuffled.slice(0, 80).map(r => r.text)
```

O texto é enviado cru (sem distinção description/transcription) para o endpoint como contexto de estilo. O endpoint junta tudo numa string de referências. [VERIFIED: api/server.js linha 71]

### Formato recomendado do style-guide (Claude's Discretion) [ASSUMED]

Recomendação: **JSON**, versionado como `src/lib/competitor-style-guide.json` no repo do app. Motivo: fácil de importar como módulo ES, inspecionável e diffável no git, sem parsing adicional.

Shape proposto (a refinar no passo de destilação):

```json
{
  "generated_at": "2026-05-30",
  "source": "Corazones que Conectan (373 refs)",
  "hook_patterns": [
    "Abertura com confissão pessoal inesperada",
    "Pergunta retórica que espelha sentimento da audiência",
    "Statement de contraste (antes / depois emocional)"
  ],
  "cta_types": [
    {"type": "pergunta_direta", "example_structure": "¿Alguna vez [X]? Cuéntame."},
    {"type": "etiquetar", "example_structure": "Etiqueta a alguien que [Y]."},
    {"type": "comentar_palavra", "example_structure": "Comenta '[palabra]' si sientes esto."}
  ],
  "comment_triggers": [
    "Revelar vulnerabilidade masculina inesperada",
    "Validar experiência silenciosa da mulher 40+",
    "Pergunta que implica que ela é especial/diferente"
  ],
  "emotional_arc": [
    "Gancho de identificação (1ª linha) → tensão emocional (meio) → convite à ação (final)",
    "Confissão pessoal → revelação universal → pergunta de ressonância"
  ],
  "tone_rules": [
    "Íntimo e direto — como se falasse só com ela",
    "Nunca agressivo ou sexual explícito",
    "Máximo 25 palavras por fala; legendas com hook + CTA + hashtags"
  ],
  "language_note": "Geração sempre em espanhol. Refs em PT são contexto de padrão estrutural, não de vocabulário."
}
```

**Por que não MD:** o system-prompt precisa injetar campos específicos (hook_patterns, cta_types etc.) de forma seletiva por tipo de geração. JSON permite `JSON.stringify(guide.hook_patterns)` no template de prompt sem parsing.

### Onde o style-guide é lido no backend [VERIFIED: api/server.js + padrão de import]

O arquivo `api/server.js` já usa `import.meta.url` / `fileURLToPath` para localizar arquivos no filesystem. A leitura do style-guide segue o mesmo padrão:

```javascript
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
const __dirname = dirname(fileURLToPath(import.meta.url))
// Lido uma vez no startup (não por request — é estático)
const styleGuide = JSON.parse(readFileSync(join(__dirname, '../src/lib/competitor-style-guide.json'), 'utf-8'))
```

O campo `src/lib/` é convencional para assets do app e fica no bundle path correto. O Express serve o build estático de `api/../public` — o `src/lib/` não é exposto publicamente (não está no `app.use('/prompt-factory', express.static(...))`).

---

## 4. Injeção do Style-Guide nos Endpoints

### Estado atual dos 3 endpoints [VERIFIED: api/server.js]

**`/api/generate-speeches` (linhas 108–141):**
- Aceita `{ quantity, category, intensity, existingSpeeches, competitorRefs }`.
- Já injeta `competitorRefs` como "referencias de estilo" no user prompt (linha 71).
- `SYSTEM_PROMPT` (linha 36) é hardcoded, não usa style-guide.
- **Mudança necessária:** substituir a injeção cru de `competitorRefs` pelo style-guide estruturado no system-prompt; remover a necessidade de passar 80 textos de refs por chamada.

**`/api/generate-scenarios` (linhas 201–237):**
- Aceita `{ quantity, persona, existingScenarios }`.
- `SCENARIO_SYSTEM_PROMPT` (linha 190) é hardcoded — menciona arquétipos mas sem style-guide.
- **Mudança necessária:** adicionar style-guide (principalmente `emotional_arc` e `tone_rules`) ao system-prompt; adicionar parâmetro `archetype` ao input (hoje usa `persona.appearance` como proxy).

**`/api/generate-captions` (linhas 144–187):**
- Aceita `{ speeches }` (array com `speech_text` e `emotion_category`).
- System-prompt hardcoded (linha 154). Sem referência ao concorrente.
- **Mudança necessária:** injetar `hook_patterns` e `cta_types` do style-guide para que os hooks/CTAs sigam os padrões virais do concorrente.

### Padrão de chamada gpt-4o-mini [VERIFIED: api/server.js]

```javascript
const completion = await openai.chat.completions.create({
  model: 'gpt-4o-mini',
  messages: [
    { role: 'system', content: SYSTEM_PROMPT },   // ← style-guide entra aqui
    { role: 'user',   content: userPrompt }
  ],
  temperature: 0.9,    // speeches usa 0.95; captions usa 0.9; scenarios usa 0.9
  max_tokens: 4000,
})
```

**Estratégia de injeção recomendada:** estender o `SYSTEM_PROMPT` de cada endpoint com uma seção `PADRÕES DO CONCORRENTE:` no início. Não passar o style-guide no user prompt — system é mais barato (não entra no `max_tokens` de output) e mais estável.

**Estimativa de tokens adicionais por chamada:** o style-guide estruturado proposto tem ~400 tokens. Com gpt-4o-mini a $0.15/Mtok input, isso adiciona ~$0.00006 por chamada — negligenciável.

---

## 5. Unificação de Captions — remoção dos captionTemplates

### O que são e quem consome [VERIFIED: src/lib/promptEngine.js linhas 7–78]

`captionTemplates` é um objeto com 7 categorias emocionais, cada uma com 4–6 pares `{hook, cta}` hardcoded em espanhol. A função `generateCaption(speech)` seleciona aleatoriamente um template pela `emotion_category` da fala e concatena com um `hashtagSet` aleatório (8 opções).

**`generateCaption` é chamada em 1 único lugar:** `buildPrompt()` na linha 91 do mesmo arquivo. O resultado é embutido no final do prompt Veo3 como `**📱 LEGENDA PARA O REELS:**\n${caption}`.

**Quem chama `buildPrompt`:**
- `src/pages/PromptGenerator.jsx` linha 102 e 125 — gerador single
- `src/pages/BulkGenerator.jsx` linha 207 — gerador bulk (para cada slot)

**Caminho duplo atual em BulkGenerator:**
- Se `useAi = true`: gera captions via `/api/generate-captions` e SOBRESCREVE a legenda do `buildPrompt` (linhas 345–384). O template serve de fallback se a chamada falhar.
- Se `useAi = false`: só usa `generateCaption` (template hardcoded).

**PromptGenerator** usa apenas `buildPrompt` — não tem caminho AI para captions.

### Risco/fallback ao remover os templates

Ao remover `generateCaption` e os `captionTemplates`:
- `buildPrompt` precisa gerar o prompt sem a legenda embutida, ou com um placeholder.
- BulkGenerator `useAi=true` já funciona sem os templates (sobrescreve mesmo).
- BulkGenerator `useAi=false` perderia as legendas → **decisão**: exigir `useAi=true` para ter legenda, ou embutir uma legenda genérica como fallback.
- PromptGenerator não tem botão AI → **landmine**: ficaria sem legenda ou com placeholder vazio.

**Recomendação (Claude's Discretion):** ao remover os templates, PromptGenerator deve também ganhar um botão de geração de legenda via `/api/generate-captions`. Se não for escopo desta fase, manter um fallback ultra-simples no `buildPrompt` (sem template, só os hashtags hardcoded) até a fase seguinte adicionar o botão.

---

## 6. Catálogo Compartilhado + Filtro por Arquétipo (D-02)

### Estado atual do OWNED set [VERIFIED: src/lib/storage.js linhas 46–53]

```javascript
const OWNED = new Set([
  'pages',
  'personas',
  'outfits',       // ← tem owner; filtrado por owner no getCollection
  'technical_specs',
  'speeches',      // ← tem owner; filtrado por owner no getCollection
  'generated_prompts',
])
// scenarios NÃO está em OWNED — catálogo compartilhado (Phase 1 D-08)
```

`getCollection(name)` chama `pb.collection(name).getFullList(opts)` — sem filtro de owner. O `owner` é injetado só em escrita (addItem/updateItem). A filtragem por owner acontece nas API rules do PocketBase (Phase 5), não no storage.js.

**Conclusão:** o storage.js já está preparado para catálogos compartilhados. A API rule de `speeches` e `outfits` hoje é permissiva (`@request.auth.id != ""`). Para transformá-los em catálogo compartilhado (D-02), as mudanças necessárias são:

1. **Schema:** remover o campo `owner` de `speeches` e `outfits`, OU manter `owner` mas torná-lo nullable/não-required e ajustar a listagem.
2. **storage.js:** remover `'outfits'` e `'speeches'` do set `OWNED`.
3. **API rules:** ajustar regras para não filtrar por owner na listagem.

**Landmine:** remover `owner` de `speeches` quebra os ~597 registros legado que têm `owner` preenchido (não é breaking — o campo existe, só fica vazio nas novas inserções). Mais limpo: manter o campo mas tornar `required: false` e não injetar owner em novas inserções.

**Recomendação:** manter o campo `owner` no schema (evita migration complexa), remover `'outfits'` e `'speeches'` do OWNED set no storage.js. Nas API rules, usar `@request.auth.id != ""` (qualquer usuário autenticado pode ler) — mesmo padrão de `competitor_refs` e `scenarios`. O filtro real passa a ser por `archetype`, não por `owner`.

### Como o filtro por arquétipo entra no fluxo [VERIFIED: src/lib/promptEngine.js + src/pages/BulkGenerator.jsx]

Hoje o filtro usa `persona_id` (cenários da persona vs. genéricos). Com arquétipo:

```javascript
// promptEngine.js — generateRandomPrompt (padrão a migrar)
// ATUAL (B-02 quick):
const ownScenarios = scenarios.filter(s => s.persona_id === persona.id && s.status === 'active')
// NOVO (D-02):
const matchScenarios = scenarios.filter(s => s.archetype === persona.archetype && s.status === 'active')
const fallbackScenarios = scenarios.filter(s => !s.archetype && s.status === 'active')
const pageScenarios = matchScenarios.length > 0 ? matchScenarios : fallbackScenarios
```

O mesmo padrão se aplica a outfits e speeches. A lógica "own-first → fallback" se torna "archetype-match → fallback genérico".

---

## 7. Limpeza e Backfill — Mecânica

### Estado atual do legado (verificado em STATE.md, B-01 SUMMARY, B-02 SUMMARY)

- **Personas:** 11 ativas próprias (P01–P11) + 10 inativas do Weuker. [VERIFIED: B-01 SUMMARY]
- **Scenarios:** 165 total; ~150 sem `persona_id` (genéricos legado Weuker); após B-02, algumas personas têm cenários próprios salvos com `persona_id`. Os ~15 vinculados às 10 personas americanas ainda existem. [VERIFIED: 10-CONTEXT.md + B-02 SUMMARY]
- **Outfits:** 45 total; 100% legado Weuker; 17 ligados às personas americanas. [VERIFIED: 10-CONTEXT.md]
- **Speeches:** 597 total; 590 legado, `persona_id`=0 em todos; 7 gerados pela AI em Phase 9 (AI593–597, AI700–701). [VERIFIED: 10-CONTEXT.md + 09 CONTEXT]

### Script de limpeza — padrão one-shot idempotente [VERIFIED: deploy/migration/migrate.js]

O padrão `migrate.js` usa:
- `pb.autoCancellation(false)` — crítico para loops sequenciais.
- Auth via `pb.collection('users').authWithPassword(...)`.
- `--dry-run` mode antes do run real.
- Log por coleção com contadores created/skipped/updated.

Para a limpeza da Phase 10, o script deve:

```
// Passo A — Desvincular personas americanas de scenarios/outfits (D-06)
for each scenario where persona_id IN weukerPersonaIds:
  update(scenario.id, { persona_id: '' })      // desvincular
  update(scenario.id, { status: 'inactive' })  // aposentar (D-05)

for each outfit where persona_id IN weukerPersonaIds:
  update(outfit.id, { persona_id: '' })
  update(outfit.id, { status: 'inactive' })

// Passo B — Marcar legado genérico Weuker como inactive (D-05)
// Scenarios sem persona_id e sem archetype = legado Weuker genérico
for each scenario where !archetype && !persona_id && status='active':
  update(scenario.id, { status: 'inactive' })

// Speeches: todos os 597 com status='active' e sem archetype → inactive
// (exceto os 7 gerados por AI que têm speech_code AI*)
for each speech where !archetype && !speech_code.startsWith('AI'):
  update(speech.id, { status: 'inactive' })
```

**Atenção:** marcar todos os speeches legado como `inactive` deixa o pool vazio até a regeneração. O planner deve decidir a ordem: (a) regenerar primeiro, depois inactive; ou (b) inactive primeiro e aceitar que o app fica com 7 speeches até a regen. Opção (a) é mais segura para continuidade operacional.

### Backfill de arquétipo nas personas [VERIFIED: seed-personas.mjs]

As 11 personas ativas já existem — só precisam de `archetype` preenchido. O valor correto é derivado diretamente do seed:

```javascript
const PERSONA_ARCHETYPES = {
  'P01': 'rancheiro', 'P02': 'magnata', 'P03': 'capitao',
  'P04': 'medico',    'P05': 'vinhateiro', 'P06': 'escritor',
  'P07': 'bombeiro',  'P08': 'chef',       'P09': 'musico',
  'P10': 'carpinteiro', 'P11': 'arquiteto'
}
// Script: busca persona por persona_code, atualiza archetype
```

---

## 8. Pisos de Volume (D-09)

### Estado atual vs. piso mínimo

| Arquétipo | Arquét. | Scenarios (est.) | Pisos D-09 | Deficit |
|-----------|---------|------------------|-----------|---------|
| rancheiro (Mateo/P01) | P01 | ~5–8 (gerados B-02) | 8–12 | 0–7 |
| magnata (Lorenzo/P02) | P02 | 0 (legado genérico) | 8–12 | 8–12 |
| capitao (Bruno/P03) | P03 | 0 | 8–12 | 8–12 |
| medico, vinhateiro, escritor, bombeiro, chef, musico, carpinteiro, arquiteto | P04–P11 | 0 cada | 8–12 cada | 8–12 cada |

**Total de scenarios a gerar:** ~80–120 (11 arquétipos × 8–12 cada, descontando os já gerados pelo B-02).

| Asset | Total Atual | Legado inactive | Novo pool alvo | A gerar |
|-------|------------|-----------------|----------------|---------|
| Scenarios | ~165 | ~150 legado | 88–132 (8–12 × 11) | ~80–120 |
| Outfits | 45 | 45 (todos legado) | 44–66 (4–6 × 11) | 44–66 |
| Speeches | 597 | ~590 legado | 220–330 (20–30 × 11) | ~220–330 |

### Estimativa de custo gpt-4o-mini [ASSUMED: baseado nos custos observados em B-02 e Phase 9]

- Scenarios: ~$0.0002 por chamada de 8 cenários. Total ~$0.003–$0.005 para todas as personas.
- Speeches: ~$0.0001 por fala. Total ~$0.022–$0.033 para 220–330 falas.
- Outfits: endpoint não existe ainda — a criar. Estimativa similar a scenarios.
- Destilação do style-guide (1 chamada, 373 refs como contexto): ~$0.002–$0.005 (custo de input alto; output pequeno).

**Total estimado: < $0.05 USD** — negligenciável.

### Tempo de execução da regen

Com batches de 8–15 itens por chamada e latência típica de 3–8s por chamada gpt-4o-mini:
- Scenarios: ~11 chamadas → ~1–2 min
- Speeches: ~15–22 chamadas → ~2–4 min
- Outfits: ~11 chamadas → ~1–2 min
- Total: ~5–10 min de regen completa

---

## Common Pitfalls

### Pitfall 1: `required: true` na migration de arquétipo
**O que dá errado:** PB valida todos os registros existentes ao salvar a collection. Com 165 scenarios sem `archetype`, a migration falha.
**Como evitar:** sempre `required: false` na migration. Backfill é passo separado.
**Sinal de alerta:** erro `"archetype: cannot be blank"` no log da migration.

### Pitfall 2: Bug "Salvar Todos saves only ~3" — requestKey:null
**O que dá errado:** `Promise.all` com múltiplos `addItem` na mesma collection cancela chamadas anteriores automaticamente (SDK auto-cancel).
**Como evitar:** `storage.js` já resolve isso com `{ requestKey: null }` em todas as mutações. Qualquer novo código que use `pb.collection(x).create()` diretamente (fora do storage.js) precisa também passar `{ requestKey: null }`.
**Contexto:** bug corrigido em quick 260529-jiv. [VERIFIED: STATE.md Quick Tasks]

### Pitfall 3: `new SelectField()` nested em `fields:[]` de nova Collection
**O que dá errado:** silentemente ignorado no interop Goja→Go — o campo some sem erro.
**Como evitar:** objetos planos `{name, type, values, ...}` em `fields:[]` de nova collection; `new SelectField(...)` só em `.fields.add()` em collections existentes.
**Referência:** comentário explícito em `1700000000_initial_schema.js` linhas 36–41. [VERIFIED]

### Pitfall 4: Marcar speeches como `inactive` antes de regenerar
**O que dá errado:** app fica com apenas 7 speeches disponíveis (AI593–597 + AI700–701); BulkGenerator falha com "nenhuma fala encontrada".
**Como evitar:** ordem correta: regenerar pool novo por arquétipo PRIMEIRO, depois marcar legado como inactive conforme o piso D-09 é atingido.

### Pitfall 5: D-02 — remover `speeches`/`outfits` do OWNED sem ajustar API rules
**O que dá errado:** se a API rule de listagem ainda filtra por owner (`owner = @request.auth.id`), o `getFullList()` retorna vazio mesmo após remover do OWNED set.
**Como evitar:** ao mover para catálogo compartilhado, a API rule de list/view deve mudar para `@request.auth.id != ""` (qualquer usuário autenticado). Phase 5 deve ser notificada desta mudança.

### Pitfall 6: Style-guide versionado no app mas não no Express path
**O que dá errado:** `api/server.js` lê o arquivo via `readFileSync` relativo ao `__dirname` do módulo. Se o path relativo entre `api/` e `src/lib/` mudar durante um refactor de build, a leitura silencia.
**Como evitar:** usar `join(__dirname, '../src/lib/competitor-style-guide.json')` — e testar com `node api/server.js` localmente antes de deploy.

---

## Don't Hand-Roll

| Problema | Não construir | Usar em vez | Por quê |
|----------|---------------|-------------|---------|
| Destilação dos 373 refs | Parser customizado de padrões | gpt-4o-mini (1 chamada com os 373 textos) | LLM extrai padrões semânticos latentes melhor que regras manuais |
| Idempotência de scripts de limpeza | Flag de "já rodei" em arquivo | Checar estado antes de agir (`filter(s => s.archetype === null)`) | Padrão já estabelecido em migrate.js |
| Filtro por arquétipo | Tabela de relacionamento arquétipo→asset | Campo `archetype` select + filter client-side | Volume atual (centenas de registros) não justifica complexidade |
| Anti-repetição na geração | Set de IDs usados no DB | `existingScenarios` / `existingSpeeches` passados no body | Padrão já estabelecido nos 3 endpoints |

---

## Code Examples

### Extensão de collection existente com novo campo select (Técnica B)
```javascript
// Source: deploy/pocketbase/pb_migrations/1700000000_initial_schema.js (linha 55-68)
const users = app.findCollectionByNameOrId("users")
users.fields.add(new SelectField({
  name: "role",
  required: true,
  values: ["admin", "funcionario"],
  maxSelect: 1,
}))
app.save(users)
```

### Injeção de style-guide no system-prompt de speeches
```javascript
// Source: padrão a criar em api/server.js (estende SYSTEM_PROMPT existente)
const guideSection = `\n\nPADRÕES DO CONCORRENTE (estrutura de engajamento comprovado):
HOOKS: ${styleGuide.hook_patterns.join(' | ')}
CTAs: ${styleGuide.cta_types.map(c => c.type).join(' | ')}
GATILHOS: ${styleGuide.comment_triggers.join(' | ')}
ARCO EMOCIONAL: ${styleGuide.emotional_arc[0]}`

const SYSTEM_PROMPT_ENRICHED = SYSTEM_PROMPT + guideSection
```

### Filtro por arquétipo no promptEngine.js (substituição do filtro por persona_id)
```javascript
// Source: adaptação de promptEngine.js linhas 193-196
const matchScenarios = scenarios.filter(
  s => s.archetype === persona.archetype && s.status === 'active'
)
const fallback = scenarios.filter(s => !s.archetype && s.status === 'active')
const pageScenarios = matchScenarios.length > 0 ? matchScenarios : fallback
```

### Promise.all com requestKey:null (padrão anti-cancelamento)
```javascript
// Source: src/lib/storage.js linhas 75, 85, 91 + quick 260529-jiv
await Promise.all(newItems.map(item => addItem('speeches', item)))
// addItem já passa { requestKey: null } internamente — não precisa repetir
```

---

## Runtime State Inventory

Esta fase é de refactor/migração — inclui mudanças em dados persistidos.

| Categoria | Itens encontrados | Ação necessária |
|-----------|-------------------|-----------------|
| Stored data — campo `archetype` | Ausente em todos os registros (personas, scenarios, outfits, speeches) | Migration JSVM adiciona o campo; backfill via script preenche personas P01–P11 |
| Stored data — legado Weuker | ~590 speeches + ~150 scenarios + 45 outfits com `status='active'` sem `archetype` | Marcar `inactive` conforme piso D-09 é atingido |
| Stored data — scenarios vinculados às personas americanas | ~15 scenarios com `persona_id` in {weukerPersonaIds} | Desvincular (`persona_id`→'') + `status='inactive'` |
| Stored data — outfits vinculados às personas americanas | ~17 outfits com `persona_id` in {weukerPersonaIds} | Desvincular + `status='inactive'` |
| Stored data — 10 personas americanas | Já estão `inactive` (feito em B-01). 0 páginas vinculadas. | Nenhuma ação adicional |
| Live service config | Nenhum serviço externo armazena string "archetype" ou nomes de arquétipo | Nenhuma ação |
| OS-registered state | Nenhum | Nada |
| Secrets/env vars | Nenhum novo — endpoints usam `OPENAI_API_KEY` já presente | Nada |
| Build artifacts | `src/lib/competitor-style-guide.json` (novo arquivo) precisa estar no build | Vite inclui automaticamente arquivos em `src/lib/` se importados — verificar import no server.js |

**Nota sobre personas:** as 10 personas americanas já estão `inactive` e sem páginas vinculadas (B-01 SUMMARY). Não é necessário nenhuma ação adicional nelas.

---

## Environment Availability

| Dependência | Requerida por | Disponível | Versão | Fallback |
|-------------|---------------|-----------|--------|---------|
| Node.js ≥18 | Scripts de migração/seed | Verificar na druska | — | — |
| OpenAI API Key (`OPENAI_API_KEY`) | Endpoints de geração + destilação | Já em prod (endpoints funcionam) | — | — |
| PocketBase prod | Migration JSVM, scripts de limpeza | Prod no ar (verificado em Phase 9) | 0.38.2 | — |
| gpt-4o-mini | Destilação + geração | Confirmado funcional (Phase 9 verificado) | — | — |

---

## Validation Architecture

### Test Framework

Não existe framework de testes automatizados no projeto. O padrão de validação é:

| Propriedade | Valor |
|-------------|-------|
| Framework | Nenhum — validação manual + scripts de smoke |
| Quick run | `node -c api/server.js` (syntax check) + `npm run build` (vite build) |
| Full suite | `npm run build` + smoke manual no browser |

### Phase Requirements → Test Map

| Req ID | Comportamento | Tipo | Comando/Método | Arquivo existe? |
|--------|--------------|------|----------------|-----------------|
| ARCH-01 | Campo `archetype` presente em personas/scenarios/outfits/speeches | Migration smoke | Verificar via admin UI ou `curl /api/collections/personas/records` | N/A (migration) |
| ARCH-02 | Backfill das 11 personas com arquétipo correto | Script output | Log do script de backfill mostra `updated=11, skipped=0` | N/A |
| ENGINE-01 | Style-guide gerado e commitado | Manual | `cat src/lib/competitor-style-guide.json` | N/A (novo) |
| ENGINE-02 | `/api/generate-speeches` injeta style-guide | Integration | Testar com body mínimo; verificar que resposta é espanhol inédito | N/A |
| ENGINE-03 | `/api/generate-captions` injeta hook_patterns | Integration | Testar batch de 3 speeches; verificar diversidade de hooks | N/A |
| POOL-01 | Piso D-09 atingido por arquétipo | Script gate | Query por arquétipo: `count(scenarios where archetype='rancheiro') >= 8` | N/A |
| CLEAN-01 | Scenarios/outfits das personas americanas inactive | Script output | `count(scenarios where persona_id in weukerIds AND status='active') = 0` | N/A |

---

## Open Questions

1. **Ordem das operações de limpeza e regen**
   - O que sabemos: marcar speeches como `inactive` antes de regenerar deixa o app com apenas 7 falas.
   - O que está incerto: o Alex opera o app diariamente — há tolerância para janela curta com pool magro?
   - Recomendação: regenerar por arquétipo PRIMEIRO, depois inactive o legado conforme o piso é atingido arquétipo a arquétipo.

2. **outfits — endpoint `/api/generate-outfits` não existe**
   - O que sabemos: os 3 endpoints existentes (scenarios, speeches, captions) cobrem 3 das 4 coleções. Outfits não tem endpoint de geração.
   - O que está incerto: o planner deve incluir a criação desse endpoint nesta fase, ou tratar outfits manualmente (admin UI)?
   - Recomendação: incluir na Phase 10 — o padrão de endpoint é trivial (copiar o de scenarios adaptando o system-prompt).

3. **Remoção do `owner` de speeches/outfits ou manter**
   - O que sabemos: OWNED set injeta owner automaticamente. Catálogo compartilhado (D-02) não precisa de owner.
   - O que está incerto: manter `owner` nullable no schema (menor impacto) vs. remover (mais limpo, breaking).
   - Recomendação: manter o campo `owner` existente (required: false), remover do OWNED set no storage.js. Novo pool gerado ficará sem owner.

4. **PromptGenerator — captions sem AI**
   - O que sabemos: PromptGenerator não tem caminho AI para captions — usa só `generateCaption` (template).
   - O que está incerto: ao remover os templates, PromptGenerator fica sem legenda.
   - Recomendação: manter um fallback mínimo em `buildPrompt` (hashtags fixos sem hook/CTA) ou adicionar o botão de caption AI ao PromptGenerator nesta fase.

---

## Assumptions Log

| # | Claim | Seção | Risco se errado |
|---|-------|-------|-----------------|
| A1 | Formato JSON recomendado para o style-guide | §3 Destilação | Baixo — mudança trivial para MD; impacto só no script de injeção |
| A2 | Custo da destilação < $0.01 | §8 Pisos de volume | Baixo — 373 refs × ~200 tokens médios = ~75k tokens input; $0.15/Mtok = ~$0.011 |
| A3 | ~15 scenarios + ~17 outfits vinculados às personas americanas (número da CONTEXT) | §7 Limpeza | Médio — números exatos dependem do estado atual do prod PB; o script deve ser idempotente e baseado em query, não em contagem hardcoded |
| A4 | Speeches geradas por AI (AI593–AI597, AI700–AI701) têm `speech_code` iniciando com "AI" | §7 Limpeza | Médio — confirmar antes de usar como critério de exclusão no script; alternativa: checar `created >= 2026-05-29` |

---

## Sources

### Primary (HIGH confidence)
- `deploy/pocketbase/pb_migrations/1700000000_initial_schema.js` — padrão JSVM migration; Técnica A e B verificadas
- `deploy/pocketbase/pb_migrations/1700000001_competitor_refs.js` — shape de competitor_refs
- `deploy/personas-seed/seed-personas.mjs` — 11 personas P01–P11 com arquétipos
- `api/server.js` — 3 endpoints de geração (linhas 64–237); padrão gpt-4o-mini; `SYSTEM_PROMPT` verificado
- `src/lib/promptEngine.js` — `captionTemplates` (7 categorias); `generateCaption`; `buildPrompt`; `generateRandomPrompt`
- `src/lib/storage.js` — conjunto OWNED; `requestKey: null`; `injectOwner`
- `src/pages/Speeches.jsx` — busca 80 refs random; `Promise.all` save; padrão modal AI
- `src/pages/Scenarios.jsx` — geração AI por persona_id; padrão modal AI
- `src/pages/BulkGenerator.jsx` — filtro own-first; geração captions em batch; path AI
- `.planning/quick/20260530-personas-proprias-b01/SUMMARY.md` — inventário de personas ativas/inativas
- `.planning/quick/20260530-scenarios-ia-b02/SUMMARY.md` — estado dos scenarios pós-B-02
- `10-CONTEXT.md` — todas as decisões D-01..D-09 travadas

### Secondary (MEDIUM confidence)
- `STATE.md` — quick tasks completadas; bug requestKey:null (260529-jiv)
- `ROADMAP.md` Phase 10 — escopo das 4 frentes

### Tertiary (LOW confidence)
- Estimativas de custo gpt-4o-mini (A2) — baseado em custos observados em B-02 e Phase 9 mas não medidos para a destilação especificamente

---

## Metadata

**Research date:** 2026-05-30
**Valid until:** 2026-06-30 (stack estável; expirar se app for refatorado)

**Confidence breakdown:**

| Área | Nível | Razão |
|------|-------|-------|
| Schema JSVM migration | HIGH | Código verificado; padrão comprovado em 2 migrations existentes |
| Enum de arquétipos | HIGH | Derivado diretamente do seed verificado |
| Shape dos endpoints | HIGH | Código do server.js lido integralmente |
| captionTemplates e quem consome | HIGH | promptEngine.js e BulkGenerator lidos integralmente |
| Modelo OWNED → compartilhado | HIGH | storage.js verificado; impacto mapeado |
| Formato do style-guide | ASSUMED | Recomendação razoável; não há precedente no projeto |
| Contagens exatas de legado | MEDIUM | Números da CONTEXT (aproximados); prod não consultável agora |
| Estimativas de custo/tempo | ASSUMED | Baseado em experiência Phase 9; não medido para cenário desta fase |
