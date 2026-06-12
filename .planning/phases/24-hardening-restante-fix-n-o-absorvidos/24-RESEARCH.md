# Phase 24: Hardening Restante (FIX não absorvidos) - Research

**Researched:** 2026-06-12
**Domain:** Frontend hardening (React 18 + Vite 6 + PocketBase SDK) — UX/robustez em 4 telas CRUD + auth reativo
**Confidence:** HIGH (todos os achados vêm de leitura direta do código-fonte real no repo `prompt-factory`)

## Summary

Esta fase é 100% trabalho no **frontend do app irmão** (`/home/alex/projects/prompt-factory/`), não no repo `prompt-factory-db`. Nenhuma library nova, nenhuma migration, nenhum deploy de infra. São fixes pontuais de UX/robustez nas telas **Outfits, Pages, Personas, Slots** e no auth (`pb.js` + `RequireAuth.jsx` + `Layout.jsx`).

As quatro telas-alvo compartilham o **mesmo shape** (form em modal + grid de cards + `save()`/`handleDelete()` via `storage.js`), o que torna FIX-03 e FIX-04 aplicáveis de forma uniforme. A pesquisa confirmou os bugs reais lendo cada arquivo: as 4 telas têm o **early-return EmptyState que esconde o botão de criação** (FIX-01 contraditório com a coverage map — ver Open Questions), os `save()` enviam o **objeto `form` inteiro como payload** (incluindo campos do registro PB ao editar → risco de 404 por `owner` no body), nenhum save/delete tem **guard de duplo-clique ou loading state**, e Outfits/Pages/Personas usam `window.confirm()` nativo. Slots já tem payload limpo (bom modelo a copiar) mas valida intensidade **1–5** quando D-07 pede **1–4**, não tem **botão reativar**, **ordenação por horário** nem **alerta de emotion_categories vazio**.

O fix de auth (FIX-09) é mais simples do que o CONTEXT sugere: o mecanismo de soft-redirect via React Router **já existe** em `RequireAuth.jsx` (subscreve `authStore.onChange` → re-render → `<Navigate>`). Basta **remover o `window.location.assign` do `pb.js`** e deixar o `afterSend` só fazer `authStore.clear()`. Não é preciso bridge router↔SDK fora de componente.

**Primary recommendation:** Construir 1 componente `ConfirmModal` + hook `useConfirm` (molde: `ImportCompetitorModal.jsx`), aplicar o trio payload-limpo/guard/loading uniformemente nas 4 telas, e trocar o hard-reload do 401 por `authStore.clear()` puro (deixando o `RequireAuth` existente navegar). Role reativo na Sidebar = subscrever `authStore.onChange` no `Layout.jsx`.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Modal de confirmação (`ConfirmModal`) | Browser/Client (React) | — | UX puro; sem backend |
| Erro inline + limpeza (timeout/dismiss) | Browser/Client (React state) | — | Estado local de form; `ErrorState.jsx` reuso |
| Payload limpo no save/update | Browser/Client | API/PocketBase (regra de update) | Cliente monta payload; a regra de update do PB **rejeita `owner` no body** (404) — o fix é client-side mas a constraint é server-side |
| Guard duplo-clique + loading | Browser/Client (React state) | — | `disabled` + flag de in-flight |
| Contagem de dependências FIX-06 | Browser/Client | API/PocketBase (query `generated_prompts`) | Cliente consulta `page_id` antes de confirmar |
| Filtro/busca arquétipo Outfits | Browser/Client | — | Filtro client-side sobre coleção já carregada |
| Slots: reativar/ordenar/validar/alertar | Browser/Client | — | UX + validação client-side; unique index é defesa server |
| Auth 401 → React Router | Browser/Client (RequireAuth `<Navigate>`) | — | Navegação SPA sem hard reload; `authStore` é a fonte da verdade |
| Role reativo na Sidebar | Browser/Client (`authStore.onChange`) | — | Re-render do Layout ao mudar auth |

## Standard Stack

Nenhuma library nova. Tudo já está instalado no `prompt-factory`.

