import { MongoClient, ObjectId } from 'mongodb';

// Run with: MONGODB_URI=... npx ts-node src/leaderboard/backfill-task-field.ts

const MONGODB_URI = process.env.MONGODB_URI ?? '';
const MONGODB_DB_NAME = process.env.MONGODB_DB_NAME ?? 'ielts_writing_ai_grader';
const BATCH_SIZE = 500;

async function backfill() {
  if (!MONGODB_URI) {
    console.error('MONGODB_URI env var required');
    process.exit(1);
  }

  const client = new MongoClient(MONGODB_URI);
  await client.connect();
  const db = client.db(MONGODB_DB_NAME);

  const gradingResults = db.collection('grading_results');
  const essays = db.collection('essays');

  const total = await gradingResults.countDocuments({ task: { $exists: false } });
  console.log(`Found ${total} grading_results without task field`);

  if (total === 0) {
    console.log('Nothing to backfill');
    await client.close();
    return;
  }

  let processed = 0;
  const cursor = gradingResults.find({ task: { $exists: false } }).batchSize(BATCH_SIZE);

  let batch: { gradingId: ObjectId; essayId: ObjectId }[] = [];

  for await (const doc of cursor) {
    batch.push({ gradingId: doc._id, essayId: doc.essayId });

    if (batch.length >= BATCH_SIZE) {
      await processBatch(batch, essays, gradingResults);
      processed += batch.length;
      console.log(`Processed ${processed}/${total}`);
      batch = [];
    }
  }

  if (batch.length > 0) {
    await processBatch(batch, essays, gradingResults);
    processed += batch.length;
    console.log(`Processed ${processed}/${total}`);
  }

  console.log('Backfill complete');
  await client.close();
}

async function processBatch(
  batch: { gradingId: ObjectId; essayId: ObjectId }[],
  essays: any,
  gradingResults: any,
) {
  const essayIds = batch.map((b) => b.essayId);
  const essayDocs = await essays.find(
    { _id: { $in: essayIds } },
    { projection: { _id: 1, task: 1 } },
  ).toArray();

  const essayMap = new Map(essayDocs.map((e: any) => [e._id.toString(), e.task]));

  const ops = batch
    .map((b) => {
      const task = essayMap.get(b.essayId.toString());
      if (!task) return null;
      return {
        updateOne: {
          filter: { _id: b.gradingId },
          update: { $set: { task } },
        },
      };
    })
    .filter(Boolean);

  if (ops.length > 0) {
    await gradingResults.bulkWrite(ops, { ordered: false });
  }
}

backfill().catch((err) => {
  console.error('Backfill failed:', err);
  process.exit(1);
});
