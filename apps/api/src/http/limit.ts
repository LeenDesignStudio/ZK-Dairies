export type Bucket = { count: number; resetAt: number };

export type LimitDecision = { allowed: boolean; remaining: number; retryAfterSeconds: number };

const AUTH_POSTS = new Set([
  '/auth/login',
  '/auth/refresh',
  '/auth/password/forgot',
  '/auth/password/reset',
  '/auth/otp',
  '/auth/otp/verify',
  '/auth/otp/refresh',
  '/auth/customer/deletion',
  '/auth/customer/export',
  '/auth/onboard',
  '/auth/rider/otp',
  '/auth/rider/otp/verify',
  '/auth/rider/refresh',
  '/auth/rider/device',
]);

export function limitGroup(method: string, path: string): 'auth' | 'webhook' | 'places' | null {
  if (method === 'POST' && AUTH_POSTS.has(path)) {
    return 'auth';
  }
  // Public address search spends the Google key, so one caller cannot run up the bill.
  if (method === 'GET' && path.startsWith('/places/')) {
    return 'places';
  }
  if (path === '/webhooks/whatsapp' || path === '/webhooks/whatsapp/flows' || path.startsWith('/webhooks/payments')) {
    return 'webhook';
  }
  return null;
}

/** Fixed window. A new window starts once `now` reaches `resetAt`. */
export function take(buckets: Map<string, Bucket>, key: string, now: number, limit: number, windowMs: number): LimitDecision {
  const current = buckets.get(key);
  if (!current || now >= current.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1, retryAfterSeconds: Math.ceil(windowMs / 1000) };
  }
  if (current.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }
  current.count += 1;
  return {
    allowed: true,
    remaining: limit - current.count,
    retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
  };
}
