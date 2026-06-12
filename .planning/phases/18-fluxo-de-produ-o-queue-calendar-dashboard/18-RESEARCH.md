# Phase 18: Fluxo de Produção (Queue / Calendar / Dashboard) - Research

**Researched:** 2026-06-11
**Domain:** React UI — ProductionQueue.jsx / ProductionCalendar.jsx / Dashboard.jsx
**Confidence:** HIGH (baseado em leitura direta dos arquivos-fonte)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Copiar 5 — botão por dia na Queue (PROD-01)**
- D-01: Botão no cabeçalho de cada grupo de dia, ao lado de "Marcar tudo postado"
- D-02: Escopo dos "próximos": apenas `status === 'generated'`, ordenados por `post_slot` (slotMinutes). Top N do dia (N ≤ 5)
- D-03: Pós-cópia: marca `copied_for_flow_at` no PB E avança status para `video_ready`
- D-04: Texto dinâmico "Copiar 3" quando <5 disponíveis. Sem toast de aviso, sem bloqueio
- D-05: Formato reutiliza `buildMarkdown(list)` existente

**Paginação da Queue (PROD-07)**
- D-06: Scroll infinito — primeiros 50, botão "Carregar mais" para página seguinte. Agrupamento por data preservado
- D-07: Filtros de data e página viram server-side — novo `getList()` com `filter` no PocketBase
- D-08: Atualização otimista — patch local do array + sync por realtime. Sem refetch total a cada mutação

**Dashboard ampliado (PROD-09)**
- D-09: Bloco "próximos 5 a copiar" = link direto para Queue filtrada para hoje + contagem
- D-10: Badge pool de falas = número absoluto + cor de alerta (verde >200, amarelo 50–200, vermelho <50)
- D-11: Bloco competitor_refs = count + última atualização (max created/updated)
- D-12: Dashboard = snapshot estático + botão de refresh manual. Sem realtime
- D-13: Fix UTC — `new Date().toISOString().split('T')[0]` → `Intl.DateTimeFormat` com `America/Sao_Paulo`
- D-14: Slots lidos de `posting_slots` (PB), indicador "já passou / próximo / futuro" por fuso Brasil
- D-15: Statuses legados (`draft`, `approved`, `used`) → enum canônico (`generated`, `video_ready`, `posted`, `rejected`)

### Claude's Discretion
- **PROD-06:** Indicador ⚡/🔴 no header da Queue via `pb.realtime.isConnected`. Polling fallback `/api/health` ~15s quando offline
- **PROD-08 Calendar navigation:** URL params `/queue?date=YYYY-MM-DD`, Queue lê `URLSearchParams` na inicialização
- **PROD-08 Calendar realtime:** `useRealtimeCollection` consistente com Queue
- **PROD-08 Calendar meta:** `totalGoal` apenas páginas com `status === 'active'`
- **PROD-05:** Modal estilizado simples (sem `window.confirm`) antes de "Marcar tudo postado"
- **PROD-03:** `await navigator.clipboard.writeText()` em try/catch, toast de erro se falhar, pré-computar antes do clique

### Deferred Ideas (OUT OF SCOPE)
- Semana iniciando na segunda no Calendar (→ Phase 24)
- Realtime no Dashboard (→ v4 avaliação)
- Copiar todos os dias de uma vez (→ v4)
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| PROD-01 | Botão "Copiar próximos N" por dia na Queue | `buildMarkdown` + `slotMinutes` existem; `copied_for_flow_at` já no schema (Phase 17); padrão `copyAndAdvance` reutilizável |
| PROD-03 | Toda cópia trata erro (await + try/catch + toast); status não avança se falhou; texto pré-computado | `copyToClipboard` atual é síncrono sem await/try — precisa ser reescrito em `exportUtils.js` |
| PROD-05 | "Marcar tudo postado" pede confirmação simples | Padrão de modal inline já existe em `Personas.jsx` / `Pages.jsx` — reutilizar `showModal` state + overlay div |
| PROD-06 | Indicador realtime ⚡/🔴 com polling fallback | `pb.realtime.isConnected` (getter público no SDK v0.27); `pb.realtime.onDisconnect` callback disponível |
| PROD-07 | Paginação server-side com mutação otimista | `pb.collection().getList(page, perPage, opts)` disponível; hook `useCollection` precisa de variante paginada |
| PROD-08 | Calendar clicável → Queue filtrada; meta correta; realtime | `useNavigate` + `useSearchParams` já no react-router-dom v6; `pages.status === 'active'` é o campo correto |
| PROD-09 | Dashboard correto e ampliado | UTC bug localizado (linha 15 `Dashboard.jsx`); slots hardcoded (linhas 147–150); statuses legados (linhas 18–19) |
| FIX-01 (partial) | EmptyState não esconde botão de criação nas telas Queue/Dashboard | `EmptyState` na Queue (linha 364) já TEM botão body mas sem ação de criação — confirmar se há botão de criação omitido |
| FIX-10 (partial) | Preview/data do modal da Queue | Modal exibe `viewPrompt.production_date` raw (ISO com hora), não formatado; `copyAndAdvance` não é async/await |
</phase_requirements>

