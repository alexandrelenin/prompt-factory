# Phase 18: Fluxo de Produção (Queue / Calendar / Dashboard) - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-06-11
**Phase:** 18-Fluxo de Produção (Queue / Calendar / Dashboard)
**Areas discussed:** Copiar 5 — UI e comportamento, Paginação da Queue, Dashboard ampliado

---

## Copiar 5 — UI e comportamento

### Onde fica o botão?

| Option | Description | Selected |
|--------|-------------|----------|
| Substitui o botão atual | 'Copiar Próximos 5' substitui 'Copiar Próximo Prompt' no canto superior direito | |
| Ao lado do botão atual | Dois botões: 'Copiar Próximo' (um) + 'Copiar 5' | |
| No cabeçalho de cada dia | Botão 'Copiar N deste dia' por data, ao lado de 'Marcar tudo postado' | ✓ |

**User's choice:** No cabeçalho de cada dia

### O que conta como "próximos 5"?

| Option | Description | Selected |
|--------|-------------|----------|
| Só status 'generated', por horário | Copia os 5 primeiros 'Aguardando Veo3' do dia, ordenados por post_slot | ✓ |
| 'generated' + 'video_ready', por horário | Copia os 5 primeiros não postados | |
| Qualquer não-postado + não-copiado | Usa copied_for_flow_at como filtro principal | |

**User's choice:** Só status 'generated', por horário

### Status muda automaticamente?

| Option | Description | Selected |
|--------|-------------|----------|
| Sim — marca copied_for_flow_at e avança para video_ready | Mesmo comportamento do 'Copiar Próximo' atual | ✓ |
| Só marca copied_for_flow_at, sem mudar status | Alex avança manualmente depois | |
| Nada — só copia para o clipboard | Sem rastreabilidade | |

**User's choice:** Marca copied_for_flow_at + avança para video_ready

### Comportamento quando <5 disponíveis?

| Option | Description | Selected |
|--------|-------------|----------|
| Copia o que tem, sem aviso | Texto dinâmico no botão ('Copiar 3' quando <5) | ✓ |
| Copia o que tem + toast informando | Toast informativo | |
| Botão desabilitado quando não tem 5 | Só habilita quando há 5+ generated no dia | |

**User's choice:** Copia o que tem, texto dinâmico, sem aviso

---

## Paginação da Queue

### Estratégia de paginação

| Option | Description | Selected |
|--------|-------------|----------|
| Scroll infinito (carregar mais) | Primeiros 50, botão 'Carregar mais' para buscar a próxima página | ✓ |
| Paginação clássica | Setas / número de páginas, N itens por página | |
| Manter getFullList por enquanto | Focar só em otimismo + sem refetch total | |

**User's choice:** Scroll infinito

### Filtros ficam client-side ou server-side?

| Option | Description | Selected |
|--------|-------------|----------|
| Server-side — filtro no request PB | Novo getList com filter ao selecionar data/página | ✓ |
| Client-side sobre dados carregados | Filtra no browser sobre os dados paginados | |

**User's choice:** Server-side

### Atualização otimista — como sincronizar?

| Option | Description | Selected |
|--------|-------------|----------|
| Patch local do array + sync por realtime | WebSocket confirma e atualiza item individualmente | ✓ |
| Patch local + refetch só do item modificado | getOne após update | |
| Manter refetch total no sucesso | Rollback em erro, refetch total em sucesso | |

**User's choice:** Patch local do array + sync por realtime

---

## Dashboard ampliado

### "Próximos 5 a copiar" — leitura ou ação?

| Option | Description | Selected |
|--------|-------------|----------|
| Só leitura — lista os 5 próximos | Lista com título resumido + horário + página | |
| Com botão de copiar no Dashboard | Mesma lógica do 'Copiar N' da Queue | |
| Link direto para Queue filtrada | Count + link para /queue?date=hoje | ✓ |

**User's choice:** Link direto para Queue filtrada

### Badge pool de falas

| Option | Description | Selected |
|--------|-------------|----------|
| Número absoluto + cor de alerta | Verde >200, amarelo 50-200, vermelho <50 | ✓ |
| Percentual do total | 78% do pool disponível | |
| Só número, sem alerta | Badge simples | |

**User's choice:** Número absoluto + cor de alerta (verde >200, amarelo 50–200, vermelho <50)

### Bloco competitor_refs

| Option | Description | Selected |
|--------|-------------|----------|
| Só count total | '373 refs de concorrentes' | |
| Count + última atualização | '373 refs — atualizado há 3 dias' | ✓ |
| Não incluir no Dashboard v3 | Defere para quando REF-01 (Phase 22) estiver feito | |

**User's choice:** Count + última atualização

### Dashboard realtime?

| Option | Description | Selected |
|--------|-------------|----------|
| Snapshot estático + botão de refresh | Carrega na entrada, refresh manual | ✓ |
| Realtime — mesmo hook da Queue | useRealtimeCollection | |
| Poll leve a cada 60s | Refetch automático por minuto | |

**User's choice:** Snapshot estático + botão de refresh

---

## Claude's Discretion

- **Realtime indicator (PROD-06):** Não foi selecionado para discussão. Claude decide: ⚡/🔴 no header da Queue, detectar via PB realtime state, polling de fallback em `/api/health` a cada ~15s.
- **Calendar → Queue navigation (PROD-08):** URL params `/queue?date=YYYY-MM-DD`.
- **Calendar realtime:** `useRealtimeCollection` consistente com Queue.
- **Calendar meta (pages ativas):** filtrar por `active = true` em `pages`.
- **PROD-05 confirmação:** Modal estilizado simples (sem `window.confirm`).
- **PROD-03 cópia segura:** `await navigator.clipboard.writeText()` em try/catch, texto pré-computado.

## Deferred Ideas

- Semana iniciando na segunda no Calendar → Phase 24 (FIX-10)
- Realtime no Dashboard → reavaliável em v4
- Copiar todos os dias de uma vez → nova feature v4
