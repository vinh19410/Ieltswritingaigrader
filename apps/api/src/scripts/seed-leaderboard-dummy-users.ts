/**
 * Seed script: clean anonymous users + insert 10 dummy leaderboard users.
 *
 * Usage:
 *   MONGODB_URI=... CLERK_SECRET_KEY=... npx ts-node -r tsconfig-paths/register \
 *     src/scripts/seed-leaderboard-dummy-users.ts [--dry-run]
 *
 * What it does:
 *   1. Finds all distinct userIds in grading_results
 *   2. Queries Clerk to detect which ones don't exist (anonymous leftovers)
 *   3. Deletes grading_results for unresolvable userIds (unless --dry-run)
 *   4. Inserts 10 dummy users into leaderboard_user_identities + grading_results
 */

import { MongoClient, ObjectId } from 'mongodb';
import { createClerkClient } from '@clerk/backend';

const DRY_RUN = process.argv.includes('--dry-run');
const DB_NAME = 'ielts_writing_ai_grader';
const DUMMY_PREFIX = 'dummy_user_';

// ── Dummy user definitions ────────────────────────────────────────────────────

interface DummyUser {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  /** Array of {task, overallBand, daysAgo} */
  submissions: { task: 'task1' | 'task2'; overallBand: number; daysAgo: number }[];
}

