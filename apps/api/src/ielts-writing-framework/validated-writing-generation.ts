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
  ) {
    super(message, options);
    this.name = 'ValidatedWritingGenerationError';
  }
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
