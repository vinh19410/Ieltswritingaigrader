import { MongoClient } from 'mongodb';

async function publishDraftQuestions() {
  const client = new MongoClient(process.env.MONGODB_URI!);
  await client.connect();
  const db = client.db('ielts_writing_ai_grader');

  const result = await db.collection('writing_questions').updateMany(
    { status: 'draft' },
    { $set: { status: 'published' } },
  );

  console.log(`writing_questions: updated ${result.modifiedCount} documents from draft to published`);

  await client.close();
}

publishDraftQuestions().catch((err) => {
  console.error(err);
  process.exit(1);
});
