# Phase 22: Infra + API Hardening (OPS-03/05/06, RT-02, REF-01) - Research

**Researched:** 2026-06-12
**Domain:** Infra de produção (systemd/cron no druska, Cloudflare Tunnel + SSE realtime), hardening de API Express (JWT middleware + OpenAI Structured Outputs)
**Confidence:** HIGH (a maior parte do trabalho é continuação de infra já existente no repo; a única incerteza dura é o host `artur`, resolvida abaixo)

## Summary

Esta fase não é greenfield: quase todos os requisitos retomam débito técnico já mapeado e parcialmente implementado no repo. OPS-03 é literalmente o item B-04 (RUNBOOK §"Deferred: Off-Host Transfer") — o script `deploy/backup/cron-backup.sh` já cria e verifica o backup zip via `POST /api/backups`; falta só o passo de rsync off-host. RT-02 é o B-05 — a Phase 6 já entregou o hook de realtime e o indicador ⚡/🔴; o que falta é o fix de infra no Cloudflare (o edge bufferiza/quebra o SSE no caminho browser↔edge). OPS-05 (Structured Outputs) já tem um padrão de referência funcionando no mesmo arquivo: `/api/generate-speeches` usa `response_format: { type: 'json_schema', strict: true }` — basta replicar esse padrão exato nos 3 endpoints que ainda usam regex (`captions`, `scenarios`, `outfits`). REF-01 reusa quase inteiro o `deploy/migration/distill-style-guide.js` (one-shot) como base de um script cron-friendly. OPS-06 é um spike de mover `.planning/` (2.3 MB) para o repo do app.

**Bloqueador de infra confirmado nesta pesquisa (OPS-03):** o host `artur` no `~/.ssh/config` aponta para `10.0.0.42` / Tailscale `100.110.10.109`, mas a partir do **druska** esse nó está **OFFLINE há ~60 dias** (`tailscale status` no druska: `artur 100.110.10.109 ... offline, last seen 60d ago`). Existe um segundo nó **`artur-1` (100.117.92.47)** que aparece ativo no Tailnet, mas a primeira conexão druska→artur-1 falha com `Host key verification failed` (host key ainda não aceita no druska). **Antes de planejar a systemd unit é obrigatório o Alex confirmar qual host `artur` é o destino real, e a SSH key druska→artur ainda NÃO existe (precisa ser criada e o known_hosts aceito).**

**Primary recommendation:** Estender o script de backup existente (não criar do zero) para baixar o zip via `GET /api/backups/{key}` e `rsync` para o artur correto, dirigido por systemd timer; resolver o Cloudflare seguindo a sequência D-05 parando no primeiro fix; copiar o padrão `json_schema strict` do `generate-speeches` para os 3 endpoints regex; usar o JWT do PocketBase já presente no `authStore` como Bearer validado por um middleware Express que chama `/api/collections/users/auth-refresh` no PB.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Backup off-host (OPS-03) | Host/OS (druska systemd + rsync) | API/Backend (PB `/api/backups`) | A criação do zip é responsabilidade do PB (online backup API); o transporte é OS-level. |
| Realtime fix (RT-02) | CDN/Edge (Cloudflare config) | Browser (SSE consumer já pronto) | O defeito é exclusivamente no caminho browser↔edge do Cloudflare Tunnel; código do app não muda. |
| API auth (OPS-05 Bearer) | API/Backend (Express middleware) | API/Backend (PB valida o token) | Express verifica o JWT que o frontend já tem; PB é a autoridade do token. |
| Structured Outputs (OPS-05) | API/Backend (server.js) | — | Trocar parsing por contrato de schema no handler — puramente server-side. |
| Cron style-guide (REF-01) | Host/OS (druska cron) | API/Backend (lê PB, chama OpenAI) | Job server-to-server; sem JWT de usuário (D-09). |
| Mover `.planning/` (OPS-06) | Repo/Tooling | — | Movimentação de arquivos + reconfig de tooling GSD; sem runtime. |

## User Constraints (from CONTEXT.md)

### Locked Decisions

**OPS-03 — Backup off-host**
- **D-01:** Backup é o **zip gerado por `POST /api/backups`** (online backup API do PocketBase), NUNCA o `data.db` vivo.
- **D-02:** Transporte: **rsync druska → artur** via **systemd timer**, autenticação por **SSH key sem senha**.
- **D-03:** Cadência **diária**; retenção **7 diários + 4 semanais** no destino artur.
- **D-04:** Log do último run verificável via `systemctl status`.
- ⚠ **Unknown a resolver na pesquisa:** host `artur` — endereço/credencial/caminho de destino e se a SSH key druska→artur já existe. **→ RESOLVIDO PARCIALMENTE nesta pesquisa (ver Environment Availability + Open Questions): o `artur` do ssh config está offline há 60d; `artur-1` está ativo mas sem host key aceita; SSH key druska→artur NÃO existe.**

