#!/usr/bin/env bash
set -euo pipefail

die() {
  printf '[ERROR] %s\n' "$*" >&2
  exit 1
}

log() {
  printf '[INFO] %s\n' "$*"
}

compute_sha256() {
  local target="$1" digest=""
  if command -v sha256sum >/dev/null 2>&1; then
    digest="$(sha256sum -- "$target" | awk '{print $1}')"
  elif command -v shasum >/dev/null 2>&1; then
    digest="$(shasum -a 256 -- "$target" | awk '{print $1}')"
  else
    die "Neither sha256sum nor shasum is available."
  fi
  [[ "$digest" =~ ^[0-9a-fA-F]{64}$ ]] || die "Invalid SHA-256 output for $target."
  printf '%s' "$digest"
}

ACTION="${ACTION:-}"
CONFIRM_PHRASE="${CONFIRM_PHRASE:-}"
VPS_MAINTENANCE_DIR="${VPS_MAINTENANCE_DIR:-/var/www/maintenance}"
VPS_HOST="${VPS_HOST:-}"
VPS_USER="${VPS_USER:-}"
VPS_SSH_KEY="${VPS_SSH_KEY:-}"
SSH_BIN="${SSH_BIN:-ssh}"
SCP_BIN="${SCP_BIN:-scp}"

case "$ACTION" in
  preflight|status)
    ;;
  stage)
    [[ "$CONFIRM_PHRASE" == "STAGE" ]] || die "Action 'stage' requires CONFIRM_PHRASE=STAGE."
    ;;
  apply-caddy)
    [[ "$CONFIRM_PHRASE" == "APPLY_CADDY" ]] || die "Action 'apply-caddy' requires CONFIRM_PHRASE=APPLY_CADDY."
    ;;
  enable)
    [[ "$CONFIRM_PHRASE" == "ENABLE_MAINTENANCE" ]] || die "Action 'enable' requires CONFIRM_PHRASE=ENABLE_MAINTENANCE."
    ;;
  disable)
    [[ "$CONFIRM_PHRASE" == "DISABLE_MAINTENANCE" ]] || die "Action 'disable' requires CONFIRM_PHRASE=DISABLE_MAINTENANCE."
    ;;
  *)
    die "Invalid ACTION '${ACTION}'. Allowed: preflight, stage, apply-caddy, status, enable, disable."
    ;;
esac

if [[ ! "$VPS_MAINTENANCE_DIR" =~ ^/[A-Za-z0-9/_-]+$ ]] \
  || [[ "$VPS_MAINTENANCE_DIR" == "/" ]] \
  || [[ "$VPS_MAINTENANCE_DIR" == *".."* ]] \
  || [[ "$VPS_MAINTENANCE_DIR" == *"//"* ]]; then
  die "Invalid VPS_MAINTENANCE_DIR '${VPS_MAINTENANCE_DIR}': must match ^/[A-Za-z0-9/_-]+$, not '/', and contain no '..' or '//'."
fi

[[ -n "$VPS_HOST" ]] || die "VPS_HOST secret is required."
[[ -n "$VPS_USER" ]] || die "VPS_USER secret is required."
[[ -n "$VPS_SSH_KEY" ]] || die "VPS_SSH_KEY secret is required."

if [[ ! "$VPS_HOST" =~ ^[A-Za-z0-9._:-]+$ ]] || [[ "$VPS_HOST" == -* ]]; then
  die "Invalid VPS_HOST format."
fi
if [[ ! "$VPS_USER" =~ ^[A-Za-z0-9._-]+$ ]] || [[ "$VPS_USER" == -* ]]; then
  die "Invalid VPS_USER format."
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MAINT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
HTML_FILE="$MAINT_ROOT/public/maintenance.html"
CADDY_FILE="$MAINT_ROOT/Caddyfile.maintenance.example"
REMOTE_SCRIPT="$SCRIPT_DIR/vps-remote-maintenance.sh"

[[ -f "$REMOTE_SCRIPT" ]] || die "Missing remote maintenance script: $REMOTE_SCRIPT"

