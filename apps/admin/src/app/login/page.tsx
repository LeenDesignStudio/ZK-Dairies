'use client';

import { ChevronDown, Globe, Lock } from 'lucide-react';
import Image from 'next/image';
import { useRef, useState, type FormEvent } from 'react';
import mark from '@/assets/mark.png';
import { Notice } from '@/components/kit';
import { useLocale } from '@/lib/locale';
import { useWords } from '@/lib/page';
import { messageFrom, useSession, type Session } from '@/lib/session';

const fieldClass = 'h-12 w-full rounded-xl border border-[#E2E9E5] bg-white px-3 text-sm outline-none focus:border-[#00803A] disabled:bg-[#F1F4F2]';
const submitClass = 'mt-6 h-12 w-full rounded-xl bg-[#00803A] text-base font-semibold text-white hover:bg-[#006B30] disabled:opacity-50';
const linkClass = 'font-semibold text-[#00803A] hover:underline';
const DIGITS = 6;

type Step = 'password' | 'code';
type Failure = { message?: string; lockedUntil?: string };

export default function LoginPage() {
  const { setSession } = useSession();
  const { locale, setLocale, t } = useLocale();
  const { w, clock } = useWords();
  const [step, setStep] = useState<Step>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [keep, setKeep] = useState(true);
  const [digits, setDigits] = useState<string[]>(() => Array(DIGITS).fill(''));
  const [backup, setBackup] = useState<string | null>(null);
  const [trust, setTrust] = useState(false);
  const [lockedUntil, setLockedUntil] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetSent, setResetSent] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const locked = lockedUntil !== null && Date.parse(lockedUntil) > Date.now();

  async function signIn(second: { totp?: string; backupCode?: string } = {}): Promise<void> {
    setPending(true);
    setError('');
    const response = await fetch('/backend/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password, keep, ...second, ...(step === 'code' ? { trustDevice: trust } : {}) }),
    }).catch(() => null);
    const body = (await response?.json().catch(() => null)) as Failure | Session | null;
    setPending(false);
    if (response?.ok) {
      setSession(body as Session);
      return;
    }
    const failure = (body ?? {}) as Failure;
    if (failure.message === 'Sign-in code required') {
      setStep('code');
      setTimeout(() => boxes.current[0]?.focus(), 0);
      return;
    }
    if (failure.message === 'Account locked' && failure.lockedUntil) {
      setLockedUntil(failure.lockedUntil);
      setStep('password');
      setForgotOpen(true);
      return;
    }
    setError(messageFrom(locale, body));
    if (step === 'code') {
      setDigits(Array(DIGITS).fill(''));
      boxes.current[0]?.focus();
    }
  }

  function onPassword(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void signIn();
  }
  function onCode(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void signIn(backup !== null ? { backupCode: backup.trim() } : { totp: digits.join('') });
  }
  function typeDigit(index: number, value: string): void {
    const clean = value.replace(/\D/g, '');
    if (clean.length > 1) {
      // A pasted code fills the boxes from here on.
      const next = [...digits];
      for (let i = 0; i < clean.length && index + i < DIGITS; i += 1) {
        next[index + i] = clean[i] ?? '';
      }
      setDigits(next);
      boxes.current[Math.min(index + clean.length, DIGITS - 1)]?.focus();
      return;
    }
    const next = [...digits];
    next[index] = clean;
    setDigits(next);
    if (clean && index < DIGITS - 1) {
      boxes.current[index + 1]?.focus();
    }
  }
  async function sendReset(): Promise<void> {
    if (!email.trim()) {
      setError(w('desk.login.forgotNoEmail'));
      return;
    }
    setPending(true);
    setError('');
    const response = await fetch('/backend/auth/password/forgot', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: email.trim() }),
    }).catch(() => null);
    setPending(false);
    if (response?.ok) {
      setResetSent(w('desk.login.resetSent', { email: email.trim() }));
    } else {
      setError(messageFrom(locale, await response?.json().catch(() => null)));
    }
  }
  const backToPassword = () => {
    setStep('password');
    setDigits(Array(DIGITS).fill(''));
    setBackup(null);
    setError('');
  };

  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-2">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-[#0A4026] bg-[url('/login/cows.jpg')] bg-cover bg-center px-12 py-16 text-white lg:flex">
        {/* Muted, looping backdrop; people who ask for less motion see the still poster instead. */}
        <video
          className="absolute inset-0 size-full object-cover motion-reduce:hidden"
          src="/login/cows.mp4"
          poster="/login/cows.jpg"
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          aria-hidden="true"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0A4026]/85 via-[#0A4026]/35 to-[#0A4026]/90" aria-hidden="true" />
        <div className="relative flex items-center gap-3">
          <span className="flex size-12 items-center justify-center rounded-xl bg-white">
            <Image src={mark} alt="" className="size-9 object-contain" priority />
          </span>
          <span className="text-xl font-semibold">{t('admin.eyebrow')}</span>
        </div>
        <div className="relative">
          <p className="max-w-md text-4xl font-semibold leading-tight tracking-tight">{t('admin.login.headline')}</p>
          <p className="mt-4 max-w-sm text-sm text-white/70">{t('admin.login.headlineLead')}</p>
        </div>
      </section>
      <div className="relative flex flex-col justify-center bg-white px-8 py-12 sm:px-16">
        <div className="absolute end-6 top-6 sm:end-8 sm:top-8">
          <div className="relative text-[#4A5A52] transition-colors hover:text-[#0E2218]">
            <Globe aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2" />
            <select className="h-9 cursor-pointer appearance-none rounded-full border border-[#E2E9E5] bg-white py-0 ps-9 pe-8 text-sm font-medium text-inherit transition-colors hover:border-[#C9D6CF] hover:bg-[#F6F8F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E7D46]/30" value={locale} aria-label={t('admin.language')} onChange={(event) => setLocale(event.target.value === 'ur' ? 'ur' : 'en')}>
              <option value="en">{t('admin.language.en')}</option>
              <option value="ur">{t('admin.language.ur')}</option>
            </select>
            <ChevronDown aria-hidden className="pointer-events-none absolute end-3 top-1/2 size-3.5 -translate-y-1/2" />
          </div>
        </div>
        <div className="mx-auto w-full max-w-md">
          {step === 'code' ? (
            <form onSubmit={onCode}>
              <h1 className="text-4xl font-semibold tracking-tight text-[#0E2218]">{w('desk.login.codeTitle')}</h1>
              <p className="mt-2 text-sm text-[#4A5A52]">{backup !== null ? w('desk.login.backupLead') : w('desk.login.codeLead', { email })}</p>
              {backup !== null ? (
                <label className="mt-8 flex flex-col gap-2 text-sm font-medium">
                  {w('desk.login.backupLabel')}
                  <input className={fieldClass} autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} maxLength={20} value={backup} onChange={(event) => setBackup(event.target.value)} />
                </label>
              ) : (
                <div className="mt-8 flex gap-2" dir="ltr">
                  {digits.map((digit, index) => (
                    <input
                      key={index}
                      ref={(element) => {
                        boxes.current[index] = element;
                      }}
                      className="h-14 w-12 rounded-xl border border-[#E2E9E5] text-center text-xl font-semibold outline-none focus:border-[#00803A]"
                      inputMode="numeric"
                      autoComplete={index === 0 ? 'one-time-code' : 'off'}
                      aria-label={w('desk.login.digit', { n: index + 1 })}
                      maxLength={DIGITS}
                      value={digit}
                      onChange={(event) => typeDigit(index, event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Backspace' && !digit && index > 0) {
                          boxes.current[index - 1]?.focus();
                        }
                      }}
                    />
                  ))}
                </div>
              )}
              <label className="mt-5 flex items-center gap-2 text-sm text-[#4A5A52]">
                <input type="checkbox" className="size-4 accent-[#00803A]" checked={trust} onChange={(event) => setTrust(event.target.checked)} />
                {w('desk.login.trust')}
              </label>
              {error ? <div className="mt-4"><Notice tone="danger">{error}</Notice></div> : null}
              <button type="submit" className={submitClass} disabled={pending || (backup !== null ? backup.trim().length < 8 : digits.join('').length < DIGITS)}>
                {w('desk.login.verify')}
              </button>
              <div className="mt-4 flex justify-between text-sm">
                <button type="button" className={linkClass} onClick={() => { setBackup(backup === null ? '' : null); setError(''); }}>
                  {w(backup === null ? 'desk.login.useBackup' : 'desk.login.useApp')}
                </button>
                <button type="button" className={linkClass} onClick={backToPassword}>{w('desk.login.back')}</button>
              </div>
            </form>
          ) : (
            <form onSubmit={onPassword}>
              <h1 className="text-4xl font-semibold tracking-tight text-[#0E2218]">{t('admin.login.title')}</h1>
              <p className="mt-2 text-sm text-[#4A5A52]">{t('admin.login.lead')}</p>
              {locked && lockedUntil ? (
                <div className="mt-6 rounded-xl border border-[#F6C7C7] bg-[#FFF5F5] p-4 text-sm" role="alert">
                  <p className="font-semibold text-[#B91C1C]">{w('desk.login.lockedTitle')}</p>
                  <p className="mt-1 text-[#4A5A52]">{w('desk.login.lockedLead', { time: clock(lockedUntil) })}</p>
                </div>
              ) : null}
              <label className="mt-8 flex flex-col gap-2 text-sm font-medium">
                {t('admin.login.email')}
                <input className={fieldClass} type="email" autoComplete="username" placeholder="name@zkpremier.pk" value={email} onChange={(event) => { setEmail(event.target.value); setLockedUntil(null); setResetSent(''); }} required />
              </label>
              <label className="mt-4 flex flex-col gap-2 text-sm font-medium">
                {t('admin.login.password')}
                <span className="relative">
                  <input className={`${fieldClass} pe-10`} type="password" autoComplete="current-password" value={password} disabled={locked} onChange={(event) => setPassword(event.target.value)} required />
                  <Lock className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-[#4A5A52]" aria-hidden="true" />
                </span>
                {locked && lockedUntil ? <span className="text-xs font-normal text-[#B91C1C]">{w('desk.login.lockedUntil', { time: clock(lockedUntil) })}</span> : null}
              </label>
              <div className="mt-4 flex items-center justify-between text-sm">
                <label className="flex items-center gap-2 text-[#4A5A52]">
                  <input type="checkbox" checked={keep} onChange={(event) => setKeep(event.target.checked)} className="size-4 accent-[#00803A]" />
                  {t('admin.login.keep')}
                </label>
                <button type="button" className={linkClass} onClick={() => setForgotOpen((open) => !open)} aria-expanded={forgotOpen}>
                  {t('admin.login.forgot')}
                </button>
              </div>
              {error ? <div className="mt-4"><Notice tone="danger">{error}</Notice></div> : null}
              <button type="submit" className={submitClass} disabled={pending || locked}>{t('admin.login.submit')}</button>
              {forgotOpen ? (
                <div className="mt-4 rounded-xl border border-[#E2E9E5] p-4 text-sm">
                  <p className="font-semibold text-[#0E2218]">{w('desk.login.forgotTitle')}</p>
                  {resetSent ? (
                    <p className="mt-1 text-[#0A4026]" role="status">{resetSent}</p>
                  ) : (
                    <>
                      <p className="mt-1 text-[#4A5A52]">{email.trim() ? w('desk.login.forgotLead', { email: email.trim() }) : w('desk.login.forgotNoEmail')}</p>
                      <button type="button" className="mt-3 h-10 rounded-[10px] border border-[#CCD6D0] px-4 font-semibold text-[#0E2218] hover:bg-[#F6F8F7] disabled:opacity-50" disabled={pending || !email.trim()} onClick={() => void sendReset()}>
                        {w('desk.login.sendReset')}
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <p className="mt-4 rounded-xl bg-[#EAF5EE] p-4 text-sm text-[#4A5A52]">{t('admin.login.noAccount')}</p>
              )}
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
