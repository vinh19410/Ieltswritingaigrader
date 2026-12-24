/** Keys live in the `auth` namespace. Codes come from Better Auth, our API and Google's callback. */
const MESSAGE_KEYS: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "errors.invalidCredentials",
  EMAIL_NOT_VERIFIED: "errors.emailNotVerified",
  USER_ALREADY_EXISTS: "errors.emailExists",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "errors.emailExists",
  // Two sign-ups with one email at the same time end here, but so does any other failed insert.
  FAILED_TO_CREATE_USER: "errors.emailMayExist",
  INVALID_EMAIL: "errors.invalidEmail",
  INVALID_NAME: "errors.invalidName",
  PASSWORD_TOO_SHORT: "errors.passwordTooShort",
  PASSWORD_TOO_LONG: "errors.passwordTooLong",
  INVALID_TOKEN: "errors.resetLinkInvalid",
  MISSING_RESPONSE: "errors.captchaRequired",
  VERIFICATION_FAILED: "errors.captchaFailed",
  account_not_linked: "errors.accountNotLinked",
  access_denied: "errors.googleCancelled",
  rate_limited: "errors.rateLimited",
  server_unavailable: "errors.serverUnavailable",
  internal_server_error: "errors.serverUnavailable",
  network_error: "errors.network",
};

/** Turns a Better Auth error object, or whatever a failed request threw, into one code. */
export function authErrorCode(error: unknown): string {
  const { status, code } = (error ?? {}) as { status?: unknown; code?: unknown };
  if (typeof status !== "number" || status === 0) return "network_error";
  if (status === 429) return "rate_limited";
  if (status >= 500) return "server_unavailable";
  return typeof code === "string" ? code : "unknown";
}

/** `fallbackKey` names the action that failed when the code says nothing useful to the user. */
export function authErrorMessageKey(code: string, fallbackKey: string): string {
  return Object.hasOwn(MESSAGE_KEYS, code) ? MESSAGE_KEYS[code] : fallbackKey;
}

export const AUTH_ERROR_MESSAGE_KEYS: readonly string[] = [...new Set(Object.values(MESSAGE_KEYS))];

const VERIFY_LINK_ERRORS = ["TOKEN_EXPIRED", "INVALID_TOKEN"] as const;
export type VerifyLinkError = (typeof VERIFY_LINK_ERRORS)[number];

/** Reads `?error=` on the sign-in page, where a dead verification link lands. Drops anything else. */
export function parseVerifyLinkError(value: unknown): VerifyLinkError | undefined {
  return VERIFY_LINK_ERRORS.find((code) => code === value);
}

/** Waits for a Better Auth call and reports both kinds of failure, answered and thrown, as a code. */
export async function settleAuthCall<T>(
  call: Promise<{ data: T | null; error: unknown }>,
): Promise<{ data: T | null; errorCode: string | null }> {
  try {
    const { data, error } = await call;
    return { data, errorCode: error ? authErrorCode(error) : null };
  } catch (error) {
    return { data: null, errorCode: authErrorCode(error) };
  }
}
