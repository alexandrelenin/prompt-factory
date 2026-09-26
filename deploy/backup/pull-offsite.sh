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
#   2. Valida TODOS os `@auto_pb_backup_*.zip` locais (daily/ e weekly/) a cada execução,
#      não só os recém-baixados: nome com timestamp, `unzip -t` ok, `data.db` na raiz do zip
#      com cabeçalho SQLite e, se o arquivo ainda existe na origem, tamanho == origem.
#      Arquivo que falha em QUALQUER check vai para $DEST/quarantine/ (sai de daily/, então
#      o próximo rsync baixa de novo enquanto a origem ainda o tiver) e o run termina em FAIL.
#   3. Retenção local: 7 diários + 4 semanais (o mais recente de cada semana ISO,
#      hardlink em $DEST/weekly/). Só conta arquivos que passaram na validação.
#   4. Falha se o backup VÁLIDO mais novo tiver mais de $MAX_AGE_H horas.
#
#   A retenção só toca arquivos `@auto_pb_backup_*`. Os `pb_daily_*` antigos (vindos do
#   esquema aposentado druska→artur) ficam intocados em daily/ e weekly/.
#
# ALERTA: em FAIL (inclusive saída inesperada) roda $PF_ALERT_CMD, se definido, com a mensagem
#   em $1 e em $PF_ALERT_MSG. Pode vir do ambiente ou de $DEST/alert.env (lido se existir), p.ex.:
#     PF_ALERT_CMD='curl -fsS -m 20 -d "$PF_ALERT_MSG" https://ntfy.sh/<topico>'
#   Sem ele, o FAIL fica só no log e em $DEST/logs/last-status. Falha do próprio alerta é logada.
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
# EXIT CODES: 0 PASS · 1 FAIL (detalhe em $LOG e em $DEST/logs/last-status)

set -Eeuo pipefail

REMOTE_HOST="${PF_REMOTE_HOST:-82.197.64.29}"
REMOTE="root@${REMOTE_HOST}:/"
SSH_KEY="${HOME}/.ssh/pf-backup-pull"
KNOWN_HOSTS="${HOME}/.ssh/known_hosts_pf_backup"
DEST="${PF_BACKUP_DEST:-${HOME}/backups/prompt-factory}"
LOG="${DEST}/logs/pull-offsite.log"
STATUS="${DEST}/logs/last-status"
QUAR="${DEST}/quarantine"
PATTERN='@auto_pb_backup_*.zip'
NAME_RE='^@auto_pb_backup_.*_([0-9]{14})\.zip$'   # timestamp UTC YYYYMMDDHHMMSS no fim
DAILY_KEEP=7
WEEKLY_KEEP=4
QUAR_KEEP=10
MAX_AGE_H=36

PF_ALERT_CMD="${PF_ALERT_CMD:-}"

