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

_(A preencher com superpowers:writing-plans — fases + tasks com checkbox, após revisão do spec pelo Alex.)_
