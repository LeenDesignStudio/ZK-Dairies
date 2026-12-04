'use client';

import { Stack } from '@zk/ui';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { LanguageSwitch, useLocale } from '@/lib/locale';
import { messageFrom, useSession, type Session } from '@/lib/session';

export default function LoginPage() {
  const { setSession } = useSession();
  const { locale, t } = useLocale();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totp, setTotp] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setPending(true);
    setError('');
    const response = await fetch('/backend/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password, totp }),
    });
    const body: unknown = await response.json().catch(() => null);
    setPending(false);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return;
    }
    setSession(body as Session);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-8">
      <form onSubmit={(event) => void onSubmit(event)}>
        <Stack>
          <LanguageSwitch />
          <p className="text-sm font-medium text-muted-foreground">{t('admin.eyebrow')}</p>
          <h1 className="text-3xl font-semibold tracking-tight">{t('admin.login.title')}</h1>
          <label className="flex flex-col gap-1 text-sm">
            {t('admin.login.email')}
            <input
              className="h-9 rounded-md border border-input bg-background px-3"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {t('admin.login.password')}
            <input
              className="h-9 rounded-md border border-input bg-background px-3"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {t('admin.login.totp')}
            <input
              className="h-9 rounded-md border border-input bg-background px-3"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={totp}
              onChange={(event) => setTotp(event.target.value)}
            />
          </label>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" disabled={pending}>
            {t('admin.login.submit')}
          </Button>
        </Stack>
      </form>
    </main>
  );
}