### Core (já presentes — versões verificadas em package.json)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| react | ^18.3.1 | UI + estado local (`useState`) | Já é o app; FIX-04/03 são puro estado React `[VERIFIED: package.json]` |
| react-router-dom | ^6.22.0 | Navegação SPA; `<Navigate>`, `useNavigate`, `authStore.onChange`→re-render | Mecanismo do soft-redirect 401 (FIX-09) já existe em `RequireAuth.jsx` `[VERIFIED: package.json + src/components/RequireAuth.jsx]` |
| pocketbase (JS SDK) | ^0.27.0 | Cliente PB; `authStore.onChange`, `afterSend`, CRUD | `authStore.onChange` já usado; `afterSend` é o ponto do 401 `[VERIFIED: package.json + src/lib/pb.js]` |
| vite | ^6.0.5 | Build/dev | `import.meta.env.VITE_PB_URL` já em uso `[VERIFIED: package.json]` |
| lucide-react | (instalado) | Ícones (X, Loader2, AlertCircle, Clock, etc.) | Usado em todos os componentes existentes `[VERIFIED: imports nos .jsx]` |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `ConfirmModal` + `useConfirm` caseiro | Lib de toast/dialog (radix, react-hot-toast) | **REJEITADO** — D-01/D-02 lockam "sem componente novo de toast"; o app não tem essas libs e CONTEXT defere toast para v4 |
| Soft-redirect via `RequireAuth` `<Navigate>` (existente) | Bridge router↔SDK (navigate em module scope, ex. jasonwatmore pattern) | **REJEITADO** — desnecessário; `authStore.onChange` já dispara o re-render. Bridge adiciona acoplamento frágil entre `pb.js` e o router `[CITED: jasonwatmore.com — confirma que é uma opção, não a recomendada aqui]` |

**Installation:** Nenhuma. `npm install` não roda nesta fase.

## Package Legitimacy Audit

Não aplicável — esta fase **não instala nenhum pacote**. Todas as libs usadas já estão no `package.json` do `prompt-factory` (verificadas via leitura direta). Sem superfície de slopsquatting.

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| FIX-01 | EmptyState não esconde botão de criação (restante) | **Bug confirmado nas 4 telas** (early-return antes do header com botão). Ver Open Questions — coverage map diz Complete, mas o código não bate. |
| FIX-02 | `archetype` em Personas/Outfits | Outfits já injeta `archetype` no save de IA. Personas **não tem campo `archetype`** no form nem emptyForm (persona É a fonte do arquétipo). Provável não-gap; planner deve confirmar schema. |
| FIX-03 | Payload limpo + guard duplo-clique + loading (cross-tela) | `save()` em Outfits/Pages/Personas passa `form`/`payload` inteiro; ao editar, `setForm(record)` copia campos PB (`id`, `created`, `owner`...) → `updateItem` envia `owner` no body → **404** (gotcha confirmado em `storage.js`). Slots já monta payload explícito (modelo). Nenhuma tela tem guard nem loading. |
| FIX-04 | Erros inline limpam + modais estilizados | `inlineError` existe em todas; nunca limpa em timeout/reabertura. Outfits/Pages/Personas usam `window.confirm`/`confirm`. Slots limpa erro no cancelar (parcial). `ImportCompetitorModal.jsx` é o molde. `ErrorState.jsx` reuso (D-02). |
| FIX-05 | Batch Outfits | **Já Complete** (coverage map) — não tocar. Outfits AI usa `Promise.all` com `requestKey:null`. |
| FIX-06 | Delete página avisa dependências, sem cascade | `generated_prompts.page_id` existe. "X prompts" = total com `page_id=id`; "Y na fila" = `status='generated'`. Órfãos preservados (sem cascade — PB não cascateia por padrão). |
| FIX-07 | Outfits filtro/busca por arquétipo + badge | Outfits tem `outfit.archetype`; cards não mostram badge nem há filtro. `ARCHETYPES` const já existe no arquivo. |
| FIX-08 | Slots: reativar/ordenar/validar 1–4/alerta vazio | Validação atual é **1–5** (deve ser 1–4); sem reativar; sem sort; sem alerta de `emotion_categories` vazio. |
| FIX-09 | Auth reativo: 401 via React Router, role reativo | `pb.js` faz `window.location.assign` (hard reload). `RequireAuth` já tem `onChange`→`<Navigate>`. `Layout.jsx` lê `role` 1x no render (não reativo). |
| FIX-10 | Misc (labels, dead code, Calendar segunda) | **Já Complete** (coverage map: 18+19+24). Verificar se sobra algo nas 4 telas; não duplicar. |

