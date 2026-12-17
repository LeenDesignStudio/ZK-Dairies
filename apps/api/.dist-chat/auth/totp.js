import { Secret, TOTP } from 'otpauth';
const ISSUER = 'ZK Premier Dairies';
function totp(secret, label) {
    return new TOTP({
        issuer: ISSUER,
        label,
        algorithm: 'SHA1',
        digits: 6,
        period: 30,
        secret: Secret.fromBase32(secret),
    });
}
export function createTotpSecret() {
    return new Secret({ size: 20 }).base32;
}
export function totpUrl(email, secret) {
    return totp(secret, email).toString();
}
export function totpValid(secret, code) {
    return totp(secret, 'staff').validate({ token: code, window: 1 }) !== null;
}
//# sourceMappingURL=totp.js.map