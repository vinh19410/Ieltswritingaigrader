import type {
  QuestionsEtlDataset,
  ReconcileBucketMismatch,
  ReconcileCountResult,
  ReconcileReport,
} from './types.ts';
import {
  BUCKET_SIZE,
  canonicalizeQuestionRow,
  canonicalizeQuestionSqlRow,
  canonicalizeRawPayloadRow,
  canonicalizeRawPayloadSqlRow,
  canonicalizeSurfaceRow,
  canonicalizeSurfaceSqlRow,
  compareBuckets,
  createSqliteReconcileTarget,
  createWranglerReconcileTarget,
  type ReconcileTarget,
} from './reconcile-helpers.ts';

export {
  BUCKET_SIZE,
  createSqliteReconcileTarget,
  createWranglerReconcileTarget,
  type ReconcileTarget,
};

function computeExpectedTier2(dataset: QuestionsEtlDataset): Record<string, number> {
  const agg: Record<string, number> = {
    'questions.with_source_image_url': 0,
    'questions.with_visual_inventory': 0,
    'raw_payloads.inline': 0,
    'raw_payloads.r2_offloaded': 0,
  };
  for (const q of dataset.questions) {
    const key = `questions.task_status.${q.task}.${q.status}`;
    agg[key] = (agg[key] ?? 0) + 1;
    if (q.sourceImageUrl !== null) agg['questions.with_source_image_url'] += 1;
    if (q.visualInventoryJson !== null) agg['questions.with_visual_inventory'] += 1;
  }
  for (const s of dataset.surfaces) {
    const key = `surfaces.type_version.${s.surfaceType}.${s.version}`;
    agg[key] = (agg[key] ?? 0) + 1;
  }
  for (const r of dataset.rawPayloads) {
    if (r.rawPayloadJson !== null) agg['raw_payloads.inline'] += 1;
    if (r.rawPayloadR2Key !== null) agg['raw_payloads.r2_offloaded'] += 1;
  }
  return agg;
}

async function queryActualTier2(target: ReconcileTarget): Promise<Record<string, number>> {
  const agg: Record<string, number> = {
    'questions.with_source_image_url': 0,
    'questions.with_visual_inventory': 0,
    'raw_payloads.inline': 0,
    'raw_payloads.r2_offloaded': 0,
  };

  const qByTaskStatus = await target.query<{ task: string; status: string; cnt: number }>(
    `SELECT task, status, COUNT(*) AS cnt FROM writing_questions GROUP BY task, status ORDER BY task, status`,
  );
  for (const row of qByTaskStatus) {
    agg[`questions.task_status.${row.task}.${row.status}`] = Number(row.cnt);
  }

  const qFlags = await target.query<{ with_img: number; with_vis: number }>(
    `SELECT SUM(CASE WHEN source_image_url IS NOT NULL THEN 1 ELSE 0 END) AS with_img, ` +
      `SUM(CASE WHEN visual_inventory_json IS NOT NULL THEN 1 ELSE 0 END) AS with_vis FROM writing_questions`,
  );
  agg['questions.with_source_image_url'] = Number(qFlags[0]?.with_img ?? 0);
  agg['questions.with_visual_inventory'] = Number(qFlags[0]?.with_vis ?? 0);

  const sByTypeVer = await target.query<{ surface_type: string; version: string; cnt: number }>(
    `SELECT surface_type, version, COUNT(*) AS cnt FROM writing_question_surfaces ` +
      `GROUP BY surface_type, version ORDER BY surface_type, version`,
  );
  for (const row of sByTypeVer) {
    agg[`surfaces.type_version.${row.surface_type}.${row.version}`] = Number(row.cnt);
  }

  const rawFlags = await target.query<{ inline_cnt: number; r2_cnt: number }>(
    `SELECT SUM(CASE WHEN raw_payload_json IS NOT NULL THEN 1 ELSE 0 END) AS inline_cnt, ` +
      `SUM(CASE WHEN raw_payload_r2_key IS NOT NULL THEN 1 ELSE 0 END) AS r2_cnt FROM writing_question_raw_payloads`,
  );
  agg['raw_payloads.inline'] = Number(rawFlags[0]?.inline_cnt ?? 0);
  agg['raw_payloads.r2_offloaded'] = Number(rawFlags[0]?.r2_cnt ?? 0);
  return agg;
}

