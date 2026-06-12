# Phase 24: Hardening Restante (FIX não absorvidos) - Pattern Map

**Mapped:** 2026-06-12
**Files analyzed:** 8 (2 novos + 6 modificados)
**Analogs found:** 8 / 8

> Todo o trabalho é no repo irmão `/home/alex/projects/prompt-factory/` (frontend React+Vite). Nenhuma mudança no `prompt-factory-db`. Paths abaixo são absolutos nesse repo.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `src/components/ConfirmModal.jsx` (NOVO) | component | request-response | `src/components/ImportCompetitorModal.jsx` | exact (mesmo molde de modal) |
| `src/lib/useConfirm.js` (NOVO) | hook | event-driven | `src/components/RequireAuth.jsx` (padrão de state→render) + skeleton no RESEARCH | role-match |
| `src/pages/Slots.jsx` (MOD) | component (CRUD screen) | CRUD | self — já é o modelo de payload-limpo | exact (referência das outras) |
| `src/pages/Outfits.jsx` (MOD) | component (CRUD screen) | CRUD | `src/pages/Slots.jsx` | exact |
| `src/pages/Pages.jsx` (MOD) | component (CRUD screen) | CRUD | `src/pages/Slots.jsx` + FIX-06 query (ProductionQueue) | exact |
| `src/pages/Personas.jsx` (MOD) | component (CRUD screen) | CRUD | `src/pages/Slots.jsx` | exact |
| `src/lib/pb.js` (MOD) | config (PB client) | request-response | self — só remover `location.assign` do `afterSend` | exact |
| `src/components/Layout.jsx` (MOD) | component (Sidebar) | event-driven | `src/components/RequireAuth.jsx` (`authStore.onChange`) | exact |

Nenhum arquivo sem analog. ~80% da infraestrutura já existe — o trabalho é **aplicar uniformemente**, não construir do zero.

## Pattern Assignments

### `src/components/ConfirmModal.jsx` (NOVO — component, FIX-04/D-01)

**Analog:** `src/components/ImportCompetitorModal.jsx`

**Imports + shell do modal** (ImportCompetitorModal.jsx linhas 1-3, 80-86):
```javascript
import { X, Loader2 } from 'lucide-react'

// overlay + card — copiar 1:1 estas classes Tailwind (molde visual lockado por D-01):
<div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
  <div className="bg-dark-800 border border-dark-600 rounded-xl w-full max-w-lg p-6">
    <div className="flex items-center justify-between mb-4">
      <h2 className="text-lg font-bold">{title}</h2>
      <button onClick={onCancel}><X className="w-5 h-5 text-gray-400" /></button>
    </div>
```

**Botões (footer)** — mesmo par `btn-secondary`/`btn-primary` que Slots.jsx:228-229 e ImportCompetitorModal.jsx:138-148:
```javascript
<div className="flex gap-3 mt-5">
  <button onClick={onCancel} className="btn-secondary flex-1">Cancelar</button>
  <button onClick={onConfirm} className="btn-primary flex-1">Confirmar</button>
</div>
```

**Detalhe de dependências (FIX-06):** renderizar `details` (string com "X prompts, Y na fila") num bloco de aviso. Reusar o padrão de bloco colorido do ImportCompetitorModal.jsx:90 (`bg-brand-green/10 ...`) mas em tom de alerta (`bg-brand-yellow/10 text-brand-yellow` ou `text-gray-400`).

---

### `src/lib/useConfirm.js` (NOVO — hook, FIX-04/D-01)

**Analog:** skeleton no RESEARCH §Pattern 5 (linhas 183-196) + padrão `state→render` de `RequireAuth.jsx`.

