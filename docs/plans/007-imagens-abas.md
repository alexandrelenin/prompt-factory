# /imagens em abas — Spec de design (reestruturação de UX)

> **Status:** Design **APROVADO** (Alex, 2026-07-26). Plano de implementação abaixo em `## Plano de implementação` (preenchido via superpowers:writing-plans).
> **Para workers agênticos:** use **superpowers:subagent-driven-development**. Rode as **fases em sequência**. Cada task: implementer → task reviewer → commit atômico se aprovado. Steps usam checkbox `- [ ]`.

---

## 🔒 Constraint-mestre (LEIA ANTES DE QUALQUER TASK)

**Só a casca de navegação de `/imagens` muda.** Tudo que já funciona fica **intocado**:

- **Proibido tocar** no motor de imagem (`src/lib/imageEngine.js`), nas coleções PB (`image_scenes`/`image_outfits`/`image_gestures`/`image_specs`/`image_slots`/`image_prompts`), nos endpoints do `api/server.js`, e em **qualquer coisa do fluxo de vídeo**.
- **Nenhuma mudança de comportamento** de geração, lote, fila, marcar-usado, export ou slots. Os mesmos handlers, os mesmos dados, os mesmos resultados — só reorganizados em abas.
- **Gate de não-regressão (toda fase):** `node src/lib/__tests__/imageEngine.test.js` passa **idêntico** (242); `npm run build` verde; smoke no browser confirma que os 4 fluxos ainda funcionam.
- Se alguma task **exigir** mudar comportamento existente → **PARAR e perguntar ao Alex**.

---

## Contexto do design (por que assim)

`/imagens` (`ImageStudio.jsx`, **947 linhas**) hoje é **scroll único** com 5 blocos verticais empilhados. O quick-win anterior (`9ed3014`) já resolveu o "**não achei o lote**" subindo o Bulk pro topo — mas o scroll único **continua longo**: pra chegar na Fila ou nos Slots o operador rola a página inteira, passando por formulários que não vai usar naquele momento.

**Objetivo:** reestruturar em **abas** para que cada fluxo (gerar em lote, gerar único, revisar a fila, administrar slots) seja uma tela curta e focada, sem scroll através dos outros. É **UX pura** — nenhuma lógica de geração muda.

**Uso primário = lote.** A operação gera **em lote** (memória `image-bulk-scale-goal`: 1540/0-drops; o código chama o Bulk de "feature primária"). Por isso a aba **Lote é a inicial**.

---

## Decisões aprovadas (2026-07-26)

| # | Decisão | Detalhe |
|---|---|---|
| **Estrutura** | **4 abas: `Lote` · `Único` · `Fila` · `Slots`** | `Lote` abre por padrão ao entrar em `/imagens`. |
| **1** | **Aba `Slots` é admin-only** | Só renderiza para `pb.authStore.record?.role === 'admin'`, espelhando o `/slots` do vídeo (que já é `adminOnly` em `Layout.jsx`). **Mata o wart do 403**: funcionário via a seção Slots e tomava 403 no write. Funcionário passa a ver **3 abas** (Lote/Único/Fila); admin vê **4**. |
| **2** | **Estado preservado, zero recarga** | Todos os `useCollection` e o estado de formulário ficam no `ImageStudio` pai; a aba só decide qual painel renderiza. Trocar de aba **não perde seleção nem refaz fetch**. |
| **3** | **Deep-linking via `?tab=`** | A aba ativa reflete na URL (`?tab=lote\|unico\|fila\|slots`) com `useSearchParams` (react-router já em uso). Refresh/bookmark/voltar mantêm a aba. Valor inválido/ausente → cai em `lote`. Para funcionário, `?tab=slots` → cai em `lote` (aba não existe pra ele). |
| **4** | **Mobile** | Barra de abas com `overflow-x-auto` (scroll horizontal em tela estreita). Sem dropdown. |
| **5** | **Entrega em 2 commits atômicos** | **Commit 1** = abas in-place (adiciona `activeTab` + barra + envolve cada bloco em `{activeTab === 'x' && …}`); já entrega a UX. **Commit 2** = extrair painéis pra `src/pages/imageStudio/*` (refactor puro, quebra o arquivo de 947 linhas). |

