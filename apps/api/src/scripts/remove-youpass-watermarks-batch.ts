import { execSync } from 'node:child_process'
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import { MongoClient, ObjectId } from 'mongodb'

const CONCURRENCY = 10
const YOUPASS_PATTERN = /youpass/

const s3 = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
})

async function downloadImage(url: string): Promise<Buffer> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`)
  return Buffer.from(await res.arrayBuffer())
}

function removeWatermark(inputPath: string, outputPath: string): void {
  execSync(
    `magick "${inputPath}" -background white -alpha remove -alpha off -white-threshold 82% "${outputPath}"`,
    { stdio: 'ignore' },
  )
}

async function uploadToR2(buffer: Buffer, key: string): Promise<string> {
  await s3.send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME!,
      Key: key,
      Body: buffer,
      ContentType: 'image/png',
    }),
  )
  return `${process.env.R2_PUBLIC_URL}/${key}`
}

async function processOne(
  doc: { _id: unknown; imageUrl: string },
  db: ReturnType<MongoClient['db']>,
): Promise<'ok' | 'skip' | 'error'> {
  const id = String(doc._id)
  const tmpIn = join(tmpdir(), `wm_in_${id}.png`)
  const tmpOut = join(tmpdir(), `wm_out_${id}.png`)

  try {
    const imgBuffer = await downloadImage(doc.imageUrl)
    writeFileSync(tmpIn, imgBuffer)
    removeWatermark(tmpIn, tmpOut)

    const cleanBuffer = readFileSync(tmpOut)
    const r2Key = `writing-questions/${id}.png`
    const newUrl = await uploadToR2(cleanBuffer, r2Key)

    await db.collection('writing_questions').updateOne(
      { _id: new ObjectId(id) },
      { $set: { imageUrl: newUrl, updatedAt: new Date() } },
    )
    return 'ok'
  } catch (err) {
    console.error(`  ✗ ${id}: ${(err as Error).message}`)
    return 'error'
  } finally {
    if (existsSync(tmpIn)) unlinkSync(tmpIn)
    if (existsSync(tmpOut)) unlinkSync(tmpOut)
  }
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
  const client = new MongoClient(process.env.MONGODB_URI!)
  await client.connect()
  const db = client.db(process.env.MONGODB_DB_NAME!)

  const docs = await db
    .collection('writing_questions')
    .find(
      { imageUrl: { $regex: 'youpass' } },
      { projection: { _id: 1, imageUrl: 1 } },
    )
    .toArray()

  console.log(`Processing ${docs.length} questions with youpass watermarks...`)

  let done = 0
  let errors = 0
  const start = Date.now()

  await runBatch(docs, CONCURRENCY, async (doc) => {
    const result = await processOne(doc as { _id: unknown; imageUrl: string }, db)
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

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
