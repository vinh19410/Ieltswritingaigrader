// Parses the asset id out of a YouPass CMS asset URL
// (`https://cms.youpass.vn/assets/{id}`). Anchored to the exact host + path
// shape confirmed against the live API (bare lowercase UUID, no query/
// extension) — any drift (extra path segment, different host, different id
// format) returns null instead of guessing, so callers can fail loud instead
// of silently mis-parsing a schema change.
const YOUPASS_ASSET_URL_PATTERN =
  /^https?:\/\/cms\.youpass\.vn\/assets\/([a-f0-9-]{36})\/?$/;

export function parseYoupassAssetId(url: string): string | null {
  const match = YOUPASS_ASSET_URL_PATTERN.exec(url);
  return match ? match[1] : null;
}
