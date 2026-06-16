import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from './ui/input';
import { Button } from './ui/button';
import { useEmailCapture } from '../hooks/use-email-capture';

interface EmailCaptureInlineProps {
  source: 'landing_page' | 'quota_blocked';
}

export function EmailCaptureInline({ source }: EmailCaptureInlineProps) {
  const { t } = useTranslation('common');
  const { shouldShow, submitted, loading, submit } = useEmailCapture();
  const [email, setEmail] = useState('');

  if (!shouldShow) return null;

  if (submitted) {
    return (
      <p className="text-sm text-center text-muted-foreground mt-3">
        {t('emailCapture.success')}
      </p>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;
    await submit(email, source);
  }

  const textKey = source === 'landing_page' ? 'landing' : 'inline';

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2 mt-3 w-full max-w-xs">
      <p className="text-sm font-medium text-center">{t(`emailCapture.${textKey}.title`)}</p>
      <p className="text-xs text-center text-muted-foreground">{t(`emailCapture.${textKey}.desc`)}</p>
      <div className="flex gap-2">
        <Input
          type="email"
          placeholder={t('emailCapture.placeholder')}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="flex-1"
        />
        <Button type="submit" size="sm" disabled={loading}>
          {t('emailCapture.cta')}
        </Button>
      </div>
    </form>
  );
}
