import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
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

describe('vps-remote-maintenance.sh apply-caddy action', () => {
  const sandboxes = []
  after(() => { for (const dir of sandboxes) rmSync(dir, { recursive: true, force: true }) })

  const stageExampleTmp = () => {
    const tmp = mkdtempSync('/tmp/wb-maint-')
    copyFileSync(CADDY_EXAMPLE_PATH, join(tmp, 'Caddyfile.maintenance.example'))
    return tmp
  }
  const listBackups = (dir) => readdirSync(dir).filter((f) => f.startsWith('Caddyfile.bak.'))
  const listCaddyTemps = (dir) => readdirSync(dir).filter((f) => f.startsWith('.Caddyfile.'))

  it('fails closed when maintenance.html is missing without touching Caddyfile or creating backup', () => {
    const sb = createRemoteSandbox(); sandboxes.push(sb.root)
    const orig = ':80 {\n  respond "ok" 200\n}\napi.writebuddy.io.vn {\n  reverse_proxy 127.0.0.1:9001\n}\n'
    writeFileSync(sb.caddyfile, orig, 'utf8')
    const tmp = stageExampleTmp()

    const res = sb.runRemote(['apply-caddy', sb.maintDir, tmp, '', sha256(CADDY_EXAMPLE_PATH)])
    assert.notEqual(res.status, 0)
    assert.match(res.stderr, /missing .*maintenance\.html/)
    assert.equal(readFileSync(sb.caddyfile, 'utf8'), orig)
    assert.deepEqual(listBackups(sb.root), [])
    assert.equal(existsSync(tmp), false)
  })

  it('fails closed for missing, duplicate, multi-host, and unbalanced api.writebuddy.io.vn blocks', () => {
    const sb = createRemoteSandbox(); sandboxes.push(sb.root)
    mkdirSync(sb.maintDir, { recursive: true })
    copyFileSync(HTML_PATH, join(sb.maintDir, 'maintenance.html'))

    const invalidCaddyfiles = [
      // Missing api.writebuddy.io.vn block
      ':80 {\n  respond "ok" 200\n}\nother.example.com {\n  reverse_proxy 127.0.0.1:8080\n}\n',
      // Duplicate api.writebuddy.io.vn blocks
      'api.writebuddy.io.vn {\n  reverse_proxy 127.0.0.1:9001\n}\napi.writebuddy.io.vn {\n  reverse_proxy 127.0.0.1:9002\n}\n',
      // Multi-host site header must be rejected
      'api.writebuddy.io.vn, other.example.com {\n  reverse_proxy 127.0.0.1:9001\n}\n',
      // Multi-line comma multi-host site header must be rejected
      'other.example.com,\napi.writebuddy.io.vn {\n  reverse_proxy 127.0.0.1:9001\n}\n',
      // Multi-line comma header with intervening comment must be rejected
      'other.example.com,\n# comment\napi.writebuddy.io.vn {\n  reverse_proxy 127.0.0.1:9001\n}\n',
      // Space-less site header must be rejected
      'api.writebuddy.io.vn{\n  reverse_proxy 127.0.0.1:9001\n}\n',
      // Unbalanced braces
      ':80 {\n  respond "ok" 200\napi.writebuddy.io.vn {\n  reverse_proxy 127.0.0.1:9001\n}\n',
    ]

    for (const content of invalidCaddyfiles) {
      writeFileSync(sb.caddyfile, content, 'utf8')
      const tmp = stageExampleTmp()
      const res = sb.runRemote(['apply-caddy', sb.maintDir, tmp, '', sha256(CADDY_EXAMPLE_PATH)])
      assert.notEqual(res.status, 0, `expected failure for:\n${content}`)
      assert.equal(readFileSync(sb.caddyfile, 'utf8'), content)
      assert.deepEqual(listBackups(sb.root), [])
      assert.equal(existsSync(tmp), false)
    }
  })

  it('fails closed when pre-write caddy validate fails without modifying live Caddyfile or creating backup', () => {
    const sb = createRemoteSandbox(); sandboxes.push(sb.root)
    mkdirSync(sb.maintDir, { recursive: true })
    copyFileSync(HTML_PATH, join(sb.maintDir, 'maintenance.html'))
    const orig = ':80 {\n  respond "ok" 200\n}\napi.writebuddy.io.vn {\n  reverse_proxy 127.0.0.1:9001\n}\n'
    writeFileSync(sb.caddyfile, orig, 'utf8')
    const tmp = stageExampleTmp()

    const res = sb.runRemote(
      ['apply-caddy', sb.maintDir, tmp, '', sha256(CADDY_EXAMPLE_PATH)],
      { MOCK_FAIL_VALIDATE: '1' },
    )
    assert.notEqual(res.status, 0)
    assert.match(res.stderr, /validation failed/)
    assert.equal(readFileSync(sb.caddyfile, 'utf8'), orig)
    assert.deepEqual(listBackups(sb.root), [])
    assert.equal(existsSync(tmp), false)
  })

  it('automatically rolls back byte-for-byte from .bak when systemctl reload caddy fails', () => {
    const sb = createRemoteSandbox({
      systemctlBody: `#!/usr/bin/env bash
set -eu
echo "$*" >> "\${SYSTEMCTL_LOG}"
if [[ "\${1:-}" == "reload" && "\${2:-}" == "caddy" ]]; then
  echo "Job for caddy.service failed." >&2
  exit 1
fi
echo "active"
`,
    })
    sandboxes.push(sb.root)
    mkdirSync(sb.maintDir, { recursive: true })
    copyFileSync(HTML_PATH, join(sb.maintDir, 'maintenance.html'))
    const systemctlLog = join(sb.root, 'systemctl.log')
    const orig = [
      ':80 {',
      '  respond "health" 200',
      '}',
      '',
      'api.writebuddy.io.vn {',
      '  reverse_proxy 127.0.0.1:9001',
      '}',
      '',
    ].join('\n')
    writeFileSync(sb.caddyfile, orig, 'utf8')
    const tmp = stageExampleTmp()

    const res = sb.runRemote(
      ['apply-caddy', sb.maintDir, tmp, '', sha256(CADDY_EXAMPLE_PATH)],
      { SYSTEMCTL_LOG: systemctlLog },
    )
    assert.notEqual(res.status, 0)
    assert.match(res.stderr, /\[REMOTE-ERROR\].*rolled back .* from .*\.bak\./)
    assert.equal(readFileSync(sb.caddyfile, 'utf8'), orig, 'live Caddyfile must be restored byte-for-byte')
    const backups = listBackups(sb.root)
    assert.equal(backups.length, 1)
    assert.equal(readFileSync(join(sb.root, backups[0]), 'utf8'), orig)
    assert.equal(existsSync(tmp), false)
    const reloadCalls = readFileSync(systemctlLog, 'utf8').trim().split('\n').filter((l) => l === 'reload caddy')
    assert.equal(reloadCalls.length, 2, 'reload should be attempted on apply and again during rollback')
  })

  it('replaces custom MAINT_DIR preserving :80 and secondary blocks, and is idempotent on JSON backticks & placeholders', () => {
    const sb = createRemoteSandbox({
      systemctlBody: `#!/usr/bin/env bash
set -eu
echo "$*" >> "\${SYSTEMCTL_LOG}"
if [[ "\${1:-}" == "reload" && "\${2:-}" == "caddy" ]]; then
  exit 0
fi
echo "active"
`,
      curlBody: '#!/usr/bin/env bash\nprintf \'{"maintenance":false} [HTTP 200]\'\n',
    })
    sandboxes.push(sb.root)
    mkdirSync(sb.maintDir, { recursive: true })
    copyFileSync(HTML_PATH, join(sb.maintDir, 'maintenance.html'))
    const systemctlLog = join(sb.root, 'systemctl.log')

    const orig = [
      '# Global comment preserved',
      ':80 {',
      '  respond `{"status":"ok","nested":{"a":1}}` 200',
      '}',
      '',
      'https://api.writebuddy.io.vn { # inline comment',
      '  header X-Custom "{http.request.header.Origin}"',
      '  header X-Escaped "quote \\"{\\" inside"',
      '  reverse_proxy 127.0.0.1:9001',
      '}',
      '',
      'extra.example.com {',
      '  reverse_proxy 127.0.0.1:9002',
      '}',
      '',
    ].join('\n')
    writeFileSync(sb.caddyfile, orig, 'utf8')
    chmodSync(sb.caddyfile, 0o644)

    // First apply-caddy (under strict umask 0077)
    const tmp1 = stageExampleTmp()
    const apply1 = sb.runRemote(
      ['apply-caddy', sb.maintDir, tmp1, '', sha256(CADDY_EXAMPLE_PATH)],
      { SYSTEMCTL_LOG: systemctlLog },
      'umask 0077;',
    )
    assert.equal(apply1.status, 0, apply1.stderr)
    assert.equal(existsSync(tmp1), false)
    assert.equal(statSync(sb.caddyfile).mode & 0o777, 0o644)
    assert.equal(existsSync(join(sb.maintDir, 'maintenance.flag')), false, 'apply-caddy must not touch maintenance.flag')
    assert.doesNotMatch(apply1.stdout, /WARN: local Caddy probe did not return "maintenance":true/)
    assert.match(apply1.stdout, /probe local-caddy-status:/)

    const afterApply1 = readFileSync(sb.caddyfile, 'utf8')
    assert.match(afterApply1, /^# Global comment preserved/m)
    assert.match(afterApply1, /:80 \{\n  respond `\{"status":"ok","nested":\{"a":1\}\}` 200\n\}/)
    assert.match(afterApply1, /extra\.example\.com \{\n  reverse_proxy 127\.0\.0\.1:9002\n\}/)
    assert.ok(afterApply1.includes(`root ${sb.maintDir}`), 'must rewrite root /var/www/maintenance -> custom MAINT_DIR')
    assert.ok(!afterApply1.includes('root /var/www/maintenance'), 'must not leave default /var/www/maintenance root')
    assert.ok(afterApply1.includes('"{http.request.header.Origin}"'))
    assert.ok(afterApply1.includes('respond `{"maintenance":true,'))

    const backupsAfter1 = listBackups(sb.root)
    assert.equal(backupsAfter1.length, 1)
    assert.equal(readFileSync(join(sb.root, backupsAfter1[0]), 'utf8'), orig)

    // Second apply-caddy on Caddyfile that now contains JSON backticks & "{...}" placeholders must be idempotent
    const tmp2 = stageExampleTmp()
    const apply2 = sb.runRemote(
      ['apply-caddy', sb.maintDir, tmp2, '', sha256(CADDY_EXAMPLE_PATH)],
      { SYSTEMCTL_LOG: systemctlLog },
    )
    assert.equal(apply2.status, 0, apply2.stderr)
    assert.equal(existsSync(tmp2), false)
    assert.match(apply2.stdout, /Caddyfile already up to date \(idempotent\)/)
    assert.doesNotMatch(apply2.stdout, /WARN: local Caddy probe did not return "maintenance":true/)
    assert.equal(readFileSync(sb.caddyfile, 'utf8'), afterApply1)
    assert.deepEqual(listBackups(sb.root), backupsAfter1, 'idempotent re-run must not create a second backup')
    assert.match(backupsAfter1[0], /^Caddyfile\.bak\.\d{8}-\d{6}\.\d+$/)
    assert.deepEqual(listCaddyTemps(sb.root), [])
    const reloadCalls = readFileSync(systemctlLog, 'utf8').trim().split('\n').filter((l) => l === 'reload caddy')
    assert.equal(reloadCalls.length, 1, 'idempotent re-run must not reload caddy again')
  })

  it('rejects symlink CADDYFILE fail-closed while preserving symlink and target untouched', () => {
    const sb = createRemoteSandbox(); sandboxes.push(sb.root)
    mkdirSync(sb.maintDir, { recursive: true })
    copyFileSync(HTML_PATH, join(sb.maintDir, 'maintenance.html'))
    const targetPath = join(sb.root, 'Caddyfile.real')
    const orig = 'api.writebuddy.io.vn {\n  reverse_proxy 127.0.0.1:9001\n}\n'
    writeFileSync(targetPath, orig, 'utf8')
    symlinkSync(targetPath, sb.caddyfile)
    const tmp = stageExampleTmp()

    const res = sb.runRemote(['apply-caddy', sb.maintDir, tmp, '', sha256(CADDY_EXAMPLE_PATH)])
    assert.notEqual(res.status, 0)
    assert.match(res.stderr, /is a symlink/)
    assert.equal(lstatSync(sb.caddyfile).isSymbolicLink(), true)
    assert.equal(readFileSync(targetPath, 'utf8'), orig)
    assert.deepEqual(listBackups(sb.root), [])
    assert.equal(existsSync(tmp), false)
  })

  it('preserves 0640 mode across both successful apply-caddy and rollback', () => {
    const sb = createRemoteSandbox({
      systemctlBody: `#!/usr/bin/env bash
set -eu
if [[ "\${1:-}" == "reload" && "\${2:-}" == "caddy" ]]; then
  [[ "\${MOCK_FAIL_RELOAD:-0}" == "1" ]] && exit 1
  exit 0
fi
echo "active"
`,
    })
    sandboxes.push(sb.root)
    mkdirSync(sb.maintDir, { recursive: true })
    copyFileSync(HTML_PATH, join(sb.maintDir, 'maintenance.html'))
    const orig = ':80 {\n  respond "ok" 200\n}\napi.writebuddy.io.vn {\n  reverse_proxy 127.0.0.1:9001\n}\n'
    writeFileSync(sb.caddyfile, orig, 'utf8')
    chmodSync(sb.caddyfile, 0o640)

    // Rollback case preserves 0640 and warns when rollback reload also fails
    const tmpFail = stageExampleTmp()
    const failRes = sb.runRemote(
      ['apply-caddy', sb.maintDir, tmpFail, '', sha256(CADDY_EXAMPLE_PATH)],
      { MOCK_FAIL_RELOAD: '1' },
      'umask 0077;',
    )
    assert.notEqual(failRes.status, 0)
    assert.match(failRes.stderr, /WARN: rollback caddy reload FAILED/)
    assert.equal(readFileSync(sb.caddyfile, 'utf8'), orig)
    assert.equal(statSync(sb.caddyfile).mode & 0o777, 0o640)
    assert.deepEqual(listCaddyTemps(sb.root), [])
    assert.equal(existsSync(tmpFail), false)

    // Success case preserves 0640 even under strict umask 0077
    const tmpOk = stageExampleTmp()
    const okRes = sb.runRemote(
      ['apply-caddy', sb.maintDir, tmpOk, '', sha256(CADDY_EXAMPLE_PATH)],
      { MOCK_FAIL_RELOAD: '0' },
      'umask 0077;',
    )
    assert.equal(okRes.status, 0, okRes.stderr)
    assert.equal(statSync(sb.caddyfile).mode & 0o777, 0o640)
    assert.deepEqual(listCaddyTemps(sb.root), [])
    assert.equal(existsSync(tmpOk), false)
  })

  it('rolls back byte-for-byte with preserved 0640 mode when post-write caddy validate fails', () => {
    const sb = createRemoteSandbox({
      caddyBody: `#!/usr/bin/env bash
set -eu
[[ "$1" == "version" ]] && { echo "v2.8.4 h1:mock"; exit 0; }
cmd="$1"; shift; cfg=""
while [[ $# -gt 0 ]]; do [[ "$1" == "--config" ]] && cfg="$2"; shift; done
[[ -n "$cfg" && -r "$cfg" && -s "$cfg" ]] || { echo "unreadable config" >&2; exit 1; }
if [[ "$cmd" == "validate" ]]; then
  if [[ "$cfg" == "\${FAIL_LIVE_CFG}" ]]; then
    echo "post-write live validation failed" >&2
    exit 1
  fi
  echo "Valid configuration"
elif [[ "$cmd" == "adapt" ]]; then
  sed 's/#.*$//' "$cfg"
else
  exit 1
fi
`,
    })
    sandboxes.push(sb.root)
    mkdirSync(sb.maintDir, { recursive: true })
    copyFileSync(HTML_PATH, join(sb.maintDir, 'maintenance.html'))
    const orig = ':80 {\n  respond "health" 200\n}\napi.writebuddy.io.vn {\n  reverse_proxy 127.0.0.1:9001\n}\n'
    writeFileSync(sb.caddyfile, orig, 'utf8')
    chmodSync(sb.caddyfile, 0o640)
    const tmp = stageExampleTmp()

    const res = sb.runRemote(
      ['apply-caddy', sb.maintDir, tmp, '', sha256(CADDY_EXAMPLE_PATH)],
      { FAIL_LIVE_CFG: sb.caddyfile },
    )
    assert.notEqual(res.status, 0)
    assert.match(res.stderr, /post-write caddy validate failed; rolled back .* \(caddy reload OK\)/)
    assert.equal(readFileSync(sb.caddyfile, 'utf8'), orig)
    assert.equal(statSync(sb.caddyfile).mode & 0o777, 0o640)
    assert.deepEqual(listCaddyTemps(sb.root), [])
    assert.equal(existsSync(tmp), false)
  })

  it('reports CRITICAL: rollback FAILED and leaves no leftover .Caddyfile.* temps when rollback cannot restore backup', () => {
    const sb = createRemoteSandbox({
      systemctlBody: `#!/usr/bin/env bash
set -eu
if [[ "\${1:-}" == "reload" && "\${2:-}" == "caddy" ]]; then
  rm -f "\${CADDY_DIR}"/Caddyfile.bak.*
  exit 1
fi
echo "active"
`,
    })
    sandboxes.push(sb.root)
    mkdirSync(sb.maintDir, { recursive: true })
    copyFileSync(HTML_PATH, join(sb.maintDir, 'maintenance.html'))
    const orig = 'api.writebuddy.io.vn {\n  reverse_proxy 127.0.0.1:9001\n}\n'
    writeFileSync(sb.caddyfile, orig, 'utf8')
    const tmp = stageExampleTmp()

    const res = sb.runRemote(
      ['apply-caddy', sb.maintDir, tmp, '', sha256(CADDY_EXAMPLE_PATH)],
      { CADDY_DIR: sb.root },
    )
    assert.notEqual(res.status, 0)
    assert.match(res.stderr, /CRITICAL: rollback FAILED/)
    assert.deepEqual(listCaddyTemps(sb.root), [], 'must not leave .Caddyfile.tmp.* or .Caddyfile.rollback.* behind')
    assert.equal(existsSync(tmp), false)
  })
})
