import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { isReusableWritingQuestionsKey } from '../../services/admin-r2-upload';
import { isAvatarKey } from '../../services/avatar-upload';
import type { AppEnv } from '../../types';
import { isLocalDevRequest } from '../../utils/local-dev';

const MEDIA_PREFIX = '/media/';

export function createLocalMediaRoutes(): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get('/media/*', async (c) => {
    if (!isLocalDevRequest(c.env, c.req.url)) {
      throw new HTTPException(404, { message: 'Not Found' });
    }
    if (!c.env.R2_BUCKET) {
      throw new HTTPException(503, { message: 'R2 storage binding is not configured' });
    }

    const rawPath = c.req.path.startsWith(MEDIA_PREFIX)
      ? c.req.path.slice(MEDIA_PREFIX.length)
      : '';
    if (!rawPath) {
      throw new HTTPException(404, { message: 'Not Found' });
    }

    let key: string;
    try {
      key = decodeURIComponent(rawPath);
    } catch {
      throw new HTTPException(400, { message: 'Invalid media path encoding' });
    }

    const isServable = isReusableWritingQuestionsKey(key) || isAvatarKey(key);
    if (key.includes('//') || key.endsWith('/') || !isServable) {
      throw new HTTPException(404, { message: 'Not Found' });
    }

    const obj = await c.env.R2_BUCKET.get(key);
    if (!obj) {
      throw new HTTPException(404, { message: 'Not Found' });
    }

    const contentType = obj.httpMetadata?.contentType || 'application/octet-stream';
    return new Response(obj.body, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=300',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  });

  return router;
}