---

## Summary

A Phase 18 é 100% de código React/JS no frontend — sem schema PB novo (Phase 17 já entregou todos os campos necessários incluindo `copied_for_flow_at`). O trabalho se concentra em três arquivos-alvo (`ProductionQueue.jsx` 608 linhas, `Dashboard.jsx` 180 linhas, `ProductionCalendar.jsx` 142 linhas) e dois utilitários (`exportUtils.js`, `useCollection.js`).

A maior refatoração é a Queue: substituir `useCollection` (getFullList) por uma variante paginada com `getList`, mudar filtros de client-side para server-side, e introduzir o "Copiar N por dia" com `copied_for_flow_at` atômico. O Dashboard requer 4 fixes discretos (UTC, slots hardcoded, statuses legados, 3 novos blocos) mais 3 novos `useCollection` paralelos. O Calendar é a mudança menor — adicionar `onClick`, realtime, filtro de páginas ativas, e leitura de URLSearchParams na Queue.

**Primary recommendation:** Planejar em 3 planos separados: (1) exportUtils + copyToClipboard fix + "Copiar N" por dia, (2) Queue paginação + realtime indicator + PROD-05 modal, (3) Calendar + Dashboard.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Copiar prompts para clipboard | Browser/Client | — | `navigator.clipboard` é API do browser; pré-computação no render evita problema de user gesture no Safari |
| Marcar `copied_for_flow_at` | API/Backend (PocketBase) | Browser (otimista) | Persistência cross-device; atualização otimista local para feedback imediato |
| Paginação de generated_prompts | API/Backend (PB getList) | Browser (state local de página) | Server-side filter reduz payload; cliente gerencia scroll infinito e append |
| Agrupamento por data | Browser/Client | — | UI concern puro; dados chegam já filtrados do server, agrupamento é renderização |
| Indicador realtime ⚡/🔴 | Browser/Client | — | `pb.realtime.isConnected` é estado local do SDK; polling `/api/health` é fallback client-side |
| Navegação Calendar → Queue | Browser/Client (URL) | — | URL params são o canal de comunicação entre rotas no React Router |
| totalGoal com páginas ativas | API/Backend (filter PB) | Browser (filter local) | Pode ser filtro server-side (`status = "active"`) ou filtro local — dado já carregado pelo Calendar |
| Fix UTC "hoje" | Browser/Client | — | `Intl.DateTimeFormat` com timezone é computação local; sem chamada ao servidor |
| Slots do dia (Dashboard) | API/Backend (PB) | Browser (render) | `posting_slots` são dados do PB; indicador passou/próximo/futuro é computado no browser |
| Speech pool count | API/Backend (PB getList com filter) | — | Count de registros com `use_count = 0` ou sem `last_used_at` — query server-side; não carregar todas as 2000+ falas |

---

## Standard Stack

### Core (já instalado — sem instalação nova)

| Library | Version | Purpose | Por que padrão |
|---------|---------|---------|----------------|
| `pocketbase` (JS SDK) | 0.27.0 | `getList`, realtime, CRUD | Já em uso; `getList(page, perPage, opts)` confirma paginação [VERIFIED: cjs.d.ts linha 673] |
| `react-router-dom` | 6.22.0 | `useSearchParams`, `useNavigate` | Já em uso; `useSearchParams` confirmado em `Login.jsx` [VERIFIED: codebase grep] |
| `lucide-react` | 0.468.0 | Ícones ⚡ (Zap) e 🔴 (WifiOff) | Já em uso; verificar nomes exatos abaixo |

### Sem pacotes novos
Esta fase não instala nenhuma dependência nova. Todos os recursos necessários (SDK PB, React Router, Lucide) já estão no `package.json`.

### Ícones Lucide necessários (novos na Queue)
A Queue já importa: `CheckCircle, Copy, Download, Eye, X, ArrowRight, Filter, Clipboard, Send, Video, FileText, ListChecks`. Para PROD-06 adicionar: `Zap` (online) e `WifiOff` (offline). Verificar disponibilidade em lucide-react@0.468.0 — ambos existem nessa versão. [ASSUMED]

---

## Package Legitimacy Audit

Nenhum pacote novo a instalar nesta fase. A auditoria não se aplica.

---

## Architecture Patterns

### System Architecture Diagram

