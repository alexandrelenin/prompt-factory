#!/usr/bin/env bash
# deploy/backup/drill-restore.sh — Drill de restore do PocketBase de PRODUÇÃO, 100% local.
#
# ONDE RODA: artur-1 (onde estão as cópias off-site). NÃO toca o Contabo nem a prod:
#   usa só o zip local, sobe um PB temporário em docker preso a 127.0.0.1 e apaga tudo no fim.
#
# USO:
#   drill-restore.sh                 # zip mais recente de ~/backups/prompt-factory/daily
#   drill-restore.sh /caminho/x.zip  # zip específico
#
# O QUE VALIDA:
#   A. unzip -t do zip e presença de data.db;
#   B. PRAGMA integrity_check = ok e contagem de registros por collection (sqlite, direto no arquivo);
#   C. o PB 0.38.2 sobe em cima desse pb_data (/api/health 200);
#   D. a API do PB devolve, para cada collection base/auth não-sistema, o MESMO totalItems que o
#      sqlite contou, e `personas` tem > 0 registros. (As `_*` ficam de fora: o próprio login do
#      drill grava em `_authOrigins`.)
#   (Não dá para medir "frescor" pelo campo `updated`: a maioria das collections deste app não tem
#   created/updated. Compare o total de registros entre zips de dias diferentes.)
#
# ISOLAMENTO: container `pf-drill-<ts>-<pid>` + porta livre em 127.0.0.1 + pb_data num mktemp -d.
#   Superuser do drill é criado com senha aleatória, só em memória, dentro da cópia descartável.
#   trap EXIT remove container e diretório mesmo em falha.
#
# EXIT CODES: 0 PASS · 1 FAIL

set -euo pipefail

PB_IMAGE="ghcr.io/coollabsio/pocketbase:0.38.2"   # mesma imagem pinada da prod
BACKUP_DIR="${PF_BACKUP_DEST:-${HOME}/backups/prompt-factory}/daily"
ZIP="${1:-}"
if [ -z "$ZIP" ]; then
  ZIP=$(ls -1 "$BACKUP_DIR"/@auto_pb_backup_*.zip 2>/dev/null | sort | tail -1 || true)
fi
[ -n "$ZIP" ] && [ -f "$ZIP" ] || { echo "FAIL: nenhum zip encontrado (${BACKUP_DIR})"; exit 1; }

NAME="pf-drill-$(date -u +%Y%m%d%H%M%S)-$$"
WORK=$(mktemp -d "/tmp/${NAME}.XXXX")
cleanup() {
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  rm -rf "$WORK" 2>/dev/null || docker run --rm -v "$WORK":/w --entrypoint /bin/sh "$PB_IMAGE" -c 'rm -rf /w/*' >/dev/null 2>&1 || true
  rm -rf "$WORK" 2>/dev/null || true
  if docker ps -a --format '{{.Names}}' | grep -qx "$NAME" || [ -e "$WORK" ]; then
    echo "WARN: sobrou lixo do drill: container=$NAME dir=$WORK"
  else
    echo "Cleanup: container ${NAME} e ${WORK} removidos"
  fi
}
trap cleanup EXIT

echo "=== Drill de restore PB (local, artur-1) ==="
echo "Zip:       $ZIP ($(stat -c %s "$ZIP") bytes)"
echo "Container: $NAME"

# ── A. integridade do zip ───────────────────────────────────────────────────
unzip -tq "$ZIP" >/dev/null || { echo "FAIL: unzip -t"; exit 1; }
mkdir -p "$WORK/pb_data"
unzip -q "$ZIP" -d "$WORK/pb_data"
[ -f "$WORK/pb_data/data.db" ] || { echo "FAIL: zip sem data.db"; exit 1; }
echo "A. unzip -t ok, data.db presente"

# ── B. sqlite: integrity_check + contagens ──────────────────────────────────
COUNTS_JSON=$(python3 - "$WORK/pb_data/data.db" <<'PY'
import sqlite3, sys, json
con = sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True)
ic = con.execute("PRAGMA integrity_check").fetchone()[0]
cols = [r[0] for r in con.execute(
    "SELECT name FROM _collections WHERE type IN ('base','auth') ORDER BY name")]