**RT-02 — Fix CloudFlare realtime**
- **D-05:** Tentar a sequência conhecida em ordem (compression rule p/ `text/event-stream` → `disableChunkedEncoding` no cloudflared → HTTP/3 off → grey-cloud) e **parar no primeiro fix que conecta sem buffering**.
- **D-06:** **Evitar grey-cloud** (preserva WAF/cache). Grey-cloud só como último recurso, com o porquê documentado.
- **D-07:** Verificação end-to-end no browser em prod; polling de fallback continua existindo.

**OPS-05 — Auth interna + Structured Outputs**
- **D-08:** **Reusar o JWT do PocketBase** no middleware do Express (validar o token que o usuário já tem via `authStore`), em vez de shared secret novo.
- **D-09:** O **cron REF-01 (server-side) não passa por JWT de usuário** — auth server-to-server separada (rede druska / service token).
- **D-10:** Chamadas sem auth válida retornam **401**; com token válido passam.
- **D-11:** **Structured Outputs (`json_schema`)** nos 3 endpoints regex: `captions`, `scenarios`, `outfits`.

**REF-01 — Cron de refresh do style-guide**
- **D-12:** Cron no druska, **pelo menos semanal**, regenera `competitor-style-guide.json` a partir dos `competitor_refs`; data do último refresh **logada**.

