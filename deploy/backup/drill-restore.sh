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
# EXERCITA O MESMO CAMINHO DO RUNBOOK (§Restaurar): o zip entra no PB pela API de backups e é
# restaurado por `POST /api/backups/<key>/restore`, não montado direto como pb_data.
#   A. unzip -t, data.db presente; PRAGMA integrity_check = ok e contagem de registros por
#      collection lidos de uma cópia de REFERÊNCIA extraída à parte (sqlite, read-only);
#   B. sobe um PB 0.38.2 LIMPO (pb_data vazio) e cria um superuser descartável;
#   C. `POST /api/backups/upload` do zip e confere que ele aparece em `GET /api/backups`;
#   D. `POST /api/backups/<key>/restore` → 204; espera o PB reiniciar e voltar com o schema do zip;
#   E. para cada collection base/auth não-sistema, `totalItems` da API == contagem da referência,
#      `personas` > 0, e os arquivos de `storage/` do zip existem no pb_data restaurado.
#      (As `_*` ficam de fora: o login do drill grava em `_authOrigins`.)
#   (Não dá para medir "frescor" pelo campo `updated`: a maioria das collections deste app não tem
#   created/updated. Compare o total de registros entre zips de dias diferentes.)
#
# ISOLAMENTO: container `pf-drill-<ts>-<pid>` + porta livre em 127.0.0.1 + pb_data num mktemp -d.
#   Superuser do drill é criado com senha aleatória, só em memória, dentro da cópia descartável
#   (duas vezes: o restore substitui o banco, inclusive os superusers).
#   trap EXIT remove container e diretório mesmo em falha.
#
# EXIT CODES: 0 PASS · 1 FAIL

set -Eeuo pipefail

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
die() { trap - ERR; echo "FAIL: $*"; docker logs "$NAME" 2>&1 | tail -20 || true; exit 1; }
# Qualquer comando que falhe fora de um teste explícito (curl sem resposta, python, docker) também
# termina em FAIL com o comando e os logs do container, em vez de sair calado pelo set -e.
trap 'die "erro inesperado (codigo $?, linha $LINENO: $BASH_COMMAND)"' ERR

echo "=== Drill de restore PB (local, artur-1, via POST /api/backups/<key>/restore) ==="
echo "Zip:       $ZIP ($(stat -c %s "$ZIP") bytes)"
echo "Container: $NAME"

