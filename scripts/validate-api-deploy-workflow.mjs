import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const workflow = process.argv[2] === '--stdin'
  ? readFileSync(0, 'utf8')
  : readFileSync(resolve('.github/workflows/deploy-api.yml'), 'utf8')

const buildJobEnd = workflow.indexOf('\n  deploy_production:')
assert.notEqual(buildJobEnd, -1, 'deploy_production job must exist')

const buildJob = workflow.slice(0, buildJobEnd)
const deployJob = workflow.slice(buildJobEnd)

assert.match(workflow, /workflow_dispatch:\s+inputs:\s+release_sha:[\s\S]+confirm_database:/u)
assert.doesNotMatch(buildJob, /docker compose up -d api/u)
assert.match(buildJob, /github\.event_name == 'push'/u)
assert.match(deployJob, /github\.event_name == 'workflow_dispatch'/u)
assert.match(deployJob, /RELEASE_IMAGE: \$\{\{ vars\.DOCKERHUB_USERNAME \}\}\/\$\{\{ env\.IMAGE_REPOSITORY \}\}:\$\{\{ inputs\.release_sha \}\}/u)
assert.match(deployJob, /release_sha must be a full lowercase Git commit SHA/u)
assert.match(deployJob, /git merge-base --is-ancestor "\$RELEASE_SHA" FETCH_HEAD/u)
assert.match(deployJob, /migrate-vocabulary-cache-phonetic\.js[\s\S]+--dry-run/u)
assert.match(deployJob, /'"updates":0'/u)
assert.match(deployJob, /'"conflicts":0'/u)
assert.match(deployJob, /compose run --rm --no-deps[\s\S]+MONGODB_DB_NAME/u)
assert.match(deployJob, /docker compose ps -aq api/u)
assert.match(deployJob, /writebuddy-api-rollback:\$\{RELEASE_SHA\}/u)
assert.match(deployJob, /docker compose logs --tail=120 api \|\| true/u)
assert.match(deployJob, /curl -fsS http:\/\/localhost:9001\/version/u)
assert.match(deployJob, /http:\/\/localhost:9001\/vocabulary\/lookup/u)

const migrationCheck = deployJob.indexOf('migrate-vocabulary-cache-phonetic.js')
const deployCommand = deployJob.indexOf('docker compose up -d api')
assert.ok(migrationCheck >= 0 && deployCommand > migrationCheck, 'migration preflight must run before deploy')

console.log('Deploy workflow safety contract passed')
