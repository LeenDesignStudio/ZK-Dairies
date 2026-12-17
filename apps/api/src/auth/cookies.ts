import type { Response } from 'express';
import type { Env } from '../env.js';
import { REFRESH_COOKIE, REFRESH_TTL_MS, SESSION_PREFIX, TRUST_COOKIE, TRUST_TTL_MS } from './policy.js';

export function readCookie(header: string | string[] | undefined, name: string): string | undefined {
  const raw = Array.isArray(header) ? header[0] : header;
  if (raw === undefined || raw.length === 0) {
    return undefined;
  }
  for (const part of raw.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) {
      continue;
    }
    const key = part.slice(0, separator).trim();
    if (key !== name) {
      continue;
    }
    return decodeURIComponent(part.slice(separator + 1).trim());
  }
  return undefined;
}

function cookieOptions(env: Env): {
  httpOnly: true;
  secure: boolean;
  sameSite: 'lax';
  path: string;
  maxAge: number;
} {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: REFRESH_TTL_MS,
  };
}

export function setRefreshCookie(res: Response, token: string, env: Env): void {
  const { maxAge, ...session } = cookieOptions(env);
  res.cookie(REFRESH_COOKIE, token, token.startsWith(SESSION_PREFIX) ? session : { ...session, maxAge });
}

export function setTrustCookie(res: Response, token: string, env: Env): void {
  res.cookie(TRUST_COOKIE, token, { ...cookieOptions(env), maxAge: TRUST_TTL_MS });
}

export function clearRefreshCookie(res: Response, env: Env): void {
  res.clearCookie(REFRESH_COOKIE, cookieOptions(env));
}