HTML_SHA256=""
CADDY_SHA256=""
if [[ "$ACTION" == "preflight" || "$ACTION" == "stage" || "$ACTION" == "apply-caddy" ]]; then
  [[ -f "$CADDY_FILE" ]] || die "Missing Caddyfile example: $CADDY_FILE"
  CADDY_SHA256="$(compute_sha256 "$CADDY_FILE")"
fi
if [[ "$ACTION" == "preflight" || "$ACTION" == "stage" ]]; then
  [[ -f "$HTML_FILE" ]] || die "Missing maintenance HTML asset: $HTML_FILE"
  HTML_SHA256="$(compute_sha256 "$HTML_FILE")"
fi

KEY_FILE=""
REMOTE_TMP=""
REMOTE_TMP_CREATED=0
SSH_OPTS=()

cleanup() {
  local exit_code="${1:-$?}"
  trap - EXIT INT TERM
  if [[ "$REMOTE_TMP_CREATED" -eq 1 && -n "$REMOTE_TMP" && -n "$KEY_FILE" && -f "$KEY_FILE" ]]; then
    "$SSH_BIN" "${SSH_OPTS[@]}" "$VPS_USER@$VPS_HOST" "rm -rf -- '$REMOTE_TMP'" >/dev/null 2>&1 || true
  fi
  if [[ -n "$KEY_FILE" ]]; then
    rm -f -- "$KEY_FILE"
  fi
  exit "$exit_code"
}
trap 'cleanup $?' EXIT
trap 'cleanup 130' INT
trap 'cleanup 143' TERM

KEY_FILE="$(mktemp)"
chmod 600 "$KEY_FILE"
printf '%s\n' "$VPS_SSH_KEY" | tr -d '\r' > "$KEY_FILE"

SSH_OPTS=(
  -o BatchMode=yes
  -o IdentitiesOnly=yes
  -o StrictHostKeyChecking=accept-new
  -o ConnectTimeout=15
  -o ServerAliveInterval=15
  -o ServerAliveCountMax=3
  -i "$KEY_FILE"
)

if [[ "$ACTION" == "preflight" || "$ACTION" == "stage" || "$ACTION" == "apply-caddy" ]]; then
  log "Creating remote staging directory on ${VPS_HOST}"
  REMOTE_TMP="$("$SSH_BIN" "${SSH_OPTS[@]}" "$VPS_USER@$VPS_HOST" "mktemp -d /tmp/wb-maint-XXXXXX")"
  if [[ ! "$REMOTE_TMP" =~ ^/tmp/wb-maint-[A-Za-z0-9._-]+$ ]] || [[ "$REMOTE_TMP" == *".."* ]]; then
    die "Invalid remote temp directory returned by VPS: '${REMOTE_TMP}'"
  fi
  REMOTE_TMP_CREATED=1

  if [[ "$ACTION" == "preflight" ]]; then
    log "Uploading Caddyfile.maintenance.example for read-only validation"
    "$SCP_BIN" "${SSH_OPTS[@]}" "$CADDY_FILE" "$VPS_USER@$VPS_HOST:$REMOTE_TMP/Caddyfile.maintenance.example"
  elif [[ "$ACTION" == "apply-caddy" ]]; then
    log "Uploading Caddyfile.maintenance.example for apply-caddy"
    "$SCP_BIN" "${SSH_OPTS[@]}" "$CADDY_FILE" "$VPS_USER@$VPS_HOST:$REMOTE_TMP/Caddyfile.maintenance.example"
  else
    log "Uploading maintenance.html and Caddyfile.maintenance.example for staging"
    "$SCP_BIN" "${SSH_OPTS[@]}" "$HTML_FILE" "$CADDY_FILE" "$VPS_USER@$VPS_HOST:$REMOTE_TMP/"
  fi
fi

log "Executing remote action '${ACTION}' targeting '${VPS_MAINTENANCE_DIR}' on ${VPS_HOST}"
"$SSH_BIN" "${SSH_OPTS[@]}" "$VPS_USER@$VPS_HOST" \
  "bash -s -- '$ACTION' '$VPS_MAINTENANCE_DIR' '$REMOTE_TMP' '$HTML_SHA256' '$CADDY_SHA256'" \
  < "$REMOTE_SCRIPT"
REMOTE_TMP_CREATED=0
log "Remote action '${ACTION}' completed successfully."