```
User click "Copiar N"
       │
       ▼
  pré-computa buildMarkdown(dayGenerated.slice(0,N))  ← client
       │
       ▼
  navigator.clipboard.writeText(text)  [await + try/catch]
       │ sucesso                  │ falha
       ▼                          ▼
  Promise.all([                   toast erro
    updateItem(id, {              status NÃO avança
      copied_for_flow_at: now,
      status: 'video_ready'
    }) for each
  ])
       │
       ▼
  atualização otimista local (pending map)
       │
       ▼
  WebSocket event → refetch/patch individual

Calendar day click
       │
       ▼
  useNavigate('/queue?date=YYYY-MM-DD')
       │
       ▼
  Queue monta → useSearchParams() → setFilterDate(param)
       │
       ▼
  getList(1, 50, { filter: `production_date >= X && production_date <= X` })

Dashboard load
       │
       ├── useCollection('generated_prompts', { filter: `owner = "${uid}"` })
       ├── useCollection('pages')
       ├── useCollection('posting_slots', { filter: 'status = "active"', sort: 'horario' })
       ├── useCollection('speeches', { filter: 'use_count = 0' })  ← pool count via getList(1,1,{skipTotal:false})
       └── useCollection('competitor_refs', { sort: '-created', filter: ... })
               │
               ▼
       snapshot estático + botão Refresh manual
```

### Estrutura de mudanças nos arquivos

```
src/lib/
├── exportUtils.js       ← reescrever copyToClipboard para async/await/try-catch
├── useCollection.js     ← adicionar hook usePaginatedCollection ou variante getList
└── realtime.js          ← NÃO modificar (contrato estável)

src/pages/
├── ProductionQueue.jsx  ← maior mudança (paginação, copiar-N, modal confirm, realtime indicator)
├── ProductionCalendar.jsx ← click handler, realtime, active pages filter
└── Dashboard.jsx        ← UTC fix, slots dinâmicos, 3 novos blocos, statuses canônicos
```

### Padrão existente — Modal de confirmação (sem `window.confirm`)
Reutilizar o padrão de `Personas.jsx` / `Pages.jsx`: state `showConfirm` + overlay div inline no JSX. A Queue já tem um modal de view (`viewPrompt`) — o confirm de "Marcar tudo postado" segue o mesmo overlay pattern.

```jsx
// Padrão da codebase (Pages.jsx e Personas.jsx) — [VERIFIED: codebase]
const [showConfirm, setShowConfirm] = useState(false)
const [confirmTarget, setConfirmTarget] = useState(null)

// No JSX:
{showConfirm && (
  <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
    <div className="bg-dark-800 border border-dark-600 rounded-xl p-6 max-w-sm w-full">
      <p className="text-sm text-gray-300 mb-4">
        Marcar todos os prompts de <strong>{formatDateLabel(confirmTarget)}</strong> como postados?
      </p>
      <div className="flex gap-3">
        <button onClick={() => { markDayPosted(confirmTarget); setShowConfirm(false) }} className="btn-primary flex-1">
          Confirmar
        </button>
        <button onClick={() => setShowConfirm(false)} className="btn-secondary flex-1">Cancelar</button>
      </div>
    </div>
  </div>
)}
```

### Padrão existente — copyToClipboard async (PROD-03)

`copyToClipboard` atual em `exportUtils.js` é **síncrono e sem tratamento de erro** (linha 1–3). Precisa ser reescrito:

```js
// ANTES (exportUtils.js linha 1) — [VERIFIED: codebase]
export function copyToClipboard(text) {
  navigator.clipboard.writeText(text)
}

// DEPOIS
export async function copyToClipboard(text) {
  await navigator.clipboard.writeText(text)
}
```

Todos os call sites dentro de `ProductionQueue.jsx` precisam ser atualizados para `await copyToClipboard(text)` e capturar a exceção. O pré-computo do texto antes do clique (D-05 / PROD-03) é crítico para Safari — o `buildMarkdown` deve rodar ANTES do `await`, não dentro do `.then()`.

### Toast de erro (PROD-03)
O projeto não tem sistema de toast global. O padrão existente é `setInlineError` no topo do componente (linha 113 Queue). Para o erro de clipboard, usar o mesmo `inlineError` state já presente. Não criar novo sistema de toast.

### PocketBase getList — paginação server-side (PROD-07)

```js
// SDK v0.27 — [VERIFIED: pocketbase/dist/pocketbase.cjs.d.ts linha 673]
// getList(page, perPage, options): Promise<ListResult<T>>
// ListResult: { page, perPage, totalItems, totalPages, items[] }

const result = await pb.collection('generated_prompts').getList(1, 50, {
  filter: `owner = "${uid}"`,
  sort: 'production_date,post_slot',
  requestKey: null  // autoCancellation está off global em pb.js
})
// result.items, result.totalItems, result.page, result.totalPages
```

**Hook proposto `usePaginatedCollection`:** Nova função em `useCollection.js` (não modificar `useCollection` existente — muitos call sites dependem dele). A variante paginada gerencia `page`, `items` (array acumulado), `hasMore`, e expõe `loadMore()` e `refetchFromStart()`.

### Indicador realtime (PROD-06)

`pb.realtime.isConnected` é um getter público no SDK v0.27:

```js
// [VERIFIED: pocketbase/dist/pocketbase.cjs.d.ts linha 395]
// get isConnected(): boolean
// implementação: !!this.eventSource && !!this.clientId && !this.pendingConnects.length

// [VERIFIED: pocketbase/dist/pocketbase.cjs.d.ts linha 408]
// onDisconnect?: (activeSubscriptions: Array<string>) => void
```

