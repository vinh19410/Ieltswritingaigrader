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
assert.match(deployJob, /migrate-vocabulary-cache-phonetic\.js[\s\S]+--dry-run/u)
assert.match(deployJob, /'"updates":0'/u)
assert.match(deployJob, /'"conflicts":0'/u)
assert.match(deployJob, /compose run --rm --no-deps[\s\S]+MONGODB_DB_NAME/u)
assert.match(deployJob, /docker compose ps -aq api/u)
assert.match(deployJob, /writebuddy-api-rollback:\$\{RELEASE_SHA\}/u)
assert.match(deployJob, /prewarm-sample-essay-framework --apply --activate/u)
assert.match(deployJob, /prewarm-sample-essay-framework --rollback/u)
assert.match(deployJob, /"changed":true/u)
assert.match(deployJob, /refusing binary rollback/u)
assert.match(deployJob, /writing-questions\/\$\{sample_question_id\}\/sample-essay/u)
assert.match(deployJob, /task: "task1"[\s\S]+imageUrl: \{ \$type: "string" \}/u)
assert.match(deployJob, /docker compose logs --tail=120 api \|\| true/u)
assert.match(deployJob, /curl -fsS http:\/\/localhost:9001\/version/u)
assert.match(deployJob, /http:\/\/localhost:9001\/vocabulary\/lookup/u)

const migrationCheck = deployJob.indexOf('migrate-vocabulary-cache-phonetic.js')
const rollbackImageCapture = deployJob.indexOf('writebuddy-api-rollback:${RELEASE_SHA}')
const frameworkActivation = deployJob.indexOf('prewarm-sample-essay-framework --apply --activate')
const frameworkRollback = deployJob.indexOf('prewarm-sample-essay-framework --rollback')
const binaryRollback = deployJob.indexOf('WRITEBUDDY_API_IMAGE="$rollback_image" docker compose up -d api')
const deployCommand = deployJob.lastIndexOf('docker compose up -d api')
assert.ok(migrationCheck >= 0 && deployCommand > migrationCheck, 'migration preflight must run before deploy')
assert.ok(
  rollbackImageCapture >= 0 && frameworkActivation > rollbackImageCapture,
  'rollback image must be captured before framework activation',
)
assert.ok(
  frameworkActivation >= 0 && deployCommand > frameworkActivation,
  'framework activation must finish before the new API image starts',
)
assert.ok(
  frameworkRollback >= 0 && binaryRollback > frameworkRollback,
  'rollback function must switch framework state before binary rollback',
)

console.log('Deploy workflow safety contract passed')
