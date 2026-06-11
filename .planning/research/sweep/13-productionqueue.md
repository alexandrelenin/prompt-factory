# ProductionQueue — Dossiê

## O que faz (linguagem de usuário)

- Exibe todos os prompts Veo3 gerados, agrupados por data de publicação, com progresso visual por dia (barra verde/amarela).
- Permite avançar o status de cada prompt pelo fluxo: **Gerado → Vídeo Pronto → Postado** — individualmente (clique no badge) ou em bulk por dia ("Marcar tudo postado").
- Copia o próximo prompt pendente para a área de transferência com um clique no botão "Copiar Próximo Prompt" (CTA pulsante no topo), avançando automaticamente o status de `generated` para `video_ready`.
- Permite copiar a legenda em espanhol de cada prompt separadamente (botão `FileText` por card).
- Exporta o conjunto filtrado em Markdown (formato Flow agent: instrução + prompts em blocos de 5) ou JSON (página, legenda, data/hora).
- Sincroniza em tempo real via WebSocket PocketBase — porém o realtime está operacionalmente quebrado em produção por restrição do Cloudflare Tunnel (débito B-05).

---

## Como faz (fluxo de dados)

### Collections PocketBase consumidas
| Collection | Papel | Forma de acesso |
|---|---|---|
| `generated_prompts` | Primária — lista de prompts com status, datas e referências | `useCollection` + `useRealtimeCollection` |
| `pages` | Lookup: nome da página Instagram por `page_id` | `useCollection` (auxiliar, não-bloqueante) |
| `personas` | Lookup: nome da persona por `persona_id` | `useCollection` (auxiliar, não-bloqueante) |
| `scenarios` | Lookup: nome do cenário por `scenario_id` | `useCollection` (auxiliar, não-bloqueante) |

### Status existentes no campo `status` de `generated_prompts`
Definidos em `STATUS_FLOW` (linha 40–44):
| Chave | Label UI | Cor |
|---|---|---|
| `generated` | Gerado | cinza |
| `video_ready` | Vídeo Pronto | amarelo |
| `posted` | Postado | verde |

**Não existe status `copied`** — o estado "copiado" é rastreado apenas em `localStorage` (`pq_copied_prompts`, `pq_copied_captions`), nunca persistido no banco (linhas 100–105).

### Filtros ativos
- `filterStatus` — toggle via clique nos cards de stats (linha 397–408)
- `filterDate` — select de datas únicas (linha 424–432)
- `filterPage` — select de páginas usadas (linha 413–421)
- Os três são combinados por AND no `useMemo` de `filtered` (linhas 127–133)

### Realtime (`src/lib/realtime.js`)
O hook `useRealtimeCollection` (linha 39) abre **dois** subscriptions:
1. `pb.collection('generated_prompts').subscribe('*', ..., { filter: owner })` — recebe eventos de mudança de registro, chama `refetchPrompts` (linha 94–97).
2. `pb.realtime.subscribe('PB_CONNECT', ...)` — detecta reconexão e dispara refetch para fechar janela de eventos perdidos (linha 62–66).

O hook não mantém estado próprio; o estado vive em `useCollection`. Em produção, o WebSocket do PocketBase é servido via Cloudflare Tunnel, que trata SSE/WS com timeout agressivo (~100s idle) — os eventos param de chegar após inatividade e a reconexão automática do SDK não é visível ao usuário (débito B-05).

### Formato do export Markdown (função `buildMarkdown`, linhas 244–282)
```
-------------------- Página: <nome da página>
Aja como meu assistente de produção de vídeos. [instrução completa…]
# HH:MM - Prompt 1
**persona:** ...
**cenario:** ...
**idioma:** ...
**fala:**
"texto da fala"
**technical_specifications:** ...
**negative_rules:** ...
---
# HH:MM - Prompt 2
...
---
Aja como meu assistente de produção de vídeos. [instrução completa…]
# HH:MM - Prompt 6
...
```
- A instrução `EXPORT_INSTRUCTION` (linha 47) é inserida a cada 5 prompts (índice % 5 === 0, linha 273).
- Cabeçalho do prompt: `# HH:MM - Prompt N` (extraído de `post_slot` — campo formato `"HH:MM#seq"`).
- Seção de legenda é **removida** do prompt exportado (marcador `**📱 LEGENDA PARA O REELS:**` e legado `**legenda_instagram:**`, linhas 63–65).
- Campos `**persona_id:**` e `**tipo:**` também são removidos (linha 75).
- Linhas em branco e separadores `---` internos são removidos.

