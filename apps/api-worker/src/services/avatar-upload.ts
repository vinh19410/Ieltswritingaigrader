import { HTTPException } from 'hono/http-exception';
import { authUsers, shareComments, toUtcIso24, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import { and, eq } from 'drizzle-orm';
import type { WorkerEnv } from '../env';
import { getAuthUser } from './auth-user-directory';
import {
  AVATAR_UPLOAD_MAX_BYTES,
  IMMUTABLE_IMAGE_CACHE_CONTROL,
  validateImageFile,
} from './image-upload-validation';

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const AVATAR_FILE_RE = new RegExp(`^${UUID}\\.(png|jpg|webp)$`);
const AVATAR_KEY_RE = new RegExp(`^avatars/${UUID}/${UUID}\\.(png|jpg|webp)$`);

export function isAvatarKey(key: string): boolean {
  return AVATAR_KEY_RE.test(key);
}

/** The R2 key of an avatar this user uploaded; `null` for Google images or anyone else's file. */
function ownAvatarKey(imageUrl: string | null, publicUrl: string, userId: string): string | null {
  const keyPrefix = `avatars/${userId}/`;
  const urlPrefix = `${publicUrl}/${keyPrefix}`;
  if (!imageUrl?.startsWith(urlPrefix)) return null;
  const fileName = imageUrl.slice(urlPrefix.length);
  return AVATAR_FILE_RE.test(fileName) ? `${keyPrefix}${fileName}` : null;
}

async function deleteQuietly(bucket: R2Bucket, key: string): Promise<void> {
  try {
    await bucket.delete(key);
  } catch (err) {
    console.warn(
      `[avatar] Could not delete ${key}:`,
      err instanceof Error ? err.message : String(err),
    );
  }
}

/**
 * Points the profile and the user's public comments, which keep a copy of the
 * image URL, at the new image in one transaction. Anonymous comments stay blank.
 */
async function switchImage(
  db: WriteBuddyD1Db,
  userId: string,
  oldUrl: string | null,
  newUrl: string,
  now: Date,
): Promise<void> {
  // Written directly: the Better Auth hook refuses `image` changes from clients.
  const updateProfile = db
    .update(authUsers)
    .set({ image: newUrl, updatedAt: toUtcIso24(now) })
    .where(eq(authUsers.id, userId));
  if (!oldUrl) {
    await updateProfile;
    return;
  }
  await db.batch([
    updateProfile,
    db
      .update(shareComments)
      .set({ avatarUrl: newUrl })
      .where(
        and(
          eq(shareComments.commenterUserId, userId),
          eq(shareComments.identityMode, 'public'),
          eq(shareComments.avatarUrl, oldUrl),
        ),
      ),
  ]);
}

/**
 * Stores the new image first, then switches every reference to it, then removes
 * the old file, so a failure at any step never leaves a dead image behind.
 */
export async function uploadUserAvatar(
  db: WriteBuddyD1Db,
  env: Pick<WorkerEnv, 'R2_BUCKET' | 'R2_PUBLIC_URL'>,
  userId: string,
  file: File,
  now: Date = new Date(),
): Promise<{ imageUrl: string }> {
  const image = await validateImageFile(file, AVATAR_UPLOAD_MAX_BYTES);

  const bucket = env.R2_BUCKET;
  const publicUrl = (env.R2_PUBLIC_URL ?? '').trim().replace(/\/+$/, '');
  if (!bucket || !publicUrl) {
    throw new HTTPException(503, { message: 'Avatar storage is not configured' });
  }

  const user = await getAuthUser(db, userId);
  if (!user) throw new HTTPException(404, { message: 'User not found' });

  const key = `avatars/${userId}/${crypto.randomUUID()}.${image.ext}`;
  const imageUrl = `${publicUrl}/${key}`;
  await bucket.put(key, image.bytes, {
    httpMetadata: {
      contentType: image.mime,
      cacheControl: IMMUTABLE_IMAGE_CACHE_CONTROL,
    },
  });

  try {
    await switchImage(db, userId, user.image, imageUrl, now);
  } catch (err) {
    await deleteQuietly(bucket, key);
    throw err;
  }

  const oldKey = ownAvatarKey(user.image, publicUrl, userId);
  if (oldKey) await deleteQuietly(bucket, oldKey);
  return { imageUrl };
}
