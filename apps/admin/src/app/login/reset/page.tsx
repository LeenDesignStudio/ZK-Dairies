'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { Notice } from '@/components/kit';
import { useLocale } from '@/lib/locale';
import { useWords } from '@/lib/page';
import { messageFrom } from '@/lib/session';

const fieldClass = 'h-12 w-full rounded-xl border border-[#E2E9E5] bg-white px-3 text-sm outline-none focus:border-[#00803A]';

/** The page the reset and invite emails link to. The token rides in the address after #, so it never reaches a server log. */
export default function ResetPage() {
  const { locale } = useLocale();
  const { w } = useWords();
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setToken(window.location.hash.slice(1));
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (password.length < 8) {
      setError(w('desk.reset.short'));
      return;
    }
    if (password !== again) {
      setError(w('desk.reset.mismatch'));
      return;
    }
    setPending(true);
    setError('');
    const response = await fetch('/backend/auth/password/reset', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, password }),
    }).catch(() => null);
    setPending(false);
    if (response?.ok) {
      setDone(true);
      window.history.replaceState(null, '', '/login/reset');
      return;
    }
    setError(messageFrom(locale, await response?.json().catch(() => null)));
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F6F8F7] px-6">
      <div className="w-full max-w-md rounded-2xl border border-[#E2E9E5] bg-white p-8">
        <h1 className="text-3xl font-semibold tracking-tight text-[#0E2218]">{w('desk.reset.title')}</h1>
        {done ? (
          <>
            <div className="mt-6"><Notice tone="success">{w('desk.reset.done')}</Notice></div>
            <Link href="/login" className="mt-6 flex h-12 items-center justify-center rounded-xl bg-[#00803A] text-base font-semibold text-white">{w('desk.reset.toSignIn')}</Link>
          </>
        ) : token === '' ? (
          <>
            <div className="mt-6"><Notice tone="danger">{w('desk.reset.noToken')}</Notice></div>
            <Link href="/login" className="mt-6 inline-block font-semibold text-[#00803A]">{w('desk.reset.toSignIn')}</Link>
          </>
        ) : (
          <form onSubmit={(event) => void onSubmit(event)}>
            <p className="mt-2 text-sm text-[#4A5A52]">{w('desk.reset.lead')}</p>
            <label className="mt-6 flex flex-col gap-2 text-sm font-medium">
              {w('desk.reset.password')}
              <input className={fieldClass} type="password" autoComplete="new-password" minLength={8} maxLength={200} value={password} onChange={(event) => setPassword(event.target.value)} required />
            </label>
            <label className="mt-4 flex flex-col gap-2 text-sm font-medium">
              {w('desk.reset.confirm')}
              <input className={fieldClass} type="password" autoComplete="new-password" maxLength={200} value={again} onChange={(event) => setAgain(event.target.value)} required />
            </label>
            {error ? <div className="mt-4"><Notice tone="danger">{error}</Notice></div> : null}
            <button type="submit" className="mt-6 h-12 w-full rounded-xl bg-[#00803A] text-base font-semibold text-white disabled:opacity-50" disabled={pending || token === null}>
              {w('desk.reset.save')}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
