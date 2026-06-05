import { MongoClient } from 'mongodb';

async function migrate() {
  const client = new MongoClient(process.env.MONGODB_URI!);
  await client.connect();
  const db = client.db();

  const sampleTx = await db.collection('transactions').findOne({});
  if (sampleTx && 'tier' in sampleTx) {
    const txResult = await db.collection('transactions').updateMany(
      { tier: 'student' },
      { $set: { tier: 'premium' } },
    );
    console.log(`transactions: updated ${txResult.modifiedCount} documents`);
  } else {
    console.log('transactions: no tier field found, skipping');
  }

  const tierCollections = ['users', 'subscriptions', 'orders'];
  for (const col of tierCollections) {
    const result = await db.collection(col).updateMany(
      { tier: 'student' },
      { $set: { tier: 'premium' } },
    );
    console.log(`${col}: updated ${result.modifiedCount} documents`);
  }

  const existingPremium = await db
    .collection('throttle_config')
    .findOne({ plan: 'premium' });
  if (!existingPremium) {
    const throttleResult = await db.collection('throttle_config').updateMany(
      { plan: 'student' },
      { $set: { plan: 'premium' } },
    );
    console.log(
      `throttle_config: updated ${throttleResult.modifiedCount} documents`,
    );
  } else {
    console.log('throttle_config: premium doc already exists, skipping rename');
  }

  await client.close();
  console.log('Migration complete');
}

migrate().catch((err) => {
  console.error(err);
  process.exit(1);
});