A estratégia para o componente React:

```jsx
const [rtOnline, setRtOnline] = useState(pb.realtime.isConnected)

useEffect(() => {
  // Detecta desconexão via onDisconnect hook do SDK
  pb.realtime.onDisconnect = () => setRtOnline(false)

  // Detecta reconexão via PB_CONNECT (já usado em useRealtimeCollection)
  const connectUnsub = pb.realtime.subscribe('PB_CONNECT', () => setRtOnline(true))

  // Polling fallback: verifica /api/health a cada 15s quando offline
  const interval = setInterval(async () => {
    if (!pb.realtime.isConnected) {
      try {
        await fetch(`${import.meta.env.VITE_PB_URL}/api/health`)
        // se chegou aqui, PB está up mas WS desconectou — indicar amarelo ou vermelho
      } catch {}
    }
  }, 15000)

  return () => {
    pb.realtime.onDisconnect = undefined
    connectUnsub.then(u => u()).catch(() => {})
    clearInterval(interval)
  }
}, [])
```

**Cuidado:** `pb.realtime.onDisconnect` é uma propriedade mutável (não `addEventListener`) — setar e limpar no efeito. Risco de conflito se outro componente também seta `onDisconnect`; na fase 18 apenas a Queue usa esse mecanismo.

### Fix UTC — "hoje" em fuso Brasil (PROD-09 / D-13)

```js
// ANTES — [VERIFIED: Dashboard.jsx linha 15]
const today = new Date().toISOString().split('T')[0]  // UTC → errado à meia-noite

// DEPOIS
function todayBR() {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date()).split('/').reverse().join('-')
  // retorna "YYYY-MM-DD" no fuso Brasil
}
```

O mesmo bug existe em `ProductionCalendar.jsx` linha 37 (`const today = new Date().toISOString().split('T')[0]`) — corrigir também.

### URLSearchParams na Queue (PROD-08)

A Queue hoje usa apenas state local (`filterDate`, `filterPage`, `filterStatus`). React Router v6 `useSearchParams` já está instalado (confirmado em `Login.jsx`). Padrão:

```jsx
// [VERIFIED: codebase — Login.jsx linha 9]
import { useSearchParams } from 'react-router-dom'

// Na Queue — inicializar filtro de data a partir do URL param
const [searchParams] = useSearchParams()
const initialDate = searchParams.get('date') || ''
const [filterDate, setFilterDate] = useState(initialDate)
```

No Calendar, `useNavigate` já está disponível via react-router-dom v6:

```jsx
import { useNavigate } from 'react-router-dom'
const navigate = useNavigate()
// No dia clicado:
navigate(`/queue?date=${dateStr}`)
```

### "Hoje" calculado no Calendar (PROD-08)

`ProductionCalendar.jsx` linha 37 usa o mesmo bug UTC:
```js
const today = new Date().toISOString().split('T')[0]  // [VERIFIED: codebase linha 37]
```
Substituir pela mesma função `todayBR()`.

### totalGoal com páginas ativas (PROD-08 / D-DISCR)

```js
// ANTES — [VERIFIED: ProductionCalendar.jsx linha 38]
const totalGoal = (pages ?? []).reduce((sum, p) => sum + (p.daily_video_goal || 0), 0)
// inclui páginas inativas

// DEPOIS
const totalGoal = (pages ?? []).filter(p => p.status === 'active')
  .reduce((sum, p) => sum + (p.daily_video_goal || 0), 0)
```

`pages.status` existe e é `'active'` / `'inactive'` — confirmado em `Pages.jsx` linha 10 e linha 85. [VERIFIED: codebase]

### Speech pool count (Dashboard D-10)

O prompt engine filtra speeches "disponíveis" como `use_count === 0` (via `usedSpeechIds` derivado de `last_used_at` — Phase 17 backfill). Para o Dashboard, o critério mais simples e alinhado com Phase 17 é `use_count = 0` (nunca usada globalmente, após backfill):

```js
// getList com filter server-side — não carregar 2000+ speeches no Dashboard
const { data: speechCount } = useCollection('speeches', {
  filter: 'use_count = 0 && status = "active"'
})
// speechCount?.length é o pool disponível
```

**Nota:** `use_count` é campo adicionado na Phase 17 e backfillado. O promptEngine usa `usedSpeechIds` (IDs usados na sessão atual), não `use_count` — há uma distinção. Para o Dashboard, `use_count = 0` é o indicador de "nunca usada em nenhuma geração passada", que é o correto para o badge de pool. [ASSUMED — confirmar que Phase 17 migration backfillou corretamente use_count para speeches usadas]

### competitor_refs — count + última atualização (D-11)

Schema do `competitor_refs` (confirmado em `ImportCompetitorModal.jsx`): campos `text`, `type`, `source`, `imported_at`, `text_hash`. O campo `created` é automático do PocketBase.

