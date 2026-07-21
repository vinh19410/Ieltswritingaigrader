import { MongoClient } from 'mongodb';
import { removeOwnerShareComments } from '../shared-submissions/remove-owner-share-comments';

const APPLY = process.argv.includes('--apply');

async function main(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is required');
  }

  const dbName = process.env.MONGODB_DB_NAME ?? 'ielts_writing_ai_grader';
  const client = new MongoClient(uri, { appName: 'writebuddy-owner-comment-cleanup' });

  try {
    await client.connect();
    const result = await removeOwnerShareComments(client.db(dbName), APPLY);

    if (!APPLY) {
      console.log(`Dry run: ${result.matchedCount} owner comment(s) would be deleted.`);
      console.log('Run again with --apply after deploying the owner-comment guard.');
      return;
    }

    console.log(
      `Deleted ${result.deletedCount} of ${result.matchedCount} matching owner comment(s).`,
    );
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
