/** Everything of a logged value that a log could show, including the body and headers of an OpenAI SDK error. */
export function dumpError(value: unknown): string {
  if (!(value instanceof Error)) return String(value);
  const { headers, error: body } = value as Error & { headers?: Headers; error?: unknown };
  return [
    value.message,
    value.stack,
    JSON.stringify(body),
    JSON.stringify([...(headers ?? [])]),
    value.cause === undefined ? '' : dumpError(value.cause),
  ].join('\n');
}