---

## Mapa: abas ↔ blocos atuais do `ImageStudio.jsx`

| Aba | Bloco atual (linhas na árvore de trabalho atual) | Estado envolvido |
|---|---|---|
| **Lote** *(padrão)* | Bulk — "Gerar em lote (imagem)" + backfill IA de cenas (`632–759`) | `bulkSelectedPageIds`, `bulkQty`, `bulkStartDate`, `bulkDays`, `bulkRunning`, `bulkSummary`, `bulkError`, `useAiScenes`, `aiScenesQty`, `aiStatus` |
| **Único** | Selection Panel + Output Panel (grid 2-col, `486–630`) | `selectedPageId`, `kind`, `selectedScenarioId`, `selectedOutfitId`, `selectedGestureId`, `selectedSpecId`, `selectedSpeechId`, `generatedPrompt`, `generatedCaption`, `copied`, `saved`, `submitting` |
| **Fila** | "Fila de imagem" — lista + filtros + export + marcar-usado (`761–856`) | `filterImgPageId`, `filterImgDate`, `filterImgKind` |
| **Slots** *(admin)* | "Slots de imagem" — CRUD (`858–943`) | `slotHorario`, `slotLabel`, `slotKind`, `slotFormality`, `slotEmotionCategories`, `slotIntensities`, `slotSubmitting`, `slotError` |

**Elementos globais (ficam ACIMA da barra de abas, sempre visíveis):** header "Image Studio", bloco de `alerts` (`461–476`) e o `error` inline (`478–484`). O estado de loading/erro de coleção (`ErrorState`/loading, ~`124–126`) permanece antes de tudo.

**Referência a corrigir:** o aviso no Lote "cadastre ao menos um em 'Slots de imagem' (**mais abaixo**)" (`646`) → passa a "na aba **Slots**". Para funcionário (que não vê a aba Slots), o texto deve orientar a pedir a um admin (slots são catálogo compartilhado, criado por admin).

---

## Arquitetura

### Commit 1 — abas in-place (UX entregue)
- `ImageStudio.jsx`: adiciona `const [searchParams, setSearchParams] = useSearchParams()`; deriva `activeTab` do param (default `lote`, sanitizado contra a lista válida e contra o papel do usuário).
- Barra de abas: `<nav>` com 4 (ou 3) botões; o de Slots só entra se `isAdmin`. Estilo seguindo os componentes existentes (`card`/cores `brand-*`).
- Cada um dos 4 blocos existentes é envolvido em `{activeTab === '<slug>' && ( … )}`. **Zero mudança no conteúdo dos blocos.**
- Corrige a frase "mais abaixo" → "na aba Slots".
- `isAdmin = pb.authStore.record?.role === 'admin'` (mesmo mecanismo do `Layout.jsx`).

### Commit 2 — extrair painéis (refactor puro)
- Novos arquivos: `src/pages/imageStudio/LotePanel.jsx`, `UnicoPanel.jsx`, `FilaPanel.jsx`, `SlotsPanel.jsx` (+ opcional `TabBar.jsx`).
- `ImageStudio.jsx` mantém **todo o estado, os `useCollection` e os handlers**; passa por props o que cada painel precisa. Painéis são **apresentacionais** (recebem dados + callbacks). Como o estado vive no pai, desmontar/remontar um painel ao trocar de aba **não perde nada**.
- **Sem mudança de comportamento** — é mover JSX + fiar props. Build verde + smoke idêntico = pronto.

---

## Validação

Não há teste de UI hoje (o motor `imageEngine.js` tem 242 testes, **intocados**). A validação é:
1. `node src/lib/__tests__/imageEngine.test.js` → 242 passam idênticos (gate de não-regressão).
2. `npm run build` verde.
3. Smoke no browser (skill `playwright`), como **admin** e como **funcionário**:
   - Admin vê 4 abas; funcionário vê 3 (sem Slots).
   - Default abre em `Lote`; `?tab=fila` abre na Fila; `?tab=slots` como funcionário cai em `Lote`.
   - Trocar de aba preserva seleção/lote em andamento (não recarrega).
   - Gerar único, gerar lote, filtrar/exportar a fila, marcar-usado e (admin) criar/alternar/excluir slot **continuam funcionando**.
