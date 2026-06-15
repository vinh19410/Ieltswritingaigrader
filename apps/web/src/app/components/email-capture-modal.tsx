import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './ui/dialog';
import { Input } from './ui/input';
import { Button } from './ui/button';
import { useEmailCapture } from '../hooks/use-email-capture';

export function EmailCaptureModal() {
  const { t } = useTranslation('common');
  const { shouldShow, submitted, loading, submit } = useEmailCapture();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (shouldShow) {
      timerRef.current = setTimeout(() => setOpen(true), 3000);
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [shouldShow]);

  useEffect(() => {
    if (submitted) setOpen(false);
  }, [submitted]);

  function handleOpenChange(value: boolean) {
    if (!value && timerRef.current) clearTimeout(timerRef.current);
    setOpen(value);
  }

  if (!shouldShow) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;
    await submit(email, 'post_grading');
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t('emailCapture.modal.title')}</DialogTitle>
          <DialogDescription>{t('emailCapture.modal.desc')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <Input
            type="email"
            placeholder={t('emailCapture.placeholder')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <div className="flex flex-col gap-2">
            <Button type="submit" disabled={loading}>
              {t('emailCapture.cta')}
            </Button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              {t('emailCapture.skip')}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
