import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { after, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const MAINT_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const REMOTE_SCRIPT = join(MAINT_ROOT, 'scripts/vps-remote-maintenance.sh')
const HTML_PATH = join(MAINT_ROOT, 'public/maintenance.html')
const CADDY_EXAMPLE_PATH = join(MAINT_ROOT, 'Caddyfile.maintenance.example')

const sha256 = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')
const writeExec = (p, body) => { writeFileSync(p, body, 'utf8'); chmodSync(p, 0o755) }

function createRemoteSandbox(opts = {}) {
  const root = mkdtempSync(join(tmpdir(), 'wb-remote-test-'))
  const binDir = join(root, 'bin')
  const maintDir = join(root, 'maint')
  const caddyfile = join(root, 'Caddyfile')
  mkdirSync(binDir, { recursive: true })

  writeExec(join(binDir, 'caddy'), opts.caddyBody || `#!/usr/bin/env bash
set -eu
[[ "$1" == "version" ]] && { echo "v2.8.4 h1:mock"; exit 0; }
cmd="$1"; shift; cfg=""
while [[ $# -gt 0 ]]; do [[ "$1" == "--config" ]] && cfg="$2"; shift; done
[[ "\${MOCK_FAIL_VALIDATE:-0}" == "1" && "$cmd" == "validate" ]] && { echo "validate error" >&2; exit 1; }
[[ "\${MOCK_FAIL_ADAPT:-0}" == "1" && "$cmd" == "adapt" ]] && { echo "adapt error" >&2; exit 1; }
[[ -n "$cfg" && -r "$cfg" && -s "$cfg" ]] || { echo "unreadable config" >&2; exit 1; }
if [[ "$cmd" == "validate" ]]; then echo "Valid configuration"
elif [[ "$cmd" == "adapt" ]]; then sed 's/#.*$//' "$cfg"
else exit 1; fi
`)
  writeExec(join(binDir, 'systemctl'), opts.systemctlBody || '#!/usr/bin/env bash\necho "active"\n')
  writeExec(join(binDir, 'curl'), opts.curlBody || '#!/usr/bin/env bash\nprintf \'{"maintenance":true} [HTTP 200]\'\n')

  const runRemote = (args, env = {}, umaskPrefix = '') => {
    const cmd = umaskPrefix ? `${umaskPrefix} bash "$0" "$@"` : 'bash "$0" "$@"'
    return spawnSync('bash', ['-c', cmd, REMOTE_SCRIPT, ...args], {
      encoding: 'utf8',
      env: {
        PATH: `${binDir}:${process.env.PATH}`,
        CADDY_BIN: join(binDir, 'caddy'),
        SYSTEMCTL_BIN: join(binDir, 'systemctl'),
        CURL_BIN: join(binDir, 'curl'),
        CADDYFILE: caddyfile,
        ...env,
      },
    })
  }
  return { root, binDir, maintDir, caddyfile, runRemote }
}

describe('vps-remote-maintenance.sh edge cases & fail-closed guarantees', () => {
  const sandboxes = []
  after(() => { for (const dir of sandboxes) rmSync(dir, { recursive: true, force: true }) })

  it('rejects newline/traversal injection in MAINT_DIR and REMOTE_TMP using strict bash regex', () => {
    const sb = createRemoteSandbox(); sandboxes.push(sb.root)
    assert.notEqual(sb.runRemote(['status', `${sb.maintDir}\n/evil`]).status, 0)
    assert.notEqual(sb.runRemote(['status', '/var/www/../etc']).status, 0)
    assert.notEqual(sb.runRemote(['status', '/']).status, 0)
    assert.notEqual(sb.runRemote(['status', sb.maintDir, '/tmp/other-dir']).status, 0)
    assert.notEqual(sb.runRemote(['status', sb.maintDir, '/tmp/wb-maint-../etc']).status, 0)
    assert.notEqual(sb.runRemote(['status', sb.maintDir, '/tmp/wb-maint-ok\n/evil']).status, 0)
    // Empty $3 with non-empty $4/$5 must stay empty and not shift
    const ok = sb.runRemote(['status', sb.maintDir, '', 'a'.repeat(64), 'b'.repeat(64)])
    assert.equal(ok.status, 0, ok.stderr)
  })

  it('validates before writing in stage and enforces 0755 dir mode even under strict umask 0077', () => {
    const sb = createRemoteSandbox(); sandboxes.push(sb.root)
    const tmp1 = mkdtempSync('/tmp/wb-maint-')
    copyFileSync(HTML_PATH, join(tmp1, 'maintenance.html'))
    copyFileSync(CADDY_EXAMPLE_PATH, join(tmp1, 'Caddyfile.maintenance.example'))

    const failStage = sb.runRemote(
      ['stage', sb.maintDir, tmp1, sha256(HTML_PATH), sha256(CADDY_EXAMPLE_PATH)],
      { MOCK_FAIL_VALIDATE: '1' },
    )
    assert.notEqual(failStage.status, 0)
    assert.equal(existsSync(sb.maintDir), false, 'stage must not create MAINT_DIR when caddy validate fails')
    assert.equal(existsSync(tmp1), false, 'remote tmp must be cleaned up on failure')

    const tmp2 = mkdtempSync('/tmp/wb-maint-')
    copyFileSync(HTML_PATH, join(tmp2, 'maintenance.html'))
    copyFileSync(CADDY_EXAMPLE_PATH, join(tmp2, 'Caddyfile.maintenance.example'))
    const okStage = sb.runRemote(
      ['stage', sb.maintDir, tmp2, sha256(HTML_PATH), sha256(CADDY_EXAMPLE_PATH)],
      {},
      'umask 0077;',
    )
    assert.equal(okStage.status, 0, okStage.stderr)
    assert.equal(statSync(sb.maintDir).mode & 0o777, 0o755)
    assert.equal(statSync(join(sb.maintDir, 'maintenance.html')).mode & 0o777, 0o644)
    assert.equal(existsSync(tmp2), false)
  })

  it('fails closed in enable for all 4 invalid states, supports idempotent enable, and warns on un-reloaded Caddy', () => {
    const sb = createRemoteSandbox({
      curlBody: '#!/usr/bin/env bash\nprintf \'{"maintenance":false} [HTTP 200]\'\n',
    })
    sandboxes.push(sb.root)
    mkdirSync(sb.maintDir, { recursive: true })
    const flagPath = join(sb.maintDir, 'maintenance.flag')

    // Case 1: missing maintenance.html
    writeFileSync(sb.caddyfile, `root * ${sb.maintDir}\ntry_files maintenance.flag\n`, 'utf8')
    const c1 = sb.runRemote(['enable', sb.maintDir, '', '', ''])
    assert.notEqual(c1.status, 0)
    assert.match(c1.stderr, /missing .*maintenance\.html/)
    assert.equal(existsSync(flagPath), false)

    copyFileSync(HTML_PATH, join(sb.maintDir, 'maintenance.html'))

    // Case 2: maintenance.flag only inside comments (full-line and inline)
    writeFileSync(sb.caddyfile, `api.writebuddy.io.vn {\n  root * ${sb.maintDir} # maintenance.flag\n  # try_files maintenance.flag\n}\n`, 'utf8')
    const c2 = sb.runRemote(['enable', sb.maintDir, '', '', ''])
    assert.notEqual(c2.status, 0)
    assert.match(c2.stderr, /does not reference maintenance\.flag/)
    assert.equal(existsSync(flagPath), false)

    // Case 3: mismatched vps_maintenance_dir
    writeFileSync(sb.caddyfile, 'api.writebuddy.io.vn {\n  root * /var/www/other-dir\n  try_files maintenance.flag\n}\n', 'utf8')
    const c3 = sb.runRemote(['enable', sb.maintDir, '', '', ''])
    assert.notEqual(c3.status, 0)
    assert.match(c3.stderr, /does not reference/)
    assert.equal(existsSync(flagPath), false)

    // Case 4: unreadable Caddyfile / caddy adapt failure
    const c4 = sb.runRemote(['enable', sb.maintDir, '', '', ''], { MOCK_FAIL_ADAPT: '1' })
    assert.notEqual(c4.status, 0)
    assert.match(c4.stderr, /failed to adapt/)
    assert.equal(existsSync(flagPath), false)
    const c4Missing = sb.runRemote(['enable', sb.maintDir, '', '', ''], { CADDYFILE: join(sb.root, 'missing-caddyfile') })
    assert.notEqual(c4Missing.status, 0)
    assert.equal(existsSync(flagPath), false)

    // Valid enable + idempotent re-enable + non-fatal warning when local probe lacks "maintenance":true
    writeFileSync(sb.caddyfile, `api.writebuddy.io.vn {\n  root * ${sb.maintDir}\n  try_files maintenance.flag\n}\n`, 'utf8')
    const ok1 = sb.runRemote(['enable', sb.maintDir, '', '', ''], {}, 'umask 0077;')
    assert.equal(ok1.status, 0, ok1.stderr)
    assert.equal(statSync(flagPath).mode & 0o777, 0o644)
    assert.match(ok1.stdout, /WARN: local Caddy probe did not return "maintenance":true/)

    const ok2 = sb.runRemote(['enable', sb.maintDir, '', '', ''])
    assert.equal(ok2.status, 0, ok2.stderr)
    assert.match(ok2.stdout, /idempotent/)
  })

  it('keeps disable and status resilient (exit 0) even when systemctl=3 and curl=7, and disable is idempotent', () => {
    const sb = createRemoteSandbox({
      systemctlBody: '#!/usr/bin/env bash\necho "inactive"\nexit 3\n',
      curlBody: '#!/usr/bin/env bash\necho "curl: (7) Failed to connect" >&2\nexit 7\n',
    })
    sandboxes.push(sb.root)
    mkdirSync(sb.maintDir, { recursive: true })
    const flagPath = join(sb.maintDir, 'maintenance.flag')

    // status returns 0 even with down services
    const st = sb.runRemote(['status', sb.maintDir, '', '', ''])
    assert.equal(st.status, 0, st.stderr)
    assert.match(st.stdout, /maintenance\.flag: DISABLED/)

    // disable removes flag with exit 0 despite systemctl=3 and curl=7
    writeFileSync(flagPath, '', 'utf8')
    const dis1 = sb.runRemote(['disable', sb.maintDir, '', '', ''])
    assert.equal(dis1.status, 0, dis1.stderr)
    assert.equal(existsSync(flagPath), false)

    // idempotent disable when flag does not exist
    const dis2 = sb.runRemote(['disable', sb.maintDir, '', '', ''])
    assert.equal(dis2.status, 0, dis2.stderr)
    assert.equal(existsSync(flagPath), false)
  })
})