4. Deploy **staging** (API) → revalidar → **prod** (API). Fluxo em `HANDOFF.md`.

**Fora de escopo:** motor de imagem, coleções PB, endpoints, fluxo de vídeo. Só a casca de navegação de `/imagens`.

---

## Plano de implementação

> **Para workers agênticos:** SUB-SKILL OBRIGATÓRIA: use **superpowers:subagent-driven-development** (recomendado) ou **superpowers:executing-plans** para implementar task-a-task. Steps usam checkbox `- [ ]`.

**Goal:** Reorganizar `/imagens` em 4 abas (`Lote` padrão · `Único` · `Fila` · `Slots` admin-only) sem alterar nenhuma lógica de geração.

**Arquitetura:** Fase 1 adiciona a casca de abas **in-place** no `ImageStudio.jsx` (estado `activeTab` derivado de `?tab=`, barra de abas, cada bloco existente envolto num condicional). Fase 2 (opcional/limpeza) **extrai** os 4 blocos para componentes apresentacionais em `src/pages/imageStudio/`, mantendo estado/handlers no pai. Fase 3 deploya (staging→prod, via API, com aprovação do Alex).

**Tech Stack:** React 18 + Vite 6, `react-router-dom ^6.22.0` (`useSearchParams`), Tailwind (classes `card`/`brand-*` já no projeto), lucide-react. **Nenhuma dependência nova.**

### Global Constraints (valem para TODA task)

- Vale a **Constraint-mestre** no topo deste doc: só a casca de navegação de `/imagens` muda; motor/coleções/endpoints/vídeo **intocados**; nenhuma mudança de comportamento.
- **Sem dependências novas.** `useSearchParams` já vem de `react-router-dom ^6.22.0` (app já roda com `BrowserRouter basename="/prompt-factory"`).
- **Gate de não-regressão (fim de TODA task):** `node src/lib/__tests__/imageEngine.test.js` → **242 asserções, 0 falhas** (idêntico); `npm run build` → verde. UI validada por smoke no browser (não há teste de UI).
- Papel do usuário: `const isAdmin = pb.authStore.record?.role === 'admin'` (mesmo mecanismo do `Layout.jsx:43`). `pb` **já** está importado no `ImageStudio.jsx` (`import pb from '../lib/pb'`).
- Slugs de aba canônicos: **`lote` · `unico` · `fila` · `slots`**. Rótulos: **Lote · Único · Fila · Slots**.

---

## Fase 1 — Abas in-place (Commit 1) · **MUST** (entrega a UX)

### Task 1: Casca de abas no `ImageStudio.jsx`

**Files:**
- Modify: `src/pages/ImageStudio.jsx` (import + estado de aba + barra + envolver 4 blocos + corrigir copy do Lote)

**Interfaces:**
- Consumes: `pb.authStore.record?.role` (já disponível); `useSearchParams` de `react-router-dom`.
- Produces: `activeTab` (`'lote'|'unico'|'fila'|'slots'`) e `selectTab(tab)` usados pela barra e pelos condicionais dos blocos (Fase 2 depende desses condicionais).

- [ ] **Step 1: Adicionar o import do `useSearchParams`**

No topo de `src/pages/ImageStudio.jsx`, após `import { useState } from 'react'`:

```js
import { useSearchParams } from 'react-router-dom'
```

- [ ] **Step 2: Adicionar consts de aba no módulo (fora do componente)**

Logo antes de `export default function ImageStudio() {` (ou no topo do arquivo, após os imports):

```js
const TAB_LABELS = { lote: 'Lote', unico: 'Único', fila: 'Fila', slots: 'Slots' }
```

- [ ] **Step 3: Derivar o estado de aba dentro do componente**

