import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { after, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const MAINT_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const WORKFLOW_PATH = resolve(MAINT_ROOT, '../../.github/workflows/vps-maintenance.yml')
const OPS_SCRIPT = join(MAINT_ROOT, 'scripts/vps-maintenance-ops.sh')
const REMOTE_SCRIPT = join(MAINT_ROOT, 'scripts/vps-remote-maintenance.sh')
const HTML_PATH = join(MAINT_ROOT, 'public/maintenance.html')
const CADDY_EXAMPLE_PATH = join(MAINT_ROOT, 'Caddyfile.maintenance.example')
const sha256 = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')
const writeExec = (p, body) => { writeFileSync(p, body, 'utf8'); chmodSync(p, 0o755) }

function extractRunBodies(yml) {
  const lines = yml.split('\n'), bodies = []
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(\s*(?:-\s+)?)run:\s*(.*)$/)
    if (!m) continue
    const indent = m[1].length, rest = m[2].trim()
    if (/^[|>][+-]?$/.test(rest)) {
      const block = []
      while (i + 1 < lines.length && (lines[i + 1].trim() === '' || lines[i + 1].search(/\S/) > indent)) block.push(lines[++i])
      bodies.push(block.join('\n'))
    } else bodies.push(rest)
  }
  return bodies
}

function createSandbox() {
  const root = mkdtempSync(join(tmpdir(), 'wb-vps-test-'))
  const binDir = join(root, 'bin'), maintDir = join(root, 'maint')
  const caddyfile = join(root, 'Caddyfile'), sshLog = join(root, 'ssh.log'), tmpLog = join(root, 'tmp.log')
  mkdirSync(binDir, { recursive: true })

  writeExec(join(binDir, 'caddy'), `#!/usr/bin/env bash
set -eu
[[ "$1" == "version" ]] && { echo "v2.8.4 h1:mock"; exit 0; }
cmd="$1"; shift; cfg=""
while [[ $# -gt 0 ]]; do [[ "$1" == "--config" ]] && cfg="$2"; shift; done
[[ -n "$cfg" && -s "$cfg" ]] || { echo "Invalid config" >&2; exit 1; }
[[ "$cmd" == "validate" ]] && { echo "Valid configuration"; exit 0; }
[[ "$cmd" == "adapt" ]] && { sed 's/#.*$//' "$cfg"; exit 0; }
exit 1
`)
  writeExec(join(binDir, 'systemctl'), '#!/usr/bin/env bash\necho "active"\n')
  writeExec(join(binDir, 'curl'), '#!/usr/bin/env bash\nprintf \'{"maintenance":true} [HTTP 200]\'\n')
  writeExec(join(binDir, 'mock-ssh'), `#!/usr/bin/env bash
set -euo pipefail
key=""; opts=()
while [[ $# -gt 0 ]]; do case "$1" in -i) key="$2"; shift 2 ;; -o) opts+=("$2"); shift 2 ;; *) break ;; esac; done
target="$1"; shift
has_cr=0; LC_ALL=C grep -q $'\\r' "$key" && has_cr=1 || true
printf 'KEY=%s MODE=%s CR=%s TARGET=%s OPTS=%s CMD=%s\\n' "$key" "$(stat -c %a "$key")" "$has_cr" "$target" "\${opts[*]}" "$*" >> "${sshLog}"
if [[ "$*" == "mktemp -d /tmp/wb-maint-XXXXXX" ]]; then
  d="$(mktemp -d /tmp/wb-maint-XXXXXX)"; printf '%s\\n' "$d" >> "${tmpLog}"; printf '%s\\n' "$d"; exit 0
fi
exec bash -c "$*"
`)
  writeExec(join(binDir, 'mock-scp'), `#!/usr/bin/env bash
set -euo pipefail
[[ "\${MOCK_FAIL_SCP:-0}" == "1" ]] && { echo "simulated scp failure" >&2; exit 1; }
while [[ $# -gt 0 ]]; do case "$1" in -i|-o) shift 2 ;; *) break ;; esac; done
args=("$@"); dest="\${args[\${#args[@]}-1]}"; dest="\${dest#*:}"; unset 'args[\${#args[@]}-1]'
cp -- "\${args[@]}" "$dest"
if [[ "\${MOCK_CORRUPT_SCP:-0}" == "1" ]]; then
  t="$dest"; [[ -d "$dest" ]] && t="$dest/maintenance.html"; printf 'CORRUPTED' >> "$t"
fi
`)

  const runOps = (env = {}) => spawnSync('bash', [OPS_SCRIPT], {
    encoding: 'utf8',
    env: {
      PATH: `${binDir}:${process.env.PATH}`,
      SSH_BIN: join(binDir, 'mock-ssh'), SCP_BIN: join(binDir, 'mock-scp'),
      CADDY_BIN: join(binDir, 'caddy'), SYSTEMCTL_BIN: join(binDir, 'systemctl'), CURL_BIN: join(binDir, 'curl'),
      CADDYFILE: caddyfile, VPS_HOST: '116.118.9.81', VPS_USER: 'deploy',
      VPS_SSH_KEY: '-----BEGIN OPENSSH PRIVATE KEY-----\r\nMOCKKEYDATA\r\n-----END OPENSSH PRIVATE KEY-----\r\n',
      VPS_MAINTENANCE_DIR: maintDir, ...env,
    },
  })
  return { root, binDir, maintDir, caddyfile, sshLog, tmpLog, runOps }
}

