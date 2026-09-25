# deploy/refresh — REF-01: Weekly Style-Guide Refresh

> **Estado (2026-09-25): QUEBRADO desde 2026-06-14 e mal-direcionado.** No druska o cron roda
> domingo 05:00 (hora local) e falha na autenticação toda semana: o `.env` instalado ainda aponta
> `PB_URL` para o domínio morto `pb.institutosintonia.com.br`. Mesmo consertado, o `docker cp` vai
> para o container do **staging** (`nlcuerhphhsx5colix4qteam-…`, com sufixo velho no `.env`), nunca
> para a prod, e qualquer deploy sobrescreve o arquivo com o `src/lib/competitor-style-guide.json`
> da imagem (ver `Dockerfile`). O redesenho está no TODO-DEPLOY-01 (`CLAUDE.md`).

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