Dentro do componente, junto aos outros hooks/`useState` (as chamadas de hook precisam ser incondicionais). Adicionar:

```js
const isAdmin = pb.authStore.record?.role === 'admin'
const IMAGE_TABS = isAdmin ? ['lote', 'unico', 'fila', 'slots'] : ['lote', 'unico', 'fila']
const [searchParams, setSearchParams] = useSearchParams()
const rawTab = searchParams.get('tab')
const activeTab = IMAGE_TABS.includes(rawTab) ? rawTab : 'lote'
function selectTab(tab) {
  const next = new URLSearchParams(searchParams)
  next.set('tab', tab)
  setSearchParams(next, { replace: true })  // replace: troca de aba não polui o histórico
}
```

> Sanitização dupla: `?tab=` inválido/ausente cai em `lote`; `?tab=slots` para funcionário não está em `IMAGE_TABS` → cai em `lote` (a aba Slots nunca renderiza sem admin).

- [ ] **Step 4: Renderizar a barra de abas (acima dos painéis, abaixo de alertas/erro)**

No `return`, **depois** do bloco `{/* Inline error */}` (após a linha `484` atual) e **antes** de `<div className="grid grid-cols-1 lg:grid-cols-2 gap-6">`, inserir:

```jsx
{/* Barra de abas */}
<div className="flex gap-1 mb-6 border-b border-dark-700 overflow-x-auto">
  {IMAGE_TABS.map(tab => (
    <button
      key={tab}
      type="button"
      onClick={() => selectTab(tab)}
      className={`px-4 py-2 text-sm font-medium whitespace-nowrap border-b-2 transition ${
        activeTab === tab
          ? 'border-brand-primary text-white'
          : 'border-transparent text-gray-400 hover:text-white'
      }`}
    >
      {TAB_LABELS[tab]}
    </button>
  ))}
</div>
```

- [ ] **Step 5: Envolver cada um dos 4 blocos existentes num condicional de aba**

Sem tocar no conteúdo interno de cada bloco — só embrulhar. A **ordem no JSX não importa** (só um renderiza por vez):

- **Único** — o `<div className="grid grid-cols-1 lg:grid-cols-2 gap-6"> … </div>` (Selection + Output): embrulhar em `{activeTab === 'unico' && ( … )}`.
- **Lote** — o `<div className="card mt-6"> … </div>` do "Gerar em lote (imagem)": embrulhar em `{activeTab === 'lote' && ( … )}`.
- **Fila** — o `<div className="card mt-6"> … </div>` da "Fila de imagem": embrulhar em `{activeTab === 'fila' && ( … )}`.
- **Slots** — o `<div className="card mt-6"> … </div>` de "Slots de imagem": embrulhar em `{activeTab === 'slots' && ( … )}`.

(Opcional cosmético: remover o `mt-6` do topo de cada bloco, já que agora cada um é o único conteúdo da sua aba.)

- [ ] **Step 6: Corrigir a copy do Lote que apontava "mais abaixo"**

No aviso de slot vazio do bloco Lote (texto atual: `Nenhum slot de imagem ativo — cadastre ao menos um em "Slots de imagem" (mais abaixo) antes de gerar um lote.`), trocar por:

```jsx
Nenhum slot de imagem ativo — {isAdmin
  ? 'cadastre ao menos um na aba "Slots"'
  : 'peça a um admin para cadastrar um slot'} antes de gerar um lote.
```

- [ ] **Step 7: Gate de não-regressão + build**

```bash
node src/lib/__tests__/imageEngine.test.js
npm run build
```
Expected: testes **242 / 0 falhas**; build **verde** (sem erro de import/JSX).

- [ ] **Step 8: Smoke no browser (skill `playwright`)**

Subir o dev (`npm run dev`), abrir `/prompt-factory/imagens` logado como **admin** e conferir:
- 4 abas visíveis; abre em **Lote** por padrão.
- Clicar `Único`/`Fila`/`Slots` troca o conteúdo; a URL vira `?tab=unico|fila|slots`.
- `?tab=fila` na barra de endereços abre direto na Fila; `?tab=xyz` cai em Lote.
- Preencher algo no Lote (selecionar páginas) → ir pra `Único` → voltar pro Lote: **seleção preservada** (sem recarregar).
- (Se houver conta `funcionario`) logar como funcionário: **3 abas** (sem Slots); `?tab=slots` cai em Lote.

