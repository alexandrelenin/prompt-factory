# deploy/_archive/refresh — REF-01: refresh semanal do style-guide (APOSENTADO)

> **APOSENTADO em 2026-09-25. Não reinstale este código.** Fica aqui só como referência para o
> redesenho (item B05 de `docs/BACKLOG.md`; histórico em `.planning/todos/done/deploy-01-push-main-prod.md` §5.4).
>
> **Por que nunca teve efeito em prod:** o app lê `/app/competitor-style-guide.json`, que vem do
> `src/lib/competitor-style-guide.json` embutido na imagem (`Dockerfile`). Este script fazia
> `docker cp` + restart num container, e o próximo deploy sobrescrevia tudo. Pior: o `docker cp`
> mirava o container do **staging** no druska (`nlcuerhphhsx5colix4qteam-222213739139`, sufixo que
> nem existe mais), nunca a prod.
>
> **Histórico real, lido do `refresh.log` do druska em 2026-09-25:** um único `PASS`
> (2026-06-12 22:34Z, 373 refs, US$ 0,0009, `docker cp` no staging) e `FAIL` de autenticação em
> todas as 15 execuções semanais de 2026-06-14 a 2026-09-20: o `.env` instalado ainda apontava
> `PB_URL` para o domínio morto `pb.institutosintonia.com.br`.
>
> **Instalado no druska** (a desinstalar no TODO-DEPLOY-01 §5.5): crontab `0 5 * * 0` →
> `~/pb-promptfactory/refresh/refresh-style-guide.js`, com `.env` local (`PB_URL`, `PB_EMAIL`,
> `PB_PASSWORD`, `OPENAI_API_KEY`, `CONTAINER_NAME`, `APP_URL`). A cópia instalada é mais velha que
> esta (default de `PB_URL` ainda no domínio morto). O `package-lock.json` desta pasta veio de lá.
> As units `pf-refresh-style-guide.service/.timer` nunca foram instaladas.
>
> **O que a versão nova tem que fazer:** gerar o JSON localmente (ou em CI) e **commitar
> `src/lib/competitor-style-guide.json` no repo** → push → deploy. Nada de `docker cp`.
>
> O texto abaixo é o original (2026-06) e descreve o desenho antigo.

## What it does

A weekly cron job on druska that regenerates `competitor-style-guide.json` from the
`competitor_refs` collection in PocketBase. The frozen May 2026 style-guide is replaced
by a live distillation so new competitor references continuously influence Reel generation.

**Cadence:** every Sunday at 05:00 UTC (after the daily PB backup at 03:30 — no collision).

**Cost:** ~$0.01 per run (gpt-4o-mini with WR-02 caps on input chars).

## Propagation mechanism (b): docker cp + docker restart

`server.js` loads `competitor-style-guide.json` once at boot from inside the prod image
(`/app/competitor-style-guide.json`). There is no mounted volume to write through.

The script uses the project-standard deploy pattern (STATE.md: "Deploy sem remote origin:
docker cp + docker restart"):

1. Writes the new JSON to `/tmp/competitor-style-guide-refresh.json`
2. `docker cp /tmp/... <container>:/app/competitor-style-guide.json`
3. `docker restart <container>` — causes a brief ~5s downtime; the app comes back immediately
4. Health check on `/api/health` to confirm the container is serving

No image rebuild, no Coolify deploy, no git push needed.

## Observability

Check last run:
```bash
systemctl status pf-refresh-style-guide.service
journalctl -u pf-refresh-style-guide --since "1 week ago"
```

Check next scheduled run:
```bash
systemctl status pf-refresh-style-guide.timer
```

Check the append-only run log on druska:
```bash
cat /home/alex/pb-promptfactory/refresh/refresh.log | tail -20
```

Each run appends a line like:
```
2026-06-15T05:02:34.123Z generated_at=2026-06-15 refs=373 result=PASS | cost=$0.010234
```

## Install (one-time setup on druska)

```bash
# 1. Copy the refresh directory to druska
ssh druska "mkdir -p /home/alex/pb-promptfactory/refresh"
scp -r /home/alex/projects/prompt-factory-db/deploy/refresh/* druska:/home/alex/pb-promptfactory/refresh/

# 2. Install dependencies
ssh druska "cd /home/alex/pb-promptfactory/refresh && npm install"

# 3. Create the .env file (NOT committed — contains secrets)
ssh druska "cat > /home/alex/pb-promptfactory/refresh/.env" <<'EOF'
PB_URL=https://prompt-factory-pb.readclarito.com
PB_EMAIL=<superuser-email>
PB_PASSWORD=<superuser-password-from-~/.secrets/pb-promptfactory-superuser>
OPENAI_API_KEY=<key>
CONTAINER_NAME=nlcuerhphhsx5colix4qteam-222213739139
APP_URL=http://localhost:3050
EOF
chmod 600 /home/alex/pb-promptfactory/refresh/.env

# 4. Install systemd units
sudo cp /home/alex/pb-promptfactory/refresh/pf-refresh-style-guide.service /etc/systemd/system/
sudo cp /home/alex/pb-promptfactory/refresh/pf-refresh-style-guide.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now pf-refresh-style-guide.timer

# 5. Verify timer is active
systemctl status pf-refresh-style-guide.timer

# 6. Test run manually
sudo systemctl start pf-refresh-style-guide.service
systemctl status pf-refresh-style-guide.service
```

## Files

| File | Purpose |
|------|---------|
| `refresh-style-guide.js` | Main script: PB auth → fetch refs → OpenAI distill → docker cp → restart |
| `package.json` | Node deps (pocketbase, openai, dotenv) |
| `pf-refresh-style-guide.service` | systemd service (Type=oneshot) |
| `pf-refresh-style-guide.timer` | systemd timer (OnCalendar=weekly, Persistent=true) |
| `.env` | Secrets (NOT committed — create on druska) |
| `refresh.log` | Append-only run log (PASS/FAIL per run) |

## Environment variables (.env)

| Variable | Required | Description |
|----------|----------|-------------|
| `PB_URL` | No | PocketBase URL (default: https://prompt-factory-pb.readclarito.com) |
| `PB_EMAIL` | Yes | Superuser email (D-09: server-to-server, not user JWT) |
| `PB_PASSWORD` | Yes | Superuser password |
| `OPENAI_API_KEY` | Yes | OpenAI API key |
| `CONTAINER_NAME` | No | Docker container name (default: nlcuerhphhsx5colix4qteam-222213739139) |
| `APP_URL` | No | App health check URL (default: http://localhost:3050) |
| `MAX_REFS_PER_TYPE` | No | WR-02: max refs per type (default: 120) |
| `MAX_TOTAL_INPUT_CHARS` | No | WR-02: total char budget (default: 60000) |
| `MAX_PROMPT_TOKENS` | No | WR-02: token guard (default: 90000) |
