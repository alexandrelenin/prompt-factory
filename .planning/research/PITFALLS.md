# Pitfalls Research — v3.0 (Fluxo de produção solo + variação de geração)

**Domain:** React+Vite + PocketBase + Express/OpenAI — adição de features a sistema em produção
**Researched:** 2026-06-11
**Confidence:** HIGH (fontes verificadas abaixo)

---

## Critical Pitfalls

### Pitfall 1: Clipboard API fora de user gesture

**What goes wrong:**
`navigator.clipboard.writeText()` retorna uma Promise rejeitada silenciosamente (ou com `DOMException: NotAllowedError`) quando chamado fora de um handler de evento de clique direto. É o erro mais comum ao implementar "copiar 5 prompts" — o dev testa no DevTools (contexto já privilegiado) e funciona; em produção, qualquer indireção (setTimeout, Promise chain, callback assíncrono encadeado) quebra.

**Why it happens:**
A especificação W3C exige que a chamada aconteça durante a "user activation" — o token de ativação de usuário dura no máximo uma microtask após o evento. Qualquer `await` antes da chamada ao clipboard consome esse token no Chrome/Chromium. No Safari (iOS incluso) o requisito é ainda mais estrito: o `await` antes do clipboard write invalida a ativação mesmo que seja um `await` de uma Promise já resolvida.

**How to avoid:**
- Construir o texto completo dos 5 prompts de forma **síncrona** ou pré-computada antes do clique, armazenado em estado React, para que o click handler chame `navigator.clipboard.writeText(textoPreComputado)` sem nenhum `await` antecedente.
- Alternativa robusta para Safari: usar `ClipboardItem` com `new Blob([texto], {type: 'text/plain'})` dentro de `navigator.clipboard.write([item])` — Safari suporta melhor essa forma que o `writeText` direto em alguns contextos.
- Fallback para contextos não-seguros (improvável aqui, mas defensivo): `document.execCommand('copy')` em um textarea temporário criado no click handler. Funciona em todos os browsers mas é deprecated.
- Sempre envolver em `try/catch` e exibir feedback de erro ao usuário — a API rejeita silenciosamente sem UI própria.

**Warning signs:**
- Funciona no DevTools, falha na página normal.
- Funciona no Chrome, falha no Safari iOS.
- Funciona na primeira vez, falha após navegação ou re-render.

**Phase to address:** Fase de implementação do botão "Copiar 5 prompts" (Production Queue).

---

### Pitfall 2: Clipboard API não funciona em contexto não-seguro

**What goes wrong:**
`navigator.clipboard` é `undefined` em HTTP puro (não-localhost). Se por qualquer motivo o app servir em HTTP (redirect incorreto, Coolify mal configurado, teste local sem `localhost`), o código quebra com `Cannot read properties of undefined`.

**Why it happens:**
A Async Clipboard API é restrita a Secure Contexts (HTTPS ou `localhost`). O app em produção usa HTTPS, mas testes locais contra o build de produção ou acessos via IP direto podem falhar.

**How to avoid:**
```js
const copyToClipboard = async (text) => {
  if (!navigator.clipboard) {
    // fallback execCommand
    const el = document.createElement('textarea');
    el.value = text;
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
    return;
  }
  await navigator.clipboard.writeText(text);
};
```

**Warning signs:** `TypeError: Cannot read properties of undefined (reading 'writeText')` no console.

**Phase to address:** Mesma fase do botão de cópia — incluir o guard no mesmo commit.

---

### Pitfall 3: Race condition no tracking de uso de falas

**What goes wrong:**
O usuário clica "Gerar" duas vezes em sequência rápida (ou dois tabs abertos). Ambas as requisições leem o mesmo conjunto de falas "não usadas", selecionam as mesmas N falas, e as marcam como usadas. Resultado: as mesmas falas aparecem em dois lotes de prompts. Ou pior: a marcação acontece, mas o usuário cancela/descarta o prompt gerado — a fala está consumida sem ter sido usada.

**Why it happens:**
Read-then-write sem lock ou transaction. O PocketBase não tem transações expostas ao SDK JS; a API rules checam estado no momento da request mas não travam linhas entre o read e o write.