### Clipboard API
`copyToClipboard` em `src/lib/exportUtils.js` linha 2: `navigator.clipboard.writeText(text)` — fire-and-forget sem `await` e sem tratamento de rejeição (Promise descartada).

---

## Incompleto ou problemático

### Alta severidade

**1. `copyToClipboard` ignora erros silenciosamente** (`src/lib/exportUtils.js` linha 2)
A Promise de `navigator.clipboard.writeText` não é capturada. Em contextos sem permissão (HTTP, iframe sandboxed, browser antigo), a cópia falha sem qualquer feedback ao usuário. No flow atual, `copyAndAdvance` avança o status mesmo se a cópia falhou — o prompt fica como `video_ready` sem ter sido realmente copiado.

**2. Realtime quebrado em produção** (`src/lib/realtime.js`)
O WebSocket PocketBase cai após idle por restrição do Cloudflare Tunnel (débito B-05 documentado). O hook tenta reconectar via `PB_CONNECT`, mas o usuário não vê nenhum indicador visual de que o realtime está offline — a fila pode parecer atualizada quando não está. Não há fallback de polling.

### Média severidade

**3. Estado "copiado" não persiste no banco** (linhas 100–105)
`copiedIds` vive em `localStorage`. Ao mudar de device ou ao limpar o storage, o usuário perde o histórico de cópias. O status PB (`video_ready`) avança, mas a marcação visual "copiado" (ícone verde) some. Isso cria discordância: prompt `video_ready` sem mostrar que foi copiado.

**4. `advanceStatus` permite avançar prompt já `posted`** (linhas 174–175)
```js
const nextStatus = currentStatus === 'generated' ? 'video_ready'
  : currentStatus === 'video_ready' ? 'posted' : 'posted'
```
Se o usuário clicar num prompt já `posted`, o código retenta setar `posted` novamente (dispara um `updateItem` sem efeito mas gera requisição desnecessária). Deveria retornar cedo (`if (currentStatus === 'posted') return`).

**5. Preview do prompt usa heurística frágil** (linha 537)
```js
p.final_prompt?.split('"')[1]?.substring(0, 80) || '...'
```
Extrai texto entre aspas como preview. Se o prompt não contiver aspas (formato futuro, erro de geração), exibe `'...'` sem aviso. Deveria usar a primeira linha não-vazia do conteúdo como fallback.

**6. Modal exibe `production_date` raw** (linha 583)
```jsx
<span className="text-sm text-gray-500">{viewPrompt.production_date}</span>
```
Mostra a string ISO do PocketBase (ex: `2026-06-11 20:00:00.000Z`) sem formatação. Deveria usar `pbDateOnly` + `formatDateLabel` como no restante da tela.

### Baixa severidade

**7. `exportAllAsMarkdown` em `exportUtils.js` é dead code** (linha 29–32)
A função foi exportada mas não é importada em nenhum lugar do app. Usa formato simples (join de `final_prompt` cru) que diverge do formato sofisticado do `buildMarkdown`. Risco de ser usada acidentalmente no futuro.

**8. Filtro de status via clique nos cards não tem tooltip** (linhas 397–408)
O comportamento de toggle ao clicar num card de stats não é óbvio. Não há indicação visual de que os cards são filtros além do `ring-2` quando ativo.

**9. `markDayPosted` não tem confirmação** (linha 321–333)
Ação destrutiva (bulk status change sem rollback fácil) executada com um único clique.

---

## Sugestões de melhoria (priorizadas)

