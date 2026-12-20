import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import {
  adminWritingQuestionCreateSchema,
  adminWritingQuestionSetStatusSchema,
  adminWritingQuestionUpdateSchema,
  adminWritingQuestionsBulkStatusSchema,
  adminWritingQuestionsListQuerySchema,
} from '@writebuddy/contracts';
import { requireAdminRoles } from '../../middleware/admin-auth';
import { createClerkAuthMiddleware } from '../../middleware/clerk-auth';
import {
  getAdminCrawlStatus,
  triggerAdminCrawlDispatch,
} from '../../services/admin-crawl-run-mapper';
import {
  ADMIN_UPLOAD_IMAGE_MAX_BYTES,
  uploadAdminQuestionImageToR2,
} from '../../services/admin-r2-upload';
import {
  bulkSetAdminQuestionStatus,
  createAdminQuestion,
  getAdminQuestionById,
  listAdminQuestions,
  setAdminQuestionStatus,
  updateAdminQuestion,
} from '../../services/admin-writing-questions-service';
import type { AppEnv, WorkerDeps } from '../../types';
import {
  runLoadWatermarkQuestionStep,
  runRemoveWatermarkSync,
} from '../../workflows/remove-watermark-workflow';
import { parseJsonBody, requireUserId } from '../user/request-helpers';

export function createAdminWritingQuestionsRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = createClerkAuthMiddleware(deps);
  const adminOrEditor = requireAdminRoles('admin', 'content-editor');

  router.get('/admin/questions', auth, adminOrEditor, async (c) => {
    const query = adminWritingQuestionsListQuerySchema.parse(c.req.query());
    return c.json(await listAdminQuestions(c.get('db'), query));
  });

  // Literal routes registered strictly BEFORE `:id` routes!
  router.get('/admin/questions/crawl-status', auth, adminOrEditor, async (c) => {
    const now = deps?.now ? deps.now() : new Date();
    return c.json(await getAdminCrawlStatus(c.get('db'), now));
  });

  router.post('/admin/questions/crawl', auth, adminOrEditor, async (c) => {
    const userId = requireUserId(c);
    const result = await triggerAdminCrawlDispatch(c.get('db'), c.env, userId, deps);
    return c.json(result.body, result.status);
  });

  const uploadImageBodyLimit = bodyLimit({
    maxSize: ADMIN_UPLOAD_IMAGE_MAX_BYTES + 64 * 1024,
    onError: () => {
      throw new HTTPException(413, { message: 'File phải nhỏ hơn 10MB' });
    },
  });

  router.post(
    '/admin/questions/upload-image',
    auth,
    adminOrEditor,
    uploadImageBodyLimit,
    async (c) => {
    let formData: FormData;
    try {
      formData = await c.req.formData();
    } catch {
      throw new HTTPException(400, { message: 'Invalid multipart form data' });
    }
    const fileEntry = formData.get('file');
    if (!(fileEntry instanceof File)) {
      throw new HTTPException(400, { message: 'Thiếu file' });
    }
    const existingRaw = formData.get('existingImageUrl');
    const questionIdRaw = formData.get('questionId');
    const result = await uploadAdminQuestionImageToR2(c.env, {
      file: fileEntry,
      existingImageUrl: typeof existingRaw === 'string' ? existingRaw : undefined,
      questionId: typeof questionIdRaw === 'string' ? questionIdRaw : undefined,
    });
    return c.json(result, 200);
    },
  );

  router.patch('/admin/questions/bulk-status', auth, adminOrEditor, async (c) => {
    const body = adminWritingQuestionsBulkStatusSchema.parse(await parseJsonBody(c));
    const now = deps?.now ? deps.now() : new Date();
    const result = await bulkSetAdminQuestionStatus(c.get('db'), body.ids, body.status, now);
    return c.json(result);
  });

  router.get('/admin/questions/remove-watermark-jobs/:jobId', auth, adminOrEditor, async (c) => {
    const jobId = c.req.param('jobId').trim();
    if (!jobId) throw new HTTPException(400, { message: 'Invalid jobId' });

    if (deps?.getRemoveWatermarkWorkflowStatus) {
      const status = await deps.getRemoveWatermarkWorkflowStatus(jobId, c.env);
      if (!status) throw new HTTPException(404, { message: 'Remove watermark job not found' });
      return c.json({ jobId, ...(typeof status === 'object' ? status : { status }) });
    }

    if (!c.env.REMOVE_WATERMARK_WORKFLOW) {
      throw new HTTPException(503, { message: 'REMOVE_WATERMARK_WORKFLOW binding is not configured' });
    }
    try {
      const instance = await c.env.REMOVE_WATERMARK_WORKFLOW.get(jobId);
      const status = await instance.status();
      return c.json({ jobId, ...status });
    } catch {
      throw new HTTPException(404, { message: 'Remove watermark job not found' });
    }
  });

  router.get('/admin/questions/:id', auth, adminOrEditor, async (c) => {
    return c.json(await getAdminQuestionById(c.get('db'), c.req.param('id')));
  });

  router.post('/admin/questions', auth, adminOrEditor, async (c) => {
    const body = adminWritingQuestionCreateSchema.parse(await parseJsonBody(c));
    const now = deps?.now ? deps.now() : new Date();
    return c.json(await createAdminQuestion(c.get('db'), body, now), 201);
  });

  router.patch('/admin/questions/:id', auth, adminOrEditor, async (c) => {
    const body = adminWritingQuestionUpdateSchema.parse(await parseJsonBody(c));
    const now = deps?.now ? deps.now() : new Date();
    return c.json(await updateAdminQuestion(c.get('db'), c.req.param('id'), body, now));
  });

  router.patch('/admin/questions/:id/status', auth, adminOrEditor, async (c) => {
    const body = adminWritingQuestionSetStatusSchema.parse(await parseJsonBody(c));
    const now = deps?.now ? deps.now() : new Date();
    return c.json(await setAdminQuestionStatus(c.get('db'), c.req.param('id'), body.status, now));
  });

  router.delete('/admin/questions/:id', auth, adminOrEditor, async (c) => {
    const now = deps?.now ? deps.now() : new Date();
    return c.json(await setAdminQuestionStatus(c.get('db'), c.req.param('id'), 'archived', now));
  });

  router.post('/admin/questions/:id/remove-watermark', auth, adminOrEditor, async (c) => {
    const id = c.req.param('id');
    const isAsync = c.req.query('async') === 'true';

    if (isAsync) {
      const userId = requireUserId(c);
      await runLoadWatermarkQuestionStep(id, c.env);
      const jobId = crypto.randomUUID();
      const params = { questionId: id, requestedBy: userId };

      if (deps?.createRemoveWatermarkWorkflow) {
        await deps.createRemoveWatermarkWorkflow({ id: jobId, params }, c.env);
      } else if (c.env.REMOVE_WATERMARK_WORKFLOW) {
        await c.env.REMOVE_WATERMARK_WORKFLOW.create({ id: jobId, params });
      } else {
        throw new HTTPException(503, {
          message: 'REMOVE_WATERMARK_WORKFLOW binding is not configured',
        });
      }
      return c.json({ jobId, status: 'queued' }, 202);
    }

    const updated = await runRemoveWatermarkSync(id, c.env, deps);
    return c.json(updated, 200);
  });

  return router;
}
