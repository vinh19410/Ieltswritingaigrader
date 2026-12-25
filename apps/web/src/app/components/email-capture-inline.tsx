import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from './ui/input';
import { Button } from './ui/button';
import { useEmailCapture } from '../hooks/use-email-capture';

type EmailCaptureSource = 'landing_page' | 'quota_blocked';

const TEXT_KEYS = {
  landing_page: {
    title: 'landing:email.title',
    desc: 'landing:email.desc',
    success: 'landing:email.success',
  },
  quota_blocked: {
    title: 'common:emailCapture.inline.title',
    desc: 'common:emailCapture.inline.desc',
    success: 'common:emailCapture.success',
  },
} as const;

export function EmailCaptureInline({ source }: { source: EmailCaptureSource }) {
  const { shouldShow, submitted, loading, error, submit } = useEmailCapture();

  // Checked before `shouldShow`, which turns false as soon as the address is saved.
  if (!submitted && !shouldShow) return null;

  return (
    <EmailCaptureForm
      source={source}
      submitted={submitted}
      loading={loading}
      failed={error !== null}
      onSubmit={(email) => submit(email, source)}
    />
  );
}

export function EmailCaptureForm({
  source,
  submitted,
  loading,
  failed,
  onSubmit,
}: {
  source: EmailCaptureSource;
  submitted: boolean;
  loading: boolean;
  failed: boolean;
  onSubmit: (email: string) => Promise<void>;
}) {
  const { t } = useTranslation(['landing', 'common']);
  const [email, setEmail] = useState('');
  const inputId = useId();
  const errorId = useId();
  const text = TEXT_KEYS[source];

  if (submitted) {
    return (
      <p role="status" className="text-center text-sm text-muted-foreground">
        {t(text.success)}
      </p>
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email) return;
    await onSubmit(email);
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto flex w-full max-w-md flex-col gap-3">
      <div className="space-y-1 text-center">
        <p className="text-lg leading-7 font-semibold text-balance">{t(text.title)}</p>
        <p className="text-sm leading-5.5 text-muted-foreground">{t(text.desc)}</p>
      </div>
      <div className="flex gap-2">
        <label htmlFor={inputId} className="sr-only">
          {t('landing:email.label')}
        </label>
        <Input
          id={inputId}
          type="email"
          autoComplete="email"
          placeholder={t('common:emailCapture.placeholder')}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          aria-invalid={failed || undefined}
          aria-describedby={failed ? errorId : undefined}
          className="flex-1"
        />
        <Button type="submit" disabled={loading}>
          {t('common:emailCapture.cta')}
        </Button>
      </div>
      {failed ? (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {t('landing:email.error')}
        </p>
      ) : null}
    </form>
  );
}