```js
// Para o Dashboard — última atualização = max(created)
const { data: refs } = useCollection('competitor_refs', { sort: '-created' })
const refCount = refs?.length ?? 0
const lastRefDate = refs?.[0]?.created  // mais recente primeiro
```

**Nota:** `getFullList` para `competitor_refs` é adequado (373 registros conforme STATE.md) — não precisa de paginação.

### "Slots do Dia" dinâmicos (D-14)

```js
// ANTES — hardcoded [VERIFIED: Dashboard.jsx linhas 147–150]
{['08:00 — leve/conexão', '11:30 — curiosidade', '14:00 — emocional', ...].map(...)}

// DEPOIS — ler de posting_slots
const { data: slots } = useCollection('posting_slots', {
  filter: 'status = "active"',
  sort: 'horario'
})

// Indicador passou/próximo/futuro:
function slotState(horario) {
  const nowBR = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false
  }).format(new Date())
  if (horario < nowBR) return 'past'      // já passou
  if (horario === nowBR) return 'current' // próximo (heurística: <= 30min)
  return 'future'
}
```

### "Próximos 5" no Dashboard (D-09)

```jsx
// Contagem de generated de hoje
const todayGenerated = (prompts ?? []).filter(p =>
  pbDateOnly(p.production_date) === todayBR() && p.status === 'generated'
).length

// Link para Queue filtrada para hoje
<Link to={`/queue?date=${todayBR()}`}>
  {todayGenerated} prompts prontos para hoje →
</Link>
```

### "Copiar N por dia" — lógica detalhada (PROD-01)

```js
// slotMinutes já existe em buildMarkdown mas como função interna — extrair
function slotMinutes(p) {
  const [h, m] = (p.post_slot || '').split('#')[0].split(':').map(Number)
  return Number.isFinite(h) ? h * 60 + (m || 0) : Number.MAX_SAFE_INTEGER
}

// Para o cabeçalho de cada grupo de data:
async function copyDayN(date, dayPrompts) {
  const generatedDay = dayPrompts
    .filter(p => effectiveStatus(p) === 'generated')
    .sort((a, b) => slotMinutes(a) - slotMinutes(b))
    .slice(0, 5)

  if (generatedDay.length === 0) return

  const text = buildMarkdown(generatedDay)  // D-05: reusar buildMarkdown

  try {
    await copyToClipboard(text)  // D-03: await + try/catch
  } catch (err) {
    setInlineError(`Erro ao copiar: ${err.message}`)
    return  // status NÃO avança se clipboard falhou
  }

  // Só avança após cópia bem-sucedida
  await Promise.all(generatedDay.map(p =>
    updateItem('generated_prompts', p.id, {
      copied_for_flow_at: new Date().toISOString(),
      status: 'video_ready'
    })
  ))
  refetchFromStart()  // ou patch otimista individual
}
```

**Botão dinâmico** (D-04):
```jsx
const nToCopy = dayPrompts.filter(p => effectiveStatus(p) === 'generated').length
const label = nToCopy === 0 ? null : nToCopy >= 5 ? 'Copiar 5' : `Copiar ${nToCopy}`
{label && (
  <button onClick={() => copyDayN(date, dayPrompts)} className="text-xs ...">
    <Copy className="w-3 h-3" /> {label}
  </button>
)}
```

### FIX-10 parcial — modal da Queue

O modal `viewPrompt` exibe `viewPrompt.production_date` raw (campo PB = "2026-06-11 00:00:00.000Z") diretamente como texto (linha 582). Fix: usar `pbDateOnly` + `formatDateLabel`, consistente com o header dos grupos.

O `copyAndAdvance` dentro do modal (linha 590) chama `copyToClipboard` que após o fix de PROD-03 passa a ser async — o handler `onClick` precisa ser `async` ou usar `.catch()`.

### "Resumo Total" no Dashboard — statuses legados (D-15)

```js
// ANTES — [VERIFIED: Dashboard.jsx linhas 18-19]
const pending = (prompts ?? []).filter(p => p.status === 'generated' || p.status === 'draft')
const used = (prompts ?? []).filter(p => p.status === 'used')
const approved = (prompts ?? []).filter(p => p.status === 'approved')

// DEPOIS — enum canônico (Phase 17)
const pending = (prompts ?? []).filter(p => p.status === 'generated')
const videoReady = (prompts ?? []).filter(p => p.status === 'video_ready')
const posted = (prompts ?? []).filter(p => p.status === 'posted')
const rejected = (prompts ?? []).filter(p => p.status === 'rejected')
```

O card "Usados" (linha 88 Dashboard) deve ser renomeado para "Postados".

### Calendar — status canônico nos badges (PROD-08)

