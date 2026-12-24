import { useState } from 'react';
import { useUser } from '../auth/auth-context';

const LS_KEY = 'wb_email_captured';
const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:9001';

export function useEmailCapture() {
  const { isSignedIn, isLoaded } = useUser();
  const shouldShow = isLoaded && !isSignedIn && !localStorage.getItem(LS_KEY);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(email: string, source: 'landing_page' | 'quota_blocked' | 'post_grading'): Promise<void> {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/email-leads`, {
        method: 'POST',
        body: JSON.stringify({ email, source }),
        headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      localStorage.setItem(LS_KEY, '1');
      setSubmitted(true);
    } catch {
      setError('error');
    } finally {
      setLoading(false);
    }
  }

  return { shouldShow, submitted, loading, error, submit };
}