| # | Sugestão | Esforço |
|---|---|---|
| 1 | **Fix `copyToClipboard`**: adicionar `await` + `try/catch` + toast de erro; se falhar, não avançar status | S |
| 2 | **Indicador de realtime offline**: quando o WebSocket cair, mostrar badge "⚡ ao vivo" → "🔴 offline" no header da tela | S |
| 3 | **Guard em `advanceStatus`**: retornar cedo se `currentStatus === 'posted'` | S |
| 4 | **Fix preview do prompt**: usar primeira linha não-vazia como fallback ao invés de split por aspas | S |
| 5 | **Fix data no modal**: formatar `production_date` com `pbDateOnly` + `toLocaleDateString` | S |
| 6 | **Botão "Copiar próximos 5"** (meta v3): ver seção Ganchos v3 | M |
| 7 | **Persistir estado "copiado" no PB**: adicionar campo `clipboard_copied_at` (datetime, nullable) em `generated_prompts`; marcar via `updateItem` no `copyAndAdvance` | M |
| 8 | **Confirmação para "Marcar tudo postado"**: dialog simples ou botão de confirmação inline | S |
| 9 | **Remover `exportAllAsMarkdown`** de `exportUtils.js` ou documentar que é somente para uso legado | S |
| 10 | **Polling de fallback para realtime**: quando `PB_CONNECT` não disparar por >2min, ativar `setInterval(refetchPrompts, 30000)` | M |

---

## Ganchos com a v3

### Meta 1 — Botão "Copiar próximos 5 prompts" (prioridade máxima)

**Estado atual mapeado:**
- Filtros disponíveis: `filterPage` (select de página) + `filterDate` (select de data) + `filterStatus` (toggle via stats cards). O usuário já pode selecionar página + data antes de clicar.
- Não existe status `copied` — a marcação de "copiado" é apenas local (`localStorage`).
- O formato do export MD já existe (`buildMarkdown`) e é exatamente o formato desejado: instrução + prompts em blocos de 5 ordenados por slot.
- Clipboard: `navigator.clipboard.writeText` em `exportUtils.js:2` (sem await/catch — precisa fix).

**Plano de implementação:**

1. **Campo no PB** (schema change): adicionar campo `copied_for_flow_at` (datetime, nullable) em `generated_prompts`. Não criar status `copied` — manter o fluxo `generated → video_ready → posted` intacto.

2. **Lógica de seleção** (nova função `pickNext5`, dentro do componente):
   ```js
   function pickNext5() {
     // Parte do conjunto `filtered` (já aplica filterPage + filterDate + filterStatus)
     // Pega apenas status 'generated', ordena por data + slotMinutes, retorna os 5 primeiros
     return filtered
       .filter(p => effectiveStatus(p) === 'generated')
       .sort((a, b) => {
         const d = pbDateOnly(a.production_date).localeCompare(pbDateOnly(b.production_date))
         return d !== 0 ? d : slotMinutes(a) - slotMinutes(b)
       })
       .slice(0, 5)
   }
   ```
   `slotMinutes` já existe em `buildMarkdown` — extrair para escopo do componente.

3. **Construção do texto** (reusar `buildMarkdown`):
   ```js
   const text = buildMarkdown(pickNext5())
   ```
   Isso gera: instrução Veo3 + 5 prompts no formato `# HH:MM - Prompt N`, separados por `---`. Exato mesmo padrão do Export MD.

4. **Cópia para clipboard** (fix necessário em `exportUtils.js`):
   ```js
   export async function copyToClipboard(text) {
     await navigator.clipboard.writeText(text)
   }
   ```

5. **Marcar como copiado no PB** — após cópia bem-sucedida:
   ```js
   await Promise.all(next5.map(p =>
     updateItem('generated_prompts', p.id, { copied_for_flow_at: new Date().toISOString() })
   ))
   refetchPrompts()
   ```