**How to avoid:**
- Usar um campo booleano `in_use` (ou timestamp `reserved_at`) na coleção de falas como "soft lock" — marcar como `in_use=true` imediatamente ao selecionar, antes da geração. Se a geração falhar/cancelar, limpar `in_use` no `finally` do try/catch.
- Implementar TTL no soft lock: job periódico (ou check no momento de listagem) que limpa `in_use=true` com `reserved_at` mais velho que X minutos. Evita falas travadas para sempre por sessão abandonada.
- Para o caso de cancelamento explícito: o componente React deve chamar a limpeza do lock no `return` do `useEffect` ou no handler de cancelamento — mesmo padrão do `unsubscribe` do PocketBase.
- Duplo clique: desabilitar o botão Gerar enquanto a geração está em andamento (estado `isGenerating`).

**Warning signs:**
- Falas repetidas em lotes consecutivos.
- Pool aparenta esgotar mais rápido que o esperado.
- Falas com `in_use=true` acumulando sem serem liberadas.

**Phase to address:** Fase de controle de uso de falas.

---

### Pitfall 4: Fala marcada como usada mas prompt descartado

**What goes wrong:**
Fluxo: (1) sistema seleciona fala, (2) marca como `used=true` no PocketBase, (3) envia para OpenAI, (4) OpenAI retorna erro ou usuário fecha o tab. A fala foi consumida mas o prompt nunca foi salvo. O pool vai definhando sem que os prompts correspondentes existam.

**Why it happens:**
A marcação de "usada" acontece antes de confirmar que o prompt foi gerado e salvo com sucesso. É a ordem intuitiva (marcar antes para evitar race) mas cria inconsistência.

**How to avoid:**
Estratégia em duas etapas:
1. Marcar como `reserved` (campo separado de `used`) ao selecionar.
2. Marcar como `used` somente após o prompt ser salvo com sucesso no PocketBase.
3. Se a geração falhar, limpar `reserved` — a fala volta ao pool disponível.

Alternativamente (mais simples para ~2000 falas): aceitar o leakage de algumas falas em caso de falha de rede — o impacto é baixo e re-importar falas do pool IA é barato. Nesse caso, documentar a decisão para não surpreender na auditoria.

**Warning signs:**
- `generated_prompts` count menor que `speeches` com `used=true`.
- Usuário reporta que o pool esgotou mas há poucos prompts gerados.

**Phase to address:** Fase de controle de uso de falas — decidir estratégia na spec da fase.

---

### Pitfall 5: UX de depleção do pool sem confirmação adequada

**What goes wrong:**
O sistema detecta "pool insuficiente" mas bloqueia a geração sem explicar quantas falas restam, o que vai acontecer se confirmar, ou como repor. O usuário fica preso.

**Why it happens:**
A lógica de depleção é implementada como um guard simples (throw se count < N) sem UX de escape.

**How to avoid:**
- Modal de confirmação com: (a) quantas falas restam, (b) quantas serão usadas na operação, (c) opção de "gerar mesmo assim" se restam pelo menos 1, (d) botão direto para "Importar mais falas" se há rota para isso.
- Distinguir "pool baixo" (aviso não-bloqueante) de "pool vazio" (bloqueio com CTA).
- Não bloquear a geração de N prompts quando o pool tem M < N falas — gerar com as disponíveis e avisar no resultado.

**Warning signs:**
- Tela trava sem mensagem clara.
- Usuário não sabe como continuar.

**Phase to address:** Mesma fase do controle de falas — UX faz parte do requisito.

---

### Pitfall 6: PocketBase schema change em produção sem migration explícita

**What goes wrong:**
Dev edita a coleção direto na Admin UI em produção (add campo, mudar tipo). O campo novo aparece como `null` em todos os registros existentes. Se o frontend assume que o campo existe e tem valor, quebra com erro de runtime. Se o campo tinha um default implícito no código mas não no schema, o default não é aplicado retroativamente nos registros existentes.

