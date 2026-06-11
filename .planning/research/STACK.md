# Stack Research — v3.0 Novas Features

**Domain:** Adições incrementais a React+Vite+PocketBase 0.38+Express existente
**Researched:** 2026-06-11
**Confidence:** HIGH (para as tecnologias validadas abaixo)

---

## Resumo executivo

Stack existente permanece intacta. As 7 features da v3 precisam de zero dependências npm novas. Cada feature usa APIs nativas do browser, campos no PocketBase existente ou ferramentas de sistema operacional padrão (rsync + systemd). A única decisão de infra nova é a configuração do Cloudflare para SSE.

---

## Recommended Stack

### Core Technologies (sem alteração)

| Technology | Version | Purpose | Status |
|------------|---------|---------|--------|
| React + Vite | existente | Frontend | Sem mudança |
| PocketBase JS SDK | 0.27.0 | Cliente PB | Sem mudança |
| PocketBase server | 0.38.2 | Backend | Sem mudança |
| Express + OpenAI | existente | API de geração | Sem mudança |

### Adições por Feature

#### Feature 1 — Copiar prompts para clipboard (formato Flow agent)

**API:** `navigator.clipboard.writeText(text)` — nativa do browser, sem dependência npm.

Requisitos e limites:
- Exige **secure context** (HTTPS). O app já roda em `prompt-factory.institutosintonia.com.br` com TLS via Coolify/Traefik — condição satisfeita.
- Não existe limite de tamanho documentado na spec W3C. Na prática, os 5 prompts têm ~2–5 KB de texto, muito abaixo de qualquer limite implícito de SO.
- Disponível em todos os browsers modernos desde março 2020 ("Baseline Widely available" no MDN).
- Só funciona em documento ativo e focado. Deve ser disparado **diretamente de um event handler de clique** — não em `useEffect` ou `setTimeout`.

Fallback (para o improvável caso de `navigator.clipboard` ser `undefined`):
```javascript
async function copyToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
  } else {
    // fallback legado — document.execCommand está depreciado mas ainda funciona
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'absolute';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
  }
}
```

`document.execCommand('copy')` está marcado como depreciado mas ainda funciona em todos os browsers. Só é necessário para HTTP puro — nunca acontecerá em prod.

**Dependência nova:** nenhuma.

---

#### Feature 2 — Controle de uso de falas (anti-repetição, ~2000 registros)

**Estratégia recomendada: campos diretos na collection `speeches` existente.**

Adicionar dois campos ao schema do PocketBase:
| Campo | Tipo PB | Default | Finalidade |
|-------|---------|---------|-----------|
| `last_used_at` | DateTime | null | Ordena por "menos usado recentemente" |
| `usage_count` | Number | 0 | Desempate; tracking de desgaste |

Por que campos diretos, não junction collection:
- Um junction collection `speech_usage` valeria se precisasse de histórico granular (quem usou, quando exatamente, para qual prompt). A feature exige apenas "fala já foi usada?" e "qual foi usada há mais tempo?" — `last_used_at` nullable responde ambas.
- 2000 registros com dois campos extras é trivial para SQLite.
- Update atômico: `pb.collection('speeches').update(id, { last_used_at: new Date().toISOString(), 'usage_count+': 1 })`. O PocketBase aceita `fieldName+` para incremento atômico sem race condition.
- Aviso de "pool insuficiente" é uma contagem client-side: `speeches com last_used_at == null` (nunca usadas) — sem query complexa.

Lógica de prioridade na geração:
1. Falas com `last_used_at == null` (nunca usadas) — prioridade máxima
2. Entre as usadas, ordenar por `last_used_at ASC` (mais antiga primeiro)
3. Falas geradas por IA recentemente: filtrar por `created >= [data do lote IA]` ou adicionar flag booleano `is_ai_generated` já existente no schema atual

**Dependência nova:** nenhuma (mudança de schema PocketBase + lógica JS no frontend existente).

---

#### Feature 3 — Cenas com personagens situacionais e movimento

**Puramente geração de texto via prompt engineering no Express existente.** Não requer schema novo no PocketBase — os cenários situacionais (filha falando, veículos, cenas de movimento) são **variações de prompt**, não entidades persistentes.