# log/status/alerta nunca podem derrubar o script (disco cheio, diretório sumido): o FAIL tem que
# chegar ao alerta mesmo quando nada mais pode ser gravado. Também vai para o syslog (logger).
log() { { echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $*" >> "$LOG"; } 2>/dev/null || true; }
alert() {
  [ -n "$PF_ALERT_CMD" ] || return 0
  local msg="[pf-backup artur-1] $*"
  PF_ALERT_MSG="$msg" timeout 30 bash -c "$PF_ALERT_CMD" _ "$msg" >/dev/null 2>&1 \
    || log "WARN alerta falhou (PF_ALERT_CMD saiu != 0)"
}
FINISHED=false
fail() {
  FINISHED=true
  log "FAIL $*"
  { echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) FAIL $*" > "$STATUS"; } 2>/dev/null || true
  logger -t pf-backup-pull "FAIL $*" 2>/dev/null || true
  echo "FAIL $*" >&2
  alert "FAIL $*"
  exit 1
}
on_err() {
  local code=$? line=$1
  "$FINISHED" && return 0
  fail "saida inesperada (codigo ${code}, linha ${line}: ${BASH_COMMAND})"
}
# Instalado antes de qualquer coisa que possa falhar (mkdir, alert.env).
trap 'on_err $LINENO' ERR

mkdir -p "${DEST}/daily" "${DEST}/weekly" "${DEST}/logs" "$QUAR" \
  || fail "não consegui criar os diretórios em ${DEST} (disco cheio? permissão?)"

if [ -f "${DEST}/alert.env" ]; then
  # shellcheck disable=SC1091
  . "${DEST}/alert.env" || fail "erro ao carregar ${DEST}/alert.env"
  PF_ALERT_CMD="${PF_ALERT_CMD:-}"
fi

# Um run por vez.
exec 9>"${DEST}/logs/.pull-offsite.lock" || fail "não consegui abrir o lock em ${DEST}/logs"
flock -n 9 || fail "outra execução em andamento"

# Ferramenta faltando faria todo zip "falhar" na validação e ir para a quarentena. Checa antes.
for c in rsync ssh unzip flock stat timeout date; do
  command -v "$c" >/dev/null 2>&1 || fail "comando ausente no host: $c"
done
[ -f "$SSH_KEY" ] || fail "chave não encontrada: $SSH_KEY"
[ -f "$KNOWN_HOSTS" ] || fail "known_hosts dedicado não encontrado: $KNOWN_HOSTS"

SSH_CMD="ssh -i ${SSH_KEY} -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile=${KNOWN_HOSTS} -o ConnectTimeout=20"

log "INFO inicio pull de ${REMOTE_HOST}"
ERRORS=()

# ── 1. Pull (só o que ainda não temos em daily/) ────────────────────────────
OUT=$(rsync -e "$SSH_CMD" --timeout=300 -rt --ignore-existing --partial-dir=.rsync-partial \
  --include="$PATTERN" --exclude='*' --out-format='%n' "$REMOTE" "${DEST}/daily/" 2>&1) \
  || fail "rsync pull falhou: $(echo "$OUT" | tail -1)"
mapfile -t NEW < <(printf '%s\n' "$OUT" | grep -E '^@auto_pb_backup_.*\.zip$' || true)
for f in "${NEW[@]}"; do log "INFO baixado $f"; done
[ "${#NEW[@]}" -gt 0 ] || log "INFO nada novo na origem"

# ── 2. Lista remota (nome + tamanho), DEPOIS do pull ────────────────────────
# (Depois, para o tamanho de referência ser o do mesmo arquivo que acabou de chegar.)
LISTING=$(rsync -e "$SSH_CMD" --timeout=60 --list-only \
  --include="$PATTERN" --exclude='*' "$REMOTE" 2>&1) \
  || fail "rsync --list-only falhou: $(echo "$LISTING" | tail -1)"
# formato: perms size date time name  (size pode vir com separador de milhar)
declare -A RSIZE=()
while read -r _ size _ _ name; do
  [[ "$name" == @auto_pb_backup_*.zip ]] || continue
  RSIZE["$name"]="${size//[.,]/}"
done <<< "$LISTING"
[ "${#RSIZE[@]}" -gt 0 ] || ERRORS+=("nenhum ${PATTERN} na origem (backup nativo do PB desligado ou diretório errado?)")

# ── 3. Validação de TODOS os locais; quem falha vai para a quarentena ───────
is_new() { local x; for x in "${NEW[@]}"; do [ "$x" = "$1" ] && return 0; done; return 1; }
# Ecoa o motivo da falha (vazio = válido).
check_zip() {
  local p="$1" f; f=$(basename "$p")
  [[ "$f" =~ $NAME_RE ]] || { echo "nome sem timestamp YYYYMMDDHHMMSS"; return; }
  local ts="${BASH_REMATCH[1]}" iso
  iso=$(date -u -d "${ts:0:8} ${ts:8:2}:${ts:10:2}:${ts:12:2}" +%Y%m%d%H%M%S 2>/dev/null || true)
  [ "$iso" = "$ts" ] || { echo "timestamp impossível no nome ($ts)"; return; }
  # O PB nomeia pelo horário UTC de criação: nome no futuro (> 1 h de folga de relógio) viraria o
  # "mais novo" para sempre, com idade negativa, e mascararia a falta de backup recente.
  local ts_epoch; ts_epoch=$(date -u -d "${ts:0:8} ${ts:8:2}:${ts:10:2}:${ts:12:2}" +%s)
  [ "$ts_epoch" -le $(( $(date -u +%s) + 3600 )) ] || { echo "timestamp no futuro ($ts)"; return; }
  if [ -n "${RSIZE[$f]+x}" ]; then
    local lsize; lsize=$(stat -c %s "$p")
    [ "$lsize" = "${RSIZE[$f]}" ] || { echo "tamanho difere (local $lsize, origem ${RSIZE[$f]})"; return; }
  elif [ "$2" = daily ] && is_new "$f"; then
    echo "recém-baixado mas ausente da listagem da origem (sem tamanho de referência)"; return
  fi
  unzip -tq "$p" >/dev/null 2>&1 || { echo "unzip -t falhou"; return; }
  unzip -Z1 "$p" 2>/dev/null | grep -qx 'data.db' || { echo "sem data.db na raiz do zip"; return; }
  local magic; magic=$(unzip -p "$p" data.db 2>/dev/null | head -c 15 || true)
  [ "$magic" = "SQLite format 3" ] || { echo "data.db sem cabeçalho SQLite"; return; }
}
quarantine() {
  local p="$1" why="$2" f; f=$(basename "$p")
  local q; q="${QUAR}/${f}.$(date -u +%Y%m%dT%H%M%SZ).$(basename "$(dirname "$p")")"
  mv -f -- "$p" "$q"
  log "FAIL invalido $(basename "$(dirname "$p")")/$f: ${why} — movido para quarantine/$(basename "$q")"
  ERRORS+=("$(basename "$(dirname "$p")")/$f invalido: ${why}")
}
shopt -s nullglob
for dir in daily weekly; do
  for p in "${DEST}/${dir}"/@auto_pb_backup_*.zip; do
    why=$(check_zip "$p" "$dir")
    if [ -n "$why" ]; then quarantine "$p" "$why"
    elif [ "$dir" = daily ] && is_new "$(basename "$p")"; then
      log "PASS novo $(basename "$p") ($(stat -c %s "$p") bytes, unzip -t ok, data.db SQLite, tamanho == origem)"
    fi
  done
done
# quarentena não cresce sem limite
mapfile -t QFILES < <(ls -1t "$QUAR" 2>/dev/null || true)
if [ "${#QFILES[@]}" -gt "$QUAR_KEEP" ]; then
  for f in "${QFILES[@]:$QUAR_KEEP}"; do rm -f -- "${QUAR}/${f}"; log "INFO quarentena: removeu $f (keep ${QUAR_KEEP})"; done
fi

# ── 4. Retenção diária (ordem pelo timestamp no nome; só válidos restam aqui) ─
ts_of() { [[ "$1" =~ $NAME_RE ]] && echo "${BASH_REMATCH[1]}"; }   # YYYYMMDDHHMMSS
mapfile -t DAILY < <(for f in "${DEST}/daily"/@auto_pb_backup_*.zip; do f=$(basename "$f"); echo "$(ts_of "$f") $f"; done | sort | cut -d' ' -f2-)
if [ "${#DAILY[@]}" -gt "$DAILY_KEEP" ]; then
  for f in "${DAILY[@]:0:${#DAILY[@]}-DAILY_KEEP}"; do
    rm -f -- "${DEST}/daily/${f}"; log "INFO rotacao diaria removeu $f"
  done
  DAILY=("${DAILY[@]: -DAILY_KEEP}")
fi
[ "${#DAILY[@]}" -gt 0 ] || fail "daily/ sem nenhum ${PATTERN} válido${ERRORS:+ — ${ERRORS[*]}}"

# ── 5. Semanal: 1 por semana ISO (o mais recente dela), keep WEEKLY_KEEP ───
week_of() { local s; s=$(ts_of "$1"); date -u -d "${s:0:8}" +%G-W%V; }
declare -A WEEK=()
for f in "${DAILY[@]}"; do WEEK["$f"]=$(week_of "$f"); done
for f in "${DAILY[@]}"; do
  w="${WEEK[$f]}"
  newest_in_week=""
  for g in "${DAILY[@]}"; do
    if [ "${WEEK[$g]}" = "$w" ]; then newest_in_week="$g"; fi   # DAILY está ordenado
  done
  [ "$f" = "$newest_in_week" ] || continue
  if [ ! -e "${DEST}/weekly/${f}" ]; then
    # remove versões anteriores da mesma semana e liga a mais nova
    for p in "${DEST}/weekly"/@auto_pb_backup_*.zip; do
      old=$(basename "$p")
      if [ "$(week_of "$old")" = "$w" ]; then rm -f -- "$p"; log "INFO semanal ${w}: substitui ${old}"; fi
    done
    ln -f "${DEST}/daily/${f}" "${DEST}/weekly/${f}"
    log "INFO semanal ${w}: ${f}"
  fi
done
mapfile -t WEEKLY < <(for f in "${DEST}/weekly"/@auto_pb_backup_*.zip; do f=$(basename "$f"); echo "$(ts_of "$f") $f"; done | sort | cut -d' ' -f2-)
if [ "${#WEEKLY[@]}" -gt "$WEEKLY_KEEP" ]; then
  for f in "${WEEKLY[@]:0:${#WEEKLY[@]}-WEEKLY_KEEP}"; do
    rm -f -- "${DEST}/weekly/${f}"; log "INFO rotacao semanal removeu $f"
  done
fi

# ── 6. Frescor (sobre o mais novo VÁLIDO) ───────────────────────────────────
NEWEST="${DAILY[-1]}"
s=$(ts_of "$NEWEST")
newest_epoch=$(date -u -d "${s:0:8} ${s:8:2}:${s:10:2}:${s:12:2}" +%s)
age_h=$(( ($(date -u +%s) - newest_epoch) / 3600 ))
[ "$age_h" -le "$MAX_AGE_H" ] || ERRORS+=("backup válido mais novo ($NEWEST) tem ${age_h}h (> ${MAX_AGE_H}h) — backup nativo do PB parou?")

if [ "${#ERRORS[@]}" -gt 0 ]; then
  msg=""; for e in "${ERRORS[@]}"; do msg+="${msg:+ | }$e"; done
  fail "$msg"
fi

FINISHED=true
log "PASS ok: ${#DAILY[@]} diarios, mais novo ${NEWEST} (${age_h}h)"
echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) PASS ${#DAILY[@]} diarios, mais novo ${NEWEST} (${age_h}h)" > "$STATUS"
exit 0