**Why it happens:**
PocketBase aplica schema changes imediatamente sem backfill automático dos registros existentes. Add field = todos os existentes ficam com `null` para o novo campo.

**How to avoid:**
- Sempre definir um valor default no schema do campo ao criar (Admin UI → Field → Default value).
- Para campos adicionados sem default, rodar uma migration JS (`pb_migrations/`) que faz `UPDATE collection SET campo = valorDefault WHERE campo IS NULL` — o mesmo padrão já usado no projeto (migration 1700000010 fez isso para `formality`).
- Nunca fazer schema change diretamente em produção sem um plano de backfill escrito — testar localmente primeiro.
- Campos booleanos REQUEREM default explícito (`false`) — PocketBase não trata `null` como `false` em todos os contextos de API rules. Isso já causou bug no Phase 5 (PB 404-on-update-rule + Bool-required gotcha documentado na MEMORY).

**Warning signs:**
- Frontend quebrando com `Cannot read properties of null` após deploy.
- API rules parando de funcionar para registros antigos.
- `getFullList` retornando objetos com campos inesperadamente `null`.

**Phase to address:** Qualquer fase que adicione campos a `speeches` ou outras coleções existentes.

---

### Pitfall 7: Veo3 — adição de personagens secundários degrada identidade do personagem principal

**What goes wrong:**
Ao adicionar "filha falando", "mãe dando conselho", "cachorro" ou veículos ao prompt, o modelo sofre "feature entanglement" — preserva atributos superficiais (roupa, cenário) mas perde consistência facial/identidade do personagem principal (o arquétipo fixo). Em multi-personagem, o modelo confunde identidades entre shots.

**Why it happens:**
O sinal de identidade do personagem principal é "fraco" comparado ao pull semântico da nova cena descrita. O modelo faz média entre os dois sinais em vez de ancorá-los separadamente. Quanto mais personagens e detalhes, mais longo fica o prompt — e há um limite de tamanho onde o modelo simplesmente trunca a parte menos relevante, que geralmente é a identidade do personagem principal.

**How to avoid:**
- Tratar personagens situacionais como **coadjuvantes descritivos**, não como personagens com identidade — "uma mulher mais velha ao fundo", não "Dona Maria, 60 anos, cabelo grisalho". Evitar dar nome a personagens secundários.
- Manter a descrição de identidade do personagem principal **sempre no início do prompt**, antes de qualquer descrição de cena ou personagem secundário. A posição importa.
- Usar a mesma frase exata de identidade do personagem principal em todos os prompts — não variar adjetivos ou ordem de atributos.
- Para veículos e objetos em movimento (carro, avião, helicóptero): descrever como elementos de cena, não como "personagens" — "ela acena enquanto o avião decola ao fundo", não "o avião e ela interagem".
- Prompt length limit: manter personagens secundários em ≤ 1 frase curta. Se o coadjuvante precisa de mais de uma frase para ficar claro, o risco de identity drift sobe muito.

**Warning signs:**
- Output com rosto do personagem principal diferente entre prompts gerados em sequência com os mesmos dados.
- Personagem principal com roupa da cena mas feições de uma "pessoa genérica".
- Prompt gerado com mais de ~400 tokens — risco alto de truncação da identidade.

**Phase to address:** Fase de implementação das cenas com personagens situacionais e movimento.

---

### Pitfall 8: Express lendo PocketBase — token de admin expira, sem auto-refresh

**What goes wrong:**
O `api/server.js` (Express) autentica no PocketBase para leitura de `competitor_refs` (feature B-02 live refs). O token de admin tem duração configurável (padrão ~12h). O servidor Express fica up por dias — depois de 12h o token expira, todas as calls ao PB retornam 401, e a geração de prompts passa a falhar silenciosamente ou lançar erro 500.

**Why it happens:**
O padrão típico é fazer `pb.admins.authWithPassword(email, pass)` uma vez no startup do servidor e usar o token daí em diante. Não há auto-refresh configurado.