```js
// ANTES — ProductionCalendar.jsx linha 108 [VERIFIED: codebase]
{dayPrompts.filter(p => p.status === 'used').length > 0 && (
  <span ...>{dayPrompts.filter(p => p.status === 'used').length} used</span>
)}

// DEPOIS
{dayPrompts.filter(p => p.status === 'posted').length > 0 && (
  <span ...>{dayPrompts.filter(p => p.status === 'posted').length} postados</span>
)}
```

---

## Don't Hand-Roll

| Problema | Não construir | Usar em vez | Por quê |
|----------|---------------|-------------|---------|
| Clipboard cross-browser | Código custom com `document.execCommand` | `navigator.clipboard.writeText()` (Clipboard API) | execCommand está deprecated; Clipboard API é o padrão em todos os browsers modernos |
| Toast global | Sistema de toast/notification novo | `setInlineError` state já no componente | O projeto não tem nem precisa de toast global; o padrão inline é consistente com o resto |
| URL state management | Sync customizado de filters → URL | `useSearchParams` do react-router-dom v6 | Já instalado, battle-tested, não duplicar |
| Detecção de conexão websocket | Polling customizado à base de `readyState` | `pb.realtime.isConnected` + `pb.realtime.onDisconnect` | Getter público do SDK, garante coerência com o estado interno do EventSource |
| Paginação manual com offset | Calcular offset manualmente | `getList(page, perPage)` do SDK PB | SDK retorna `{ totalItems, totalPages, items }` corretamente |
| Fuso horário manual | Calcular offset do UTC manualmente | `Intl.DateTimeFormat` com `timeZone: 'America/Sao_Paulo'` | Nativo no browser, lida com DST corretamente (embora o Brasil tenha abolido DST em 2019, o padrão é mais robusto) |

---

## Common Pitfalls

### Pitfall 1: copyToClipboard precisa de user gesture no Safari
**O que dá errado:** `navigator.clipboard.writeText()` lança `NotAllowedError` no Safari se chamado fora de um evento de clique direto (ex: dentro de `.then()` de uma Promise).
**Por que acontece:** Safari requer que a chamada ocorra no mesmo call stack do event handler.
**Como evitar:** Pré-computar o texto (`buildMarkdown(list)`) ANTES do `await`, na linha síncrona dentro do handler. O `await copyToClipboard(precomputedText)` deve ser a primeira `await` no handler.
**Sinal de alerta:** Erro `NotAllowedError: The request is not allowed by the user agent or the platform in the current context` no Safari.

### Pitfall 2: `pb.realtime.onDisconnect` é propriedade única (não event listener)
**O que dá errado:** Se dois componentes diferentes setarem `pb.realtime.onDisconnect`, o segundo sobrescreve o primeiro silenciosamente.
**Por que acontece:** A API do SDK expõe uma propriedade (`?:` opcional), não `addEventListener`.
**Como evitar:** Na Phase 18, apenas a Queue usa `onDisconnect`. Documentar no comentário do código que é um singleton. O cleanup do `useEffect` deve restaurar `pb.realtime.onDisconnect = undefined` (não apenas sobrescrever).

### Pitfall 3: `getList` com `autoCancellation(false)` e `requestKey`
**O que dá errado:** `pb.autoCancellation(false)` está ativo globalmente (`pb.js`). Sem `requestKey: null`, múltiplas chamadas paralelas a `getList` para a mesma collection podem colidir no SDK.
**Por que acontece:** O auto-cancel está desligado globalmente mas o SDK pode acumular controllers.
**Como evitar:** Passar `requestKey: null` em cada chamada direta ao SDK (ou usar o `requestKey` único do `useCollection`). O hook `usePaginatedCollection` deve gerar keys únicas da mesma forma que `useCollection`.

### Pitfall 4: Atualização otimista com paginação quebra o index
**O que dá errado:** Com scroll infinito, ao fazer `advanceStatus` otimista, o prompt pode desaparecer da view se o filtro ativo o excluir (ex: filtro `status=generated` e o prompt vira `video_ready`).
**Por que acontece:** O array local acumulado de prompts ainda contém o item; após refetch server-side o item some mas o array acumulado pode não ser rebuildado.
**Como evitar:** D-08 define "patch local do array + sync por realtime". O `pending` overrides map já lida com isso — o status na UI muda mas o item não some do array até o realtime event confirmar. Ao receber evento do realtime, o item é removido/atualizado individualmente sem refetch total.

### Pitfall 5: `useSearchParams` lê o valor inicial apenas uma vez
**O que dá errado:** Se `filterDate` é inicializado com `searchParams.get('date')` mas o usuário navega de volta ao calendar e clica em outro dia, o novo `date` param atualiza a URL mas o state `filterDate` não atualiza automaticamente.
**Por que acontece:** `useState(initialDate)` só usa o valor inicial na primeira renderização.
**Como evitar:** Derivar `filterDate` diretamente de `useSearchParams` (ou usar `useEffect` para sync). Mais simples: `const [searchParams, setSearchParams] = useSearchParams()` e usar `searchParams.get('date') || ''` como valor "controlled" do select de filtro de data.

