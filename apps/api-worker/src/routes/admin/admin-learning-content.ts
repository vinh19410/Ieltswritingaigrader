import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import {
  adminCollocationsPatchSchema,
  adminSampleEssayPatchSchema,
  adminWritingGuidePatchSchema,
} from '@writebuddy/contracts';
import { createD1Client, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../../env';
import { requireAdminRoles } from '../../middleware/admin-auth';
import { createAuthMiddleware } from '../../middleware/auth';
import {
  getAdminCollocations,
  getAdminSampleEssay,
  getAdminWritingGuide,
  SurfaceValidationError,
  updateAdminCollocations,
  updateAdminSampleEssay,
  updateAdminWritingGuide,
} from '../../services/admin-learning-content-service';
import { getAdminQuestionById } from '../../services/admin-writing-questions-service';
import { getOrGenerateCollocations } from '../../services/collocation-surface';
import { getOrGenerateSampleEssay } from '../../services/sample-essay-surface';
import { getOrGenerateWritingGuide } from '../../services/writing-guide-surface';
import type { AppEnv, WorkerDeps } from '../../types';
import { parseJsonBody, requireUserId } from '../user/request-helpers';

const ARCHIVED_GENERATE_MESSAGE = 'Không tạo nội dung AI cho câu hỏi archived';
const ESSAY_DEPS_MESSAGE = 'Cần hướng dẫn và collocations current trước khi tạo bài mẫu';

/** Generation writes through its own D1 sessions, which the request's session may not see yet. */
function openReadBackDb(env: WorkerEnv): WriteBuddyD1Db {
  return createD1Client(env.DB, 'first-primary');
}

async function assertGeneratable(db: WriteBuddyD1Db, id: string): Promise<void> {
  const question = await getAdminQuestionById(db, id);
  if (question.status === 'archived') {
    throw new HTTPException(409, { message: ARCHIVED_GENERATE_MESSAGE });
  }
}

async function assertEssayDepsCurrent(db: WriteBuddyD1Db, id: string): Promise<void> {
  try {
    const [guide, collocations] = await Promise.all([
      getAdminWritingGuide(db, id),
      getAdminCollocations(db, id),
    ]);
    if (guide.validity !== 'current' || collocations.validity !== 'current') {
      throw new HTTPException(409, { message: ESSAY_DEPS_MESSAGE });
    }
  } catch (err) {
    if (err instanceof HTTPException && err.status === 409) throw err;
    throw new HTTPException(409, { message: ESSAY_DEPS_MESSAGE });
  }
}

function handleSurfaceWriteError(err: unknown) {
  if (err instanceof SurfaceValidationError) {
    return { status: 400 as const, body: { statusCode: 400, message: 'Invalid body', error: 'Bad Request', issues: err.issues } };
  }
  throw err;
}

export function createAdminLearningContentRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = createAuthMiddleware(deps);
  const adminOrEditor = requireAdminRoles('admin', 'content-editor');

  router.get('/admin/questions/:id/writing-guide', auth, adminOrEditor, async (c) => {
    return c.json(await getAdminWritingGuide(c.get('db'), c.req.param('id')));
  });

  router.get('/admin/questions/:id/collocations', auth, adminOrEditor, async (c) => {
    return c.json(await getAdminCollocations(c.get('db'), c.req.param('id')));
  });

  router.get('/admin/questions/:id/sample-essay', auth, adminOrEditor, async (c) => {
    return c.json(await getAdminSampleEssay(c.get('db'), c.req.param('id')));
  });

  router.patch('/admin/questions/:id/writing-guide', auth, adminOrEditor, async (c) => {
    const body = adminWritingGuidePatchSchema.parse(await parseJsonBody(c));
    const now = deps?.now ? deps.now() : new Date();
    try {
      return c.json(await updateAdminWritingGuide(c.get('db'), c.env, c.req.param('id'), body, now));
    } catch (err) {
      const mapped = handleSurfaceWriteError(err);
      return c.json(mapped.body, mapped.status);
    }
  });

  router.patch('/admin/questions/:id/collocations', auth, adminOrEditor, async (c) => {
    const body = adminCollocationsPatchSchema.parse(await parseJsonBody(c));
    const now = deps?.now ? deps.now() : new Date();
    try {
      return c.json(await updateAdminCollocations(c.get('db'), c.env, c.req.param('id'), body, now));
    } catch (err) {
      const mapped = handleSurfaceWriteError(err);
      return c.json(mapped.body, mapped.status);
    }
  });

  router.patch('/admin/questions/:id/sample-essay', auth, adminOrEditor, async (c) => {
    const body = adminSampleEssayPatchSchema.parse(await parseJsonBody(c));
    const now = deps?.now ? deps.now() : new Date();
    try {
      return c.json(await updateAdminSampleEssay(c.get('db'), c.env, c.req.param('id'), body, now));
    } catch (err) {
      const mapped = handleSurfaceWriteError(err);
      return c.json(mapped.body, mapped.status);
    }
  });

  router.post('/admin/questions/:id/generate-writing-guide', auth, adminOrEditor, async (c) => {
    const id = c.req.param('id');
    const userId = requireUserId(c);
    await assertGeneratable(c.get('db'), id);
    try {
      const generated = await getOrGenerateWritingGuide(c.get('db'), c.env, id, deps, {
        allowUnpublished: true,
        operatorUserId: userId,
        force: c.req.query('force') === 'true',
      });
      if (!generated) throw new HTTPException(404, { message: 'Writing question not found' });
      return c.json(await getAdminWritingGuide(openReadBackDb(c.env), id), 200);
    } catch (err) {
      if (err instanceof HTTPException && (err.status === 404 || err.status === 409)) throw err;
      throw new HTTPException(503, { message: 'Writing guide generation failed' });
    }
  });

  router.post('/admin/questions/:id/generate-collocations', auth, adminOrEditor, async (c) => {
    const id = c.req.param('id');
    const userId = requireUserId(c);
    await assertGeneratable(c.get('db'), id);
    try {
      const generated = await getOrGenerateCollocations(c.get('db'), c.env, id, deps, {
        allowUnpublished: true,
        operatorUserId: userId,
        force: c.req.query('force') === 'true',
      });
      if (!generated) throw new HTTPException(404, { message: 'Writing question not found' });
      return c.json(await getAdminCollocations(openReadBackDb(c.env), id), 200);
    } catch (err) {
      if (err instanceof HTTPException && (err.status === 404 || err.status === 409)) throw err;
      throw new HTTPException(503, { message: 'Collocation generation failed' });
    }
  });

  router.post('/admin/questions/:id/generate-sample-essay', auth, adminOrEditor, async (c) => {
    const id = c.req.param('id');
    const userId = requireUserId(c);
    await assertGeneratable(c.get('db'), id);
    await assertEssayDepsCurrent(c.get('db'), id);
    try {
      const generated = await getOrGenerateSampleEssay(c.get('db'), c.env, id, deps, {
        allowUnpublished: true,
        operatorUserId: userId,
        force: c.req.query('force') === 'true',
      });
      if (!generated) throw new HTTPException(404, { message: 'Writing question not found' });
      return c.json(await getAdminSampleEssay(openReadBackDb(c.env), id), 200);
    } catch (err) {
      if (err instanceof HTTPException && (err.status === 404 || err.status === 409)) throw err;
      throw new HTTPException(503, { message: 'Sample essay generation failed' });
    }
  });

  return router;
}
