import { REFRESH_COOKIE, REFRESH_TTL_MS, SESSION_PREFIX, TRUST_COOKIE, TRUST_TTL_MS } from './policy.js';
export function readCookie(header, name) {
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
function cookieOptions(env) {
    return {
        httpOnly: true,
        secure: env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: REFRESH_TTL_MS,
    };
}
export function setRefreshCookie(res, token, env) {
    const { maxAge, ...session } = cookieOptions(env);
    res.cookie(REFRESH_COOKIE, token, token.startsWith(SESSION_PREFIX) ? session : { ...session, maxAge });
}
export function setTrustCookie(res, token, env) {
    res.cookie(TRUST_COOKIE, token, { ...cookieOptions(env), maxAge: TRUST_TTL_MS });
}
export function clearRefreshCookie(res, env) {
    res.clearCookie(REFRESH_COOKIE, cookieOptions(env));
}
//# sourceMappingURL=cookies.js.map