## Architecture Patterns

### System Architecture Diagram

```
┌─ Browser (SPA prompt-factory, basename=/prompt-factory) ─────────────┐
│                                                                       │
│  Page (Outfits/Pages/Personas/Slots)                                  │
│    ├─ useCollection(name) ──► pb.collection(name).getFullList()       │
│    │                            │ (refetch após mutação)              │
│    ├─ form state ──► save() ────┤                                     │
│    │                  │  payload LIMPO (só campos do form) ──► PB      │
│    │                  └─ guard duplo-clique + loading (NOVO)           │
│    ├─ handleDelete ──► useConfirm() ──► <ConfirmModal> (NOVO)          │
│    │                     │ (FIX-06: query deps antes de confirmar)    │
│    │                     └─► deleteItem() / updateItem(status)         │
│    └─ inlineError ──► <ErrorState>/inline (limpa em dismiss/timeout)   │
│                                                                       │
│  pb.js (cliente único)                                                │
│    └─ afterSend(401) ──► authStore.clear()  ◄── (REMOVER location.assign)
│                            │                                          │
│  authStore.onChange ──────┼──► RequireAuth: <Navigate to=/login>      │
│                            └──► Layout: role/email reativos (NOVO)     │
└───────────────────────────────────────────────────────────────────────┘
         │ (mutações com requestKey:null — opt-out auto-cancel)
         ▼
   PocketBase (prod druska) — updateRule REJEITA owner no body (404)
```

### Recommended Structure (novos arquivos)
```
prompt-factory/src/
├── components/
│   ├── ConfirmModal.jsx     # NOVO — D-01 (molde: ImportCompetitorModal.jsx)
│   └── ...
├── lib/
│   └── useConfirm.js        # NOVO — D-01 (hook que controla o ConfirmModal)
└── pages/
    ├── Outfits.jsx          # FIX-03,04,07
    ├── Pages.jsx            # FIX-03,04,06
    ├── Personas.jsx         # FIX-03,04 (verificar FIX-02)
    └── Slots.jsx            # FIX-03,04,08
```

### Pattern 1: Payload limpo no save (FIX-03) — modelo Slots
**What:** Montar o payload explicitamente com SÓ os campos do form, nunca espalhar o registro PB.
**When to use:** Todo `save()`/`update` editável.
**Example:**
```javascript
// Source: src/pages/Slots.jsx (já correto — copiar para Outfits/Pages/Personas)
const payload = {
  horario: form.horario, label: form.label,
  intensities: ints, emotion_categories: [...],
  formality: form.formality, status: form.status,
}
if (editing) await updateItem('posting_slots', editing.id, payload)
else         await addItem('posting_slots', payload)
```
**Anti-pattern atual (Outfits/Pages/Personas):** `updateItem('outfits', editing.id, form)` — `form` veio de `setForm(outfit)` (registro PB completo) → carrega `id`/`created`/`owner` → o updateRule do PB **404a** por `owner` no body (gotcha confirmado em `storage.js` e na memória `pb_filter_and_update_gotchas`).

### Pattern 2: Guard duplo-clique + loading (FIX-03)
**What:** Flag `saving` que desabilita o botão e mostra spinner; early-return se já em voo.
**Example:**
```javascript
// Source: padrão de ImportCompetitorModal.jsx (importing/Loader2)
const [saving, setSaving] = useState(false)
async function save() {
  if (saving) return            // guard duplo-clique
  setSaving(true)
  try { /* ... */ } finally { setSaving(false) }
}
// botão:
<button onClick={save} disabled={saving} className="btn-primary flex items-center gap-2">
  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
  {saving ? 'Salvando…' : 'Salvar'}
</button>
```

