'use client';

import { Lock } from 'lucide-react';
import Image from 'next/image';
import { useState, type FormEvent } from 'react';
import mark from '@/assets/mark.png';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession, type Session } from '@/lib/session';

const fieldClass =
  'h-12 rounded-xl border border-[#E2E9E5] bg-white px-3 text-sm outline-none focus:border-[#00803A]';

export default function LoginPage() {
  const { setSession } = useSession();
  const { locale, setLocale, t } = useLocale();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totp, setTotp] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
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
    <main className="grid min-h-screen bg-white lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-[#0A4026] px-12 py-16 text-white lg:flex">
        <div className="flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-xl bg-white">
            <Image src={mark} alt="" className="size-9 object-contain" priority />
          </span>
          <span className="text-xl font-semibold">{t('admin.eyebrow')}</span>
        </div>
        <div>
          <p className="max-w-md text-4xl font-semibold leading-tight tracking-tight">
            {t('admin.login.headline')}
          </p>
          <p className="mt-4 max-w-sm text-sm text-white/70">{t('admin.login.headlineLead')}</p>
        </div>
      </section>
      <form
        className="flex flex-col justify-center bg-white px-8 py-12 sm:px-16"
        onSubmit={(event) => void onSubmit(event)}
      >
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex justify-end">
            <select
              className="h-8 rounded-md border border-[#E2E9E5] px-2 text-xs"
              value={locale}
              aria-label={t('admin.language')}
              onChange={(event) => setLocale(event.target.value === 'ur' ? 'ur' : 'en')}
            >
              <option value="en">{t('admin.language.en')}</option>
              <option value="ur">{t('admin.language.ur')}</option>
            </select>
          </div>
          <h1 className="text-4xl font-semibold tracking-tight text-[#0E2218]">
            {t('admin.login.title')}
          </h1>
          <p className="mt-2 text-sm text-[#4A5A52]">{t('admin.login.lead')}</p>
          <label className="mt-8 flex flex-col gap-2 text-sm font-medium">
            {t('admin.login.email')}
            <input
              className={fieldClass}
              type="email"
              autoComplete="username"
              placeholder="sana@zkpremier.pk"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label className="mt-4 flex flex-col gap-2 text-sm font-medium">
            {t('admin.login.password')}
            <span className="relative">
              <input
                className={`${fieldClass} w-full pe-10`}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <Lock
                className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-[#4A5A52]"
                aria-hidden="true"
              />
            </span>
          </label>
          <div className="mt-4 flex items-center justify-between text-sm">
            <label className="flex items-center gap-2 text-[#4A5A52]">
              <input type="checkbox" defaultChecked className="size-4 accent-[#00803A]" />
              {t('admin.login.keep')}
            </label>
            <button
              type="button"
              className="font-medium text-[#00803A]"
              onClick={() => setNotice(t('admin.login.forgotNote'))}
            >
              {t('admin.login.forgot')}
            </button>
          </div>
          {notice ? <p className="mt-3 text-sm text-[#4A5A52]">{notice}</p> : null}
          {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
          <Button
            className="mt-6 h-12 w-full rounded-xl text-base"
            type="submit"
            disabled={pending}
          >
            {t('admin.login.submit')}
          </Button>
          <div className="mt-4 rounded-xl bg-[#EAF5EE] p-4 text-sm text-[#4A5A52]">
            <p>{t('admin.login.totpNote')}</p>
            <label className="mt-3 flex flex-col gap-2 font-medium">
              {t('admin.login.totp')}
              <input
                className={fieldClass}
                inputMode="numeric"
                autoComplete="one-time-code"
                value={totp}
                onChange={(event) => setTotp(event.target.value)}
              />
            </label>
          </div>
        </div>
      </form>
    </main>
  );
}
