import { MongoClient, ObjectId } from 'mongodb'
import {
  createImagePipeline,
  resolveImagePipelineConfig,
  type ImagePipeline,
} from '../writing-question-crawler/image-watermark-pipeline'

const CONCURRENCY = 10
const YOUPASS_PATTERN = /youpass/

// Shares the exact algorithm and R2 key convention (writing-questions/{assetId}.png)
// with the live crawler (crawl-writing-questions.service.ts via
// enrich-with-r2-images.ts) so a doc migrated by either path HEAD-hits the
// other's R2 object instead of reprocessing it.
export async function processOne(
  doc: { _id: unknown; imageUrl: string },
  db: ReturnType<MongoClient['db']>,
  pipeline: ImagePipeline,
): Promise<'ok' | 'error'> {
  const id = String(doc._id)
  const result = await pipeline.processYoupassImage(doc.imageUrl)

  if (!result) {
    console.error(`  ✗ ${id}: xử lý ảnh thất bại (xem log image-watermark-pipeline phía trên)`)
    return 'error'
  }

  await db.collection('writing_questions').updateOne(
    { _id: new ObjectId(id) },
    { $set: { imageUrl: result.r2Url, sourceImageUrl: doc.imageUrl, updatedAt: new Date() } },
  )
  return 'ok'
}

async function runBatch<T>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<void>,
): Promise<void> {
  let i = 0
  const workers = Array.from({ length: concurrency }, async () => {
    while (i < items.length) {
      const item = items[i++]
      await fn(item)
    }
  })
  await Promise.all(workers)
}

async function main() {
  const pipeline = createImagePipeline(
    resolveImagePipelineConfig((key) => process.env[key]),
  )
  const client = new MongoClient(process.env.MONGODB_URI!)
  await client.connect()
  const db = client.db(process.env.MONGODB_DB_NAME!)

  const docs = await db
    .collection('writing_questions')
    .find(
      { imageUrl: { $regex: YOUPASS_PATTERN } },
      { projection: { _id: 1, imageUrl: 1 } },
    )
    .toArray()

  console.log(`Processing ${docs.length} questions with youpass watermarks...`)

  let done = 0
  let errors = 0
  const start = Date.now()

  await runBatch(docs, CONCURRENCY, async (doc) => {
    const result = await processOne(doc as { _id: unknown; imageUrl: string }, db, pipeline)
    done++
    if (result === 'error') errors++
    if (done % 10 === 0 || done === docs.length) {
      const elapsed = ((Date.now() - start) / 1000).toFixed(1)
      const rate = (done / ((Date.now() - start) / 1000)).toFixed(1)
      console.log(`  [${done}/${docs.length}] ${elapsed}s elapsed | ${rate} img/s | ${errors} errors`)
    }
  })

  const total = ((Date.now() - start) / 1000).toFixed(1)
  console.log(`\nDone: ${done - errors} ok, ${errors} errors in ${total}s`)
  await client.close()
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
