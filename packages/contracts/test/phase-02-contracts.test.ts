import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  UPLOAD_PRESIGN_ALLOWED_MIME_TYPES,
  UPLOAD_PRESIGN_MAX_BYTES,
  fileGradingPresignedRequestSchema,
  gradingJobAcceptedResponseSchema,
  gradingJobPollResponseSchema,
  INTERNAL_BATCH_UPSERT_MAX_ITEMS,
  INTERNAL_UPLOAD_PRESIGN_MAX_BYTES,
  internalBatchUpsertQuestionsRequestSchema,
  internalBatchUpsertQuestionsResponseSchema,
  internalCrawlRunCreateSchema,
  internalQuestionSurfaceActionSchema,
  internalUploadPresignRequestSchema,
  internalWritingQuestionItemSchema,
  uploadPresignRequestSchema,
  uploadPresignResponseSchema,
} from '../src/index.js'

const sampleQuestion = {
  contentHash: 'sha256:abc123',
  task: 'task1' as const,
  type: 'bar chart',
  status: 'draft' as const,
  title: 'Coffee exports 2010-2020',
  promptText: 'The chart below shows coffee exports from four countries.',
  sourceUrl: 'https://example.com/q/1',
  sourceImageUrl: 'https://r2.writebuddy.io.vn/questions/q1.webp',
  tags: ['chart', 'economy'],
}

describe('Phase 02 contracts — upload-presign', () => {
  it('enforces 1..10 MB integer size bounds and MIME allowlist', () => {
    assert.equal(UPLOAD_PRESIGN_MAX_BYTES, 10_485_760)
    for (const contentType of UPLOAD_PRESIGN_ALLOWED_MIME_TYPES) {
      assert.equal(
        uploadPresignRequestSchema.parse({ filename: 'f.bin', contentType, sizeBytes: UPLOAD_PRESIGN_MAX_BYTES }).contentType,
        contentType,
      )
    }
    assert.equal(uploadPresignRequestSchema.safeParse({ filename: 'a.png', contentType: 'image/png', sizeBytes: 1 }).success, true)
    assert.equal(uploadPresignRequestSchema.safeParse({ filename: 'z.pdf', contentType: 'application/pdf', sizeBytes: 0 }).success, false)
    assert.equal(uploadPresignRequestSchema.safeParse({ filename: 'b.pdf', contentType: 'application/pdf', sizeBytes: UPLOAD_PRESIGN_MAX_BYTES + 1 }).success, false)
    assert.equal(uploadPresignRequestSchema.safeParse({ filename: 'f.pdf', contentType: 'application/pdf', sizeBytes: 10.5 }).success, false)
    assert.equal(uploadPresignRequestSchema.safeParse({ filename: 'x.js', contentType: 'application/javascript', sizeBytes: 100 }).success, false)
  })

  it('validates presign response and presigned file-grading request', () => {
    const res = uploadPresignResponseSchema.parse({
      uploadUrl: 'https://r2.example.com/presigned?sig=123',
      objectKey: 'tmp/grading-uploads/user_1/abc.pdf',
      expiresAt: '2026-12-20T03:00:00.000Z',
    })
    const req = fileGradingPresignedRequestSchema.parse({
      r2UploadKey: res.objectKey,
      filename: 'essay.docx',
      contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      question: 'Some people think remote work is better.',
      task: 'task2',
      type: 'agree or disagree',
      questionId: 'q_123',
    })
    assert.equal(req.task, 'task2')
    assert.equal(uploadPresignResponseSchema.safeParse({ ...res, uploadUrl: 'not-a-url' }).success, false)
  })
})

describe('Phase 02 contracts — grading-job', () => {
  it('accepts all 4 statuses on 202 accepted replay and validates poll responses', () => {
    for (const status of ['queued', 'running', 'completed', 'failed'] as const) {
      assert.equal(gradingJobAcceptedResponseSchema.parse({ jobId: 'job_1', status }).status, status)
    }
    assert.equal(
      gradingJobPollResponseSchema.parse({
        jobId: 'job_1',
        kind: 'single',
        status: 'completed',
        result: { overallBand: 7.5 },
        errorCode: null,
        errorMessage: null,
      }).status,
      'completed',
    )
    assert.equal(
      gradingJobPollResponseSchema.parse({
        jobId: 'job_2',
        kind: 'from_file',
        status: 'failed',
        errorCode: 'DOCX_TOO_LARGE',
        errorMessage: 'Exceeded 2 MB',
      }).errorCode,
      'DOCX_TOO_LARGE',
    )
  })
})

