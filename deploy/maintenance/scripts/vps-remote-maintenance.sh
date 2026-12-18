#!/usr/bin/env bash
set -euo pipefail

ACTION="${1:-}"; MAINT_DIR="${2:-}"; REMOTE_TMP="${3:-}"; HTML_SHA256="${4:-}"; CADDY_SHA256="${5:-}"
CADDYFILE="${CADDYFILE:-/etc/caddy/Caddyfile}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:9001/health}"
STATUS_URL="${STATUS_URL:-https://api.writebuddy.io.vn/_maintenance/status}"
SYSTEMCTL_BIN="${SYSTEMCTL_BIN:-systemctl}"; CURL_BIN="${CURL_BIN:-curl}"
ACTIVE_CADDY_TMP=""

cleanup() {
  local rc=$?; trap - EXIT INT TERM HUP
  if [[ -n "${ACTIVE_CADDY_TMP:-}" ]]; then
    if declare -F write_caddy_dir >/dev/null 2>&1; then
      ( write_caddy_dir rm -f -- "$ACTIVE_CADDY_TMP" ) >/dev/null 2>&1 || true
    else
      rm -f -- "$ACTIVE_CADDY_TMP" >/dev/null 2>&1 || true
    fi
  fi
  if [[ -n "${REMOTE_TMP:-}" && "$REMOTE_TMP" =~ ^/tmp/wb-maint-[A-Za-z0-9._-]+$ && "$REMOTE_TMP" != *".."* ]]; then
    rm -rf -- "$REMOTE_TMP"
  fi
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 143' INT TERM HUP

die() { printf '[REMOTE-ERROR] %s\n' "$*" >&2; exit 1; }
log() { printf '[REMOTE] %s\n' "$*"; }

case "$ACTION" in
  preflight|stage|apply-caddy|status|enable|disable) ;;
  *) die "Invalid remote action: '$ACTION'" ;;
esac
if [[ ! "$MAINT_DIR" =~ ^/[A-Za-z0-9/_-]+$ ]] || [[ "$MAINT_DIR" == "/" ]] || [[ "$MAINT_DIR" == *".."* ]] || [[ "$MAINT_DIR" == *"//"* ]]; then
  die "Invalid maintenance directory: '$MAINT_DIR'"
fi
if [[ -n "$REMOTE_TMP" ]] && { [[ ! "$REMOTE_TMP" =~ ^/tmp/wb-maint-[A-Za-z0-9._-]+$ ]] || [[ "$REMOTE_TMP" == *".."* ]]; }; then
  die "Invalid remote temp directory: '$REMOTE_TMP'"
fi

resolve_caddy_bin() {
  [[ -n "${CADDY_BIN:-}" ]] && { printf '%s' "$CADDY_BIN"; return 0; }
  local c
  if c="$(command -v caddy 2>/dev/null)"; then printf '%s' "$c"; return 0; fi
  for c in /usr/bin/caddy /usr/local/bin/caddy /usr/sbin/caddy; do [[ -x "$c" ]] && { printf '%s' "$c"; return 0; }; done
  return 1
}
CADDY_BIN="$(resolve_caddy_bin || true)"
has_caddy() { [[ -n "$CADDY_BIN" ]] && { [[ -x "$CADDY_BIN" ]] || command -v "$CADDY_BIN" >/dev/null 2>&1; }; }
has_sudo_nopass() { command -v sudo >/dev/null 2>&1 && sudo -n true >/dev/null 2>&1; }
flag_state() { [[ -f "$MAINT_DIR/maintenance.flag" ]] && printf 'ENABLED' || printf 'DISABLED'; }

