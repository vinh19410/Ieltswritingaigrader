import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import { createAuthMiddleware } from '../../middleware/auth';
import { uploadUserAvatar } from '../../services/avatar-upload';
import { AVATAR_UPLOAD_MAX_BYTES } from '../../services/image-upload-validation';
import type { AppEnv, WorkerDeps } from '../../types';
import { requireUserId } from './request-helpers';

const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

export function createAvatarRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = createAuthMiddleware(deps);
  const avatarBodyLimit = bodyLimit({
    maxSize: AVATAR_UPLOAD_MAX_BYTES + MULTIPART_OVERHEAD_BYTES,
    onError: () => {
      throw new HTTPException(413, { message: 'File phải nhỏ hơn 2MB' });
    },
  });

  router.post('/user/avatar', auth, avatarBodyLimit, async (c) => {
    const userId = requireUserId(c);
    let formData: FormData;
    try {
      formData = await c.req.formData();
    } catch {
      throw new HTTPException(400, { message: 'Invalid multipart form data' });
    }
    const file = formData.get('file');
    if (!(file instanceof File)) {
      throw new HTTPException(400, { message: 'Thiếu file' });
    }
    const now = deps?.now ? deps.now() : new Date();
    return c.json(await uploadUserAvatar(c.get('db'), c.env, userId, file, now), 200);
  });

  return router;
}
