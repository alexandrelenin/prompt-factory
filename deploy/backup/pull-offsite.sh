#!/usr/bin/env bash
# deploy/backup/pull-offsite.sh — Pull off-site dos backups do PocketBase de PRODUÇÃO.
#
# ONDE RODA: artur-1 (rede de casa), usuário alex, via cron.
#   O Contabo não tem Tailscale e o artur-1 não é alcançável de fora, então quem
#   PUXA é o artur-1. Nada roda no Contabo além do rrsync forçado pela chave.
#
# O QUE FAZ:
#   1. rsync (read-only) dos `@auto_pb_backup_*.zip` gerados pelo backup NATIVO do PB
#      (cron diário 03:00 UTC, retenção 7 na origem) para $DEST/daily/.
#   2. Valida cada zip novo: `unzip -t` ok, contém data.db, tamanho == origem.
#   3. Retenção local: 7 diários + 4 semanais (o mais recente de cada semana ISO,
#      hardlink em $DEST/weekly/).
#   4. Falha se o backup mais novo tiver mais de $MAX_AGE_H horas (backup nativo parado).
#
#   A retenção só toca arquivos `@auto_pb_backup_*`. Os `pb_daily_*` antigos (vindos do
#   esquema aposentado druska→artur) ficam intocados em daily/ e weekly/.
#
# ACESSO (Contabo, /root/.ssh/authorized_keys):
#   command="/usr/bin/rrsync -ro <BACKUP_DIR>",restrict ssh-ed25519 ... pf-backup-pull@artur
#   => a chave só lista/lê aquele diretório; sem shell, sem escrita, sem forwarding.
#   Caminhos remotos são relativos a <BACKUP_DIR> (por isso o "/" em REMOTE).
#
# INSTALAÇÃO (artur-1): ver RUNBOOK.md §"Instalação".
#   30 0 * * * $HOME/backups/prompt-factory/bin/pull-offsite.sh >/dev/null 2>&1
#   (00:30 America/New_York = 04:30 UTC no verão / 05:30 UTC no inverno)
#
# EXIT CODES: 0 PASS · 1 FAIL (detalhe em $LOG)

set -euo pipefail

REMOTE_HOST="${PF_REMOTE_HOST:-82.197.64.29}"
REMOTE="root@${REMOTE_HOST}:/"
SSH_KEY="${HOME}/.ssh/pf-backup-pull"
KNOWN_HOSTS="${HOME}/.ssh/known_hosts_pf_backup"
DEST="${PF_BACKUP_DEST:-${HOME}/backups/prompt-factory}"
LOG="${DEST}/logs/pull-offsite.log"
PATTERN='@auto_pb_backup_*.zip'
DAILY_KEEP=7
WEEKLY_KEEP=4
MAX_AGE_H=36

mkdir -p "${DEST}/daily" "${DEST}/weekly" "${DEST}/logs"

log() { echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $*" >> "$LOG"; }
fail() { log "FAIL $*"; echo "FAIL $*" >&2; exit 1; }
trap 'log "FAIL saida inesperada (codigo $?, linha $LINENO)"' ERR

# Um run por vez.
exec 9>"${DEST}/logs/.pull-offsite.lock"
flock -n 9 || fail "outra execução em andamento"

[ -f "$SSH_KEY" ] || fail "chave não encontrada: $SSH_KEY"
[ -f "$KNOWN_HOSTS" ] || fail "known_hosts dedicado não encontrado: $KNOWN_HOSTS"

SSH_CMD="ssh -i ${SSH_KEY} -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile=${KNOWN_HOSTS} -o ConnectTimeout=20"

log "INFO inicio pull de ${REMOTE_HOST}"

# ── 1. Lista remota (nome + tamanho) ────────────────────────────────────────
LISTING=$(rsync -e "$SSH_CMD" --timeout=60 --list-only \
  --include="$PATTERN" --exclude='*' "$REMOTE" 2>&1) \
  || fail "rsync --list-only falhou: $(echo "$LISTING" | tail -1)"
# formato: perms size date time name  (size pode vir com separador de milhar)
declare -A RSIZE=()
while read -r _ size _ _ name; do
  [[ "$name" == @auto_pb_backup_*.zip ]] || continue
  RSIZE["$name"]="${size//[.,]/}"
done <<< "$LISTING"
[ "${#RSIZE[@]}" -gt 0 ] || fail "nenhum ${PATTERN} na origem"

# ── 2. Pull (só o que ainda não temos) ──────────────────────────────────────
OUT=$(rsync -e "$SSH_CMD" --timeout=300 -rt --ignore-existing --partial-dir=.rsync-partial \
  --include="$PATTERN" --exclude='*' --out-format='%n' "$REMOTE" "${DEST}/daily/" 2>&1) \
  || fail "rsync pull falhou: $(echo "$OUT" | tail -1)"
NEW=$(printf '%s\n' "$OUT" | grep -E '^@auto_pb_backup_.*\.zip$' || true)

# ── 3. Validação dos novos ──────────────────────────────────────────────────
for f in $NEW; do
  p="${DEST}/daily/${f}"
  lsize=$(stat -c %s "$p")
  [ "$lsize" = "${RSIZE[$f]:-x}" ] || { rm -f "$p"; fail "tamanho difere em $f (local $lsize, origem ${RSIZE[$f]:-?}) — removido local"; }
  unzip -tq "$p" >/dev/null 2>&1 || { rm -f "$p"; fail "unzip -t falhou em $f — removido local"; }
  unzip -l "$p" | grep -qE '[[:space:]]data\.db$' || fail "$f não contém data.db"
  log "PASS novo $f ($lsize bytes, unzip -t ok, tamanho == origem)"
done
[ -n "$NEW" ] || log "INFO nada novo na origem"

# ── 4. Retenção diária (ordem pelo timestamp no nome) ───────────────────────
shopt -s nullglob
list_auto() { local d="$1" f; for f in "$d"/@auto_pb_backup_*.zip; do basename "$f"; done | sort; }
mapfile -t DAILY < <(list_auto "${DEST}/daily")
if [ "${#DAILY[@]}" -gt "$DAILY_KEEP" ]; then
  for f in "${DAILY[@]:0:${#DAILY[@]}-DAILY_KEEP}"; do
    rm -f -- "${DEST}/daily/${f}"; log "INFO rotacao diaria removeu $f"
  done
  DAILY=("${DAILY[@]: -DAILY_KEEP}")
fi
[ "${#DAILY[@]}" -gt 0 ] || fail "daily/ ficou sem nenhum ${PATTERN}"

# ── 5. Semanal: 1 por semana ISO (o mais recente dela), keep WEEKLY_KEEP ───
ts_of() { local s="${1##*_}"; s="${s%.zip}"; echo "${s:0:8}"; }   # YYYYMMDD
week_of() { date -u -d "$(ts_of "$1")" +%G-W%V; }
for f in "${DAILY[@]}"; do
  w=$(week_of "$f")
  newest_in_week=""
  for g in "${DAILY[@]}"; do
    if [ "$(week_of "$g")" = "$w" ]; then newest_in_week="$g"; fi   # DAILY já está ordenado
  done
  [ "$f" = "$newest_in_week" ] || continue
  if [ ! -e "${DEST}/weekly/${f}" ]; then
    # remove versões anteriores da mesma semana e liga a mais nova
    for old in $(list_auto "${DEST}/weekly"); do
      if [ "$(week_of "$old")" = "$w" ]; then rm -f -- "${DEST}/weekly/${old}"; log "INFO semanal ${w}: substitui ${old}"; fi
    done
    ln -f "${DEST}/daily/${f}" "${DEST}/weekly/${f}"
    log "INFO semanal ${w}: ${f}"
  fi
done
mapfile -t WEEKLY < <(list_auto "${DEST}/weekly")
if [ "${#WEEKLY[@]}" -gt "$WEEKLY_KEEP" ]; then
  for f in "${WEEKLY[@]:0:${#WEEKLY[@]}-WEEKLY_KEEP}"; do
    rm -f -- "${DEST}/weekly/${f}"; log "INFO rotacao semanal removeu $f"
  done
fi

# ── 6. Frescor ──────────────────────────────────────────────────────────────
NEWEST="${DAILY[-1]}"
s="${NEWEST##*_}"; s="${s%.zip}"   # YYYYMMDDHHMMSS (UTC)
newest_epoch=$(date -u -d "${s:0:8} ${s:8:2}:${s:10:2}:${s:12:2}" +%s)
age_h=$(( ($(date -u +%s) - newest_epoch) / 3600 ))
[ "$age_h" -le "$MAX_AGE_H" ] || fail "backup mais novo ($NEWEST) tem ${age_h}h (> ${MAX_AGE_H}h) — backup nativo do PB parou?"

log "PASS ok: ${#DAILY[@]} diarios, mais novo ${NEWEST} (${age_h}h)"
exit 0