run_priv() {
  if [[ "$(id -u)" -eq 0 ]]; then "$@"
  elif has_sudo_nopass; then sudo -n "$@"
  else die "Insufficient privileges for user '$(whoami)'; require root or passwordless sudo for: $*"; fi
}
write_maint_dir() {
  if [[ -d "$MAINT_DIR" && -w "$MAINT_DIR" ]]; then "$@"
  elif [[ ! -e "$MAINT_DIR" && -w "$(dirname "$MAINT_DIR")" ]]; then "$@"
  else run_priv "$@"; fi
}
write_caddy_dir() {
  local caddy_dir
  caddy_dir="$(dirname "$CADDYFILE")"
  if [[ -d "$caddy_dir" && -w "$caddy_dir" ]]; then "$@"
  else run_priv "$@"; fi
}
reload_caddy() {
  if [[ "$(id -u)" -eq 0 || "$SYSTEMCTL_BIN" != "systemctl" ]]; then
    "$SYSTEMCTL_BIN" reload caddy
  else
    run_priv "$SYSTEMCTL_BIN" reload caddy
  fi
}
read_caddyfile() {
  if [[ -r "$CADDYFILE" ]] || { [[ "$(id -u)" -eq 0 ]] && [[ -f "$CADDYFILE" ]]; }; then cat "$CADDYFILE"
  elif has_sudo_nopass && sudo -n test -r "$CADDYFILE" 2>/dev/null; then sudo -n cat "$CADDYFILE"
  else return 1; fi
}
validate_caddy_config() {
  local cfg="${1:-$CADDYFILE}"
  has_caddy || return 1
  if "$CADDY_BIN" validate --adapter caddyfile --config "$cfg"; then
    return 0
  fi
  if [[ "$(id -u)" -ne 0 && ( ! -r "$cfg" || "$CADDY_BIN" == /usr/* ) ]] && has_sudo_nopass; then
    run_priv "$CADDY_BIN" validate --adapter caddyfile --config "$cfg"
    return $?
  fi
  return 1
}
adapt_caddy_config() {
  local cfg="${1:-$CADDYFILE}" out=""
  has_caddy || return 1
  if out="$("$CADDY_BIN" adapt --adapter caddyfile --config "$cfg" 2>/dev/null)" && [[ -n "$out" ]]; then
    printf '%s' "$out"; return 0
  fi
  if [[ "$(id -u)" -ne 0 && ( ! -r "$cfg" || "$CADDY_BIN" == /usr/* ) ]] && has_sudo_nopass \
    && out="$(run_priv "$CADDY_BIN" adapt --adapter caddyfile --config "$cfg" 2>/dev/null)" && [[ -n "$out" ]]; then
    printf '%s' "$out"; return 0
  fi
  return 1
}
adapt_caddyfile() {
  adapt_caddy_config "$CADDYFILE"
}
caddy_site_block_awk() {
  local mode="$1" input_file="$2" arg3="${3:-}"
  awk -v mode="$mode" -v maint_dir="$arg3" -v block_file="$arg3" '
    BEGIN {
      depth = 0
      in_dq = 0
      in_bt = 0
      in_block = 0
      matches = 0
      bad = 0
      aborted = 0
      prev_top_code = ""
      blk_n = 0
      if (mode == "replace") {
        while ((getline bl < block_file) > 0) {
          blk[++blk_n] = bl
        }
        close(block_file)
        if (blk_n == 0) {
          print "replacement block file is empty" > "/dev/stderr"
          aborted = 1
          exit 2
        }
      }
    }
    {
      raw = $0
      line = raw
      sub(/\r$/, "", line)

      start_depth = depth
      start_in_dq = in_dq
      start_in_bt = in_bt
      closed_block = 0
      code = ""
      n = length(line)

      for (i = 1; i <= n; i++) {
        ch = substr(line, i, 1)
        if (in_dq) {
          code = code ch
          if (ch == "\\" && i < n) {
            i++
            code = code substr(line, i, 1)
          } else if (ch == "\"") {
            in_dq = 0
          }
        } else if (in_bt) {
          code = code ch
          if (ch == "`") {
            in_bt = 0
          }
        } else {
          if (ch == "#" && (i == 1 || substr(line, i - 1, 1) ~ /[ \t]/)) {
            break
          }
          if (in_block && closed_block && ch !~ /[ \t]/) {
            bad = 1
          }
          code = code ch
          if (ch == "\"") {
            in_dq = 1
          } else if (ch == "`") {
            in_bt = 1
          } else if (ch == "{") {
            depth++
          } else if (ch == "}") {
            depth--
            if (depth < 0) {
              bad = 1
            }
            if (in_block && depth == 0) {
              closed_block = 1
            }
          }
        }
      }

      trimmed = code
      sub(/^[ \t]+/, "", trimmed)
      sub(/[ \t]+$/, "", trimmed)

      if (!in_block) {
        if (start_depth == 0 && !start_in_dq && !start_in_bt && trimmed ~ /^(https:\/\/)?api\.writebuddy\.io\.vn[ \t]+\{$/) {
          if (prev_top_code ~ /[,\\]$/) {
            print "multi-line multi-host site header is not supported" > "/dev/stderr"
            bad = 1
            aborted = 1
            exit 2
          }
          matches++
          in_block = 1
          if (mode == "extract") {
            print line
          } else if (mode == "replace") {
            for (k = 1; k <= blk_n; k++) {
              print blk[k]
            }
          }
        } else if (mode == "replace") {
          print raw
        }
      } else {
        if (mode == "extract") {
          out_line = line
          if (!start_in_dq && !start_in_bt && out_line ~ /^[ \t]*root[ \t]+\/var\/www\/maintenance([ \t]|#|$)/) {
            idx = index(out_line, "/var/www/maintenance")
            if (idx > 0) {
              out_line = substr(out_line, 1, idx - 1) maint_dir substr(out_line, idx + length("/var/www/maintenance"))
            }
          }
          print out_line
        }
        if (depth == 0 && !in_dq && !in_bt) {
          in_block = 0
        }
      }

      if (start_depth == 0 && !start_in_dq && !start_in_bt && trimmed != "") {
        prev_top_code = trimmed
      } else if (start_depth > 0 && depth == 0 && !in_dq && !in_bt) {
        prev_top_code = ""
      }
    }
    END {
      if (aborted) {
        exit 2
      }
      if (bad || depth != 0 || in_dq || in_bt || in_block) {
        print "unbalanced braces or unclosed string literal in Caddyfile" > "/dev/stderr"
        exit 2
      }
      if (matches != 1) {
        printf("expected exactly 1 standalone api.writebuddy.io.vn block, found %d\n", matches) > "/dev/stderr"
        exit 2
      }
    }
  ' "$input_file"
}
file_sha256() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum -- "$1" | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then shasum -a 256 -- "$1" | awk '{print $1}'
  else die "Neither sha256sum nor shasum is installed on VPS."; fi
}
verify_sha256() {
  local file_path="$1" expected="$2" label="$3" actual
  [[ -f "$file_path" ]] || die "Uploaded file missing: $label ($file_path)"
  [[ -n "$expected" ]] || die "Expected SHA-256 missing for $label"
  actual="$(file_sha256 "$file_path")"
  [[ "$actual" == "$expected" ]] || die "SHA-256 mismatch for $label: expected=$expected actual=$actual"
  log "SHA-256 verified for $label ($actual)"
}
install_atomic() {
  local src="$1" name="$2" tmp="$MAINT_DIR/.${2}.tmp.$$"
  write_maint_dir cp -- "$src" "$tmp"
  write_maint_dir chmod 0644 -- "$tmp"
  write_maint_dir mv -f -- "$tmp" "$MAINT_DIR/$name"
}

check_caddy_service() {
  if ! command -v "$SYSTEMCTL_BIN" >/dev/null 2>&1; then log "caddy service: systemctl unavailable"; return 0; fi
  local state=""
  if state="$("$SYSTEMCTL_BIN" is-active caddy 2>/dev/null)"; then log "caddy service: $state"
  elif has_sudo_nopass && state="$(sudo -n "$SYSTEMCTL_BIN" is-active caddy 2>/dev/null)"; then log "caddy service: $state"
  else log "caddy service: ${state:-unknown (check sudo or service state)}"; fi
}
probe_url() {
  local label="$1" url="$2" out=""; shift 2
  if ! command -v "$CURL_BIN" >/dev/null 2>&1; then log "probe $label: curl unavailable"; return 0; fi
  if out="$("$CURL_BIN" -sS --max-time 5 ${@+"$@"} -w ' [HTTP %{http_code}]' "$url" 2>&1)"; then
    log "probe $label: $(printf '%s' "$out" | tr '\r\n' ' ' | cut -c1-240)"
    if [[ "$label" == "local-caddy" && "$out" != *'"maintenance":true'* ]]; then
      log 'WARN: local Caddy probe did not return "maintenance":true (verify Caddy reload).'
    fi
  elif [[ "$label" == "local-caddy" ]]; then
    log "WARN: local Caddy probe unreachable (${out:-curl error}); verify Caddy service and reload."
  else
    log "probe $label: unreachable (${out:-curl error})"
  fi
}

do_preflight() {
  log "User: $(whoami) | $(id)"
  if [[ "$(id -u)" -eq 0 ]]; then log "Privilege mode: root"
  elif has_sudo_nopass; then log "Privilege mode: sudo-nopass"
  else log "Privilege mode: no-sudo"; fi
  has_caddy && log "Caddy version ($CADDY_BIN): $("$CADDY_BIN" version 2>&1 || true)" || log "Caddy version: not found"
  check_caddy_service
  [[ -d "$MAINT_DIR" ]] && log "Maintenance dir: $(ls -ld "$MAINT_DIR")" || log "Maintenance dir: $MAINT_DIR does not exist yet"
  log "maintenance.flag: $(flag_state)"

  local caddy_content="" stripped="" total_lines has_flag has_trusted sanitized
  if caddy_content="$(read_caddyfile)"; then
    total_lines="$(printf '%s\n' "$caddy_content" | wc -l | awk '{print $1}')"
    stripped="$(printf '%s\n' "$caddy_content" | sed 's/#.*$//')"
    has_flag="no"; [[ "$stripped" == *"maintenance.flag"* ]] && has_flag="yes"
    has_trusted="no"; [[ "$stripped" == *"trusted_proxies"* ]] && has_trusted="yes"
    log "Caddyfile ($CADDYFILE): lines=$total_lines maintenance.flag=$has_flag trusted_proxies=$has_trusted"
    sanitized="$(printf '%s\n' "$caddy_content" | sed -E 's#(://)[^/@[:space:]]+@#\1***@#g' | { grep -Eiv 'basic_?auth|authorization|token|secret|password|api_key|bearer' || true; })"
    printf '%s\n' "$sanitized" | { grep -E '^[[:space:]]*([^#[:space:]][^#]*\{[[:space:]]*$|reverse_proxy[[:space:]])' || true; } | sed 's/^/[CADDY] /'
    if has_caddy; then
      if "$CADDY_BIN" validate --config "$CADDYFILE" >/dev/null 2>&1; then log "Live Caddyfile validation: PASS"
      elif [[ "$(id -u)" -ne 0 ]] && has_sudo_nopass && run_priv "$CADDY_BIN" validate --config "$CADDYFILE" >/dev/null 2>&1; then log "Live Caddyfile validation: PASS (via sudo)"
      else log "Live Caddyfile validation: WARN/FAILED"; fi
    fi
  else log "Caddyfile ($CADDYFILE): unreadable by $(whoami)"; fi

  local staged_caddy="$REMOTE_TMP/Caddyfile.maintenance.example"
  verify_sha256 "$staged_caddy" "$CADDY_SHA256" "Caddyfile.maintenance.example"
  has_caddy || die "caddy binary not found for validation"
  "$CADDY_BIN" validate --adapter caddyfile --config "$staged_caddy"
  log "Example Caddyfile validation: PASS"
  probe_url "api-health" "$HEALTH_URL"
}

do_stage() {
  verify_sha256 "$REMOTE_TMP/maintenance.html" "$HTML_SHA256" "maintenance.html"
  verify_sha256 "$REMOTE_TMP/Caddyfile.maintenance.example" "$CADDY_SHA256" "Caddyfile.maintenance.example"
  has_caddy || die "caddy binary not found for validation"
  "$CADDY_BIN" validate --adapter caddyfile --config "$REMOTE_TMP/Caddyfile.maintenance.example"
  write_maint_dir mkdir -p -m 0755 -- "$MAINT_DIR"
  write_maint_dir chmod 0755 -- "$MAINT_DIR"
  install_atomic "$REMOTE_TMP/maintenance.html" "maintenance.html"
  install_atomic "$REMOTE_TMP/Caddyfile.maintenance.example" "Caddyfile.maintenance.example"
  log "Staged assets in $MAINT_DIR (Caddyfile untouched). maintenance.flag: $(flag_state)"
}

do_apply_caddy() {
  [[ ! -L "$CADDYFILE" ]] || die "Cannot apply Caddyfile: $CADDYFILE is a symlink (refusing to replace symlink)."
  if [[ "$(id -u)" -ne 0 && ! -e "$CADDYFILE" ]] && has_sudo_nopass && sudo -n test -L "$CADDYFILE" 2>/dev/null; then
    die "Cannot apply Caddyfile: $CADDYFILE is a symlink (refusing to replace symlink)."
  fi
  [[ -f "$MAINT_DIR/maintenance.html" ]] || die "Cannot apply Caddyfile: missing $MAINT_DIR/maintenance.html (run stage first)."
  [[ -n "$REMOTE_TMP" ]] || die "Cannot apply Caddyfile: REMOTE_TMP is required."
  local staged_caddy="$REMOTE_TMP/Caddyfile.maintenance.example"
  verify_sha256 "$staged_caddy" "$CADDY_SHA256" "Caddyfile.maintenance.example"
  has_caddy || die "Cannot apply Caddyfile: caddy binary not found."

  local orig_copy="$REMOTE_TMP/Caddyfile.orig"
  local extracted_block="$REMOTE_TMP/Caddyfile.block"
  local candidate="$REMOTE_TMP/Caddyfile.candidate"

  read_caddyfile > "$orig_copy" || die "Cannot apply Caddyfile: $CADDYFILE is missing or unreadable."
  [[ -s "$orig_copy" ]] || die "Cannot apply Caddyfile: $CADDYFILE is empty."

  caddy_site_block_awk "extract" "$staged_caddy" "$MAINT_DIR" > "$extracted_block" \
    || die "Cannot apply Caddyfile: failed to extract unique api.writebuddy.io.vn block from staged example."
  [[ -s "$extracted_block" ]] || die "Cannot apply Caddyfile: extracted api.writebuddy.io.vn block is empty."

  caddy_site_block_awk "replace" "$orig_copy" "$extracted_block" > "$candidate" \
    || die "Cannot apply Caddyfile: failed to replace unique api.writebuddy.io.vn block in $CADDYFILE."
  [[ -s "$candidate" ]] || die "Cannot apply Caddyfile: generated candidate Caddyfile is empty."

  validate_caddy_config "$candidate" \
    || die "Cannot apply Caddyfile: candidate validation failed (live $CADDYFILE untouched)."
  local adapted=""
  adapted="$(adapt_caddy_config "$candidate")" \
    || die "Cannot apply Caddyfile: candidate caddy adapt failed (live $CADDYFILE untouched)."
  [[ "$adapted" == *"maintenance.flag"* ]] \
    || die "Cannot apply Caddyfile: adapted candidate does not reference maintenance.flag."
  [[ "$adapted" == *"$MAINT_DIR"* ]] \
    || die "Cannot apply Caddyfile: adapted candidate does not reference $MAINT_DIR."

  if cmp -s -- "$orig_copy" "$candidate"; then
    log "Caddyfile already up to date (idempotent)"
    log "maintenance.flag: $(flag_state)"
    check_caddy_service
    probe_url "api-health" "$HEALTH_URL"
    probe_url "local-caddy-status" "$STATUS_URL" --resolve api.writebuddy.io.vn:443:127.0.0.1
    return 0
  fi

  local backup_file="${CADDYFILE}.bak.$(date -u +%Y%m%d-%H%M%S).$$"
  [[ ! -e "$backup_file" ]] || die "Backup file already exists: $backup_file"
  if [[ "$(id -u)" -ne 0 ]] && has_sudo_nopass && sudo -n test -e "$backup_file" 2>/dev/null; then
    die "Backup file already exists: $backup_file"
  fi
  write_caddy_dir cp -p -- "$CADDYFILE" "$backup_file"
  write_caddy_dir test -f "$backup_file" \
    || die "Cannot apply Caddyfile: backup verification failed ($backup_file missing)."
  write_caddy_dir cmp -s -- "$CADDYFILE" "$backup_file" \
    || die "Cannot apply Caddyfile: backup verification failed ($backup_file differs from $CADDYFILE)."
  write_caddy_dir cmp -s -- "$orig_copy" "$backup_file" \
    || die "Live $CADDYFILE changed concurrently during apply-caddy; aborting safely."
  log "Backup created: $backup_file"

  local caddy_dir tmp_live
  caddy_dir="$(dirname "$CADDYFILE")"
  tmp_live="${caddy_dir}/.Caddyfile.tmp.$$"
  ACTIVE_CADDY_TMP="$tmp_live"
  if ! ( write_caddy_dir cp -- "$candidate" "$tmp_live" \
    && { write_caddy_dir chmod --reference="$backup_file" -- "$tmp_live" 2>/dev/null || write_caddy_dir chmod 0644 -- "$tmp_live"; } ); then
    ( write_caddy_dir rm -f -- "$tmp_live" ) >/dev/null 2>&1 || true
    ACTIVE_CADDY_TMP=""
    die "Cannot apply Caddyfile: failed preparing temporary file $tmp_live (backup preserved at $backup_file)."
  fi
  if [[ "$(id -u)" -eq 0 ]]; then
    chown --reference="$backup_file" -- "$tmp_live" 2>/dev/null || true
  fi
  if ! ( write_caddy_dir mv -f -- "$tmp_live" "$CADDYFILE" ); then
    ( write_caddy_dir rm -f -- "$tmp_live" ) >/dev/null 2>&1 || true
    ACTIVE_CADDY_TMP=""
    die "Cannot apply Caddyfile: failed atomic replace of $CADDYFILE (backup preserved at $backup_file)."
  fi
  ACTIVE_CADDY_TMP=""

  local validate_ok=0 reload_ok=0
  if validate_caddy_config "$CADDYFILE"; then
    validate_ok=1
  fi
  if [[ "$validate_ok" -eq 1 ]] && reload_caddy; then
    reload_ok=1
  fi

  if [[ "$validate_ok" -ne 1 || "$reload_ok" -ne 1 ]]; then
    local reason="systemctl reload caddy failed"
    [[ "$validate_ok" -ne 1 ]] && reason="post-write caddy validate failed"
    local rb_tmp="${caddy_dir}/.Caddyfile.rollback.$$"
    ACTIVE_CADDY_TMP="$rb_tmp"
    if ( write_caddy_dir cp -p -- "$backup_file" "$rb_tmp" \
      && write_caddy_dir mv -f -- "$rb_tmp" "$CADDYFILE" \
      && write_caddy_dir cmp -s -- "$CADDYFILE" "$backup_file" ); then
      ACTIVE_CADDY_TMP=""
      if reload_caddy >/dev/null 2>&1; then
        die "${reason}; rolled back $CADDYFILE from $backup_file (caddy reload OK)"
      else
        die "${reason}; rolled back $CADDYFILE from $backup_file (WARN: rollback caddy reload FAILED — inspect caddy service)"
      fi
    else
      ( write_caddy_dir rm -f -- "$rb_tmp" ) >/dev/null 2>&1 || true
      ACTIVE_CADDY_TMP=""
      die "${reason}; CRITICAL: rollback FAILED — manual intervention required (backup at $backup_file)"
    fi
  fi

  log "Applied Caddyfile successfully ($CADDYFILE); backup: $backup_file"
  log "maintenance.flag: $(flag_state)"
  check_caddy_service
  probe_url "api-health" "$HEALTH_URL"
  probe_url "local-caddy-status" "$STATUS_URL" --resolve api.writebuddy.io.vn:443:127.0.0.1
}

do_status() {
  log "maintenance.flag: $(flag_state)"
  [[ -f "$MAINT_DIR/maintenance.html" ]] && log "maintenance.html: PRESENT ($MAINT_DIR/maintenance.html)" || log "maintenance.html: MISSING ($MAINT_DIR/maintenance.html)"
  check_caddy_service; probe_url "api-health" "$HEALTH_URL"; probe_url "maintenance-status" "$STATUS_URL"
}

do_enable() {
  [[ -f "$MAINT_DIR/maintenance.html" ]] || die "Cannot enable maintenance: missing $MAINT_DIR/maintenance.html (run stage first)."
  local adapted="" flag="$MAINT_DIR/maintenance.flag"
  adapted="$(adapt_caddyfile)" || die "Cannot enable maintenance: failed to adapt $CADDYFILE (unreadable, invalid, or caddy unavailable)."
  [[ -n "$adapted" ]] || die "Cannot enable maintenance: caddy adapt returned empty configuration."
  [[ "$adapted" == *"maintenance.flag"* ]] || die "Cannot enable maintenance: effective Caddy config does not reference maintenance.flag."
  [[ "$adapted" == *"$MAINT_DIR"* ]] || die "Cannot enable maintenance: effective Caddy config does not reference $MAINT_DIR."
  if [[ -f "$flag" ]]; then
    log "maintenance.flag already exists (idempotent)"
    [[ "$(stat -c %a "$flag" 2>/dev/null || true)" == "644" ]] || chmod 0644 -- "$flag" 2>/dev/null || run_priv chmod 0644 -- "$flag"
  else
    write_maint_dir touch -- "$flag"
    write_maint_dir chmod 0644 -- "$flag"
  fi
  [[ -f "$flag" ]] || die "Failed to verify $flag after creation."
  log "maintenance.flag: $(flag_state)"
  check_caddy_service
  probe_url "local-caddy" "$STATUS_URL" --resolve api.writebuddy.io.vn:443:127.0.0.1
  probe_url "maintenance-status" "$STATUS_URL"
}

do_disable() {
  write_maint_dir rm -f -- "$MAINT_DIR/maintenance.flag"
  [[ ! -e "$MAINT_DIR/maintenance.flag" ]] || die "Failed to remove $MAINT_DIR/maintenance.flag."
  log "maintenance.flag: $(flag_state)"
  check_caddy_service; probe_url "api-health" "$HEALTH_URL"; probe_url "maintenance-status" "$STATUS_URL"
}

case "$ACTION" in
  preflight) do_preflight ;; stage) do_stage ;; apply-caddy) do_apply_caddy ;; status) do_status ;; enable) do_enable ;; disable) do_disable ;;
esac