const DUMMY_USERS: DummyUser[] = [
  {
    userId: `${DUMMY_PREFIX}001`,
    displayName: 'Minh Anh Nguyen',
    avatarUrl: null,
    // High performer – good for highest_band tab
    submissions: [
      { task: 'task2', overallBand: 7.0, daysAgo: 28 },
      { task: 'task2', overallBand: 7.5, daysAgo: 21 },
      { task: 'task2', overallBand: 8.0, daysAgo: 14 },
      { task: 'task1', overallBand: 7.5, daysAgo: 7 },
      { task: 'task2', overallBand: 8.5, daysAgo: 2 },
    ],
  },
  {
    userId: `${DUMMY_PREFIX}002`,
    displayName: 'Tran Phuong Linh',
    avatarUrl: null,
    // Strong improver – good for most_improved tab
    submissions: [
      { task: 'task2', overallBand: 5.0, daysAgo: 29 },
      { task: 'task2', overallBand: 5.5, daysAgo: 22 },
      { task: 'task1', overallBand: 5.5, daysAgo: 16 },
      { task: 'task2', overallBand: 6.5, daysAgo: 9 },
      { task: 'task2', overallBand: 7.5, daysAgo: 3 },
    ],
  },
  {
    userId: `${DUMMY_PREFIX}003`,
    displayName: 'David Chen',
    avatarUrl: null,
    // Very active – good for most_active tab
    submissions: [
      { task: 'task1', overallBand: 6.0, daysAgo: 30 },
      { task: 'task2', overallBand: 6.5, daysAgo: 27 },
      { task: 'task1', overallBand: 6.0, daysAgo: 24 },
      { task: 'task2', overallBand: 6.5, daysAgo: 21 },
      { task: 'task1', overallBand: 6.5, daysAgo: 18 },
      { task: 'task2', overallBand: 7.0, daysAgo: 15 },
      { task: 'task1', overallBand: 6.5, daysAgo: 12 },
      { task: 'task2', overallBand: 7.0, daysAgo: 9 },
      { task: 'task1', overallBand: 7.0, daysAgo: 5 },
    ],
  },
  {
    userId: `${DUMMY_PREFIX}004`,
    displayName: 'Sofia Ramirez',
    avatarUrl: null,
    submissions: [
      { task: 'task2', overallBand: 6.5, daysAgo: 25 },
      { task: 'task2', overallBand: 7.0, daysAgo: 17 },
      { task: 'task2', overallBand: 7.5, daysAgo: 10 },
      { task: 'task2', overallBand: 8.0, daysAgo: 4 },
    ],
  },
  {
    userId: `${DUMMY_PREFIX}005`,
    displayName: 'Hoang Duc Nam',
    avatarUrl: null,
    // Moderate improver
    submissions: [
      { task: 'task1', overallBand: 5.5, daysAgo: 28 },
      { task: 'task1', overallBand: 5.5, daysAgo: 20 },
      { task: 'task1', overallBand: 6.0, daysAgo: 13 },
      { task: 'task2', overallBand: 6.5, daysAgo: 6 },
    ],
  },
  {
    userId: `${DUMMY_PREFIX}006`,
    displayName: 'Emma Wilson',
    avatarUrl: null,
    submissions: [
      { task: 'task2', overallBand: 7.5, daysAgo: 26 },
      { task: 'task1', overallBand: 7.0, daysAgo: 19 },
      { task: 'task2', overallBand: 7.5, daysAgo: 12 },
      { task: 'task2', overallBand: 8.0, daysAgo: 5 },
    ],
  },
  {
    userId: `${DUMMY_PREFIX}007`,
    displayName: 'Le Thi Thanh Hoa',
    avatarUrl: null,
    // Active + improving
    submissions: [
      { task: 'task1', overallBand: 4.5, daysAgo: 30 },
      { task: 'task2', overallBand: 5.0, daysAgo: 25 },
      { task: 'task1', overallBand: 5.0, daysAgo: 20 },
      { task: 'task2', overallBand: 5.5, daysAgo: 15 },
      { task: 'task1', overallBand: 6.0, daysAgo: 10 },
      { task: 'task2', overallBand: 6.5, daysAgo: 4 },
    ],
  },
  {
    userId: `${DUMMY_PREFIX}008`,
    displayName: 'Rajesh Kumar',
    avatarUrl: null,
    submissions: [
      { task: 'task2', overallBand: 6.0, daysAgo: 27 },
      { task: 'task2', overallBand: 6.5, daysAgo: 18 },
      { task: 'task1', overallBand: 6.0, daysAgo: 11 },
      { task: 'task2', overallBand: 7.0, daysAgo: 4 },
    ],
  },
  {
    userId: `${DUMMY_PREFIX}009`,
    displayName: 'Pham Ngoc Bich',
    avatarUrl: null,
    // Near top performer
    submissions: [
      { task: 'task2', overallBand: 7.0, daysAgo: 29 },
      { task: 'task2', overallBand: 7.5, daysAgo: 22 },
      { task: 'task1', overallBand: 7.0, daysAgo: 15 },
      { task: 'task2', overallBand: 8.0, daysAgo: 8 },
      { task: 'task1', overallBand: 7.5, daysAgo: 2 },
    ],
  },
  {
    userId: `${DUMMY_PREFIX}010`,
    displayName: 'James O\'Brien',
    avatarUrl: null,
    submissions: [
      { task: 'task1', overallBand: 5.5, daysAgo: 26 },
      { task: 'task2', overallBand: 6.0, daysAgo: 18 },
      { task: 'task1', overallBand: 6.5, daysAgo: 10 },
      { task: 'task2', overallBand: 7.0, daysAgo: 3 },
    ],
  },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

function daysAgoDate(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

function buildGradingResult(userId: string, sub: { task: string; overallBand: number; daysAgo: number }) {
  const band = sub.overallBand;
  // Derive sub-scores with slight variation around overallBand
  const jitter = () => Math.round((band + (Math.random() * 1 - 0.5)) * 2) / 2;
  return {
    _id: new ObjectId(),
    userId,
    essayId: new ObjectId(),
    task: sub.task,
    overallBand: band,
    taskResponse: jitter(),
    coherenceCohesion: jitter(),
    lexicalResource: jitter(),
    grammaticalRange: jitter(),
    errors: [],
    model: 'seed',
    gradedAt: daysAgoDate(sub.daysAgo),
  };
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required');

  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const db = client.db(DB_NAME);
  const gradingCol = db.collection('grading_results');
  const identitiesCol = db.collection('leaderboard_user_identities');

  console.log(`\n${DRY_RUN ? '🔍 DRY RUN – no writes' : '🚀 LIVE RUN'}\n`);

  // ── Step 1: Detect and remove anonymous users ─────────────────────────────

  const clerkKey = process.env.CLERK_SECRET_KEY;
  if (clerkKey) {
    console.log('🔍 Detecting anonymous users via Clerk...');
    const allUserIds: string[] = await gradingCol.distinct('userId');
    const realUserIds = allUserIds.filter(
      (id) => id != null && !id.startsWith(DUMMY_PREFIX),
    );

    console.log(`  Found ${realUserIds.length} real userIds in grading_results`);

    const clerkClient = createClerkClient({ secretKey: clerkKey });
    const unknownIds: string[] = [];
    const BATCH = 100;

    for (let i = 0; i < realUserIds.length; i += BATCH) {
      const batch = realUserIds.slice(i, i + BATCH);
      const res = await clerkClient.users.getUserList({ userId: batch, limit: BATCH });
      const found = new Set(res.data.map((u) => u.id));
      for (const id of batch) {
        if (!found.has(id)) unknownIds.push(id);
      }
    }

    if (unknownIds.length === 0) {
      console.log('  ✓ No anonymous users found\n');
    } else {
      console.log(`  ⚠ Found ${unknownIds.length} anonymous userId(s): ${unknownIds.slice(0, 5).join(', ')}${unknownIds.length > 5 ? '...' : ''}`);
      if (!DRY_RUN) {
        const result = await gradingCol.deleteMany({ userId: { $in: unknownIds } });
        console.log(`  🗑  Deleted ${result.deletedCount} grading_results records\n`);
      } else {
        const count = await gradingCol.countDocuments({ userId: { $in: unknownIds } });
        console.log(`  [dry-run] Would delete ${count} grading_results records\n`);
      }
    }
  } else {
    console.log('⚠ CLERK_SECRET_KEY not set – skipping anonymous user cleanup\n');
  }

  // ── Step 2: Clean existing dummy users ───────────────────────────────────

  const dummyIds = DUMMY_USERS.map((u) => u.userId);
  if (!DRY_RUN) {
    await gradingCol.deleteMany({ userId: { $in: dummyIds } });
    await identitiesCol.deleteMany({ userId: { $in: dummyIds } });
    console.log('🧹 Cleaned existing dummy user data');
  }

  // ── Step 3: Insert dummy grading_results + identities ────────────────────

  for (const user of DUMMY_USERS) {
    const docs = user.submissions.map((sub) => buildGradingResult(user.userId, sub));

    if (!DRY_RUN) {
      await gradingCol.insertMany(docs);
      await identitiesCol.replaceOne(
        { userId: user.userId },
        { userId: user.userId, displayName: user.displayName, avatarUrl: user.avatarUrl, createdAt: new Date() },
        { upsert: true },
      );
      console.log(`  ✓ ${user.displayName} (${user.userId}) – ${docs.length} submissions`);
    } else {
      const bands = docs.map((d) => d.overallBand);
      console.log(`  [dry-run] ${user.displayName}: ${docs.length} submissions, bands ${Math.min(...bands)}–${Math.max(...bands)}`);
    }
  }

  console.log('\n✅ Done');
  await client.close();
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});