Recomendação de implementação:
- Adicionar uma categoria de cena `situational` no campo `type` da collection `scenarios` (ou um campo booleano `is_situational`).
- Os textos dos cenários situacionais são seedados como registros normais de `scenarios`, filtrados por tipo na geração.
- Sem schema novo, sem dependência nova.

**Dependência nova:** nenhuma.

---

#### Feature 4 — Falas com CTA interativo

Mesma abordagem da Feature 3 — variação de conteúdo nos registros de `speeches`, não feature de infra. Adicionar campo `speech_type` (enum: `standard` | `cta_question` | `cta_comment`) ao schema se necessário para filtragem, ou usar o campo `tags` já existente.

**Dependência nova:** nenhuma.

---

#### Feature 5 — B-02 live refs (competitor_refs ao vivo na geração)

O `competitor_refs` já existe como collection no PocketBase (373 registros). A feature consiste em chamar `pb.collection('competitor_refs').getList()` no Express no momento da geração, em vez de usar o style-guide estático.

Nenhuma dependência nova. O PocketBase JS SDK já está instalado no Express (`api/server.js`) — verificar se está importado; se não, `import PocketBase from 'pocketbase'` + instância singleton no server. O SDK funciona em Node.js (não é browser-only).

**Dependência nova:** nenhuma (o SDK já existe no projeto ou adicionar a dependência existente ao Express).

---

#### Feature 6 — B-04 Backup off-host (druska → artur)

**Ferramentas: `rsync` + `systemd` timer — nativas no Linux, sem instalação.**

Padrão:
```
druska (VPS origem) → artur (VPS destino) via SSH com chave dedicada
```

Componentes necessários (no servidor druska):

1. **Chave SSH dedicada** (sem passphrase) para o usuário de backup em `artur`:
   ```bash
   ssh-keygen -t ed25519 -f ~/.ssh/backup_artur -N ""
   ssh-copy-id -i ~/.ssh/backup_artur.pub backup@artur
   ```

2. **Script de backup** `/usr/local/bin/backup-pb-to-artur.sh`:
   ```bash
   #!/bin/bash
   set -euo pipefail
   VOLUME=$(docker volume inspect pb-promptfactory-data --format '{{ .Mountpoint }}')
   rsync -az --delete \
     -e "ssh -i /root/.ssh/backup_artur -o StrictHostKeyChecking=no" \
     "$VOLUME/" \
     backup@artur:/backups/pb-promptfactory/
   ```
   Importante: rsync do **Mountpoint do named volume Docker**, não de um path fixo. O `docker volume inspect` resolve o path real.

3. **Systemd service** `/etc/systemd/system/backup-pb-artur.service`:
   ```ini
   [Unit]
   Description=Backup PocketBase pb_data to artur
   After=network.target docker.service

   [Service]
   Type=oneshot
   ExecStart=/usr/local/bin/backup-pb-to-artur.sh
   StandardOutput=journal
   StandardError=journal
   ```

4. **Systemd timer** `/etc/systemd/system/backup-pb-artur.timer`:
   ```ini
   [Unit]
   Description=Daily PocketBase off-host backup

   [Timer]
   OnCalendar=daily
   Persistent=true
   RandomizedDelaySec=1800

   [Install]
   WantedBy=timers.target
   ```

   `Persistent=true` garante que o backup rode ao próximo boot se o servidor estava down na hora agendada. `RandomizedDelaySec=1800` evita pico de carga se vários serviços disparam juntos.

Notas críticas:
- **Não** fazer rsync enquanto o PocketBase está escrevendo. A forma correta é usar o backup online do PB primeiro: `POST /api/backups` (cria snapshot consistente via SQLite online backup API), depois rsync o diretório de backups do PB — não o `data.db` diretamente.
- Alternativa mais simples: rsync do volume inteiro (o SQLite aceita reads durante writes; o risco é inconsistência marginal aceitável para este volume — decisão a tomar na fase de execução).
- Tamanho estimado do volume: < 50 MB — rsync incremental é instantâneo.

**Dependência nova:** nenhuma (rsync e systemd já disponíveis no Ubuntu/Debian do druska).

