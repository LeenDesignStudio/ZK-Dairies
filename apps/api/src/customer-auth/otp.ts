import { createHmac, timingSafeEqual } from 'node:crypto';

export const OTP_DIGITS = 6;
export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_MS = 60 * 1000;
export const OTP_SEND_LIMIT = 5;
export const OTP_SEND_WINDOW_MS = 15 * 60 * 1000;

/** Wrong codes lock the number for this long, even if a new code is asked for. */
export const OTP_LOCK_MS = 15 * 60 * 1000;

export function customerPhone(input: string): string | null {
  let digits = input.replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 11) {
    digits = `92${digits.slice(1)}`;
  }
  if (digits.length < 10 || digits.length > 15) {
    return null;
  }
  return `+${digits}`;
}

export function sixDigitCode(draw: (max: number) => number): string {
  return String(draw(1_000_000)).padStart(OTP_DIGITS, '0');
}

export function hashOtp(secret: string, phone: string, code: string): string {
  return createHmac('sha256', secret).update(`${phone}:${code}`).digest('hex');
}

export function otpMatches(secret: string, phone: string, code: string, hash: string): boolean {
  const next = hashOtp(secret, phone, code);
  const left = Buffer.from(next);
  const right = Buffer.from(hash);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function withinWindow(times: number[], now: number, windowMs: number): number[] {
  return times.filter((time) => now - time < windowMs);
}

export function otpLocked(latest: { attempts: number; createdAt: Date } | null, now: number): boolean {
  return latest !== null && latest.attempts >= OTP_MAX_ATTEMPTS && now - latest.createdAt.getTime() < OTP_LOCK_MS;
}

export function decideSend(input: {
  lastSentAt: number | null;
  phoneSends: number;
  ipSends: number;
  now: number;
}): { ok: true } | { ok: false; reason: 'cooldown' | 'phone' | 'ip' } {
  if (input.lastSentAt !== null && input.now - input.lastSentAt < OTP_RESEND_MS) {
    return { ok: false, reason: 'cooldown' };
  }
  if (input.phoneSends >= OTP_SEND_LIMIT) {
    return { ok: false, reason: 'phone' };
  }
  if (input.ipSends >= OTP_SEND_LIMIT) {
    return { ok: false, reason: 'ip' };
  }
  return { ok: true };
}

export function decideVerify(input: {
  exists: boolean;
  expired: boolean;
  attempts: number;
  matches: boolean;
}): { ok: true } | { ok: false; reason: 'missing' | 'expired' | 'locked' | 'mismatch' } {
  if (!input.exists) {
    return { ok: false, reason: 'missing' };
  }
  if (input.expired) {
    return { ok: false, reason: 'expired' };
  }
  if (input.attempts >= OTP_MAX_ATTEMPTS) {
    return { ok: false, reason: 'locked' };
  }
  if (!input.matches) {
    return { ok: false, reason: 'mismatch' };
  }
  return { ok: true };
}