**How to avoid:**
- Configurar `autoRefreshThreshold` no cliente PB do Express: `pb.autoCancellation(false)` e monitorar `pb.authStore.isValid` antes de cada call.
- Usar o método `pb.collection('_superusers').authRefresh()` (v0.38+, que renomeou `admins`) — chamar periodicamente (timer a cada 30min) ou on-demand quando detectar 401.
- Alternativa mais robusta: wrap de todas as calls PB com retry-on-401 que re-autentica e repete uma vez antes de propagar o erro.
- Reutilizar a instância global do cliente PB (não criar `new PocketBase()` a cada request no Express) — o `authStore` precisa ser compartilhado para que o refresh funcione.

**Warning signs:**
- Logs do Express com `401 Unauthorized` em calls ao PB depois de horas/dias de uptime.
- Geração de prompts parando de incluir `competitor_refs` após ~12h sem reiniciar o servidor.
- `pb.authStore.isValid` retornando `false`.

**Phase to address:** Fase B-02 (live refs de competitor na geração).

---

### Pitfall 9: rsync de SQLite em uso produz backup corrompido

**What goes wrong:**
`rsync druska:/app/pb_data/data.db artur:/backups/` copiado enquanto o PocketBase está escrevendo — o rsync copia os bytes do arquivo em estados inconsistentes (write parcial, WAL journal separado, checkpoint em andamento). O backup resultante parece válido (`rsync` termina com exit 0) mas está corrompido e falha no restore.

**Why it happens:**
O SQLite usa um arquivo de journal (WAL por default em PocketBase) separado do arquivo principal. O rsync copia os dois arquivos em momentos diferentes — se há uma write entre as duas cópias, os dois arquivos ficam em estados incompatíveis. A corrupção não é detectável pelo rsync, que apenas copia bytes.

**How to avoid:**
Opção A (recomendada para este projeto): usar o endpoint nativo de backup do PocketBase ANTES do rsync:
```bash
# 1. Dispara backup consistente via API (usa SQLite online backup API)
curl -X POST "https://pb.institutosintonia.com.br/api/collections/_superusers/auth-with-password" \
  -H "Content-Type: application/json" -d '{"identity":"...","password":"..."}' | jq -r '.token'
# 2. POST /api/backups com token → gera .zip no /app/pb_data/backups/
# 3. rsync apenas o .zip gerado (arquivo fechado, consistente)
```

Opção B: `sqlite3 /app/pb_data/data.db ".backup /tmp/snapshot.db"` e rsync o snapshot. O comando `.backup` usa a SQLite online backup API — é seguro com writes concorrentes.

Opção C (apenas se WAL mode confirmado): `sqlite3-rsync` — ferramenta oficial do SQLite para cópia ao vivo. Mas exige instalação no servidor e WAL mode confirmado (PocketBase usa WAL por default desde v0.16).

**NUNCA fazer:** `rsync data.db` diretamente enquanto o PocketBase está running. O resultado parece funcionar na maioria das vezes mas falha silenciosamente sob write load — exatamente quando um backup é mais necessário.

**Warning signs:**
- `sqlite3 backup.db "PRAGMA integrity_check"` retornando erros.
- Restore de backup falhando com "database disk image is malformed".
- rsync copiando `data.db` e `data.db-wal` em runs separadas (ambos aparecem no log mas com timestamps diferentes).

**Phase to address:** Fase B-04 (backup off-host rsync druska → artur).

---

### Pitfall 10: SSE buffering atrás do Cloudflare Tunnel

**What goes wrong:**
Os eventos SSE (Server-Sent Events) para realtime da Production Queue chegam ao browser em batch, todos de uma vez ao fechar a conexão, em vez de stremar em tempo real. O efeito visual é: nada acontece por segundos, depois tudo aparece de uma vez. Ou pior: o Cloudflare buffer acumula ~100KB e só então flushes.