counts = {c: con.execute(f'SELECT COUNT(*) FROM "{c}"').fetchone()[0] for c in cols}
print(json.dumps({"integrity": ic, "counts": counts}))
PY
)
INTEGRITY=$(python3 -c 'import json,sys;print(json.load(sys.stdin)["integrity"])' <<< "$COUNTS_JSON")
[ "$INTEGRITY" = "ok" ] || { echo "FAIL: PRAGMA integrity_check: $INTEGRITY"; exit 1; }
echo "B. PRAGMA integrity_check: ok"
python3 -c '
import json,sys
d=json.load(sys.stdin)
print("   total de registros (collections nao-sistema):", sum(v for k,v in d["counts"].items() if not k.startswith("_")))
for k,v in d["counts"].items(): print(f"   {k:32s} {v}")' <<< "$COUNTS_JSON"

# ── C. sobe PB temporário em cima da cópia ──────────────────────────────────
PORT=""
for p in $(seq 18090 18190); do
  if ! (exec 3<>"/dev/tcp/127.0.0.1/$p") 2>/dev/null; then PORT=$p; break; fi
done
[ -n "$PORT" ] || { echo "FAIL: sem porta livre 18090-18190"; exit 1; }

docker run -d --name "$NAME" --user "$(id -u):$(id -g)" \
  -p "127.0.0.1:${PORT}:8080" \
  -v "$WORK/pb_data:/app/pb_data" \
  "$PB_IMAGE" >/dev/null
URL="http://127.0.0.1:${PORT}"

HEALTHY=false
for _ in $(seq 1 30); do
  if curl -fs --max-time 2 "$URL/api/health" >/dev/null 2>&1; then HEALTHY=true; break; fi
  sleep 1
done
[ "$HEALTHY" = true ] || { echo "FAIL: PB não ficou healthy"; docker logs "$NAME" 2>&1 | tail -20; exit 1; }
echo "C. PB ${PB_IMAGE} healthy em ${URL}"

# ── D. contagem via API == contagem sqlite ──────────────────────────────────
DRILL_EMAIL="drill-$$@example.invalid"
DRILL_PASS="$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24)Aa1"
docker exec "$NAME" /app/pocketbase superuser upsert "$DRILL_EMAIL" "$DRILL_PASS" --dir /app/pb_data >/dev/null
TOKEN=""
for _ in 1 2 3 4 5; do
  TOKEN=$(curl -fs -X POST "$URL/api/collections/_superusers/auth-with-password" \
    -H 'Content-Type: application/json' \
    -d "{\"identity\":\"${DRILL_EMAIL}\",\"password\":\"${DRILL_PASS}\"}" \
    | python3 -c 'import json,sys;print(json.load(sys.stdin)["token"])' 2>/dev/null || true)
  [ -n "$TOKEN" ] && break
  sleep 2
done
[ -n "$TOKEN" ] || { echo "FAIL: auth no PB temporário"; exit 1; }

FAILS=0
while IFS=$'\t' read -r col expected; do
  got=$(curl -fs "$URL/api/collections/${col}/records?perPage=1&skipTotal=0" -H "Authorization: ${TOKEN}" \
    | python3 -c 'import json,sys;print(json.load(sys.stdin)["totalItems"])' 2>/dev/null || echo "ERR")
  if [ "$got" = "$expected" ]; then st=ok; else st=DIVERGE; FAILS=$((FAILS+1)); fi
  printf '   %-32s sqlite=%-6s api=%-6s %s\n' "$col" "$expected" "$got" "$st"
done < <(python3 -c '
import json,sys
for k,v in json.load(sys.stdin)["counts"].items():
    if not k.startswith("_"): print(f"{k}\t{v}")' <<< "$COUNTS_JSON")
[ "$FAILS" -eq 0 ] || { echo "FAIL: ${FAILS} collection(s) com contagem divergente"; exit 1; }

PERSONAS=$(python3 -c 'import json,sys;print(json.load(sys.stdin)["counts"].get("personas",0))' <<< "$COUNTS_JSON")
[ "$PERSONAS" -gt 0 ] || { echo "FAIL: personas vazia"; exit 1; }
echo "D. contagens API == sqlite em todas as collections; personas=${PERSONAS}"

echo "=== DRILL PASS ==="
