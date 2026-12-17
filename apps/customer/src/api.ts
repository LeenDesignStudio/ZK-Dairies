import Constants from 'expo-constants';

export type SubscriptionLine = {
  id: string;
  product: string;
  unit: string;
  qtyPerDay: number;
  slot: string;
  status: string;
};

export type CustomerProfile = {
  id: string;
  name: string;
  phone: string;
  language: 'EN' | 'UR';
  subscriptions: SubscriptionLine[];
};

export type SessionTokens = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  customer: CustomerProfile;
};

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export function apiBase(): string {
  const extra = Constants.expoConfig?.extra;
  if (extra && typeof extra === 'object' && 'apiUrl' in extra && typeof extra.apiUrl === 'string') {
    const url = extra.apiUrl.trim();
    if (url.length > 0) {
      return url.replace(/\/$/, '');
    }
  }
  return 'http://localhost:3001';
}

/** A number without an account gets a code too, and then a token that opens one. */
export type SignUp = { signUpToken: string; phone: string };

export function requestCode(phone: string): Promise<{ sent: true }> {
  return send('/auth/otp', { method: 'POST', body: { phone, signUp: true } }, isSent);
}

export function verifyCode(phone: string, code: string): Promise<SessionTokens | SignUp> {
  return send('/auth/otp/verify', { method: 'POST', body: { phone, code, signUp: true } }, (value): value is SessionTokens | SignUp => isSession(value) || isSignUp(value));
}

export function refreshSession(refreshToken: string): Promise<SessionTokens> {
  return send('/auth/otp/refresh', { method: 'POST', body: { refreshToken } }, isSession);
}

type Call = {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string;
};

export async function request(path: string, call: Call): Promise<unknown> {
  const headers: Record<string, string> = {};
  if (call.body !== undefined) {
    headers['content-type'] = 'application/json';
  }
  if (call.token) {
    headers.authorization = `Bearer ${call.token}`;
  }
  const response = await fetch(`${apiBase()}${path}`, {
    method: call.method,
    headers,
    body: call.body === undefined ? undefined : JSON.stringify(call.body),
  });
  const payload = await readJson(response);
  if (!response.ok) {
    throw new ApiError(messageOf(payload), response.status);
  }
  return payload;
}

async function send<T>(path: string, call: Call, check: (value: unknown) => value is T): Promise<T> {
  const payload = await request(path, call);
  if (!check(payload)) {
    throw new ApiError('That did not work', 200);
  }
  return payload;
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text.length === 0) {
    return null;
  }
  return JSON.parse(text) as unknown;
}

function messageOf(body: unknown): string {
  if (typeof body !== 'object' || body === null || !('message' in body)) {
    return 'That did not work';
  }
  const message = body.message;
  if (typeof message === 'string' && message.length > 0) {
    return message;
  }
  return 'That did not work';
}

function isSent(value: unknown): value is { sent: true } {
  return typeof value === 'object' && value !== null && 'sent' in value && value.sent === true;
}

function isProfile(value: unknown): value is CustomerProfile {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const row = value as Record<string, unknown>;
  return typeof row.id === 'string' && typeof row.name === 'string' && typeof row.phone === 'string' && Array.isArray(row.subscriptions);
}

function isSession(value: unknown): value is SessionTokens {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const row = value as Record<string, unknown>;
  return typeof row.accessToken === 'string' && typeof row.refreshToken === 'string' && isProfile(row.customer);
}

export function isSignUp(value: unknown): value is SignUp {
  return typeof value === 'object' && value !== null && 'signUpToken' in value && typeof value.signUpToken === 'string';
}
