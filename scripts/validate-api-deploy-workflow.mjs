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
assert.match(deployJob, /github\.event_name == 'push'/u)
assert.match(deployJob, /github\.event_name == 'workflow_dispatch'/u)
assert.match(deployJob, /RELEASE_SHA: \$\{\{ inputs\.release_sha \|\| github\.sha \}\}/u)
assert.match(deployJob, /CONFIRM_DATABASE: \$\{\{ inputs\.confirm_database \|\| vars\.PRODUCTION_MONGODB_DB_NAME \}\}/u)
assert.match(deployJob, /RELEASE_IMAGE: \$\{\{ steps\.deploy\.outputs\.release_image \}\}/u)
assert.match(deployJob, /release_image=\$\{DOCKERHUB_USERNAME\}\/\$\{IMAGE_REPOSITORY\}:\$\{RELEASE_SHA\}/u)
assert.match(deployJob, /release_sha must be a full lowercase Git commit SHA/u)
assert.match(deployJob, /git merge-base --is-ancestor "\$RELEASE_SHA" FETCH_HEAD/u)
assert.match(deployJob, /compose run --rm --no-deps[\s\S]+MONGODB_DB_NAME/u)
assert.match(deployJob, /docker compose ps -aq api/u)
assert.match(deployJob, /writebuddy-api-rollback:\$\{RELEASE_SHA\}/u)
assert.match(deployJob, /docker compose logs --tail=120 api \|\| true/u)
assert.match(deployJob, /curl -fsS http:\/\/localhost:9001\/health/u)
assert.match(deployJob, /curl -fsS http:\/\/localhost:9001\/version/u)

assert.doesNotMatch(deployJob, /migrate-vocabulary-cache-phonetic/u)
assert.doesNotMatch(deployJob, /prewarm-sample-essay-framework/u)
assert.doesNotMatch(deployJob, /vocabulary\/lookup/u)
assert.doesNotMatch(deployJob, /sample-essay/u)

const dbConfirm = deployJob.indexOf('confirm_database does not match the Compose api MONGODB_DB_NAME')
const rollbackImageCapture = deployJob.indexOf('writebuddy-api-rollback:${RELEASE_SHA}')
const binaryRollback = deployJob.indexOf('WRITEBUDDY_API_IMAGE="$rollback_image" docker compose up -d api')
const deployCommand = deployJob.lastIndexOf('WRITEBUDDY_API_IMAGE="$RELEASE_IMAGE" docker compose up -d api')
const healthCheck = deployJob.indexOf('curl -fsS http://localhost:9001/health')
const versionCheck = deployJob.indexOf('curl -fsS http://localhost:9001/version')
const healthFailureRollback = deployJob.indexOf('if [ "$healthy" -ne 1 ]; then')

assert.ok(dbConfirm >= 0 && deployCommand > dbConfirm, 'DB confirmation must run before deploy')
assert.ok(rollbackImageCapture >= 0 && deployCommand > rollbackImageCapture, 'rollback image must be captured before deploy')
assert.ok(deployCommand >= 0 && healthCheck > deployCommand, 'health check must run after deploy')
assert.ok(healthCheck >= 0 && versionCheck > healthCheck, 'version check must run after health check')
assert.ok(binaryRollback >= 0 && binaryRollback < deployCommand, 'rollback helper must exist before the release deploy')
assert.ok(healthFailureRollback >= 0 && deployJob.indexOf('rollback', healthFailureRollback) > healthFailureRollback, 'health failure must invoke rollback')

console.log('Deploy workflow safety contract passed')