---

#### Feature 7 — B-05 SSE/realtime fix atrás de Cloudflare Tunnel

**Diagnóstico confirmado:** O PocketBase usa SSE para realtime. O Cloudflare (proxy ou tunnel) bufferiza `text/event-stream` até ~100 KB ou timeout, quebrando a entrega em tempo real.

**Solução recomendada (em ordem de prioridade):**

**Opção A — Compression Rule no Cloudflare (recomendado, free tier):**
No painel Cloudflare, para o hostname `pb.institutosintonia.com.br`:
1. Rules → Compression Rules → Create rule
2. Filter: `http.response.content_type.media_type eq "text/event-stream"`
3. Compression: **No compression** (desligar gzip/brotli para este content-type)

Isso impede o Cloudflare de tentar comprimir o stream, o que é a causa primária do buffering acumulado.

**Opção B — Header `X-Accel-Buffering: no` na resposta do PocketBase (complementar):**
O PocketBase não expõe configuração nativa para adicionar headers arbitrários por rota. Isso exigiria um JSVM hook ou proxy reverso intermediário — complexidade desnecessária se a Compression Rule resolver.

**Opção C — HTTP/3 (QUIC) desligado no Cloudflare:**
Dashboard → Speed → Optimization → Protocol → HTTP/3: Off. Esta opção é mencionada no bug report B-05 como mitigação, mas não há evidência forte de que HTTP/3 seja a causa raiz (o buffering ocorre também em HTTP/2). Tente **após** a Compression Rule se o problema persistir.

**Opção D — Cloudflare Tunnel `disable_chunked_encoding`:**
Se o app usa Cloudflare Tunnel (`cloudflared`), adicionar no YAML da ingress rule:
```yaml
ingress:
  - hostname: pb.institutosintonia.com.br
    service: http://localhost:8080
    originRequest:
      disableChunkedEncoding: true
```
Confirmado em discussões PocketBase como fix para `auth.refresh()` quebrado atrás de tunnel — pode ajudar SSE também.

**Opção E — Grey-cloud no DNS (fallback nuclear):**
Se nenhuma das opções acima resolver, remover o proxy Cloudflare do subdomínio `pb.` (DNS-only, cinza) — já estava nesse modo antes (Key Decision registrada no PROJECT.md). TLS fica por conta do Let's Encrypt via Coolify/Traefik. Perda: proteção DDoS de layer 7 no PB. Para operação interna com 2-5 usuários, aceitável.

**Dependência nova:** nenhuma (configuração de infra, não código).

---

## Supporting Libraries (sem adições)

Nenhuma biblioteca nova é necessária para a v3. Confirmar:

| Biblioteca | Status | Observação |
|-----------|--------|-----------|
| `pocketbase` (JS SDK) ^0.27.0 | Já instalada | Usar no Express também para feature 5 |
| React, React Router | Já instalados | Sem mudança |
| `openai` npm | Já instalado | Sem mudança |

---

## What NOT to Use

| Evitar | Por quê | Use em vez disso |
|--------|---------|-----------------|
| `clipboard-copy`, `copy-to-clipboard` ou qualquer lib de clipboard | `navigator.clipboard.writeText` é nativa, baseline amplamente disponível, zero deps. Libs de clipboard só adicionam peso e resolvem o fallback `execCommand` que o próprio código de 5 linhas resolve. | `navigator.clipboard.writeText` + fallback inline |
| `node-schedule`, `cron` npm para backup | O sistema operacional já tem `systemd timer` com Persistent=true, logging no journal, e restart automático. Ferramenta de nível errado para uma tarefa de infra de sistema. | `systemd timer` no druska |
| Junction collection `speech_usage` para tracking de falas | Overengineering: adiciona uma collection, queries de join, e complexidade de API rules para um caso de uso simples de "qual fala usar a seguir". | Campos `last_used_at` + `usage_count` na collection `speeches` |
| Novo serviço de backup dedicado (S3, Backblaze, etc.) | Escopo é off-host entre dois VPS que Alex já controla. Adicionar um serviço externo adiciona custo, credenciais a gerenciar, e superfície de falha sem ganho proporcional para < 50 MB de dados. | rsync SSH para artur |
| `EventSource` customizado ou lib de realtime alternativa | O PB SDK já encapsula reconnect, auth headers no SSE, e cleanup. Reescrever seria regressão. | PocketBase SDK `subscribe()` com cleanup canônico já em uso |