**Skeleton (estrutura interna = Claude's Discretion):**
```javascript
import { useState } from 'react'
import ConfirmModal from '../components/ConfirmModal'

export function useConfirm() {
  const [state, setState] = useState(null) // { message, details?, resolve } | null
  const confirm = (opts) => new Promise(res => setState({ ...opts, resolve: res }))
  const modal = state && (
    <ConfirmModal {...state}
      onConfirm={() => { state.resolve(true); setState(null) }}
      onCancel={() => { state.resolve(false); setState(null) }} />
  )
  return { confirm, modal }
}
// uso nas telas: if (!await confirm({ message: 'Deletar?', details: '3 prompts, 1 na fila' })) return
```

**Nota:** o hook retorna `{ confirm, modal }`; a tela renderiza `{modal}` no JSX (ao lado dos modais existentes). Substitui todo `window.confirm`/`confirm` (Outfits:69, Pages:53, Personas:66, Slots:81).

---

### `src/pages/Slots.jsx` (MOD — CRUD screen, FIX-03/04/08)

**Analog:** self. **Já é o modelo de payload-limpo** (linhas 47-54) — copiar essa montagem explícita para as outras 3 telas. Fixes próprios:

**FIX-08a — validação 1–4 (não 1–5)** (linhas 38-41, 192): trocar `> 5` por `> 4`, mensagem `'entre 1 e 5'`→`'entre 1 e 4'`, label `"(1-5...)"`→`"(1-4...)"`:
```javascript
// ATUAL (linha 39): ints.some(n => !Number.isInteger(n) || n < 1 || n > 5)
// ALVO:             ints.some(n => !Number.isInteger(n) || n < 1 || n > 4)
```

**FIX-08b — alerta emotion_categories vazio** (no save, após montar payload linha 51):
```javascript
if (payload.emotion_categories.length === 0) return setInlineError('Adicione ao menos uma categoria de emoção')
```

**FIX-08c — botão reativar** (hoje só existe desativar p/ `active`, linhas 145-149):
```javascript
{slot.status !== 'active' && (
  <button onClick={() => reactivate(slot.id)} className="p-2 hover:bg-brand-green/10 rounded-lg text-gray-400 hover:text-brand-green" title="Reativar">…</button>
)}
async function reactivate(id) { await updateItem('posting_slots', id, { status: 'active' }); refetch() }
```

**FIX-08d — ordenação por horário** (HH:MM ordena lexicograficamente; aplicar antes do `.map` na grid linha 114):
```javascript
const sorted = [...(slots ?? [])].sort((a,b) => (a.horario||'').localeCompare(b.horario||''))
```

**FIX-03 — guard + loading:** ver Shared Patterns §Guard duplo-clique. O `save()` (linha 29) e `handleDelete` (linha 80) ganham flag `saving`/`deleting`.

**FIX-04 — limpar inlineError:** Slots já limpa no abrir (linha 102 `setInlineError('')`) e no cancelar (linha 228). É o modelo parcial — estender às outras telas.

---

### `src/pages/Outfits.jsx` (MOD — CRUD screen, FIX-03/04/07)

**Analog:** `src/pages/Slots.jsx` (payload limpo) + `src/components/ImportCompetitorModal.jsx` (loading).

**FIX-03 — payload limpo (anti-pattern atual):** `save()` linhas 48-60 faz `updateItem('outfits', editing.id, form)` com `form` vindo de `setForm(outfit)` (linha 64, registro PB completo) → carrega `id`/`created`/`owner` → **404** no update (ver Shared Patterns §Payload limpo). Montar payload explícito com só os campos de `emptyForm` (linhas 15-18):
```javascript
const payload = {
  persona_id: form.persona_id, outfit_code: form.outfit_code,
  outfit_description: form.outfit_description, color_palette: form.color_palette,
  style: form.style, dress_code: form.dress_code, status: form.status,
}
```
**Gotcha:** `outfits` NÃO está no set OWNED (storage.js:47-52, catálogo compartilhado), mas o registro PB ainda traz `id`/`created`/`updated` que poluem o update — payload explícito resolve igual.

**FIX-07 — filtro/busca + badge por arquétipo** (`ARCHETYPES` já existe linhas 10-13; `outfit.archetype` já é gravado pela IA linha 103):
```javascript
const [archFilter, setArchFilter] = useState('')
const shown = archFilter ? outfits.filter(o => o.archetype === archFilter) : outfits
// <select> de filtro no header (reusar o pattern de select do AI modal, linhas 200-205)
// badge no card (perto do outfit_code, linha 151):
{outfit.archetype && <span className="text-xs px-2 py-0.5 bg-brand-primary/10 text-brand-primary rounded">{outfit.archetype}</span>}
```

**FIX-05 (NÃO TOCAR):** o batch de IA (`generateAiOutfits`, linhas 80-120, `Promise.all`) já está Complete.

**FIX-04:** trocar `confirm('Deletar esta roupa?')` (linha 69) por `useConfirm`. Limpar `inlineError` ao abrir modal (linha 133 — adicionar `setInlineError('')`).

---

### `src/pages/Pages.jsx` (MOD — CRUD screen, FIX-03/04/06)

**Analog:** `src/pages/Slots.jsx` (payload limpo) + `src/pages/ProductionQueue.jsx` (query `pb.filter` para FIX-06).

**FIX-03 — payload limpo:** mesmo anti-pattern — `save()` linhas 31-43 envia `form` inteiro; `setForm(page)` linha 46 traz registro PB. `pages` ESTÁ em OWNED (storage.js:48) → `owner` no body → **404 garantido** no edit. Montar payload explícito dos campos de `emptyForm` (linha 10):
```javascript
const payload = {
  page_name: form.page_name, niche: form.niche, target_audience: form.target_audience,
  language: form.language, persona_id: form.persona_id,
  daily_video_goal: form.daily_video_goal, status: form.status,
}
```

**FIX-06 — delete avisa dependências, sem cascade** (RESEARCH §Code Examples linhas 262-279). `generated_prompts.page_id` existe; status canônico `generated`/`video_ready`/`posted` (ProductionQueue.jsx:46-50). Usar `pb.filter` (NUNCA concat — V5 segurança):
```javascript
async function confirmDeletePage(page) {
  const linked = await pb.collection('generated_prompts')
    .getFullList({ filter: pb.filter('page_id = {:id}', { id: page.id }), requestKey: null })
  const total = linked.length
  const naFila = linked.filter(p => p.status === 'generated').length   // "na fila" = generated (A2/Open Q2)
  const ok = await confirm({
    message: `Deletar a página "${page.page_name}"?`,
    details: total > 0 ? `${total} prompt(s), ${naFila} na fila — os prompts NÃO serão apagados.` : null,
  })
  if (!ok) return
  await deleteItem('pages', page.id)   // SEM cascade — órfãos preservados (PB não cascateia)
  refetch()
}
```
Substitui o `handleDelete` atual (linhas 51-60). Importar `pb` from `'../lib/pb'` (Pages.jsx ainda não importa pb direto).

**FIX-04:** limpar `inlineError` ao abrir modal (linha 69).

---

### `src/pages/Personas.jsx` (MOD — CRUD screen, FIX-03/04)

**Analog:** `src/pages/Slots.jsx`.

**FIX-03 — payload limpo:** `save()` linha 46 já faz `{ ...form, age: parseInt(...) }` — mas `setForm(persona)` (linha 60) ainda traz registro PB completo no spread. `personas` ESTÁ em OWNED (storage.js:48) → `owner` no body → **404 no edit**. Montar payload explícito dos 16 campos de `emptyForm` (linhas 12-17) em vez de `...form`:
```javascript
const payload = {
  persona_name: form.persona_name, persona_code: form.persona_code, age: parseInt(form.age) || 0,
  nationality: form.nationality, appearance: form.appearance, hair: form.hair, beard: form.beard,
  eyes: form.eyes, body: form.body, skin_texture: form.skin_texture, emotional_energy: form.emotional_energy,
  voice_style: form.voice_style, personality_rules: form.personality_rules, negative_rules: form.negative_rules,
  flow_character_handle: form.flow_character_handle, status: form.status,
}
```

**FIX-02 (verificar, não assumir):** Personas NÃO tem campo `archetype` no `emptyForm` — por design (a persona É a fonte do arquétipo). Tratar como não-gap (A1/A3). Planner confirma o schema `personas` no PB admin se houver dúvida; não adicionar campo sem confirmação.

**FIX-04:** trocar `confirm('Deletar esta persona?')` (linha 66) por `useConfirm`; limpar `inlineError` ao abrir modal (linha 83).

---

### `src/lib/pb.js` (MOD — config, FIX-09/D-08)

**Analog:** self. **Só remover o hard reload** do `afterSend`. Estado atual (linhas 23-33):
```javascript
pb.afterSend = function (response, data) {
  if (response.status === 401) {
    pb.authStore.clear()
    const onLoginPage = window.location.pathname.endsWith('/login')
    if (!onLoginPage) {
      const next = window.location.pathname + window.location.search
      window.location.assign(`/prompt-factory/login?next=${encodeURIComponent(next)}`)  // ◄── REMOVER
    }
  }
  return data
}
```
**Alvo:** manter `pb.authStore.clear()` (dispara `onChange` → `RequireAuth` navega via `<Navigate>`); **remover o bloco `window.location.assign`**. Sem bridge router↔SDK — a maquinaria do `RequireAuth` já cobre. `Login.jsx` honra `location.state.from` (o `<Navigate>` passa `state={{ from: location }}`), compensando a perda do `?next=` (A4). **Não criar loop:** o `clear()` em `/login` é inofensivo (já deslogado).

---

### `src/components/Layout.jsx` (MOD — Sidebar, FIX-09)

**Analog:** `src/components/RequireAuth.jsx` (`authStore.onChange`, linhas 14-17).

**Problema:** `userRole`/`userEmail` lidos 1x no render (linhas 30-31) → Sidebar não re-renderiza quando auth muda. Adicionar subscription idêntica ao RequireAuth:
```javascript
// padrão copiado de RequireAuth.jsx:14-17
const [, setAuthTick] = useState(0)
useEffect(() => {
  const unsub = pb.authStore.onChange(() => setAuthTick(t => t + 1))
  return () => unsub()
}, [])
const userRole  = pb.authStore.record?.role     // recomputado a cada onChange (linhas 31)
const userEmail = pb.authStore.record?.email || ''
```
Importar `useEffect` (Layout já importa `useState`, linha 1). `visibleNavItems` (linha 32) passa a reagir ao role. **Defesa real continua nas API rules do PB** — `adminOnly` é só cosmético (V4 segurança).

---

## Shared Patterns

### Payload limpo no save/update (FIX-03)
**Source (modelo correto):** `src/pages/Slots.jsx` linhas 47-54
**Apply to:** `save()` de Outfits, Pages, Personas
```javascript
// Montar o payload EXPLICITAMENTE — só os campos do form, nunca espalhar o registro PB:
const payload = { campoA: form.campoA, campoB: form.campoB, /* ... */ }
if (editing) await updateItem(coll, editing.id, payload)
else         await addItem(coll, payload)
```
**Anti-pattern (corrigir):** `updateItem(coll, editing.id, form)` onde `form = setForm(record)` → carrega `id`/`created`/`owner`. Para collections OWNED (`pages`, `personas` — storage.js:47-52), o `owner` no body faz o updateRule do PB responder **404** (memória `pb_filter_and_update_gotchas`; storage.js:78-81). `storage.js:updateItem` NÃO sanitiza — a responsabilidade é da tela.

### Guard duplo-clique + loading (FIX-03)
**Source:** `src/components/ImportCompetitorModal.jsx` linhas 23, 29-32, 141-147
**Apply to:** todo `save()` e `handleDelete()` das 4 telas
```javascript
const [saving, setSaving] = useState(false)
async function save() {
  if (saving) return                 // guard duplo-clique
  setSaving(true)
  try { /* validações + payload + updateItem/addItem + refetch */ }
  finally { setSaving(false) }
}
// botão (copiar de ImportCompetitorModal.jsx:141-147):
<button onClick={save} disabled={saving} className="btn-primary flex-1 flex items-center justify-center gap-2">
  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
  {saving ? 'Salvando…' : 'Salvar'}
</button>
```
`Loader2` já é importado em ImportCompetitorModal e Outfits; adicionar o import nas telas que faltam (`import { ..., Loader2 } from 'lucide-react'`).

### Erro inline que limpa (FIX-04/D-02)
**Source:** `src/pages/Slots.jsx` (limpa no abrir linha 102, no cancelar linha 228) — modelo parcial; `src/components/ErrorState.jsx` para reuso visual.
**Apply to:** Outfits, Pages, Personas (hoje nunca limpam `inlineError`)
```javascript
// ao abrir modal de criar/editar: setInlineError('')
// ao cancelar: onClick={() => { setShowModal(false); setInlineError('') }}
// D-02: erro some no dismiss / timeout / reabrir modal. SEM toast novo (deferido v4).
```
**Strings de erro:** sempre via `mapPbError(err).message` (pbError.js — único seam de tradução PT). NÃO inventar strings. Slots/Personas/Pages já usam `mapPbError`; Outfits usa string crua no delete (linha 74) → trocar por `mapPbError`.

### Auth reativo via authStore.onChange (FIX-09)
**Source:** `src/components/RequireAuth.jsx` linhas 14-17
**Apply to:** `Layout.jsx` (Sidebar reativa) — e é a base que torna a remoção do `location.assign` em `pb.js` suficiente
```javascript
const unsub = pb.authStore.onChange(() => /* setState p/ re-render */)
return () => unsub()   // SEMPRE limpar no cleanup
```
`afterSend` 401 só faz `authStore.clear()` → `onChange` dispara → `RequireAuth` `<Navigate to="/login" state={{from: location}} replace/>`. SPA-idiomático, preserva estado de bulk em andamento.

### Query de dependências com pb.filter (FIX-06 — segurança V5)
**Source:** `src/pages/ProductionQueue.jsx` linhas 117-131 (`pb.filter('page_id = {:p}', { p })`)
**Apply to:** `Pages.jsx` confirmDeletePage
```javascript
// NUNCA concatenar page_id cru na string de filtro (Tampering). Sempre pb.filter() com placeholder.
pb.collection('generated_prompts').getFullList({
  filter: pb.filter('page_id = {:id}', { id: page.id }), requestKey: null
})
```
`requestKey: null` opta fora do auto-cancel do SDK (storage.js Pitfall 1).

## No Analog Found

Nenhum. Todos os 8 arquivos têm analog forte no codebase (os 2 novos seguem `ImportCompetitorModal.jsx` + `RequireAuth.jsx`; os 6 modificados seguem `Slots.jsx` como referência cross-tela ou self-edit pontual).

## Metadata

**Analog search scope:** `/home/alex/projects/prompt-factory/src/` — `pages/` (Outfits, Pages, Personas, Slots, ProductionQueue), `components/` (ImportCompetitorModal, RequireAuth, Layout, ErrorState, EmptyState), `lib/` (pb, storage, pbError, useCollection).
**Files scanned:** 12 lidos integralmente + 2 grepped.
**Gotchas aplicáveis:** `pb_filter_and_update_gotchas` (owner no body → 404; filtros via pb.filter), `coolify_swap_stale_assets` (pós-deploy: conferir bundle hash + hard reload antes de testar).
**Pattern extraction date:** 2026-06-12
```