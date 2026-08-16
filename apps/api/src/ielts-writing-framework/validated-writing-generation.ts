export type WritingGenerationAttemptKind = 'initial' | 'repair';
export type WritingGenerationValidationOutcome = 'valid' | 'invalid' | 'provider_error';

export interface WritingGenerationAttemptEvent {
  attemptKind: WritingGenerationAttemptKind;
  validationOutcome: WritingGenerationValidationOutcome;
  issues: string[];
  latencyMs: number;
  providerError?: unknown;
}

export class ValidatedWritingGenerationError extends Error {
  constructor(
    message: string,
    readonly providerStarted: boolean,
    readonly providerRequests: number,
    readonly issues: string[] = [],
    options?: ErrorOptions,
    /**
     * The triggering provider error when the request itself failed (as opposed
     * to a completed request whose output failed validation). Lets callers
     * classify transient provider outages apart from deterministic rejections.
     */
    readonly providerError?: unknown,
  ) {
    super(message, options);
    this.name = 'ValidatedWritingGenerationError';
  }
}

/**
 * Human-readable failure text for an attempt: the provider error message when
 * the request failed, the validation issue codes otherwise. Without this the
 * provider-error case degrades to an empty string (`issues` is empty before
 * any validation ran), which is how provider outages used to disappear from
 * the usage logs.
 */
export function describeAttemptFailure(event: WritingGenerationAttemptEvent): string {
  if (event.validationOutcome === 'provider_error') {
    if (event.providerError instanceof Error) return event.providerError.message;
    if (event.providerError !== undefined) return String(event.providerError);
    return 'unknown provider error';
  }
  return event.issues.join(',');
}

type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; issues: string[] };

export async function runValidatedWritingGeneration<TRaw, TValue>(options: {
  callModel: (context: { attemptKind: WritingGenerationAttemptKind; previousIssues: string[] }) => Promise<TRaw>;
  validate: (raw: TRaw) => ValidationResult<TValue>;
  onAttempt?: (event: WritingGenerationAttemptEvent) => Promise<void> | void;
}): Promise<{ value: TValue; providerRequests: number }> {
  let previousIssues: string[] = [];

  for (const attemptKind of ['initial', 'repair'] as const) {
    const startedAt = Date.now();
    const providerRequests = attemptKind === 'initial' ? 1 : 2;
    let raw: TRaw;

    try {
      raw = await options.callModel({ attemptKind, previousIssues });
    } catch (cause) {
      await options.onAttempt?.({
        attemptKind,
        validationOutcome: 'provider_error',
        issues: previousIssues,
        latencyMs: Date.now() - startedAt,
        providerError: cause,
      });
      throw new ValidatedWritingGenerationError(
        'Writing provider request failed',
        true,
        providerRequests,
        previousIssues,
        { cause },
        cause,
      );
    }

    const validation = options.validate(raw);
    await options.onAttempt?.({
      attemptKind,
      validationOutcome: validation.ok ? 'valid' : 'invalid',
      issues: validation.ok ? [] : validation.issues,
      latencyMs: Date.now() - startedAt,
    });

    if (validation.ok) return { value: validation.value, providerRequests };
    previousIssues = validation.issues;
  }

  throw new ValidatedWritingGenerationError(
    'Writing output remained structurally invalid after one repair',
    true,
    2,
    previousIssues,
  );
}
