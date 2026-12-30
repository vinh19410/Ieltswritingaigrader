export type MediaImageVariant = "thumb" | "card" | "full" | "avatar";

/**
 * Single seam for rendering R2/public image URLs in the web app.
 * Currently returns validated http(s) URLs verbatim; future CDN/image-transform
 * routing (e.g. Cloudflare `/cdn-cgi/image/...`) only needs to update this helper.
 */
export function buildMediaUrl(
  url: string | null | undefined,
  _variant: MediaImageVariant = "full",
): string | undefined {
  const trimmed = typeof url === "string" ? url.trim() : "";
  if (!trimmed || !/^https?:\/\/.+/i.test(trimmed)) return undefined;
  return trimmed;
}