### Pattern 3: 401 soft-redirect (FIX-09 / D-08) — REMOVER hard reload
**What:** `afterSend` só limpa o authStore; o `RequireAuth` existente faz a navegação.
**Example:**
```javascript
// Source: src/lib/pb.js (estado ATUAL — trocar location.assign)
pb.afterSend = function (response, data) {
  if (response.status === 401) {
    pb.authStore.clear()          // ◄── authStore.onChange dispara em RequireAuth
    // REMOVER: window.location.assign(...)  ← hard reload mata bulk em andamento
  }
  return data
}
```
```javascript
// Source: src/components/RequireAuth.jsx (JÁ FUNCIONA — não precisa mudar a lógica)
pb.authStore.onChange(() => setAuthValid(pb.authStore.isValid))
// → !authValid ? <Navigate to="/login" state={{ from: location }} replace /> : <Outlet/>
```
`Login.jsx` já honra `location.state.from` E `?next=` (deep-links). A perda do `?next=` no afterSend é coberta pelo `state.from`. **HIGH confidence** — toda a maquinaria já existe.

### Pattern 4: Role reativo na Sidebar (FIX-09)
**What:** `Layout.jsx` lê `role` 1x no render (linha 33) — não re-renderiza ao mudar auth. Subscrever `authStore.onChange`.
**Example:**
```javascript
// Source: padrão idêntico ao RequireAuth.jsx
const [authTick, setAuthTick] = useState(0)
useEffect(() => pb.authStore.onChange(() => setAuthTick(t => t+1)), [])
const userRole = pb.authStore.record?.role  // recomputado a cada onChange
```