describe('Phase 02 contracts — internal-api', () => {
  it('rejects data: base64 URIs in sourceImageUrl and enforces batch-upsert 1..20 items', () => {
    assert.equal(INTERNAL_BATCH_UPSERT_MAX_ITEMS, 20)
    assert.equal(internalWritingQuestionItemSchema.safeParse(sampleQuestion).success, true)
    assert.equal(internalWritingQuestionItemSchema.safeParse({ ...sampleQuestion, sourceImageUrl: null }).success, true)
    assert.equal(internalWritingQuestionItemSchema.safeParse({ ...sampleQuestion, sourceImageUrl: 'data:image/png;base64,AAAA' }).success, false)
    assert.equal(internalWritingQuestionItemSchema.safeParse({ ...sampleQuestion, sourceImageUrl: 'DATA:image/jpeg;base64,BBBB' }).success, false)

    assert.equal(internalBatchUpsertQuestionsRequestSchema.safeParse({ items: [] }).success, false)
    const twenty = Array.from({ length: 20 }, (_, i) => ({ ...sampleQuestion, contentHash: `h:${i}` }))
    assert.equal(internalBatchUpsertQuestionsRequestSchema.safeParse({ items: twenty }).success, true)
    assert.equal(
      internalBatchUpsertQuestionsRequestSchema.safeParse({ items: [...twenty, { ...sampleQuestion, contentHash: 'h:20' }] }).success,
      false,
    )
    assert.equal(internalBatchUpsertQuestionsResponseSchema.parse({ inserted: 12, updated: 8, ids: ['q1'] }).inserted, 12)
  })

  it('validates crawl runs, internal 8 MB upload presign, and surface discriminated union', () => {
    assert.equal(
      internalCrawlRunCreateSchema.parse({
        status: 'success',
        stats: { read: 20, inserted: 5 },
        orphanCandidates: [],
        startedAt: '2026-12-20T01:00:00.000Z',
        finishedAt: '2026-12-20T01:05:00.000Z',
      }).status,
      'success',
    )

    assert.equal(INTERNAL_UPLOAD_PRESIGN_MAX_BYTES, 8 * 1024 * 1024)
    assert.equal(
      internalUploadPresignRequestSchema.safeParse({ objectKey: 'q/1.webp', contentType: 'image/webp', sizeBytes: INTERNAL_UPLOAD_PRESIGN_MAX_BYTES }).success,
      true,
    )
    assert.equal(
      internalUploadPresignRequestSchema.safeParse({ objectKey: 'q/2.webp', contentType: 'image/webp', sizeBytes: INTERNAL_UPLOAD_PRESIGN_MAX_BYTES + 1 }).success,
      false,
    )
    assert.equal(
      internalUploadPresignRequestSchema.safeParse({ objectKey: 'q/a.pdf', contentType: 'application/pdf', sizeBytes: 1024 }).success,
      false,
    )

    const upsert = internalQuestionSurfaceActionSchema.parse({
      action: 'upsert',
      surfaceType: 'writing_guide',
      version: '2026-08-16-v1',
      sourceHash: 'hash_v2',
      generatedAt: '2026-12-20T02:00:00.000Z',
      payload: { sections: [] },
      expectedSourceHash: 'hash_v1',
    })
    assert.equal(upsert.action, 'upsert')

    const del = internalQuestionSurfaceActionSchema.parse({
      action: 'delete',
      surfaceType: 'sample_essay',
      expectedGeneratedAt: '2026-12-20T01:00:00.000Z',
    })
    assert.equal(del.action, 'delete')

    assert.equal(
      internalQuestionSurfaceActionSchema.safeParse({
        action: 'upsert',
        surfaceType: 'collocations',
        version: 'v1',
        sourceHash: 'h1',
        generatedAt: '2026-12-20T02:00:00.000Z',
      }).success,
      false,
    )
  })
})