**OPS-06 — Mover .planning/**
- **D-13:** **Spike de viabilidade primeiro**. Atrito baixo → executa na fase; atrito alto (tooling GSD) → **defere para v4 sem bloquear o resto**.

### Claude's Discretion
- Formato exato das systemd units, nomes de timer, estrutura do script de retenção (rotação 7+4).
- Mecânica interna de validação do JWT no middleware Express e shape dos `json_schema`.

### Deferred Ideas (OUT OF SCOPE)
- **OPS-06 para v4** — se o spike (D-13) mostrar atrito alto de tooling GSD, deferir sem bloquear a fase.
- **Encryption-at-rest do PB (`--encryptionEnv`)** — fora de escopo v3.

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| OPS-03 | Backup off-host — rsync do zip de `POST /api/backups` druska→artur via systemd timer + SSH sem senha | `deploy/backup/cron-backup.sh` já cria/verifica o zip; RUNBOOK §Deferred já tem o checklist; falta o `GET /api/backups/{key}` + rsync + rotação 7+4. Host artur a confirmar (Environment Availability). |
| RT-02 | Realtime visual no browser em prod — fix Cloudflare (sequência B-05) | Hook + indicador ⚡/🔴 já em `src/lib/realtime.js` e `ProductionQueue.jsx`; defeito é só infra Cloudflare Tunnel (SSE). Sequência de fix documentada em `.planning/BACKLOG.md` B-05. |
| OPS-05 | Bearer middleware + Structured Outputs nos 3 endpoints | Padrão `json_schema strict` já provado em `/api/generate-speeches`; JWT do PB disponível no `authStore`; PB tem `auth-refresh` para validar token server-side. |
| REF-01 | Cron semanal regenera `competitor-style-guide.json` a partir de `competitor_refs` | `deploy/migration/distill-style-guide.js` é base quase pronta (one-shot → cron-friendly); precisa de timestamp logado e auth server-to-server (D-09). |
| OPS-06 | Mover `.planning/` para repo do app (spike-first) | prompt-factory tem remote GitHub; prompt-factory-db NÃO tem remote. `.planning/` = 2.3 MB. Spike avalia atrito de tooling GSD. |

## Standard Stack

### Core (já no projeto — nada novo a instalar para a maioria)
| Library/Tool | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| systemd (.service + .timer) | host druska (Ubuntu 24.04 / systemd nativo) | Agendar o rsync off-host com `systemctl status` verificável (D-04) | `OnCalendar` + `Persistent=true` cobre missed runs; `systemctl status`/`journalctl -u` dão o log do último run pedido em D-04. `[CITED: man systemd.timer]` |
| rsync | já presente no druska (`/usr/bin/rsync`) `[VERIFIED: which rsync no druska]` | Transporte incremental do zip druska→artur | Padrão de transferência off-host; `-a --partial` resiliente. |
| openssh (SSH key) | host | Auth passwordless druska→artur | `ssh-keygen -t ed25519` + `authorized_keys` no artur. **A key ainda não existe (ver Open Questions).** |
| OpenAI Node SDK | `^4.52.0` (api/package.json) `[VERIFIED: api/package.json]` | Structured Outputs nos 3 endpoints | v4.52 já suporta `response_format: { type:'json_schema', strict:true }` no `chat.completions.create` — comprovado no próprio repo em `/api/generate-speeches`. `[VERIFIED: api/server.js l.148-177]` |
| Express | `^4.18.2` `[VERIFIED: api/package.json]` | Middleware de auth Bearer | Middleware padrão `app.use((req,res,next)=>...)` antes dos handlers. |
| pocketbase (JS SDK) | `^0.27.0` `[VERIFIED: package.json]` | Fonte do JWT (`pb.authStore.token`) no frontend; lib usada pelo cron REF-01 | `authStore.token` é o Bearer a enviar (D-08). |

### Supporting
| Library/Tool | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `node-fetch`/global `fetch` (Node 18) | druska Node `v18.19.1` `[VERIFIED: node --version no druska]` | Validar o JWT no Express chamando o PB; baixar o zip no script de backup | Node 18 tem `fetch` global — não precisa de dep. |
| cloudflared (Cloudflare Tunnel) | rodando no druska (config do tunnel `pb.`) | Onde aplicar `disableChunkedEncoding` se o passo 2 da sequência D-05 for necessário | É o ponto de origem do tunnel para `pb.institutosintonia.com.br`. |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Validar JWT chamando PB `auth-refresh` | Verificar a assinatura do JWT localmente com a chave do PB | Verificação local evita um round-trip por request, MAS o segredo de assinatura do PB não é exposto/estável entre versões pre-1.0; chamar o PB é mais simples e alinhado com D-08 ("menos manutenção"). Para baixo volume (uso solo) o round-trip é irrelevante. |
| systemd timer (D-02 locked) | crontab (como o cron-backup.sh atual usa) | D-02 trava systemd timer — vantagem: `systemctl status` mostra last run/result (D-04) sem parsear log. O cron REF-01 pode ficar em crontab (D-12 só pede "cron"), mas reusar systemd nas duas dá observabilidade consistente. |
| Estender `cron-backup.sh` | Script novo | O script atual já faz auth + cria zip + verifica; reescrever joga fora código testado. Estender é menos rework (alinha com o espírito D-08). |

**Installation:**
```bash
# Nada novo no frontend nem no backend para OPS-05/REF-01 — libs já presentes.
# OPS-03: gerar a key no druska e autorizá-la no artur (host a confirmar):
#   ssh druska 'ssh-keygen -t ed25519 -N "" -f ~/.ssh/id_ed25519_artur'
#   (copiar a pub para ~/.ssh/authorized_keys do artur correto)
```

**Version verification:**
- `openai ^4.52.0` — suporte a `json_schema`/`strict` confirmado em uso no próprio repo (`/api/generate-speeches`). `[VERIFIED: api/server.js]`
- `pocketbase server 0.38.2` em prod (CLAUDE.md / memória) — endpoints `/api/backups`, `/api/backups/{key}`, `/api/collections/users/auth-refresh`, `/api/realtime` válidos nessa linha. `[CITED: pocketbase.io/docs]`

## Package Legitimacy Audit

> Nenhum pacote novo é instalado nesta fase. Todas as libs (express, helmet, openai, pocketbase) já estão no `package.json`/`api/package.json` e foram verificadas em uso no código. systemd/rsync/openssh são utilitários do SO no druska.

| Package | Registry | Disposition |
|---------|----------|-------------|
| (nenhum novo) | — | N/A — fase reusa libs já presentes e utilitários do SO |

**Packages removed due to slopcheck [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
OPS-03 (backup off-host):
  [systemd timer @druska] --OnCalendar=daily--> [backup.service]
        │
        ├─ curl POST /api/backups  ──► [PocketBase @druska]  (cria zip no volume pb_data/backups)
        ├─ curl GET  /api/backups/{key}?token=… ──► baixa o zip p/ /tmp
        ├─ rsync -a /tmp/zip  ──SSH key──► [artur:/<dest>/daily/]
        └─ rotação: mantém 7 daily + promove 1/semana p/ weekly (mantém 4)
              │
              └─ status/last-run visível via `systemctl status backup.timer`

RT-02 (realtime browser):
  [Browser SPA] --EventSource SSE--> [Cloudflare Edge] --tunnel--> [cloudflared@druska] --> [PocketBase /api/realtime]
                                          ▲
                          DEFEITO: edge aplica gzip em text/event-stream (bufferiza) + HTTP/3 QUIC error
                          FIX (parar no 1º que funcionar): compression rule off p/ host pb. → disableChunkedEncoding → HTTP/3 off → grey-cloud

OPS-05 (auth + structured outputs):
  [Browser] --fetch Authorization: Bearer <pb.authStore.token>--> [Express middleware]
        │                                                              │
        │                            valida via GET /api/collections/users/auth-refresh (Bearer) no PB
        │                                                              │
        └─ 401 se inválido ──┘        200 ──► handler ──► OpenAI (response_format json_schema strict) ──► JSON sem regex

REF-01 (cron style-guide):
  [cron @druska semanal] --service-to-service (sem JWT de usuário, D-09)--> lê competitor_refs do PB
        └─ OpenAI gpt-4o-mini (json_object) ──► escreve competitor-style-guide.json (com generated_at logado)
```

### Recommended Project Structure
```
prompt-factory-db/deploy/
├── backup/
│   ├── cron-backup.sh        # EXISTENTE — estender com GET zip + rsync + rotação
│   ├── RUNBOOK.md            # EXISTENTE — atualizar §Deferred → implementado
│   └── (systemd units)       # NOVO — *.service + *.timer p/ druska
├── migration/
│   └── distill-style-guide.js # EXISTENTE — base p/ o script cron REF-01
└── refresh/                   # NOVO (sugestão) — script cron-friendly REF-01 + unit

prompt-factory/api/
└── server.js                  # middleware Bearer + 3 endpoints migrados p/ json_schema
```

### Pattern 1: Structured Outputs (já provado no repo)
**What:** Trocar `content.match(/\[...\]/)` + `JSON.parse` por `response_format: { type:'json_schema', strict:true }`.
**When to use:** Os 3 endpoints `captions`, `scenarios`, `outfits` (D-11).
**Example (padrão real do próprio repo — `/api/generate-speeches`):**
```javascript
// Source: api/server.js l.148-177 (prompt-factory) — VERIFIED in-repo
response_format: {
  type: 'json_schema',
  json_schema: {
    name: 'captions_batch',
    strict: true,
    schema: {
      type: 'object',
      properties: {
        captions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              hook: { type: 'string' },
              cta: { type: 'string' },
              hashtags: { type: 'string' },
            },
            required: ['hook', 'cta', 'hashtags'],
            additionalProperties: false,
          },
        },
      },
      required: ['captions'],
      additionalProperties: false,
    },
  },
}
// E tratar refusal/truncamento como o generate-speeches já faz:
//   if (choice.message.refusal || choice.finish_reason !== 'stop') throw ...
//   const result = JSON.parse(choice.message.content)  // sem regex
```
> ⚠ **Mudança de shape:** os 3 endpoints regex hoje retornam **array no topo** (`[{...}]`). Structured Outputs `strict` **exige um objeto raiz** (`{ captions:[...] }`) — arrays no topo não são aceitos pelo schema strict. Logo, ou (a) envolver em `{ items:[...] }` no schema e ajustar o `res.json(...)` para manter o contrato atual de resposta, ou (b) ajustar o frontend. **Recomendação: manter o contrato de resposta atual** (`res.json({ captions })`, `res.json({ scenarios })`, `res.json({ items })`) extraindo `result.captions`/etc. do objeto raiz — o frontend já lê `data.captions`/`data.scenarios`/`data.items`, então NÃO precisa mudar o frontend. `[VERIFIED: PromptGenerator.jsx l.125, BulkGenerator.jsx l.521, Scenarios.jsx, Outfits.jsx]`

### Pattern 2: Bearer middleware reusando JWT do PocketBase
**What:** Middleware Express que lê `Authorization: Bearer <token>` e valida contra o PB.
**When to use:** Antes dos handlers de captions/scenarios/outfits (D-08, D-10). **Não** no `/api/health`.
**Example:**
```javascript
// Source: padrão derivado de pocketbase.io/docs (auth-refresh) — CITED
async function requireAuth(req, res, next) {
  const auth = req.get('authorization') || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null
  if (!token) return res.status(401).json({ error: 'unauthorized' })
  try {
    // PB valida o token e devolve o record se ativo; senão 401/403
    const r = await fetch(`${PB_URL}/api/collections/users/auth-refresh`, {
      method: 'POST',
      headers: { 'Authorization': token, 'User-Agent': 'prompt-factory-api/1.0' },
    })
    if (!r.ok) return res.status(401).json({ error: 'unauthorized' })
    next()
  } catch {
    return res.status(401).json({ error: 'unauthorized' })
  }
}
```
> ⚠ **Gotcha Cloudflare UA (memória `prod_pb_api_cloudflare_ua`):** o PB atrás do Cloudflare **403a o UA default de bibliotecas** (python-urllib etc.). O `fetch` do Node manda UA própria, mas **enviar um `User-Agent` explícito de cliente conhecido evita o 403 do WAF**. Sempre setar o header.
> ⚠ **Coordenação com Phase 21 (live):** o caption endpoint já está em prod e o frontend **hoje não manda Authorization** (`PromptGenerator.jsx` l.125 e `BulkGenerator.jsx` l.521 não incluem o header). **Ativar o middleware sem atualizar o frontend 401a o caminho de legenda já live.** O plano DEVE incluir a edição dos call-sites do frontend para anexar `Authorization: 'Bearer ' + pb.authStore.token` em TODAS as 5 chamadas (captions x2, scenarios, outfits, speeches) e deployar frontend+backend juntos ou frontend primeiro.

### Pattern 3: systemd timer com last-run verificável (D-04)
**What:** `.timer` com `OnCalendar` + `.service` Type=oneshot.
**Example:**
```ini
# /etc/systemd/system/pf-backup-offsite.timer
[Unit]
Description=Off-site rsync of PocketBase backup to artur
[Timer]
OnCalendar=*-*-* 04:00:00   # após o pb_daily (03:30) terminar
Persistent=true             # roda no boot se perdeu a janela
[Install]
WantedBy=timers.target
```
```ini
# /etc/systemd/system/pf-backup-offsite.service
[Unit]
Description=rsync latest PocketBase backup zip to artur
[Service]
Type=oneshot
ExecStart=/home/alex/.../deploy/backup/offsite-rsync.sh
```
> `systemctl status pf-backup-offsite.timer` mostra próximo/último disparo; `systemctl status pf-backup-offsite.service` + `journalctl -u pf-backup-offsite` dão o resultado do último run (D-04). Como o `cron-backup.sh` roda às 03:30 UTC, o timer off-site deve disparar **depois** (ex. 04:00) para o zip já existir.

### Anti-Patterns to Avoid
- **Snapshotar `data.db` vivo:** corrompe durante escrita. Sempre o zip do `/api/backups` (D-01). `[CITED: deploy/backup/RUNBOOK.md]`
- **Disparar dois backups no mesmo minuto:** PB serializa e retorna `400 backup already in progress`. Preservar o gap de 30min (cron-backup 03:30) e disparar o off-site depois. `[CITED: RUNBOOK Pitfall 1]`
- **Grey-cloud como primeira opção (RT-02):** expõe o origin e remove WAF/cache — D-06 explicitamente o trata como último recurso. Seguir a ordem D-05.
- **Verificar `owner`/role no cliente:** boundary real é a API rule do PB. O middleware Express só checa "token válido" (D-10); a autorização por dado continua nas API rules do PB. `[VERIFIED: src/lib/realtime.js l.30-34]`
- **Array no topo com `json_schema strict`:** strict exige objeto raiz — ver Pattern 1.
- **Restore contra prod no drill:** `drill-restore.sh` trava em `localhost` por design. Não copiar o curl de restore para a URL de prod. `[CITED: RUNBOOK Pitfall 2]`

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Criar o zip de backup | Tar/zip manual do volume | `POST /api/backups` (online backup API do PB) | PB usa a online backup API do SQLite — consistente sob escrita; o zip já inclui DB+uploads+settings. |
| Parsing do JSON da OpenAI | Regex `match(/\[...\]/)` + JSON.parse | `response_format: json_schema strict` | Elimina a classe de bug "Failed to parse" e valores inventados; padrão já no repo. |
| Validar JWT | Decodificar/checar assinatura à mão | PB `auth-refresh` com o Bearer | PB é a autoridade do token; evita acoplar à chave de assinatura pre-1.0. |
| Agendar + observar last-run | Loop/daemon próprio | systemd `.timer` + `systemctl status` | `Persistent=true` cobre missed runs; status nativo (D-04). |
| Distilar competitor_refs → style-guide | Pipeline novo | Reusar `deploy/migration/distill-style-guide.js` | Já tem caps de token/custo (WR-02), `json_object`, validação de keys, output path correto. |

**Key insight:** Phase 22 é majoritariamente *finalização de débito já 80% pronto*. O risco está nos detalhes de infra (host artur, ordem dos fixes Cloudflare, coordenação do deploy do Bearer com a Phase 21 live), não em construir algo novo.

## Runtime State Inventory

> OPS-06 envolve mover arquivos entre repos; demais requisitos tocam infra runtime. Inventário:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | `competitor_refs` no PB (≈373 refs) é a fonte do REF-01; `/api/backups` zip vive no volume `pb_data/backups/` (volume `s85n1n1l759rw79ochoq813f-pb-promptfactory-data`). Nenhum dado é renomeado. | none (leitura); REF-01 só **escreve** o JSON de saída |
| Live service config | **Cloudflare Tunnel** (`cloudflared` no druska) serve `pb.institutosintonia.com.br` — config vive no Cloudflare dashboard + cloudflared, NÃO no git. RT-02 muda compression rule / HTTP/3 / disableChunkedEncoding ali. **Precisa de aprovação do Alex (CLAUDE.md: mudança de Cloudflare exige aprovação explícita).** | API/dashboard Cloudflare — gated por aprovação |
| OS-registered state | druska crontab já tem `30 3 * * * .../cron-backup.sh`. Phase 22 adiciona systemd units (`.timer`/`.service`) + um cron/timer REF-01. Coordenar para não colidir com o backup das 03:30. | registrar units; `systemctl daemon-reload && enable --now` |
| Secrets/env vars | `~/.secrets/pb-promptfactory-superuser` (druska, chmod 600) já usado pelo backup; REF-01 precisa de `OPENAI_API_KEY` + credencial PB **server-side** (D-09 — não JWT de usuário). SSH key druska→artur **NÃO existe** (a criar). | criar SSH key; prover `.env` server-side p/ REF-01 (não commitar) |
| Build artifacts | `competitor-style-guide.json` é **copiado para dentro da imagem** no build (server.js o lê de `/app/` em runtime — l.64-67). Regenerar o JSON no repo do app exige **rebuild/redeploy** para a imagem prod pegar o novo guide. | REF-01 deve escrever no `src/lib/` do repo do app E o deploy tem que rebuildar (ou o cron escreve direto no volume/local lido em runtime — decidir no plano) |

> ⚠ **Ponto crítico REF-01 (build artifact):** `server.js` carrega o style-guide **uma vez na inicialização** (`const styleGuide = JSON.parse(readFileSync(...))`, l.71) de um caminho dentro da imagem (`/app/competitor-style-guide.json`). Um cron que só reescreve `src/lib/competitor-style-guide.json` no repo **não afeta o container rodando** até um rebuild+redeploy. O plano precisa decidir o mecanismo de propagação: (a) cron commita+pusha o JSON → Coolify rebuilda; ou (b) cron escreve o JSON no volume/caminho lido pelo container + reinicia o processo; ou (c) server.js passa a ler o guide do PB/disco a cada request. Documentar a decisão.

## Common Pitfalls

### Pitfall 1: Ativar o Bearer 401a o caption já live (Phase 21)
**What goes wrong:** Middleware exige token; frontend atual não manda → toda geração de legenda quebra em prod.
**Why it happens:** As 5 chamadas fetch do frontend (`PromptGenerator` x1, `BulkGenerator` x2 [captions+speeches], `Scenarios`, `Outfits`) não incluem `Authorization`. `[VERIFIED: grep dos call-sites]`
**How to avoid:** No mesmo plano, editar os 5 call-sites para `headers: { 'Content-Type':'application/json', 'Authorization': 'Bearer ' + pb.authStore.token }`. Deployar frontend antes/junto do backend.
**Warning signs:** 401 em `/api/generate-captions` logo após deploy do middleware.

### Pitfall 2: host `artur` errado / SSH key inexistente (OPS-03)
**What goes wrong:** Unit de rsync aponta para um nó offline há 60 dias.
**Why it happens:** `~/.ssh/config` `artur` = `10.0.0.42`/`100.110.10.109`, que no Tailnet do druska está **offline last seen 60d**; o nó vivo é **`artur-1` (100.117.92.47)**, sem host key aceita no druska. `[VERIFIED: tailscale status no druska]`
**How to avoid:** Confirmar com o Alex qual é o `artur` real; criar a SSH key druska→artur; aceitar o host key (`ssh-keyscan`); testar `rsync` manual antes da unit.
**Warning signs:** `Connection timed out` / `Host key verification failed` no rsync.

### Pitfall 3: Cloudflare WAF 403a chamadas server-side ao PB
**What goes wrong:** Middleware (auth-refresh) ou cron REF-01 chamam o PB e levam 403 do edge.
**Why it happens:** WAF do Cloudflare bloqueia UA default de libs. `[CITED: memória prod_pb_api_cloudflare_ua]`
**How to avoid:** Sempre enviar `User-Agent` explícito (de browser/cliente conhecido) nas chamadas server-side ao `pb.institutosintonia.com.br`.
**Warning signs:** 403 inesperado com corpo HTML do Cloudflare em vez de JSON do PB.

### Pitfall 4: `json_schema strict` rejeita array no topo / shape muda o frontend
**What goes wrong:** Schema strict não aceita array raiz; ao mudar para `{items:[...]}` o `res.json` pode quebrar o contrato que o frontend espera.
**How to avoid:** Manter `res.json({ captions })` / `{ scenarios }` / `{ items }` extraindo do objeto raiz do schema. Frontend já lê esses campos — não mudar o frontend para isso.
**Warning signs:** `data.captions is undefined` no frontend após a migração.

### Pitfall 5: REF-01 não propaga para o container
**What goes wrong:** Cron regenera o JSON mas o app continua servindo o guide antigo (carregado no boot, dentro da imagem).
**How to avoid:** Ver Runtime State Inventory — decidir e implementar o mecanismo de propagação (rebuild/redeploy, volume, ou leitura por-request).
**Warning signs:** `generated_at` no JSON do repo atualiza, mas o comportamento da IA em prod não muda.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| druska (SSH passwordless) | OPS-03, REF-01 | ✓ | Ubuntu 24.04 | — |
| rsync @druska | OPS-03 | ✓ | `/usr/bin/rsync` | — |
| systemd @druska | OPS-03, REF-01 | ✓ | nativo | crontab (já em uso p/ backup) |
| node @druska | REF-01 | ✓ | v18.19.1 | — |
| **host `artur` (10.0.0.42 / 100.110.10.109)** | OPS-03 | **✗ OFFLINE** | last seen 60d ago no Tailnet do druska | usar `artur-1` 100.117.92.47 (ativo) — **a confirmar com Alex** |
| host `artur-1` (100.117.92.47) | OPS-03 (provável destino real) | ⚠ parcial | ativo no Tailnet, mas `Host key verification failed` no 1º contato druska→artur-1 | aceitar host key + criar/autorizar SSH key |
| SSH key druska→artur | OPS-03 | **✗ não existe** | — | criar `ed25519` + `authorized_keys` no destino |
| `~/.secrets/pb-promptfactory-superuser` @druska | OPS-03 backup auth | ✓ (usado pelo cron-backup atual) | — | — |
| OPENAI_API_KEY server-side @druska | REF-01 | ⚠ a prover | — | `.env` no diretório do script (como `distill-style-guide.js` já faz) |
| Cloudflare API token / dashboard | RT-02 | ✓ token p/ Zero Trust em `~/.secrets/cloudflare-api.token` (memória) | — | mudanças de compression/HTTP3 podem precisar do dashboard; **aprovação do Alex obrigatória (CLAUDE.md)** |
| cloudflared @druska (tunnel) | RT-02 | ✓ serve `pb.` | — | — |

**Missing dependencies with no fallback:**
- **SSH key druska→artur** — bloqueia a unit de rsync até existir.

**Missing dependencies with fallback:**
- **host `artur` offline** → `artur-1` ativo é o candidato; confirmar com Alex antes de planejar a unit.
- **OPENAI_API_KEY server-side** → prover via `.env` local do script (padrão já usado).

## Project Constraints (from CLAUDE.md)

- **Validação antes de envio externo:** qualquer ação no Coolify, criação de subdomain, **mudança de Cloudflare Access** ou exposição pública precisa de **aprovação explícita do Alex antes**. → **RT-02 (mexer no Cloudflare) e qualquer redeploy via Coolify devem passar por checkpoint de aprovação.**
- **Operação Alex apenas:** nada mistura dados/usuários com a operação do Weuker. (REF-01 lê só `competitor_refs` do Alex.)
- **Operações pequenas:** commits atômicos, fixes pontuais. → preferir um plano por requisito (OPS-03 / RT-02 / OPS-05 / REF-01 / OPS-06 são disjuntos).
- **Frontend wrapper:** manter API pública de `storage.js`. (OPS-05 toca call-sites de fetch da IA, não o `storage.js` — sem conflito.)
- **GSD Workflow Enforcement:** edições só via comando GSD.
- **Idioma:** prosa em pt-BR; commits seguem o repo (inglês). `[CITED: memória feedback_idioma_portugues]`
- **Deploy:** prompt-factory app via Coolify uuid `nlcuerhphhsx5colix4qteam` (push/API); cuidar do swap de assets stale pós-deploy (memória `coolify_swap_stale_assets`). prompt-factory-db **sem remote** → deploy do PB via `docker cp + restart` (memória / Decisão Phase 17-03).

## Code Examples

### Baixar o zip de backup e rsync (esqueleto do passo novo do OPS-03)
```bash
# Source: derivado de deploy/backup/cron-backup.sh + RUNBOOK — extensão do script existente
# (após o backup ser criado e VERIFIED na lista)
KEY="$BACKUP_NAME"                       # nome usado no POST /api/backups
FILETOKEN=$(curl -sf -X POST "$PB_URL/api/files/token" -H "Authorization: $TOKEN" \
  | grep -oE '"token":"[^"]+"' | cut -d'"' -f4)
curl -sf "$PB_URL/api/backups/$KEY?token=$FILETOKEN" -o "/tmp/$KEY"   # download autenticado
rsync -a --partial "/tmp/$KEY" "artur:~/pf-backups/daily/"            # host a confirmar
rm -f "/tmp/$KEY"
# rotação 7+4: manter 7 em daily/, promover o mais recente da semana p/ weekly/ (manter 4)
```
> Verificar na doc/PB a forma exata do download autenticado de backup na linha 0.38 (file token vs Authorization header direto) — confirmar no momento do plano. `[ASSUMED: forma do download de /api/backups/{key}]`

### Realtime — nada muda no código (RT-02 é infra)
```javascript
// src/lib/realtime.js e ProductionQueue.jsx JÁ estão corretos (Phase 6/18).
// O fix é exclusivamente no Cloudflare. VERIFIED: indicador ⚡/🔴 + polling fallback já implementados.
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Regex `match(/\[...\]/)` no parsing OpenAI | `response_format: json_schema strict` | OpenAI lançou Structured Outputs em ago/2024; gpt-4o-mini suporta | Elimina parse-failures; já adotado no `generate-speeches` |
| Backup só on-host (B-04 deferido) | rsync off-host via systemd | Agora (OPS-03) | Resiliência a falha de disco do druska |
| Style-guide congelado (mai/2026) | Cron semanal regenera (REF-01) | Agora | Guide acompanha novos competitor_refs |

**Deprecated/outdated:**
- O comentário no `cron-backup.sh` que diz "off-host copies deferred to next milestone" — esta fase É essa milestone; atualizar o RUNBOOK §Deferred.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | O host `artur` real para o destino do backup é o `artur-1` (100.117.92.47) ativo, não o `artur` offline do ssh config | Environment Availability | Alto — unit aponta p/ host morto; backup off-host nunca roda. **Confirmar com Alex.** |
| A2 | Forma exata do download autenticado de `/api/backups/{key}` (file token vs Authorization direto) na linha PB 0.38 | Code Examples / OPS-03 | Médio — script de download falha; verificar na doc PB ao planejar |
| A3 | Validar JWT via `POST /api/collections/users/auth-refresh` com Bearer é o caminho aceito pelo PB 0.38 | Pattern 2 | Médio — se o endpoint/método diferir, ajustar; alternativa: `getOne` autenticado. Confirmar na doc PB. |
| A4 | Caminho de destino no artur (`~/pf-backups/...`) e usuário SSH | OPS-03 | Médio — Alex precisa concordar com o path (D-02 checklist) |
| A5 | Mecanismo de propagação do style-guide para o container prod (rebuild vs volume vs leitura por-request) | Runtime State Inventory | Alto — se não resolvido, REF-01 regenera mas não tem efeito em prod |
| A6 | Atrito de mover `.planning/` (2.3MB) para o repo do app é "baixo" o suficiente para executar na fase | OPS-06 | Baixo — D-13 já prevê deferir se atrito alto |

## Open Questions

1. **Qual host `artur` é o destino do backup, e como autenticar?**
   - What we know: `artur` (ssh config) = 100.110.10.109 está OFFLINE há 60d no Tailnet do druska; `artur-1` (100.117.92.47) está ativo mas com host key não aceita; **não há SSH key druska→artur**.
   - What's unclear: qual nó usar, qual usuário/caminho de destino, criar a key.
   - Recommendation: **checkpoint de confirmação com Alex** antes de planejar a unit; criar `ed25519` druska→destino e validar `rsync` manual.

2. **Como o style-guide regenerado chega ao container prod (REF-01)?**
   - What we know: `server.js` lê o guide uma vez no boot de dentro da imagem.
   - What's unclear: rebuild/redeploy automático vs escrever no volume vs ler por-request.
   - Recommendation: decidir no plano; a opção mais simples e alinhada ao deploy atual é o cron commitar+pushar o JSON no repo do app e disparar rebuild Coolify — mas isso requer aprovação (CLAUDE.md) e cuidado com o swap de assets.

3. **Ordem do deploy do Bearer vs frontend (Phase 21 live)?**
   - What we know: caption já em prod sem Authorization.
   - Recommendation: editar os 5 call-sites do frontend e deployar frontend antes (ou junto) do middleware; nunca o middleware sozinho.

4. **RT-02 precisa de qual nível de mudança no Cloudflare, e quem aplica?**
   - What we know: sequência D-05; token Zero Trust existe, mas compression rule/HTTP3 podem exigir o dashboard; CLAUDE.md exige aprovação do Alex.
   - Recommendation: planejar como passos incrementais com verificação no browser entre cada um, e checkpoint de aprovação antes de tocar o Cloudflare.

## Sources

### Primary (HIGH confidence)
- `prompt-factory/api/server.js` — endpoints atuais, padrão `json_schema strict` já em uso no `generate-speeches`, caminho do style-guide carregado no boot. `[VERIFIED]`
- `prompt-factory/src/pages/{PromptGenerator,BulkGenerator,Scenarios,Outfits,Speeches}.jsx` — 5 call-sites de fetch sem Authorization. `[VERIFIED]`
- `prompt-factory/src/lib/realtime.js` + `ProductionQueue.jsx` — hook SSE + indicador ⚡/🔴 + polling fallback já implementados. `[VERIFIED]`
- `prompt-factory/src/lib/pb.js` — `pb.authStore.token` é o Bearer; interceptor 401 já existe. `[VERIFIED]`
- `deploy/backup/cron-backup.sh` + `deploy/backup/RUNBOOK.md` — backup zip já criado/verificado; checklist de resume do off-host. `[VERIFIED]`
- `deploy/migration/distill-style-guide.js` — base do cron REF-01 (caps de custo, json_object, output path). `[VERIFIED]`
- `tailscale status` no druska — `artur` offline 60d, `artur-1` ativo. `[VERIFIED]`
- `.planning/BACKLOG.md` B-05 / `BACKLOG.md` B-04 — detalhes do defeito Cloudflare SSE e checklist off-host. `[VERIFIED]`

### Secondary (MEDIUM confidence)
- https://developers.openai.com/api/docs/guides/structured-outputs — `response_format: json_schema strict`, suporte gpt-4o-mini, objeto raiz obrigatório. `[CITED]`
- https://pocketbase.io/docs — `/api/backups`, `auth-refresh`, `/api/realtime`. `[CITED]`
- Memórias: `prod_pb_api_cloudflare_ua` (UA WAF), `coolify_swap_stale_assets`, `prompt_factory_app_deploy`, `cloudflare_api_token`, `prod_pb_admin_credentials`. `[CITED]`

### Tertiary (LOW confidence)
- Forma exata do download autenticado de `/api/backups/{key}` na linha PB 0.38 — verificar na doc ao planejar (A2).

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — tudo já no repo e verificado em uso.
- Architecture: HIGH — padrões derivados de código existente + débito já documentado.
- Pitfalls: HIGH — derivados de RUNBOOK, backlog e inspeção direta dos call-sites.
- Infra availability (artur): MEDIUM — descoberto o offline/host-key, mas falta confirmação do Alex e criação da key.

**Research date:** 2026-06-12
**Valid until:** 2026-07-12 (stack estável; reverificar status do artur no Tailnet antes de planejar OPS-03, pois nós podem voltar online/mudar IP)
