import { customerPhone } from '../customer-auth/otp.js';

export type ReviewerLogin = { phone: string; code: string };

/** A review sign-in is off unless both the phone and a 6-digit code are set. */
export function reviewerLogin(
  phone: string | undefined,
  code: string | undefined,
  label: string,
): ReviewerLogin | null {
  const phoneBlank = phone === undefined || phone.trim().length === 0;
  const codeBlank = code === undefined || code.trim().length === 0;
  if (phoneBlank && codeBlank) {
    return null;
  }
  const normalized = phoneBlank ? null : customerPhone(phone);
  if (phoneBlank || codeBlank || normalized === null || !/^\d{6}$/.test(code.trim())) {
    throw new Error(`Invalid environment:\n${label}: needs a phone and a 6-digit code`);
  }
  return { phone: normalized, code: code.trim() };
}

export function reviewerMatches(login: ReviewerLogin | null, phone: string, code: string): boolean {
  return login !== null && login.phone === phone && login.code === code;
}