### Pattern 5: ConfirmModal + useConfirm (FIX-04 / D-01)
**What:** Modal estilizado reutilizável que resolve uma Promise no confirmar/cancelar. Substitui `window.confirm`.
**When to use:** Todo delete/desativar nas 4 telas. FIX-06 passa `details` (contagem) como prop.
**Skeleton (Claude's Discretion na estrutura interna):**
```javascript
// useConfirm.js
export function useConfirm() {
  const [state, setState] = useState(null) // { message, details, resolve } | null
  const confirm = (opts) => new Promise(res => setState({ ...opts, resolve: res }))
  const modal = state && (
    <ConfirmModal {...state}
      onConfirm={() => { state.resolve(true); setState(null) }}
      onCancel={() => { state.resolve(false); setState(null) }} />
  )
  return { confirm, modal }
}
// uso: if (!await confirm({ message: 'Deletar?', details: '3 prompts, 1 na fila' })) return
```
**Molde visual:** `ImportCompetitorModal.jsx` (overlay `fixed inset-0 bg-black/60`, card `bg-dark-800 border border-dark-600 rounded-xl`, botões `btn-secondary`/`btn-primary`).

### Anti-Patterns to Avoid
- **Espalhar registro PB no payload de update** → `owner` no body → 404 (gotcha confirmado).
- **`window.location.assign` no 401** → hard reload destrói estado de bulk em andamento (o motivo exato de FIX-09 existir).
- **`new PocketBase()` em componente** → authStore divergente (proibido pelo projeto; CLAUDE.md).
- **Construir toast novo** → fora de escopo (D-02; deferido v4).
- **Early-return EmptyState antes do header** → esconde botão de criar (o bug FIX-01).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Confirmação de delete | Vários modais ad-hoc por tela | 1 `ConfirmModal` + `useConfirm` (D-01) | Consistência visual; um só lugar para manter |
| Redirect de 401 | navigate-em-module-scope / router bridge | `authStore.clear()` + `RequireAuth` existente | A maquinaria já existe e é idiomática |
| Mapeamento de erro PB → PT | `if (status===...)` espalhado | `mapPbError()` (`pbError.js`) | Strings lockadas num seam só |
| Cancelamento de request paralelo | AbortController manual | `requestKey:null` (mutações) já em `storage.js` | SDK auto-cancel já tratado |
| Validação de auth reativa | polling de `authStore.isValid` | `authStore.onChange` | SDK emite evento nativo cross-tab |

**Key insight:** ~80% da infraestrutura desta fase já existe (`mapPbError`, `RequireAuth.onChange`, `storage.js` payload helpers, molde de modal). O trabalho é **aplicar uniformemente**, não construir do zero.

## Runtime State Inventory

Esta fase é **edição de código frontend pura** — sem rename, sem migration de dados, sem mudança de schema/secrets/infra.

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | Nenhum — None. FIX-06 lê `generated_prompts` mas não migra nada; órfãos são preservados por design. | Nenhuma |
| Live service config | Nenhum — None. Sem mudança em Coolify/Cloudflare/PB settings. | Nenhuma |
| OS-registered state | Nenhum — None. | Nenhuma |
| Secrets/env vars | Nenhum — None. `VITE_PB_URL` inalterado. | Nenhuma |
| Build artifacts | Deploy do bundle Vite após o fix (ver gotcha `coolify_swap_stale_assets`: conferir hash do bundle no container + hard reload antes de testar). | Rebuild + deploy normal do app |

## Common Pitfalls

### Pitfall 1: `owner` no body do update → 404 silencioso
**What goes wrong:** Ao editar, `setForm(record)` copia `owner`; `updateItem` envia no body; updateRule do PB exige `@request.body.owner:isset = false` → responde **404** (não 400).
**Why it happens:** O 404 parece "registro não encontrado" mas é a regra rejeitando o `owner`.
**How to avoid:** Payload explícito com só campos do form (Pattern 1). Nunca `setForm(record)` direto sem sanitizar, ou monte o payload no `save()`.
**Warning signs:** Edit de Outfit/Page/Persona retorna 404 com o registro claramente existindo. (Memória `pb_filter_and_update_gotchas`.)

### Pitfall 2: Hard reload mata o bulk em andamento
**What goes wrong:** `window.location.assign` no 401 recarrega a página, perdendo o estado do BulkGenerator a meio de uma geração.
**How to avoid:** `authStore.clear()` puro + navegação React Router (Pattern 3).
**Warning signs:** Token expira durante bulk e o usuário perde tudo o que estava na fila local.

### Pitfall 3: FIX-01 já marcado Complete mas o bug persiste
**What goes wrong:** A coverage map diz FIX-01 Complete, mas as 4 telas ainda têm `if (X.length === 0) return <EmptyState>` ANTES do header com o botão de criar — o EmptyState ocupa a tela inteira e não há como criar o primeiro registro.
**How to avoid:** Mover o EmptyState para DENTRO do return principal (depois do header), ou renderizar o header sempre e o EmptyState só na área da grid. **Confirmar com Alex** se isto entra no escopo (ver Open Questions).
**Warning signs:** Coleção vazia → tela só mostra "Nenhum X ainda", sem botão.

### Pitfall 4: Slots valida 1–5 mas D-07 quer 1–4
**What goes wrong:** `if (... n < 1 || n > 5)` aceita intensidade 5; o domínio do produto é 1–4.
**How to avoid:** Trocar `> 5` por `> 4` e o placeholder/label "1-5" → "1-4". Confirmar que slots existentes com intensidade 5 (se houver) não quebram — validação só no save.

### Pitfall 5: Inline error que nunca limpa
**What goes wrong:** `inlineError` setado num erro fica visível para sempre (não limpa ao reabrir o modal nem com timeout).
**How to avoid:** D-02 — limpar `inlineError` ao abrir modal, ao cancelar, e/ou via timeout. Slots já limpa no cancelar (modelo parcial); estender às outras telas e adicionar reset no abrir.

### Pitfall 6: Deploy serve bundle antigo
**What goes wrong:** Pós-deploy no Coolify, o 1º load serve `index.html` antigo / 404 de módulo.
**How to avoid:** Conferir hash do bundle no container (`docker exec ls assets`) + hard reload antes de testar (memória `coolify_swap_stale_assets`).

## Code Examples

### FIX-06: contar dependências antes do confirm (Pages)
```javascript
// page_id confirmado em generated_prompts (promptEngine.js:244); status canônico = STATUS_FLOW
// 'generated'|'video_ready'|'posted' (ProductionQueue.jsx:46-50)
async function confirmDeletePage(page) {
  const linked = await pb.collection('generated_prompts')
    .getFullList({ filter: pb.filter('page_id = {:id}', { id: page.id }), requestKey: null })
  const total = linked.length
  const naFila = linked.filter(p => p.status === 'generated').length
  const ok = await confirm({
    message: `Deletar a página "${page.page_name}"?`,
    details: total > 0 ? `${total} prompt(s), ${naFila} na fila — os prompts NÃO serão apagados.` : null,
  })
  if (!ok) return
  await deleteItem('pages', page.id)   // sem cascade — órfãos preservados (FIX-06)
  refetch()
}
```

### FIX-07: filtro + badge de arquétipo (Outfits)
```javascript
// ARCHETYPES já existe no topo de Outfits.jsx; outfit.archetype já é gravado pela IA
const [archFilter, setArchFilter] = useState('')
const shown = archFilter ? outfits.filter(o => o.archetype === archFilter) : outfits
// badge no card:
{outfit.archetype && <span className="text-xs px-2 py-0.5 bg-brand-primary/10 text-brand-primary rounded">{outfit.archetype}</span>}
```

### FIX-08: reativar + ordenar + alerta (Slots)
```javascript
// ordenação por horário (HH:MM ordena lexicograficamente):
const sorted = [...(slots ?? [])].sort((a,b) => (a.horario||'').localeCompare(b.horario||''))
// botão reativar para inativos (hoje só existe desativar p/ active):
{slot.status !== 'active' && (
  <button onClick={() => reactivate(slot.id)} title="Reativar">…</button>
)}
async function reactivate(id) { await updateItem('posting_slots', id, { status: 'active' }); refetch() }
// alerta emotion_categories vazio (no save):
if (payload.emotion_categories.length === 0) setInlineError('Adicione ao menos uma categoria de emoção')
```

## State of the Art

| Old Approach | Current Approach | Impact |
|--------------|------------------|--------|
| `window.confirm()` nativo | `ConfirmModal` estilizado + `useConfirm` Promise | Consistência visual; suporta contagem de deps (FIX-06) |
| Hard reload no 401 | `authStore.clear()` + `<Navigate>` (RR6) | Preserva estado de bulk; SPA-idiomático |
| `role` lido 1x no render | `authStore.onChange` → re-render | Sidebar reativa |
| `form` inteiro como payload | payload explícito por campo | Evita 404 do `owner`-no-body |

**Deprecated/outdated:**
- Referências a `auth.js` no CONTEXT/ROADMAP: **não existe** esse arquivo. Auth vive em `pb.js` + `RequireAuth.jsx` + `Layout.jsx`.
- Referências às telas em `src/components/`: as 4 telas estão em **`src/pages/`** (só `Outfits/Pages/Personas/Slots`); componentes auxiliares em `src/components/`.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Personas não precisa de campo `archetype` (a persona É a fonte do arquétipo); FIX-02 está realmente Complete | Phase Requirements / FIX-02 | Se Personas devia ter `archetype` editável, o fix fica de fora. Baixo risco — coverage map diz Complete e o form não tem o campo por design. |
| A2 | "Y na fila" = prompts com `status='generated'` (ainda não vídeo/postado) | Code Examples / FIX-06 | Se "na fila" significar outro recorte de status, a contagem fica errada. Médio — confirmar a semântica de "fila" com Alex. |
| A3 | FIX-01 (early-return EmptyState) deve ser corrigido nesta fase apesar de marcado Complete | Open Questions / Pitfall 3 | Se for fora de escopo, planner não deve incluir. Médio — bug real mas status conflitante. |
| A4 | Remover `window.location.assign` e deixar RequireAuth navegar preserva o `?next=` via `state.from` suficientemente | Pattern 3 | Se um deep-link externo depender do `?next=` exato, pode perder o destino. Baixo — Login.jsx honra ambos. |

## Open Questions

1. **FIX-01 está marcado Complete mas o bug persiste nas 4 telas.**
   - What we know: A coverage map (REQUIREMENTS.md) lista FIX-01 como `[x]` Complete (18+20+24). Mas `Outfits.jsx:41`, `Pages.jsx:23`, `Personas.jsx`, `Slots.jsx:21` têm `if (X.length === 0) return <EmptyState>` antes do header → botão de criar fica inacessível em coleção vazia.
   - What's unclear: Se "Complete" se referia só às telas tocadas em 18/20 (Speeches/Scenarios/TechSpecs) e estas 4 ficaram de fora, OU se foi marcado por engano.
   - Recommendation: Incluir o fix do EmptyState nas 4 telas nesta fase (é trivial e está no espírito de FIX-01). Confirmar com Alex no plan-check.

2. **Semântica exata de "Y na fila" (FIX-06).**
   - What we know: status canônico é `generated`/`video_ready`/`posted`.
   - What's unclear: "na fila" = `generated` (não processado) ou inclui `video_ready`?
   - Recommendation: usar `generated` como "na fila" (item pendente de produção); ajustar se Alex definir diferente.

3. **Personas precisa mesmo de `archetype`?**
   - What we know: emptyForm/form de Personas não têm `archetype`; FIX-02 marcado Complete.
   - Recommendation: tratar como não-gap; o planner verifica o schema da collection `personas` no PB admin se houver dúvida.

## Environment Availability

Não aplicável de forma bloqueante — o trabalho é edição de `.jsx` no repo `prompt-factory` (já clonado em `/home/alex/projects/prompt-factory/`). Build/deploy usa o pipeline existente (Vite + Coolify), inalterado.

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Repo prompt-factory | Todos os fixes | ✓ | local em `/home/alex/projects/prompt-factory/` | — |
| node_modules (react/router/pocketbase) | Build | ✓ (package.json verificado) | react 18.3.1 / RR 6.22 / pb 0.27 | — |
| PB prod (druska) | Teste de FIX-06 (query deps) e auth | ✓ | pb 0.38.2 | testar contra prod (memória `testing_on_druska`) |

## Validation Architecture

`workflow.nyquist_validation: false` em `.planning/config.json` → **seção omitida** por configuração. Validação desta fase é manual/browser (smoke + UAT), consistente com o histórico do projeto (testing_on_druska, drive-verification-yourself).

## Security Domain

Mudanças de baixo risco de segurança, mas dois pontos tocam superfície sensível:

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | FIX-09 mexe no fluxo 401/redirect — manter `authStore.clear()` no 401; não vazar token; redirect não deve criar loop (já tratado: skip em `/login`) |
| V3 Session Management | yes | Token expira → redirect imediato; `authRefresh` reativo; não persistir sessão inválida |
| V4 Access Control | yes | Role na Sidebar é **só UX** (`adminOnly` esconde itens). A defesa real são as **API rules do PB** (`@request.auth.role`) — nunca confiar no filtro client-side (CLAUDE.md "What NOT to Use") |
| V5 Input Validation | yes | FIX-08 valida intensidade 1–4 e horário HH:MM; FIX-06 usa `pb.filter()` (não interpolar `page_id` cru) |
| V6 Cryptography | no | Sem cripto nesta fase |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Filtro de role só no cliente dá falsa sensação de proteção | Elevation of Privilege | API rules do PB são a fonte da verdade; Sidebar `adminOnly` é cosmético |
| Injeção em filtro de `page_id` (FIX-06) | Tampering | Usar `pb.filter('page_id = {:id}', {id})` — nunca string concat (padrão já em ProductionQueue.jsx) |
| Loop de redirect no 401 | DoS (auto) | `afterSend` já faz skip quando já em `/login` |

## Sources

### Primary (HIGH confidence)
- Leitura direta dos arquivos reais (`/home/alex/projects/prompt-factory/src/`): `pb.js`, `storage.js`, `pbError.js`, `useCollection.js`, `RequireAuth.jsx`, `Layout.jsx`, `ImportCompetitorModal.jsx`, `ErrorState.jsx`, `EmptyState.jsx`, `LoadingState.jsx`, `Outfits.jsx`, `Pages.jsx`, `Personas.jsx`, `Slots.jsx`, `ProductionQueue.jsx`, `App.jsx`, `main.jsx`, `package.json`
- `.planning/REQUIREMENTS.md` (coverage map l.127–136), `.planning/STATE.md`, `24-CONTEXT.md`
- Memórias: `pb_filter_and_update_gotchas`, `coolify_swap_stale_assets`, `testing_on_druska`, `prod_pb_admin_credentials`

### Secondary (MEDIUM confidence)
- [React Router v6 navigate-outside-components patterns](https://jasonwatmore.com/react-router-6-navigate-outside-react-components) — confirma que o bridge é uma opção, e que o `<Navigate>`/listener idiomático é preferível aqui

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — package.json + imports lidos diretamente
- Architecture (bugs reais + fixes): HIGH — cada save/delete/auth path lido linha a linha
- Pitfalls: HIGH — gotchas confirmados no código E em memória do projeto
- FIX-01/FIX-02 status: MEDIUM — código contradiz a coverage map (ver Open Questions)

**Research date:** 2026-06-12
**Valid until:** 2026-07-12 (código estável; revalidar se o `prompt-factory` receber commits grandes nas 4 telas)