### Pitfall 6: Modal de confirmação bloqueado pelo estado de loading
**O que dá errado:** O modal de confirmação de "Marcar tudo postado" some se o componente re-renderizar durante o `Promise.all` (ex: realtime event dispara refetch que muda o estado).
**Por que acontece:** Se `showConfirm` depende de dados que refetcham, o modal fecha inesperadamente.
**Como evitar:** Manter `showConfirm` como state local independente; o `markDayPosted` fechar o modal ANTES de iniciar o `Promise.all`.

### Pitfall 7: `useRealtimeCollection` no Calendar — filter de owner
**O que dá errado:** O Calendar não passa `ownerFilter` para `useRealtimeCollection`, recebendo eventos de outros usuários se a API rule PB não filtrar.
**Por que acontece:** O hook aceita `filter` optionalmente; Queue passa mas Calendar não passou.
**Como evitar:** Calendar deve passar o mesmo `ownerFilter` que a Queue usa: `owner = "${currentUserId}"`.

---

## Code Examples

### getList com scroll infinito

```js
// [VERIFIED: pocketbase/dist/pocketbase.cjs.d.ts linha 673]
// Retorno: ListResult<T> { page, perPage, totalItems, totalPages, items: T[] }

const PAGE_SIZE = 50

// Primeiro carregamento
const page1 = await pb.collection('generated_prompts').getList(1, PAGE_SIZE, {
  filter: `owner = "${uid}" && production_date >= "${startDate}" && production_date <= "${endDate}"`,
  sort: 'production_date,post_slot',
  requestKey: null
})

// "Carregar mais"
const page2 = await pb.collection('generated_prompts').getList(2, PAGE_SIZE, {
  filter: `owner = "${uid}"`,
  sort: 'production_date,post_slot',
  requestKey: null
})

const hasMore = page1.page < page1.totalPages
```

### Verificar `isConnected` no SDK v0.27

```js
// [VERIFIED: pocketbase/dist/pocketbase.cjs.js — implementação extraída]
// get isConnected() { return !!this.eventSource && !!this.clientId && !this.pendingConnects.length }

import pb from '../lib/pb'
const isOnline = pb.realtime.isConnected  // boolean, leitura direta
```

### todayBR() — data no fuso Brasil

