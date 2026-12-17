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
export function limitGroup(method, path) {
    if (method === 'POST' && AUTH_POSTS.has(path)) {
        return 'auth';
    }
    if (path === '/webhooks/whatsapp' || path === '/webhooks/whatsapp/flows' || path.startsWith('/webhooks/payments')) {
        return 'webhook';
    }
    return null;
}
/** Fixed window. A new window starts once `now` reaches `resetAt`. */
export function take(buckets, key, now, limit, windowMs) {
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
//# sourceMappingURL=limit.js.map