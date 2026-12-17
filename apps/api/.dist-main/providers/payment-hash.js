import { createHmac, timingSafeEqual } from 'node:crypto';
const HASH_FIELDS = new Set(['pp_SecureHash', 'ep_SecureHash', 'cd_SecureHash']);
/** Hosted-checkout integrity hash. Empty fields are left out. The hash field is left out. */
export function integrityHash(secret, fields) {
    const values = Object.keys(fields)
        .filter((key) => !HASH_FIELDS.has(key) && fields[key] !== '')
        .sort()
        .map((key) => fields[key] ?? '');
    const message = [secret, ...values].join('&');
    return createHmac('sha256', secret).update(message).digest('hex').toUpperCase();
}
export function hashMatches(secret, fields, provided) {
    const expected = Buffer.from(integrityHash(secret, fields));
    const actual = Buffer.from(provided.trim().toUpperCase());
    if (expected.length !== actual.length) {
        return false;
    }
    return timingSafeEqual(expected, actual);
}
//# sourceMappingURL=payment-hash.js.map