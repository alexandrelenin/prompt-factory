# Phase 22: Infra + API Hardening (OPS-03/05/06, RT-02, REF-01) - Context

**Gathered:** 2026-06-12
**Status:** Ready for planning

<domain>
## Phase Boundary

Hardening de infra e API do prompt-factory, sem tocar features de produto:
- **OPS-03** — backup off-host automático (rsync do zip de `POST /api/backups`, druska → artur, systemd timer + SSH key).
- **RT-02** — realtime visual (⚡/🔴) funciona no browser em prod (fix CloudFlare do WebSocket/SSE).
- **OPS-05** — API Express com auth interna (Bearer) + Structured Outputs (`json_schema`) nos endpoints captions/scenarios/outfits.
- **REF-01** — cron no druska que atualiza `competitor-style-guide.json` a partir dos `competitor_refs` do PB (semanal).
- **OPS-06** — mover `.planning/` para o repo do app (spike-first; defere se atrito alto).

Toca `api/server.js`, units systemd no druska, `competitor-style-guide.json`. Sem overlap de arquivo com Phases 23/24.
</domain>

<decisions>
## Implementation Decisions

### OPS-03 — Backup off-host
- **D-01:** Backup é o **zip gerado por `POST /api/backups`** (online backup API do PocketBase), NUNCA o `data.db` vivo — evita corrupção em snapshot durante escrita.
- **D-02:** Transporte: **rsync druska → artur** via **systemd timer**, autenticação por **SSH key sem senha**.
- **D-03:** Cadência **diária**; retenção **7 diários + 4 semanais** no destino artur (rollback recente sem encher disco).
- **D-04:** Log do último run verificável via `systemctl status` (sucesso/falha visível).
- ⚠ **Unknown a resolver na pesquisa:** host `artur` — endereço/credencial/caminho de destino e se a SSH key druska→artur já existe. Confirmar antes de planejar a unit.

### RT-02 — Fix CloudFlare realtime
- **D-05:** Tentar a sequência conhecida em ordem (compression rule p/ `text/event-stream` → `disableChunkedEncoding` no cloudflared → HTTP/3 off → grey-cloud) e **parar no primeiro fix que faz o WebSocket/SSE conectar sem buffering**.
- **D-06:** **Evitar grey-cloud** (manter o proxy CloudFlare ligado = preserva WAF/cache, menor risco futuro). Grey-cloud só como último recurso, com o porquê documentado.
- **D-07:** Verificação end-to-end no browser em prod: indicador ⚡ conecta ao vivo; polling de fallback continua existindo (decidido na sweep).

### OPS-05 — Auth interna + Structured Outputs
- **D-08:** **Reusar o JWT do PocketBase** no middleware do Express (validar o token que o usuário já tem via `authStore`), em vez de um shared secret novo. Razão: sem segredo exposto no bundle do frontend (mais seguro p/ a chave), menos manutenção, mais automatizado, menor rework.
- **D-09:** O **cron REF-01 (server-side) não passa por JWT de usuário** — resolve a auth por via server-to-server separada (ex.: rodar dentro da rede druska / service token dedicado). Pesquisar o caminho mais simples que não exponha segredo.
- **D-10:** Chamadas sem auth válida retornam **401**; com token válido passam.
- **D-11:** **Structured Outputs (`json_schema`)** nos 3 endpoints que hoje usam regex parsing: `captions`, `scenarios`, `outfits`. Resposta JSON estruturada, sem regex.

### REF-01 — Cron de refresh do style-guide
- **D-12:** Cron no druska, **pelo menos semanal**, regenera `competitor-style-guide.json` a partir dos `competitor_refs` do PB; data do último refresh **logada**. Substitui o style-guide congelado de mai/2026.

### OPS-06 — Mover .planning/
- **D-13:** **Spike de viabilidade primeiro** (mover `.planning/` para o repo `prompt-factory`). Se atrito baixo, executa dentro da fase; se atrito alto (tooling GSD), **defere para v4 sem bloquear o resto da fase**.

### Claude's Discretion
- Formato exato das systemd units, nomes de timer, estrutura do script de retenção (rotação 7+4).
- Mecânica interna de validação do JWT no middleware Express e shape dos `json_schema`.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements & decisões
- `.planning/REQUIREMENTS.md` — OPS-03 (l.54), RT-02 (l.55), OPS-05 (l.56), OPS-06 (l.57), REF-01 (l.49); B-04/B-05 origem.
- `.planning/ROADMAP.md` §Phase 22 (l.198–215) — goal, success criteria (5 itens), parallel-safety, arquivos.
- `.planning/research/sweep/DECISIONS.md` — "API hardening: SIM aos dois" (l.41), "Realtime UX: indicador + polling fallback + fix B-05" (l.11), B-03 re-scrape (l.110).

### Re-scrape / refs (contexto REF-01)
- `.planning/research/RESCRAPE-VIABILITY.md` — viabilidade do re-scrape (GO/NO-GO pós-v3); contexto do pipeline de competitor_refs.

### Infra
- `/home/alex/projects/CLAUDE.md` — papéis dos servidores (Contabo=prod, druska=staging), acesso Coolify/SSH. ⚠ host `artur` NÃO está documentado aqui — confirmar.
- Memória `coollabsio_pocketbase_data_dir`, `prod_pb_admin_credentials`, `prod_pb_api_cloudflare_ua` — caminhos do PB em prod, credenciais admin, gotcha do UA CloudFlare na API REST.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `api/server.js` — endpoints existentes captions/scenarios/outfits (hoje com regex parsing) a serem migrados p/ Structured Outputs + protegidos pelo middleware Bearer/JWT.
- `competitor-style-guide.json` — artefato congelado a ser regenerado pelo cron REF-01.
- `src/lib/pb.js` (frontend) — `authStore` é a fonte do JWT que o middleware vai validar (D-08).

### Established Patterns
- Deploy via Coolify no druska (push → CI/CD); units systemd e crons rodam no host druska via SSH passwordless (memória `druska_coolify_access`).
- API REST do PB atrás do CloudFlare 403a UA default de python-urllib — usar UA de browser (memória `prod_pb_api_cloudflare_ua`).

### Integration Points
- Middleware de auth entra antes dos handlers de captions/scenarios/outfits em `server.js`.
- Coordenar com Phase 21 (já em prod): o frontend do caption endpoint precisa enviar o JWT no header — garantir que o deploy do Bearer não 401e o caminho de legenda já live.
</code_context>

<specifics>
## Specific Ideas

- A sequência de fix do CloudFlare (D-05) vem da investigação B-05; seguir nessa ordem específica.
- Backup explicitamente do **zip** (não data.db vivo) — ponto enfatizado em REQUIREMENTS OPS-03.
</specifics>

<deferred>
## Deferred Ideas

- **OPS-06 para v4** — se o spike (D-13) mostrar atrito alto de tooling GSD ao mover `.planning/`, deferir sem bloquear a fase.
- **Encryption-at-rest do PB (`--encryptionEnv`)** — fora de escopo v3 (CLAUDE.md stack notes: defer).

</deferred>

---

*Phase: 22-Infra + API Hardening*
*Context gathered: 2026-06-12*
