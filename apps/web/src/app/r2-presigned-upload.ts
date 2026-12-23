import {
  UPLOAD_PRESIGN_ALLOWED_MIME_TYPES,
  UPLOAD_PRESIGN_MAX_BYTES,
  uploadPresignResponseSchema,
  type EssaySubmission,
  type FileGradingResponse,
  type GradingResponse,
  type UploadPresignContentType,
} from '@writebuddy/contracts'
import {
  QuotaExceededError,
  submitAndPollJob,
  unwrapGradingResult,
  type QuotaInfo,
  type SubmitAndPollJobOptions,
} from './grading-job-poller'

export type UploadFileRejection = 'unsupported' | 'empty' | 'too-large'

/** The chosen file can never be graded, so retrying it as-is is pointless. */
export class UploadFileRejectedError extends Error {
  readonly reason: UploadFileRejection
  constructor(reason: UploadFileRejection, message: string) {
    super(message)
    this.name = 'UploadFileRejectedError'
    this.reason = reason
  }
}

const EXTENSION_TO_MIME: Record<string, UploadPresignContentType> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}

const ALLOWED_MIME_SET = new Set<string>(UPLOAD_PRESIGN_ALLOWED_MIME_TYPES)

export function resolveUploadMimeType(file: Pick<File, 'name' | 'type'>): UploadPresignContentType {
  const declared = file.type.trim().toLowerCase()
  if (declared && ALLOWED_MIME_SET.has(declared)) {
    return declared as UploadPresignContentType
  }

  const dotIdx = file.name.lastIndexOf('.')
  if (dotIdx !== -1) {
    const ext = file.name.slice(dotIdx).toLowerCase()
    const mapped = EXTENSION_TO_MIME[ext]
    if (mapped) return mapped
  }

  throw new UploadFileRejectedError(
    'unsupported',
    'Định dạng tệp không được hỗ trợ. Chỉ chấp nhận PDF, DOCX, PNG, JPEG hoặc WEBP.',
  )
}

export interface SubmitFileWithPresignOptions {
  apiBaseUrl: string
  essay: Omit<EssaySubmission, 'content'>
  file: File
  getAuthHeaders: () => Promise<Record<string, string>>
  authFetchImpl?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
  directFetchImpl?: typeof fetch
  submitJobImpl?: typeof submitAndPollJob
  signal?: AbortSignal
  pollerOptions?: Partial<
    Pick<
      SubmitAndPollJobOptions<GradingResponse | FileGradingResponse>,
      'backoffMs' | 'timeoutMs' | 'maxTransientErrors' | 'now' | 'sleep' | 'idempotencyKey'
    >
  >
}

export async function submitFileGradingWithPresign(
  options: SubmitFileWithPresignOptions,
): Promise<{ data: GradingResponse | FileGradingResponse; quota: QuotaInfo | null }> {
  const {
    apiBaseUrl,
    essay,
    file,
    getAuthHeaders,
    authFetchImpl = globalThis.fetch,
    directFetchImpl = globalThis.fetch,
    submitJobImpl = submitAndPollJob,
    signal,
    pollerOptions,
  } = options

  if (file.size <= 0) {
    throw new UploadFileRejectedError('empty', 'Tệp tải lên bị rỗng.')
  }
  if (file.size > UPLOAD_PRESIGN_MAX_BYTES) {
    throw new UploadFileRejectedError('too-large', 'Kích thước tệp vượt quá giới hạn 10 MB.')
  }

  const contentType = resolveUploadMimeType(file)
  const baseUrl = apiBaseUrl.replace(/\/+$/, '')
  const authHeaders = await getAuthHeaders()

  const presignRes = await authFetchImpl(`${baseUrl}/uploads/presign`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify({
      filename: file.name,
      contentType,
      sizeBytes: file.size,
    }),
    signal,
  })

  // Legacy VPS NestJS does not implement /uploads/presign — fall back to multipart.
  if (presignRes.status === 404 || presignRes.status === 405 || presignRes.status === 501) {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('question', essay.question)
    formData.append('task', essay.task)
    formData.append('type', essay.type)
    if (essay.questionId) formData.append('questionId', essay.questionId)

    const result = await submitJobImpl<GradingResponse | FileGradingResponse>({
      apiBaseUrl: baseUrl,
      submitPath: '/grading/from-file',
      body: formData,
      getAuthHeaders,
      fetchImpl: authFetchImpl,
      extractSyncResult: unwrapGradingResult,
      extractJobResult: unwrapGradingResult,
      fallbackErrorPrefix: 'File grading failed',
      signal,
      ...pollerOptions,
    })
    return { data: result.data, quota: result.quota }
  }

  if (!presignRes.ok) {
    const err = await presignRes.json().catch(() => ({}))
    if (presignRes.status === 429) {
      const quotaErr = err as { code?: string; resetAt?: string }
      if (quotaErr.code === 'QUOTA_EXCEEDED' || quotaErr.code === 'DAILY_LIMIT_REACHED') {
        throw new QuotaExceededError(quotaErr.resetAt ?? '')
      }
    }
    const msg = (err as { message?: string }).message
    throw new Error(typeof msg === 'string' && msg.trim() ? msg : `Upload presign failed: ${presignRes.status}`)
  }

  const presign = uploadPresignResponseSchema.parse(await presignRes.json())

  // Direct-to-R2 PUT: send ONLY Content-Type (never send Authorization to R2 presigned URL).
  const putRes = await directFetchImpl(presign.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: file,
    signal,
  })

  if (!putRes.ok) {
    throw new Error(`Direct file upload failed: ${putRes.status}`)
  }

  const jsonBody: Record<string, unknown> = {
    r2UploadKey: presign.objectKey,
    filename: file.name,
    contentType,
    question: essay.question,
    task: essay.task,
    type: essay.type,
  }
  if (essay.questionId) jsonBody.questionId = essay.questionId

  const result = await submitJobImpl<GradingResponse | FileGradingResponse>({
    apiBaseUrl: baseUrl,
    submitPath: '/grading/from-file',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(jsonBody),
    getAuthHeaders,
    fetchImpl: authFetchImpl,
    extractSyncResult: unwrapGradingResult,
    extractJobResult: unwrapGradingResult,
    fallbackErrorPrefix: 'File grading failed',
    signal,
    ...pollerOptions,
  })
  return { data: result.data, quota: result.quota }
}