6. **UI** — botão secundário ao lado do "Copiar Próximo Prompt" (ou substituindo-o quando houver ≥5 gerados no filtro ativo):
   ```jsx
   <button onClick={copyNext5Handler} disabled={pickNext5().length === 0}
     className="btn-secondary flex items-center gap-2 px-4 py-2">
     <Copy className="w-4 h-4" />
     Copiar próximos 5
   </button>
   ```
   Mostrar toast de sucesso ("5 prompts copiados") ou erro de clipboard. Exibir contagem real se < 5 disponíveis ("Copiar próximos 3").

7. **Indicador visual** — card com `copied_for_flow_at != null` ganha um badge "Copiado" (análogo ao `isCopied` atual em `copiedIds`, mas vindo do PB).

**Arquivos a tocar:** `ProductionQueue.jsx` (lógica + botão), `exportUtils.js` (fix async copyToClipboard), schema PB (campo `copied_for_flow_at`).

---

### Meta 2 — Falas não repetem
- `generated_prompts` guarda `persona_id` e `scenario_id`. Para detectar repetição de fala, precisaria de um campo `speech_id` ou comparação de hash da fala. Esta tela pode exibir um aviso visual se dois prompts da mesma persona/cenário no mesmo período de dias tiverem a mesma fala (comparação client-side no `useMemo`).

### Meta 3 — Variação de cenas
- Similarmente, `scenario_id` já está disponível por prompt. A fila pode destacar visualmente quando muitos prompts consecutivos do mesmo dia usam o mesmo cenário — sinal para o gerador variar.

### Meta 4 — CTAs
- Cada card já exibe persona e cenário. Se `generated_prompts` passar a incluir o CTA usado, ele pode ser exibido e validado aqui.

### Meta 5 — `competitor_refs` ao vivo
- Não toca esta tela diretamente (competitor_refs são insumo na geração, não na fila).

### Meta 6 — Coerência PromptGenerator
- Esta tela é consumidora; coerência é verificada na geração.

### Meta 7 — Fix realtime browser (débito B-05)
**Estado atual do código:**
- `useRealtimeCollection` (`realtime.js:39`) abre WebSocket via `pb.collection().subscribe()` + `pb.realtime.subscribe('PB_CONNECT')`.
- O SDK PocketBase tenta reconectar automaticamente em backoff, mas o Cloudflare Tunnel fecha conexões idle antes do keepalive do SDK.
- **O que mudaria para o fix:**
  1. Configurar o PocketBase server para servir realtime em rota separada sem passar pelo Cloudflare Tunnel (DNS "grey-cloud" para o subdomínio PB), ou usar Cloudflare Tunnel com opção `--http2` desabilitada.
  2. No código: adicionar visibilidade — quando `PB_CONNECT` não for recebido por >120s após o último evento, emitir um evento `onOffline` para que a UI exiba o badge "sem sync ao vivo".
  3. Fallback de polling no hook: parâmetro opcional `pollIntervalMs` que ativa um `setInterval(onConnect, pollIntervalMs)` quando o WebSocket está inativo.

---

## Perguntas para o Alex (máx 5)

1. **Status `copied`**: a marcação "copiado para o flow" precisa ser visível para outros devices/usuários (funcionários), ou basta ser local por device? Isso define se vale a pena criar `copied_for_flow_at` no PB.
2. **"Próximos 5" — escopo do filtro**: o botão deve pegar os 5 próximos do filtro ativo (página + data selecionados) ou sempre os 5 próximos globais de todos os prompts `generated`?
3. **Cloudflare Tunnel e realtime**: o PB hoje está atrás do Tunnel em druska — podemos criar um registro DNS direto (grey-cloud) só para o PB para contornar o problema de WebSocket, ou há restrição de expor a porta diretamente?
4. **`markDayPosted` bulk**: faz sentido adicionar uma tela de confirmação antes de marcar o dia inteiro como postado, ou o fluxo de uso é rápido o suficiente para dispensá-la?
5. **Export MD "por página" vs "por dia"**: o `buildMarkdown` agrupa por página e depois ordena por data/slot dentro de cada página. O flow agent recebe um bloco por página por vez, ou recebe tudo de uma vez e prefere ordenação diferente?