describe('VPS Maintenance GitHub Actions workflow & ops script', () => {
  const sandboxes = []
  after(() => { for (const dir of sandboxes) rmSync(dir, { recursive: true, force: true }) })

  it('enforces workflow contract, secret scoping, and zero input interpolation in single/multi-line run entries', () => {
    const yml = readFileSync(WORKFLOW_PATH, 'utf8')
    assert.match(yml, /^name:\s*VPS Maintenance Ops$/m)
    assert.match(yml, /^on:\n\s{2}workflow_dispatch:/m)
    assert.doesNotMatch(yml, /^on:[\s\S]*?\n\s{2}(push|pull_request):/m)
    assert.match(yml, /runs-on:\s*ubuntu-latest/)
    assert.match(yml, /permissions:\n\s{2}contents:\s*read/)
    assert.match(yml, /group:\s*vps-maintenance-ops/)
    assert.match(yml, /cancel-in-progress:\s*false/)
    const beforeSteps = yml.split(/\n\s{4}steps:\n/)[0]
    assert.doesNotMatch(beforeSteps, /DISCORD_WEBHOOK_URL/, 'DISCORD_WEBHOOK_URL must not be exposed at job level')
    assert.equal((yml.match(/secrets\.DISCORD_WEBHOOK_URL/g) || []).length, 1)
    assert.match(yml, /options:\n\s+- preflight\n\s+- stage\n\s+- apply-caddy\n\s+- status\n\s+- enable\n\s+- disable/)
    assert.match(yml, /description:\s*'Required for mutating actions: STAGE, APPLY_CADDY, ENABLE_MAINTENANCE, or DISABLE_MAINTENANCE'/)
    assert.match(yml, /if:\s*always\(\) && \(inputs\.action == 'stage' \|\| inputs\.action == 'apply-caddy' \|\| inputs\.action == 'enable' \|\| inputs\.action == 'disable' \|\| job\.status != 'success'\)/)
    assert.match(yml, /if \[ -z "\$\{DISCORD_WEBHOOK_URL:-\}" \]; then[\s\S]*?exit 0/)
    const runBodies = extractRunBodies(yml)
    assert.ok(runBodies.length >= 2)
    for (const body of runBodies) assert.doesNotMatch(body, /\$\{\{\s*(inputs\.|github\.event\.inputs\.)/)
    assert.deepEqual(extractRunBodies('      - run: echo ok\n'), ['echo ok'])
  })

  it('passes bash -n syntax checks and keeps ops script executable with hardened SSH opts', () => {
    for (const script of [OPS_SCRIPT, REMOTE_SCRIPT]) {
      const res = spawnSync('bash', ['-n', script], { encoding: 'utf8' })
      assert.equal(res.status, 0, res.stderr)
    }
    assert.ok((statSync(OPS_SCRIPT).mode & 0o111) !== 0, 'vps-maintenance-ops.sh must be executable')
    const opsSrc = readFileSync(OPS_SCRIPT, 'utf8')
    assert.match(opsSrc, /-o IdentitiesOnly=yes/)
    assert.match(opsSrc, /-o ServerAliveCountMax=3/)
  })

  it('rejects invalid inputs, phrases, traversals, newlines, and missing secrets before SSH', () => {
    const sb = createSandbox(); sandboxes.push(sb.root)
    const badCases = [
      { ACTION: 'reload' }, { ACTION: 'stage', CONFIRM_PHRASE: '' },
      { ACTION: 'stage', CONFIRM_PHRASE: 'ENABLE_MAINTENANCE' },
      { ACTION: 'apply-caddy', CONFIRM_PHRASE: '' },
      { ACTION: 'apply-caddy', CONFIRM_PHRASE: 'STAGE' },
      { ACTION: 'apply-caddy', CONFIRM_PHRASE: 'ENABLE_MAINTENANCE' },
      { ACTION: 'enable', CONFIRM_PHRASE: 'STAGE' },
      { ACTION: 'disable', CONFIRM_PHRASE: '' }, { ACTION: 'preflight', VPS_MAINTENANCE_DIR: '../etc' },
      { ACTION: 'preflight', VPS_MAINTENANCE_DIR: '/var/www/../etc' }, { ACTION: 'preflight', VPS_MAINTENANCE_DIR: '/' },
      { ACTION: 'preflight', VPS_MAINTENANCE_DIR: '/var/www//maint' }, { ACTION: 'preflight', VPS_MAINTENANCE_DIR: '/var/www\n/evil' },
      { ACTION: 'preflight', VPS_HOST: '116.118.9.81;id' }, { ACTION: 'preflight', VPS_HOST: '-oProxyCommand=id' },
      { ACTION: 'preflight', VPS_USER: 'root;id' }, { ACTION: 'preflight', VPS_HOST: '' },
      { ACTION: 'preflight', VPS_USER: '' }, { ACTION: 'preflight', VPS_SSH_KEY: '' },
    ]
    for (const overrides of badCases) assert.notEqual(sb.runOps(overrides).status, 0)
    assert.equal(existsSync(sb.sshLog), false, 'SSH must never be invoked for rejected inputs')
  })

  it('executes full lifecycle under OpenSSH bash -c semantics, preserves empty $3, and cleans all temp dirs', () => {
    const sb = createSandbox(); sandboxes.push(sb.root)
    const initialCaddy = [
      ':80 {',
      '  respond "plain-http-ok" 200',
      '}',
      '',
      'api.writebuddy.io.vn {',
      '  basic_auth /secret { admin $2a$14$SUPERSECRET }',
      '  reverse_proxy https://admin:p4ss123@127.0.0.1:9001',
      '  # trusted_proxies static 1.2.3.4',
      '}',
      '',
    ].join('\n')
    writeFileSync(sb.caddyfile, initialCaddy, 'utf8')

    const pre = sb.runOps({ ACTION: 'preflight' })
    assert.equal(pre.status, 0, pre.stderr)
    assert.match(pre.stdout, /trusted_proxies=no/)
    assert.match(pre.stdout, /reverse_proxy https:\/\/\*\*\*@127\.0\.0\.1:9001/)
    assert.doesNotMatch(pre.stdout, /SUPERSECRET|p4ss123|basic_auth/i)
    assert.equal(existsSync(sb.maintDir), false)

    assert.notEqual(sb.runOps({ ACTION: 'stage', CONFIRM_PHRASE: 'STAGE', MOCK_FAIL_SCP: '1' }).status, 0)
    const corrupt = sb.runOps({ ACTION: 'stage', CONFIRM_PHRASE: 'STAGE', MOCK_CORRUPT_SCP: '1' })
    assert.notEqual(corrupt.status, 0); assert.match(corrupt.stderr, /SHA-256 mismatch/)

    const stg = sb.runOps({ ACTION: 'stage', CONFIRM_PHRASE: 'STAGE' })
    assert.equal(stg.status, 0, stg.stderr)
    assert.equal(sha256(join(sb.maintDir, 'maintenance.html')), sha256(HTML_PATH))
    assert.equal(sha256(join(sb.maintDir, 'Caddyfile.maintenance.example')), sha256(CADDY_EXAMPLE_PATH))
    assert.equal(statSync(sb.maintDir).mode & 0o777, 0o755)
    assert.equal(statSync(join(sb.maintDir, 'maintenance.html')).mode & 0o777, 0o644)
    assert.equal(existsSync(join(sb.maintDir, 'maintenance.flag')), false)

    const applyCaddy = sb.runOps({ ACTION: 'apply-caddy', CONFIRM_PHRASE: 'APPLY_CADDY' })
    assert.equal(applyCaddy.status, 0, applyCaddy.stderr)
    const appliedCaddy = readFileSync(sb.caddyfile, 'utf8')
    assert.match(appliedCaddy, /:80 \{\n  respond "plain-http-ok" 200\n\}/, 'apply-caddy must preserve :80 block')
    assert.ok(appliedCaddy.includes(`root ${sb.maintDir}`), 'apply-caddy must substitute custom VPS_MAINTENANCE_DIR')
    assert.ok(appliedCaddy.includes('try_files maintenance.flag'))
    assert.equal(existsSync(join(sb.maintDir, 'maintenance.flag')), false, 'apply-caddy must not enable maintenance.flag')
    const backups = readdirSync(sb.root).filter((f) => f.startsWith('Caddyfile.bak.'))
    assert.equal(backups.length, 1)
    assert.equal(readFileSync(join(sb.root, backups[0]), 'utf8'), initialCaddy)

    const createdTmps = readFileSync(sb.tmpLog, 'utf8').trim().split('\n').filter(Boolean)
    assert.ok(createdTmps.length >= 5)
    for (const dir of createdTmps) assert.equal(existsSync(dir), false, `Leftover temp dir: ${dir}`)

    assert.equal(sb.runOps({ ACTION: 'status' }).status, 0)
    assert.equal(sb.runOps({ ACTION: 'enable', CONFIRM_PHRASE: 'ENABLE_MAINTENANCE' }).status, 0)
    assert.equal(existsSync(join(sb.maintDir, 'maintenance.flag')), true)
    assert.equal(sb.runOps({ ACTION: 'disable', CONFIRM_PHRASE: 'DISABLE_MAINTENANCE' }).status, 0)
    assert.equal(existsSync(join(sb.maintDir, 'maintenance.flag')), false)

    const logLines = readFileSync(sb.sshLog, 'utf8').trim().split('\n')
    for (const line of logLines) {
      assert.match(line, /MODE=600 CR=0/); assert.match(line, /IdentitiesOnly=yes/); assert.match(line, /ServerAliveCountMax=3/)
      assert.equal(existsSync(line.match(/KEY=(\S+)/)[1]), false)
    }
    const caddySha = sha256(CADDY_EXAMPLE_PATH)
    assert.ok(
      logLines.some((l) => new RegExp(`CMD=bash -s -- 'apply-caddy' '${sb.maintDir}' '/tmp/wb-maint-[^']+' '' '${caddySha}'$`).test(l)),
      'apply-caddy must invoke remote script with empty HTML_SHA256 and valid CADDY_SHA256',
    )
    for (const action of ['status', 'enable', 'disable']) {
      assert.ok(logLines.some((l) => l.endsWith(`CMD=bash -s -- '${action}' '${sb.maintDir}' '' '' ''`)))
    }
    const probeKey = join(sb.root, 'k'); writeFileSync(probeKey, 'k', 'utf8'); chmodSync(probeKey, 0o600)
    const sshArgCheck = spawnSync(join(sb.binDir, 'mock-ssh'), [
      '-i', probeKey, 'deploy@116.118.9.81', "bash -s -- 'status' '/var/www/m' '' 'h4' 'h5'",
    ], { encoding: 'utf8', input: 'printf "1=%s|2=%s|3=%s|4=%s|5=%s" "$1" "$2" "$3" "$4" "$5"\n' })
    assert.equal(sshArgCheck.stdout, '1=status|2=/var/www/m|3=|4=h4|5=h5')
  })
})
