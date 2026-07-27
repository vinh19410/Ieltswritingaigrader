import {
  DeleteObjectsCommand,
  ListObjectsV2Command,
  S3Client,
} from '@aws-sdk/client-s3'
import { MongoClient } from 'mongodb'

/**
 * One-shot operator cleanup for the retired grading-PDF pipeline: purges every R2 object under the
 * `grading-pdfs/` prefix and drops the two Mongo collections that backed it. It never touches other
 * prefixes or collections, and it defaults to a dry run so a missing `--apply` cannot delete data.
 *
 * Run: pnpm --filter @writebuddy/api exec tsx --env-file .env src/scripts/purge-grading-pdf-artifacts.ts [--apply]
 * Env: GRADING_PDF_BUCKET_NAME, CLOUDFLARE_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY,
 *      MONGODB_URI, MONGODB_DB_NAME
 */

const R2_PREFIX = 'grading-pdfs/'
const MONGO_COLLECTIONS = ['grading_pdf_artifacts', 'grading_pdf_jobs'] as const

const apply = process.argv.includes('--apply')

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Missing required env var: ${name}`)
  return value
}

async function purgeR2(): Promise<number> {
  const bucket = requireEnv('GRADING_PDF_BUCKET_NAME')
  const accountId = requireEnv('CLOUDFLARE_ACCOUNT_ID')
  const s3 = new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: requireEnv('R2_ACCESS_KEY_ID'),
      secretAccessKey: requireEnv('R2_SECRET_ACCESS_KEY'),
    },
  })

  let continuationToken: string | undefined
  let total = 0

  do {
    const listed = await s3.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: R2_PREFIX,
        ContinuationToken: continuationToken,
      }),
    )

    const keys = (listed.Contents ?? [])
      .map((object) => object.Key)
      .filter((key): key is string => Boolean(key && key.startsWith(R2_PREFIX)))

    total += keys.length

    if (keys.length && apply) {
      const deleted = await s3.send(
        new DeleteObjectsCommand({
          Bucket: bucket,
          Delete: { Objects: keys.map((Key) => ({ Key })) },
        }),
      )
      for (const failure of deleted.Errors ?? []) {
        console.error(`  ✗ failed to delete ${failure.Key}: ${failure.Code} ${failure.Message}`)
      }
    }

    continuationToken = listed.IsTruncated ? listed.NextContinuationToken : undefined
  } while (continuationToken)

  console.log(
    `R2 ${bucket}/${R2_PREFIX}: ${apply ? `deleted ${total}` : `${total} object(s) would be deleted`}`,
  )
  return total
}

async function purgeMongo(): Promise<void> {
  const client = new MongoClient(requireEnv('MONGODB_URI'))
  await client.connect()
  try {
    const db = client.db(requireEnv('MONGODB_DB_NAME'))
    const existing = new Set(
      (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name),
    )

    for (const name of MONGO_COLLECTIONS) {
      if (!existing.has(name)) {
        console.log(`Mongo ${name}: absent, nothing to drop`)
        continue
      }
      const count = await db.collection(name).estimatedDocumentCount()
      if (apply) {
        await db.collection(name).drop()
        console.log(`Mongo ${name}: dropped (~${count} docs)`)
      } else {
        console.log(`Mongo ${name}: would drop (~${count} docs)`)
      }
    }
  } finally {
    await client.close()
  }
}

async function main(): Promise<void> {
  console.log(apply ? '=== APPLY: deleting grading-PDF data ===' : '=== DRY RUN (pass --apply to execute) ===')
  await purgeR2()
  await purgeMongo()
  console.log('Done.')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