---

## Version Compatibility

| Componente | Versão | Compatibilidade | Observação |
|-----------|--------|----------------|-----------|
| `navigator.clipboard.writeText` | Web API nativa | Chrome 66+, Firefox 63+, Safari 13.1+ | Baseline desde 2020; produção coberta |
| `rsync` | 3.x (qualquer) | Ubuntu 20+/22+/24+ | Pré-instalado em todas as distros do druska |
| `systemd` timer | 245+ | Ubuntu 20+/22+/24+ | Disponível em todo sistema moderno |
| PocketBase `fieldName+` incremento atômico | PB 0.8+ | PB 0.38.2 (em uso) | Suportado — sem risco de incompatibilidade |
| Cloudflare Compression Rules | Plano Free | Free tier | Disponível sem custo extra |

---

## Alternatives Considered

| Recomendado | Alternativa | Quando usar a alternativa |
|-------------|-------------|--------------------------|
| Campos `last_used_at`/`usage_count` em `speeches` | Junction collection `speech_usage` | Se precisar de histórico granular por usuário (ex: "quais falas o funcionário X usou") — não é o caso na v3 |
| `navigator.clipboard.writeText` nativo | Lib `clipboard-copy` | Nunca neste projeto |
| rsync + systemd timer no druska | Cronjob | Se druska não tiver systemd (improvável) — cron funciona igual mas com logging pior |
| Compression Rule Cloudflare | Grey-cloud DNS-only no `pb.` | Se a Compression Rule não resolver após teste — já era o modo anterior e funciona |
| PocketBase `POST /api/backups` + rsync | rsync direto do `data.db` ao vivo | rsync direto é aceitável para recuperação de desastre (SQLite tolera reads concorrentes) mas não garante consistência de WAL; usar backup online é a forma correta |

---

## Sources

- MDN Web Docs — [Clipboard.writeText()](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText) — secure context requirement, browser compat; HIGH confidence
- MDN Web Docs — [Navigator.clipboard](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/clipboard) — API overview; HIGH confidence
- PocketBase Docs — [Working with Relations](https://pocketbase.io/docs/working-with-relations/) — junction vs field pattern; HIGH confidence
- PocketBase GitHub Discussion [#289](https://github.com/pocketbase/pocketbase/discussions/289) — junction table vs relation field tradeoffs; MEDIUM confidence
- Cloudflare Docs — [Compression Rules](https://developers.cloudflare.com/rules/compression-rules/) — criar regra por content-type; HIGH confidence
- Cloudflare Community — [SSE com Cloudflare Proxy](https://community.cloudflare.com/t/using-server-sent-events-sse-with-cloudflare-proxy/656279) — soluções confirmadas; MEDIUM confidence
- Cloudflare Community — [SSE endpoint breaks after recent update](https://community.cloudflare.com/t/sse-endpoint-breaks-after-recent-update-cloudflare-buffers-text-event-stream-desp/810790) — comportamento de buffering atual; MEDIUM confidence
- PocketBase GitHub Discussion [#6391](https://github.com/pocketbase/pocketbase/discussions/6391) — Cloudflare tunnel + PocketBase; MEDIUM confidence
- cloudflared GitHub Issue [#1449](https://github.com/cloudflare/cloudflared/issues/1449) — SSE via GET em Quick Tunnel bufferizado; HIGH confidence
- computingforgeeks.com — [Production rsync Backup with Systemd Timers](https://computingforgeeks.com/rsync-backup-systemd-timer/) — padrão systemd timer; MEDIUM confidence
- Medium [@imrockpan](https://medium.com/@imrockpan/remember-the-problems-encountered-when-deploying-sse-message-push-to-cloudflare-c3506c42e9e2) — X-Accel-Buffering + keepalive como solução prática SSE/Cloudflare; MEDIUM confidence

---

*Stack research for: prompt-factory-db v3.0 — novas features*
*Researched: 2026-06-11*