async function queryCount(target: ReconcileTarget, sql: string): Promise<number> {
  const rows = await target.query<{ cnt: number }>(sql);
  return Number(rows[0]?.cnt ?? 0);
}

export async function reconcileDataset(
  expected: QuestionsEtlDataset,
  target: ReconcileTarget,
  options?: { bucketSize?: number },
): Promise<ReconcileReport> {
  const bucketSize = options?.bucketSize ?? BUCKET_SIZE;
  if (!Number.isInteger(bucketSize) || bucketSize <= 0) {
    throw new RangeError(`bucketSize must be a positive integer, got: ${bucketSize}`);
  }

  // Tier 1: COUNT(*) + throttle_config premium seed check
  const counts: Record<string, ReconcileCountResult> = {};
  const checkCount = (table: string, exp: number, act: number) => {
    counts[table] = { expected: exp, actual: act, match: exp === act };
  };
  checkCount('writing_questions', expected.questions.length, await queryCount(target, 'SELECT COUNT(*) AS cnt FROM writing_questions'));
  checkCount('writing_question_surfaces', expected.surfaces.length, await queryCount(target, 'SELECT COUNT(*) AS cnt FROM writing_question_surfaces'));
  checkCount('writing_question_raw_payloads', expected.rawPayloads.length, await queryCount(target, 'SELECT COUNT(*) AS cnt FROM writing_question_raw_payloads'));
  const premiumSeedCount = await queryCount(target, "SELECT COUNT(*) AS cnt FROM throttle_config WHERE plan = 'premium'");
  const premiumSeedPresent = premiumSeedCount >= 1;

  // Tier 2: Aggregate parity
  const expectedTier2 = computeExpectedTier2(expected);
  const actualTier2 = await queryActualTier2(target);
  const tier2Mismatches: string[] = [];
  const allTier2Keys = new Set([...Object.keys(expectedTier2), ...Object.keys(actualTier2)]);
  for (const key of [...allTier2Keys].sort()) {
    const exp = expectedTier2[key] ?? 0;
    const act = actualTier2[key] ?? 0;
    if (exp !== act) tier2Mismatches.push(`${key}: expected=${exp}, actual=${act}`);
  }

  // Tier 3: Canonical SHA-256 per bucket
  const actualQuestions = await target.query<Record<string, unknown>>(
    `SELECT id, content_hash, task, type, status, title, prompt_text, source_url, ` +
      `source_image_url, tags_json, visual_inventory_json, meta_json, created_at, updated_at ` +
      `FROM writing_questions ORDER BY id ASC`,
  );
  const actualSurfaces = await target.query<Record<string, unknown>>(
    `SELECT question_id, surface_type, version, source_hash, generated_at, payload_json ` +
      `FROM writing_question_surfaces ORDER BY question_id ASC, surface_type ASC, version ASC`,
  );
  const actualRawPayloads = await target.query<Record<string, unknown>>(
    `SELECT question_id, raw_payload_json, raw_payload_r2_key, updated_at ` +
      `FROM writing_question_raw_payloads ORDER BY question_id ASC`,
  );

  const tier3Mismatches: ReconcileBucketMismatch[] = [
    ...compareBuckets(
      'writing_questions',
      expected.questions.map(canonicalizeQuestionRow),
      actualQuestions.map(canonicalizeQuestionSqlRow),
      bucketSize,
    ),
    ...compareBuckets(
      'writing_question_surfaces',
      expected.surfaces.map(canonicalizeSurfaceRow),
      actualSurfaces.map(canonicalizeSurfaceSqlRow),
      bucketSize,
    ),
    ...compareBuckets(
      'writing_question_raw_payloads',
      expected.rawPayloads.map(canonicalizeRawPayloadRow),
      actualRawPayloads.map(canonicalizeRawPayloadSqlRow),
      bucketSize,
    ),
  ];

  const tier1Errors =
    Object.values(counts).filter((c) => !c.match).length + (premiumSeedPresent ? 0 : 1);
  const mismatchCount = tier1Errors + tier2Mismatches.length + tier3Mismatches.length;

  return {
    ok: mismatchCount === 0,
    mismatchCount,
    tier1: { counts, premiumSeedPresent },
    tier2: { mismatches: tier2Mismatches, expected: expectedTier2, actual: actualTier2 },
    tier3: {
      bucketSize,
      checkedTables: ['writing_questions', 'writing_question_surfaces', 'writing_question_raw_payloads'],
      mismatches: tier3Mismatches,
    },
  };
}