- [ ] **Step 9: Commit**

```bash
git add src/pages/ImageStudio.jsx
git commit -m "feat(imagens): reestrutura /imagens em abas (Lote/Único/Fila/Slots admin)"
```

---

## Fase 2 — Extrair painéis (Commit(s) 2) · **OPCIONAL** (limpeza; quebra o arquivo de 947 linhas)

**Receita de extração (vale para as Tasks 2–5):** criar o arquivo do painel como componente **apresentacional**; mover o JSX do bloco (verbatim) para o `return` do painel; trocar cada referência a estado/handler/derivado local por `props.<nome>` conforme a **interface** da task; no `ImageStudio.jsx`, importar o painel e, dentro do condicional `{activeTab === '<slug>' && ( … )}`, renderizar `<XPanel {...} />` passando exatamente os props da interface. **Estado, `useCollection` e handlers continuam no `ImageStudio.jsx`** (por isso trocar de aba não perde nada). Helpers importados (`pbDateOnly`, ícones lucide) o painel importa direto. Fim de cada task: gate de não-regressão + build + smoke da aba movida.

### Task 2: Extrair `LotePanel.jsx`

**Files:**
- Create: `src/pages/imageStudio/LotePanel.jsx`
- Modify: `src/pages/ImageStudio.jsx` (importar + renderizar `<LotePanel …/>` no lugar do JSX inline do Lote)
- Fonte a mover: bloco "Gerar em lote (imagem)" (o `<div className="card …">` do Lote).

**Interfaces — props consumidos do pai:**
- Dados: `pages`, `activeImageSlots`
- Estado: `bulkError`, `bulkSelectedPageIds`, `bulkQty`, `bulkStartDate`, `bulkDays`, `useAiScenes`, `aiScenesQty`, `aiStatus`, `bulkRunning`, `bulkSummary`, `isAdmin`
- Setters: `setBulkQty`, `setBulkStartDate`, `setBulkDays`, `setUseAiScenes`, `setAiScenesQty`
- Handlers: `toggleBulkPage(pageId)`, `handleRunBulk()`
- Ícones (import direto no painel): `AlertTriangle`, `Loader2`, `PlayCircle`

- [ ] **Step 1: Criar `src/pages/imageStudio/LotePanel.jsx`** com o esqueleto e o JSX movido:

```jsx
import { AlertTriangle, Loader2, PlayCircle } from 'lucide-react'

export default function LotePanel({
  pages, activeImageSlots, isAdmin,
  bulkError, bulkSelectedPageIds, bulkQty, bulkStartDate, bulkDays,
  useAiScenes, aiScenesQty, aiStatus, bulkRunning, bulkSummary,
  setBulkQty, setBulkStartDate, setBulkDays, setUseAiScenes, setAiScenesQty,
  toggleBulkPage, handleRunBulk,
}) {
  return (
    // ← colar aqui o conteúdo do <div className="card"> do Lote,
    //   trocando: bulkQty→props (já destructurado), setBulkQty→setBulkQty, etc.
    //   e o aviso de slot vazio usando `isAdmin` (já é prop).
  )
}
```

- [ ] **Step 2: No `ImageStudio.jsx`,** importar (`import LotePanel from './imageStudio/LotePanel'`) e substituir o JSX inline do Lote por:

```jsx
{activeTab === 'lote' && (
  <LotePanel
    pages={pages} activeImageSlots={activeImageSlots} isAdmin={isAdmin}
    bulkError={bulkError} bulkSelectedPageIds={bulkSelectedPageIds}
    bulkQty={bulkQty} bulkStartDate={bulkStartDate} bulkDays={bulkDays}
    useAiScenes={useAiScenes} aiScenesQty={aiScenesQty} aiStatus={aiStatus}
    bulkRunning={bulkRunning} bulkSummary={bulkSummary}
    setBulkQty={setBulkQty} setBulkStartDate={setBulkStartDate} setBulkDays={setBulkDays}
    setUseAiScenes={setUseAiScenes} setAiScenesQty={setAiScenesQty}
    toggleBulkPage={toggleBulkPage} handleRunBulk={handleRunBulk}
  />
)}
```