# ── A. referência: integridade do zip + sqlite ──────────────────────────────
unzip -tq "$ZIP" >/dev/null || die "unzip -t"
mkdir -p "$WORK/ref" "$WORK/pb_data"
unzip -q "$ZIP" -d "$WORK/ref"
[ -f "$WORK/ref/data.db" ] || die "zip sem data.db"
COUNTS_JSON=$(python3 - "$WORK/ref/data.db" <<'PY'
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
[ "$INTEGRITY" = "ok" ] || die "PRAGMA integrity_check: $INTEGRITY"
echo "A. unzip -t ok, data.db presente, PRAGMA integrity_check: ok"
python3 -c '
import json,sys
d=json.load(sys.stdin)
print("   total de registros (collections nao-sistema):", sum(v for k,v in d["counts"].items() if not k.startswith("_")))
for k,v in d["counts"].items(): print(f"   {k:32s} {v}")' <<< "$COUNTS_JSON"
STORAGE_FILES=$(cd "$WORK/ref" && { find storage -type f 2>/dev/null || true; } | sort)
STORAGE_N=$(printf '%s' "$STORAGE_FILES" | grep -c . || true)
rm -rf "$WORK/ref"   # a referência já foi lida; o que vale daqui em diante é o que o PB restaurar

# ── B. PB temporário LIMPO ──────────────────────────────────────────────────
PORT=""
for p in $(seq 18090 18190); do
  if ! (exec 3<>"/dev/tcp/127.0.0.1/$p") 2>/dev/null; then PORT=$p; break; fi
done
[ -n "$PORT" ] || die "sem porta livre 18090-18190"

docker run -d --name "$NAME" --user "$(id -u):$(id -g)" \
  -p "127.0.0.1:${PORT}:8080" \
  -v "$WORK/pb_data:/app/pb_data" \
  "$PB_IMAGE" >/dev/null
URL="http://127.0.0.1:${PORT}"

wait_healthy() {
  local _
  for _ in $(seq 1 "${1:-30}"); do
    if curl -fs --max-time 2 "$URL/api/health" >/dev/null 2>&1; then return 0; fi
    sleep 1
  done
  return 1
}
DRILL_EMAIL="drill-$$@example.invalid"
DRILL_PASS="$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24)Aa1"
# upsert + login; ecoa o token (vazio se não conseguiu)
login() {
  local t="" _
  for _ in $(seq 1 10); do
    docker exec "$NAME" /app/pocketbase superuser upsert "$DRILL_EMAIL" "$DRILL_PASS" --dir /app/pb_data >/dev/null 2>&1 || { sleep 2; continue; }
    t=$(curl -fs -X POST "$URL/api/collections/_superusers/auth-with-password" \
      -H 'Content-Type: application/json' \
      -d "{\"identity\":\"${DRILL_EMAIL}\",\"password\":\"${DRILL_PASS}\"}" \
      | python3 -c 'import json,sys;print(json.load(sys.stdin)["token"])' 2>/dev/null || true)
    [ -n "$t" ] && break
    sleep 2
  done
  echo "$t"
}

wait_healthy 30 || die "PB limpo não ficou healthy"
TOKEN=$(login)
[ -n "$TOKEN" ] || die "auth no PB limpo"
# prova de que está limpo: nenhuma collection do app
if curl -fs "$URL/api/collections/personas" -H "Authorization: ${TOKEN}" >/dev/null 2>&1; then
  die "PB 'limpo' já tem a collection personas — pb_data não estava vazio"
fi
echo "B. PB ${PB_IMAGE} limpo e healthy em ${URL} (sem collections do app)"

# ── C. upload do zip pela API de backups ────────────────────────────────────
UPLOAD="$WORK/upload"; mkdir -p "$UPLOAD"
# nome de upload aceito pelo PB (minúsculas, [a-z0-9_-]); a key é o nome do arquivo
KEY="drill_$(basename "$ZIP" .zip | tr 'A-Z' 'a-z' | tr -c 'a-z0-9_\n-' '_' | sed 's/^_*//').zip"
cp "$ZIP" "$UPLOAD/$KEY"
code=$(curl -s -o "$WORK/upload.out" -w '%{http_code}' -X POST "$URL/api/backups/upload" \
  -H "Authorization: ${TOKEN}" -F "file=@${UPLOAD}/${KEY};type=application/zip")
[ "$code" = "204" ] || die "upload do backup: HTTP ${code} $(head -c 300 "$WORK/upload.out")"
rm -f "$UPLOAD/$KEY"
LISTED=$(curl -fs "$URL/api/backups" -H "Authorization: ${TOKEN}" \
  | python3 -c 'import json,sys;[print(b["key"], b["size"]) for b in json.load(sys.stdin)]')
grep -q "^${KEY} $(stat -c %s "$ZIP")\$" <<< "$LISTED" || die "backup enviado não aparece em GET /api/backups com o mesmo tamanho: ${LISTED}"
echo "C. upload ok: key ${KEY} ($(stat -c %s "$ZIP") bytes) listada em /api/backups"

# ── D. restore pela API (o mesmo comando do RUNBOOK) ────────────────────────
code=$(curl -s -o "$WORK/restore.out" -w '%{http_code}' -X POST "$URL/api/backups/${KEY}/restore" \
  -H "Authorization: ${TOKEN}")
[ "$code" = "204" ] || die "restore: HTTP ${code} $(head -c 300 "$WORK/restore.out")"
echo "D. POST /api/backups/${KEY}/restore → 204; aguardando o PB reiniciar"
# O restore roda em background e reinicia o processo. Espera o schema do zip aparecer.
RESTORED=false
for _ in $(seq 1 60); do
  sleep 2
  wait_healthy 5 || continue
  TOKEN=$(login)   # o restore trocou o banco: o superuser do passo B não existe mais
  [ -n "$TOKEN" ] || continue
  if curl -fs "$URL/api/collections/personas" -H "Authorization: ${TOKEN}" >/dev/null 2>&1; then RESTORED=true; break; fi
done
[ "$RESTORED" = true ] || die "PB não voltou com o schema restaurado em ~2 min"
[ "$(docker inspect -f '{{.State.Running}}' "$NAME")" = true ] || die "container parou depois do restore"
echo "   PB voltou com o schema do backup"

# ── E. API do PB restaurado == referência ───────────────────────────────────
FAILS=0
while IFS=$'\t' read -r col expected; do
  got=$(curl -fs "$URL/api/collections/${col}/records?perPage=1&skipTotal=0" -H "Authorization: ${TOKEN}" \
    | python3 -c 'import json,sys;print(json.load(sys.stdin)["totalItems"])' 2>/dev/null || echo "ERR")
  if [ "$got" = "$expected" ]; then st=ok; else st=DIVERGE; FAILS=$((FAILS+1)); fi
  printf '   %-32s ref=%-6s api=%-6s %s\n' "$col" "$expected" "$got" "$st"
done < <(python3 -c '
import json,sys
for k,v in json.load(sys.stdin)["counts"].items():
    if not k.startswith("_"): print(f"{k}\t{v}")' <<< "$COUNTS_JSON")
[ "$FAILS" -eq 0 ] || die "${FAILS} collection(s) com contagem divergente"

PERSONAS=$(python3 -c 'import json,sys;print(json.load(sys.stdin)["counts"].get("personas",0))' <<< "$COUNTS_JSON")
[ "$PERSONAS" -gt 0 ] || die "personas vazia"

MISSING=0
while IFS= read -r f; do
  [ -n "$f" ] || continue
  [ -f "$WORK/pb_data/$f" ] || { echo "   storage ausente após restore: $f"; MISSING=$((MISSING+1)); }
done <<< "$STORAGE_FILES"
[ "$MISSING" -eq 0 ] || die "${MISSING} arquivo(s) de storage/ não voltaram no restore"
echo "E. contagens API == referência em todas as collections; personas=${PERSONAS}; storage/ ${STORAGE_N} arquivo(s) ok"

echo "=== DRILL PASS ==="