**Why it happens:**
O Cloudflare (proxy ou Tunnel) aplica response buffering por padrão em respostas HTTP. Embora o `Content-Type: text/event-stream` seja respeitado na maioria dos proxies, o Cloudflare Tunnel (`cloudflared`) tem buffering próprio que não respeita o `Cache-Control: no-cache` sozinho. Reportado em múltiplos issues no GitHub do `cloudflared` (issues #199, #1449).

**How to avoid:**
A solução mais confiável e documentada: adicionar o header `X-Accel-Buffering: no` na resposta do servidor (Express ou PocketBase). Este pseudo-header é interpretado pelo Nginx, pelo Cloudflare e pela maioria dos proxies reversos como instrução para desabilitar o buffering.

No contexto deste projeto (B-05 — realtime visual):
- Para o endpoint SSE do Express: `res.setHeader('X-Accel-Buffering', 'no')`.
- Para o WebSocket do PocketBase (realtime SDK): WebSocket não sofre do problema de buffering HTTP — o PB usa WS nativo. O problema é mais provável em endpoints SSE customizados do Express do que no realtime do PB.
- Alternativa de infra: Cloudflare → "Disable Response Buffering" via Page Rule ou Transform Rule no host `pb.institutosintonia.com.br`. A decisão Key Decisions do projeto já documenta: `pb.` fica em grey-cloud (DNS only, sem proxy Cloudflare) — isso elimina o problema para o PocketBase. Para o app (`prompt-factory.`), se usar SSE customizado, o header é necessário.

**Warning signs:**
- SSE events chegando em rajadas, não em tempo real.
- `EventSource` no browser recebendo `message` events com delay.
- `data.db-wal` crescendo sem checkpoint (indício de backpressure na conexão PB).

**Phase to address:** Fase B-05 (Cloudflare: compression rule no host `pb.` / HTTP/3 off).

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Marcar fala como `used` antes de confirmar save do prompt | Evita race condition simples | Leakage do pool — falas consumidas sem prompt correspondente | Aceitável para v3 se o pool for reabastecível via IA; documentar a decisão |
| Token PB hardcoded no `.env` do Express sem auto-refresh | Simples de implementar | Servidor começa a falhar após ~12h de uptime sem reinício | NUNCA em produção contínua — implementar refresh desde o início |
| `rsync data.db` direto sem backup consistente | Script de 1 linha | Backup corrompido que parece válido | NUNCA — custo de implementar o backup correto é baixo |
| Construir texto dos 5 prompts dentro do click handler de forma síncrona | Garante user gesture para clipboard | Código mais verboso se a lógica for complexa | Sempre preferível — é o padrão correto |
| Personagem secundário com descrição longa no prompt Veo3 | Cena mais rica e detalhada | Identity drift do personagem principal | NUNCA para arquétipos fixos — manter ≤1 frase para coadjuvantes |

---

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| Clipboard API | `await fetch(...)` antes de `writeText()` | Pré-computar texto, chamar `writeText` diretamente no click handler sem `await` antecedente |
| PocketBase JS SDK no Express | `new PocketBase()` a cada request | Instância global única em módulo separado (`src/lib/pb.js`); authStore compartilhado |
| PocketBase auth no Express | Autenticar uma vez no startup sem refresh | Implementar `autoRefreshThreshold` ou timer de refresh + retry-on-401 |
| SQLite backup via rsync | `rsync data.db` direto com PB running | `POST /api/backups` (PB API) para gerar zip consistente, depois rsync o zip |
| Cloudflare Tunnel + SSE | Assumir que `text/event-stream` resolve o buffering | Adicionar header `X-Accel-Buffering: no` na resposta |
| PB schema change em prod | Editar campo na Admin UI sem backfill | Migration JS com UPDATE para backfill dos registros existentes; testar local primeiro |
| PB campo booleano novo | Adicionar sem default — existentes ficam `null` | Default `false` no schema + migration de backfill se já houver registros |
| Veo3 prompt com coadjuvantes | Dar nomes e descrições longas a personagens secundários | Descrever como elementos de cena, ≤1 frase, sem nome próprio |

---

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| `getFullList` na coleção `speeches` (~2000 itens) | Lentidão visível no load da página de falas | Filtrar por `used=false` + `limit` paginado no backend | Já problemático com 2000 itens em conexões lentas |
| Subscriptions PB sem cleanup em `useEffect` | Memory leak, handlers duplicados em hot reload, múltiplos updates para 1 evento | `return () => pb.collection(x).unsubscribe(topic)` — o cleanup é obrigatório | Perceptível após 5+ navegações entre páginas |
| Múltiplas instâncias de `PocketBase` no frontend | `onChange` não dispara cross-instância, auth diverge | Instância singleton em `src/lib/pb.js` | Desde o primeiro componente que cria instância própria |
| Gerar 5 prompts + marcar 5 falas em sequência (5 writes individuais) | 5 round-trips ao PB para uma operação percebida como atômica | Batch as marcações ou usar um único campo `used_batch_id` | Perceptível com latência > 100ms para PB |

---

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| Credenciais do service account Express no código-fonte | Exposição de admin credentials no git | Usar variáveis de ambiente (`POCKETBASE_ADMIN_EMAIL`, `POCKETBASE_ADMIN_PASSWORD`); `.env` no `.gitignore` |
| Usar conta `_superusers` para o service account do Express | Bypass total de API rules — se o token vazar, acesso irrestrito | Criar um `users` record com `role=admin` para o Express; reservar superuser para emergências |
| Filtro de `owner` feito no cliente JS em vez de API rule | Bypassável — qualquer user vê dados de outros | API rules no PocketBase filtram server-side; o frontend não deve ser o guard |

---

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Botão "Copiar" sem feedback visual de sucesso | Usuário não sabe se copiou — clica múltiplas vezes | Mudar texto/ícone para "Copiado!" por 2s após sucesso; reverter para estado normal |
| Modal de "pool insuficiente" bloqueante sem CTA de escape | Usuário trava — não sabe como continuar | Modal com contagem ("restam X falas"), opção "gerar com as disponíveis", botão "importar mais" |
| Gerar prompt sem indicar qual fala foi selecionada | Usuário não consegue auditar/reverter se errou | Mostrar preview da fala antes da confirmação, ou exibir a fala usada no card do prompt gerado |
| Erro de clipboard sem mensagem | Usuário pensa que copiou mas não copiou | Try/catch com toast de erro: "Não foi possível copiar — selecione o texto manualmente" |

---

## "Looks Done But Isn't" Checklist

- [ ] **Botão copiar 5 prompts:** Funciona no Chrome mas não foi testado no Safari iOS — verificar em dispositivo real ou BrowserStack.
- [ ] **Tracking de falas:** Campo `used=true` sendo setado, mas não há verificação de que o prompt correspondente foi salvo com sucesso antes da marcação.
- [ ] **Schema PB novo campo:** Registros existentes têm o campo com valor `null` — verificar se o frontend lida com `null` sem quebrar.
- [ ] **Backup rsync:** Script termina com exit 0 mas o arquivo copiado não foi verificado com `PRAGMA integrity_check` após a cópia.
- [ ] **Token PB no Express:** Servidor subiu, autenticou, funcionou. Mas ainda não foi testado após 12+ horas de uptime sem reinício.
- [ ] **SSE/realtime:** Funciona em localhost sem Cloudflare, mas não foi testado atrás do Tunnel com conexão real.
- [ ] **Prompts com coadjuvantes:** Output gerado parece correto no primeiro vídeo, mas consistência do personagem principal não foi verificada em sequência de 5+ vídeos consecutivos com o mesmo arquétipo.

---

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Backup SQLite corrompido descoberto após incidente | HIGH | Usar backup on-host mais recente (Phase 7 — `POST /api/backups`); aceitar perda de dados desde o último backup saudável; checar `pb_data/backups/` no container |
| Pool de falas esgotado por leakage | MEDIUM | Reset manual: `UPDATE speeches SET used=false, reserved=false WHERE id IN (SELECT s.id FROM speeches s LEFT JOIN generated_prompts gp ON gp.speech_id = s.id WHERE gp.id IS NULL)` via Admin UI do PB |
| Token PB expirado em prod (Express) | LOW | Reiniciar o container Express (recria o authStore); implementar auto-refresh para evitar recorrência |
| Schema change sem backfill quebrou frontend | MEDIUM | Migration de backfill via Admin UI → JS Migrations → rodar `pocketbase migrate up`; sem deploy de app necessário |
| Identity drift no Veo3 após mudança de prompt template | LOW | Reverter o template de prompt para a versão anterior; identificar qual elemento causou o drift antes de re-introduzir |

---

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| Clipboard fora de user gesture | Fase "Copiar 5 prompts" | Teste manual no Safari iOS; smoke test com `navigator.clipboard` undefined simulado |
| Race condition em falas | Fase "Controle de uso de falas" | Abrir 2 tabs, clicar Gerar simultaneamente — verificar que falas diferentes são selecionadas |
| Fala marcada sem prompt salvo | Fase "Controle de uso de falas" | Interromper a geração na metade; verificar que `used=true` só existe para falas com prompt correspondente salvo |
| Schema PB sem backfill | Toda fase que altere schema | Após migration, `getFullList` na coleção e verificar que nenhum campo crítico é `null` |
| Veo3 identity drift com coadjuvantes | Fase "Cenas com personagens situacionais" | Gerar 10 prompts consecutivos com coadjuvante + mesmo arquétipo; revisar output visual |
| Token PB expirado no Express | Fase B-02 (live refs) | Testar com token de 1min de duração; verificar auto-refresh |
| rsync de SQLite em uso | Fase B-04 (backup off-host) | Restaurar backup em ambiente isolado e checar `PRAGMA integrity_check` |
| SSE buffering no Cloudflare | Fase B-05 (realtime visual) | Testar com Network Throttling; verificar que eventos chegam individualmente, não em batch |

---

## Sources

- [W3C Clipboard API — interoperability issue #182 (user gesture)](https://github.com/w3c/clipboard-apis/issues/182) — HIGH confidence
- [Apple Developer Forums — writeText fails in Safari](https://developer.apple.com/forums/thread/772275) — HIGH confidence
- [WebKit Blog — Async Clipboard API](https://webkit.org/blog/10855/async-clipboard-api/) — HIGH confidence
- [web.dev — Unblocking clipboard access](https://web.dev/articles/async-clipboard) — HIGH confidence
- [PocketBase Docs — Go Migrations](https://pocketbase.io/docs/go-migrations/) — HIGH confidence
- [PocketBase Discussion #3965 — Adding/Removing fields in migrations](https://github.com/pocketbase/pocketbase/discussions/3965) — MEDIUM confidence
- [PocketBase Discussion #1778 — Admin token expiration](https://github.com/pocketbase/pocketbase/discussions/1778) — MEDIUM confidence
- [PocketBase Discussion #4318 — Admin authentication](https://github.com/pocketbase/pocketbase/discussions/4318) — MEDIUM confidence
- [SQLite — How to Corrupt an SQLite Database File](https://sqlite.org/howtocorrupt.html) — HIGH confidence
- [SQLite — Remote-Copy Tool (sqlite3-rsync)](https://sqlite.org/rsync.html) — HIGH confidence
- [GitHub ethoscope issue #80 — rsync db corruption](https://github.com/gilestrolab/ethoscope/issues/80) — MEDIUM confidence
- [Cloudflare Community — SSE buffering](https://community.cloudflare.com/t/server-sent-events-buffering/179526) — MEDIUM confidence
- [cloudflared issue #199 — SSE buffered](https://github.com/cloudflare/cloudflared/issues/199) — HIGH confidence
- [cloudflared issue #1449 — SSE over GET not streamed](https://github.com/cloudflare/cloudflared/issues/1449) — HIGH confidence
- [Medium — Veo3 Character consistency, forensic approach](https://medium.com/google-cloud/veo-3-character-consistency-a-multi-modal-forensically-inspired-approach-972e4c1ceae5) — MEDIUM confidence
- [PocketBase Discussion #1720 — Cancel subscription in React useEffect](https://github.com/pocketbase/pocketbase/discussions/1720) — HIGH confidence
- Memória do projeto: PB 404-on-update-rule + Bool-required gotcha (Phase 5), migration 1700000010 backfill (quick 260605-iuu), grey-cloud decision (Key Decisions) — HIGH confidence (verified in prod)

---
*Pitfalls research for: React+Vite + PocketBase + Express — v3.0 features*
*Researched: 2026-06-11*