- [ ] **Step 3:** Gate + build + smoke da aba Lote (gerar lote ainda funciona). **Commit:** `refactor(imagens): extrai LotePanel`.

### Task 3: Extrair `UnicoPanel.jsx`

**Files:**
- Create: `src/pages/imageStudio/UnicoPanel.jsx`
- Modify: `src/pages/ImageStudio.jsx`
- Fonte a mover: o `<div className="grid grid-cols-1 lg:grid-cols-2 gap-6">` (Selection Panel + Output Panel).

**Interfaces — props consumidos do pai:**
- Dados: `pages`, `persona`, `filteredScenarios`, `filteredOutfits`, `gestures`, `specs`, `filteredSpeeches`
- Estado: `selectedPageId`, `kind`, `selectedScenarioId`, `selectedOutfitId`, `selectedGestureId`, `selectedSpecId`, `selectedSpeechId`, `generatedPrompt`, `generatedCaption`, `copied`, `saved`, `submitting`
- Setters: `setSelectedPageId`, `setKind`, `setSelectedScenarioId`, `setSelectedOutfitId`, `setSelectedGestureId`, `setSelectedSpecId`, `setSelectedSpeechId`
- Handlers: `handleGenerate()`, `handleCopy()`, `handleSave()`
- Ícones: `Wand2`, `Copy`, `Save`, `CheckCircle`, `Loader2`

> ⚠️ O `onChange` da página (Único) hoje faz `setSelectedPageId(...); setSelectedScenarioId(''); setSelectedOutfitId('')` — manter os três setters como props e replicar exatamente.

- [ ] **Step 1:** Criar `UnicoPanel.jsx` (esqueleto com os props acima) e colar o JSX do grid, trocando estado/setters/handlers por props.
- [ ] **Step 2:** No `ImageStudio.jsx`, importar e renderizar `<UnicoPanel …/>` dentro de `{activeTab === 'unico' && ( … )}` passando todos os props da interface.
- [ ] **Step 3:** Gate + build + smoke (gerar único + copiar + salvar). **Commit:** `refactor(imagens): extrai UnicoPanel`.

### Task 4: Extrair `FilaPanel.jsx`

**Files:**
- Create: `src/pages/imageStudio/FilaPanel.jsx`
- Modify: `src/pages/ImageStudio.jsx`
- Fonte a mover: o `<div className="card …">` da "Fila de imagem".

**Interfaces — props consumidos do pai:**
- Dados: `pages`, `filteredImagePrompts`
- Estado: `filterImgPageId`, `filterImgDate`, `filterImgKind`
- Setters: `setFilterImgPageId`, `setFilterImgDate`, `setFilterImgKind`
- Handlers: `handleExportImageJson()`, `handleExportImageMd()`, `handleMarkUsed(id)`
- Import direto no painel: `pbDateOnly` de `../../lib/dates`; ícones `Filter`, `FileText`

- [ ] **Step 1:** Criar `FilaPanel.jsx` (esqueleto + props) e colar o JSX da Fila.
- [ ] **Step 2:** No `ImageStudio.jsx`, importar e renderizar `<FilaPanel …/>` dentro de `{activeTab === 'fila' && ( … )}`.
- [ ] **Step 3:** Gate + build + smoke (filtrar, exportar JSON/MD, marcar-usado). **Commit:** `refactor(imagens): extrai FilaPanel`.

### Task 5: Extrair `SlotsPanel.jsx`

**Files:**
- Create: `src/pages/imageStudio/SlotsPanel.jsx`
- Modify: `src/pages/ImageStudio.jsx`
- Fonte a mover: o `<div className="card …">` de "Slots de imagem" **+ o helper local `slotMinutes`** (mover pro painel — é uma função pura usada só na ordenação dos slots).