```js
// Nativo no browser — sem bibliotecas [VERIFIED: MDN Intl.DateTimeFormat]
function todayBR() {
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date())
  const p = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${p.year}-${p.month}-${p.day}`
}
```

### Filter PB para "hoje" no Dashboard

```js
// PocketBase filter syntax — [ASSUMED: baseado em padrões PB docs]
// production_date é campo date no PB → comparar com string YYYY-MM-DD
filter: `owner = "${uid}" && production_date >= "${todayBR()} 00:00:00" && production_date <= "${todayBR()} 23:59:59"`
// OU usar pbDateOnly normalization — como a Queue faz hoje (client-side)
```

**Nota:** O Dashboard atualmente filtra client-side via `pbDateOnly(p.production_date) === today`. Isso continua válido para o Dashboard (não é performance crítica com ~780 prompts). O fix UTC é a mudança, não a estratégia de filtro.

---

## State of the Art

| Abordagem antiga | Abordagem atual | Impacto na Phase 18 |
|------------------|-----------------|---------------------|
| `getFullList` em toda collection | `getList(page, perPage)` server-side para coleções grandes | Queue precisa migrar para getList (PROD-07) |
| Copiar para clipboard síncrono sem tratamento | `await navigator.clipboard.writeText()` com try/catch | exportUtils.js precisa ser atualizado (PROD-03) |
| Filtros client-side no state local | URL params (`useSearchParams`) para state persistível e compartilhável entre rotas | Queue e Calendar precisam adotar (PROD-08) |
| `window.confirm()` para confirmação | Modal inline estilizado | markDayPosted precisa de modal (PROD-05) |

---

## Assumptions Log

| # | Claim | Section | Risco se errado |
|---|-------|---------|-----------------|
| A1 | Ícones `Zap` e `WifiOff` existem em lucide-react@0.468.0 | Standard Stack | Usar alternativa (ex: `Wifi` + `WifiOff` ou `Activity`) — impacto visual mínimo |
| A2 | `use_count = 0` é o critério correto para "speech disponível" no Dashboard | Code Examples | Se Phase 17 usou critério diferente (`last_used_at = null`), o filter PB precisa mudar. Verificar migration 17-02 antes de implementar |
| A3 | Filter PB para campo `date` aceita comparação com string `"YYYY-MM-DD HH:MM:SS"` | Code Examples | Se PB normaliza diferente, adaptar para o formato que `pbDateOnly` retorna |
| A4 | `pb.realtime.onDisconnect` pode ser setado e limpado sem race condition no cleanup do useEffect | Architecture Patterns | Se houver race, usar padrão alternativo: polling puro sem onDisconnect |
| A5 | `speechCount?.length` de `useCollection('speeches', { filter: 'use_count = 0' })` é performático com 2000+ speeches | Architecture Patterns | Se lento, substituir por `getFirstListItem` com `skipTotal: false` para apenas count numérico |

---

## Open Questions (RESOLVED)

1. **Speech pool "disponível" = `use_count = 0` ou `last_used_at = null`?**
   - O que sabemos: Phase 17 adicionou `use_count` e `last_used_at`; backfill aplicou 206 speeches de 2177 totais
   - O que estava incerto: qual dos dois campos o Badge D-10 deve usar como critério
   - **RESOLVED:** Usar `use_count = 0` — confirmado por `17-02-PLAN.md` (migration faz backfill de `use_count`; critério primário é `use_count = 0`)

2. **FIX-01 partial na Queue: qual botão está faltando?**
   - O que sabemos: A Queue tem EmptyState em linha 364 com body text mas sem botão de ação
   - O que estava incerto: O EmptyState correto seria um link para `/bulk`? O FIX-01 para a Queue é apenas garantir que esse link apareça
   - **RESOLVED:** `action={{ label: 'Gerar Prompts', to: '/bulk' }}` — per UI-SPEC copywriting contract

3. **`usePaginatedCollection` — variante no mesmo arquivo ou hook separado?**
   - O que sabemos: `useCollection.js` tem 80 linhas, é estável, muitos call sites
   - O que estava incerto: Se adicionar ao mesmo arquivo ou criar `usePaginatedCollection.js`
   - **RESOLVED:** Arquivo separado `src/lib/usePaginatedCollection.js` — decidido no plan 18-01

---

## Environment Availability

Step 2.6: SKIPPED — fase é 100% código React/JS no frontend. Nenhuma dependência de ferramenta externa além do PocketBase já em produção (pb.institutosintonia.com.br).

---

## Security Domain

Nenhuma superfície de segurança nova nesta fase:
- Todos os filtros PB já usam `owner = "@request.auth.id"` existente (API rules Phase 5)
- Clipboard write não expõe dados (usuário autorizado já tem acesso ao dado que copia)
- URL params com `?date=YYYY-MM-DD` não introduzem superfície de injeção (valor é usado apenas como filtro, não em query SQL direta)

`security_enforcement`: não identificado explicitamente em config.json — omitido por ausência de superfície nova relevante.

---

## Sources

### Primary (HIGH confidence)
- `ProductionQueue.jsx` — leitura direta, 608 linhas. Confirmou: `buildMarkdown`, `formatPromptForExport`, `slotMinutes` (interna ao buildMarkdown), `copyAndAdvance` (síncrono), filtros client-side, `pending` overrides map, `useRealtimeCollection` wired com ownerFilter
- `Dashboard.jsx` — leitura direta, 180 linhas. Confirmou: UTC bug linha 15, slots hardcoded linhas 147–150, statuses legados linhas 18–19
- `ProductionCalendar.jsx` — leitura direta, 142 linhas. Confirmou: UTC bug linha 37, `totalGoal` sem filtro active, sem click handler, sem realtime
- `exportUtils.js` — leitura direta. Confirmou: `copyToClipboard` é síncrona sem error handling
- `useCollection.js` — leitura direta. Confirmou: usa `getFullList`, sem suporte a paginação
- `realtime.js` — leitura direta. Confirmou: contrato `useRealtimeCollection(name, {filter, onEvent, onConnect})`
- `pocketbase/dist/pocketbase.cjs.d.ts` — leitura direta dos types. Confirmou: `getList(page, perPage, opts)` linha 673, `get isConnected()` linha 395, `onDisconnect` linha 408
- `pocketbase/dist/pocketbase.cjs.js` — grep. Confirmou: implementação de `isConnected` getter
- `Pages.jsx` — grep. Confirmou: `pages.status` é `'active'/'inactive'`, campo `daily_video_goal`
- `App.jsx` — leitura direta. Confirmou: rota `/queue` e `/calendar` existem, sem params na rota
- `Login.jsx` — grep. Confirmou: `useSearchParams` já importado e usado no projeto

### Secondary (MEDIUM confidence)
- `ImportCompetitorModal.jsx` — grep. Confirmou: schema de `competitor_refs` (campos: `text`, `type`, `source`, `imported_at`, `text_hash`, `created` automático)
- `promptEngine.js` — grep/leitura parcial. Confirmou: pool de speeches filtrado por `use_count` via `usedSpeechIds` (não campo direto)
- `STATE.md` — leitura. Confirmou: 373 competitor_refs em prod, Phase 17 completa com `copied_for_flow_at`

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — sem pacotes novos; tudo verificado no codebase instalado
- Architecture: HIGH — baseado em leitura direta dos arquivos-fonte
- Pitfalls: HIGH para os específicos do codebase; MEDIUM para comportamento Safari (A1)
- Speech pool criterion: LOW — depende de detalhe da migration 17-02 não lida

**Research date:** 2026-06-11
**Valid until:** 2026-07-11 (stack estável; PB v0.27 não muda API em patches)