**Interfaces — props consumidos do pai:**
- Dados: `imageSlots`
- Estado: `slotError`, `slotHorario`, `slotLabel`, `slotKind`, `slotFormality`, `slotEmotionCategories`, `slotIntensities`, `slotSubmitting`
- Setters: `setSlotHorario`, `setSlotLabel`, `setSlotKind`, `setSlotFormality`, `setSlotEmotionCategories`, `setSlotIntensities`
- Handlers: `handleCreateSlot()`, `handleToggleSlotStatus(slot)`, `handleDeleteSlot(id)`
- Ícones: `AlertTriangle`, `Loader2`, `Plus`, `Trash2`, `Power`

> Só renderiza para admin (o pai já garante via `IMAGE_TABS`), mas o painel não precisa saber disso.

- [ ] **Step 1:** Criar `SlotsPanel.jsx` (esqueleto + props + `slotMinutes` movido pra dentro) e colar o JSX dos Slots.
- [ ] **Step 2:** No `ImageStudio.jsx`, importar, remover o `slotMinutes` órfão se não usado em outro lugar, e renderizar `<SlotsPanel …/>` dentro de `{activeTab === 'slots' && ( … )}`.
- [ ] **Step 3:** Gate + build + smoke como admin (criar/alternar/excluir slot). **Commit:** `refactor(imagens): extrai SlotsPanel + slotMinutes`.

---

## Fase 3 — Deploy · **precisa aprovação explícita do Alex** (ação no Coolify)

> Por CLAUDE.md, qualquer deploy no Coolify (staging **e** prod) exige OK explícito do Alex. Executor **PARA** em cada gate abaixo.

### Task 6: Promover staging → prod + atualizar HANDOFF

- [ ] **Step 1:** `git push origin main` (staging **não** auto-deploya — webhook off).
- [ ] **Step 2 (GATE Alex):** disparar deploy **staging** (druska):
```bash
curl -H "Authorization: Bearer $(head -1 ~/.secrets/coolify-druska.token)" \
  "https://coolify.institutosintonia.com.br/api/v1/deploy?uuid=nlcuerhphhsx5colix4qteam"
```
- [ ] **Step 3:** smoke staging: `curl -s -L -o /dev/null -w "%{http_code}\n" https://staging-prompt-factory.readclarito.com/` = 200; abrir `/imagens` e revalidar as 4 abas + gate + deep-link.
- [ ] **Step 4 (GATE Alex):** disparar deploy **prod** (Contabo):
```bash
curl -H "Authorization: Bearer $(head -1 ~/.secrets/coolify-contabo.token)" \
  "https://coolify.readclarito.com/api/v1/deploy?uuid=marv90lu59ix8894wbjzqaqe"
```
- [ ] **Step 5:** smoke prod: raiz + `/prompt-factory/` = 200; `/imagens` com as 4 abas. Rollback se necessário (fixar `git_commit_sha` anterior + redeploy — ver HANDOFF §Deploy).
- [ ] **Step 6:** atualizar `docs/plans/HANDOFF.md` (o que está no ar) e a linha da thread; commit `docs(plans): /imagens em abas LIVE`.

---

## Self-review (cobertura do spec)

| Requisito do spec | Task |
|---|---|
| 4 abas, Lote padrão | Task 1 (Steps 3–5) |
| #1 Slots admin-only (mata 403) | Task 1 (`IMAGE_TABS` por `isAdmin`) |
| #2 Estado preservado / zero recarga | Task 1 (estado fica no pai) + Fase 2 (estado permanece no pai) |
| #3 Deep-linking `?tab=` + sanitização | Task 1 (Step 3) |
| #4 Mobile (`overflow-x-auto`) | Task 1 (Step 4) |
| #5 2 commits atômicos (in-place → extração) | Fase 1 (Commit 1) + Fase 2 (Commits de extração) |
| Corrigir copy "mais abaixo" | Task 1 (Step 6) |
| Gate não-regressão (242 + build) | Todas as tasks |
| Validação staging→prod (API, aprovação Alex) | Task 6 |
